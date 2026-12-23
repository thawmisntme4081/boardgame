// The Mission record's History section, the picker's check marks, and the game-over dialog's
// Retry / Next mission (React without Testing Library: this package has none).
import type { PlatformApi, RematchState } from '@platform/ui/game';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../i18n';
import { connectPlatform } from '../platform';
import { SetupForm } from '../SetupForm';
import { useBombBusters } from '../store';
import { overView, presence, record } from '../test/fixtures';
import { MissionEnd } from './MissionEnd';
import { MissionPicker } from './MissionPicker';
import { MissionRecordHistory } from './MissionRecord';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  localStorage.clear();
  useBombBusters.setState({ records: [] });
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.body.innerHTML = '';
});

const show = (ui: React.ReactNode) => act(() => root.render(ui));
const text = () => document.body.textContent ?? '';
const byId = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const click = (el: Element | null) =>
  act(() => el!.dispatchEvent(new MouseEvent('click', { bubbles: true })));

function connect(rematch = vi.fn().mockResolvedValue(true)) {
  connectPlatform({
    send: vi.fn(),
    chooseSeat: vi.fn(),
    rematch,
    declineRematch: vi.fn().mockResolvedValue(true),
    leave: vi.fn(),
    signedIn: () => false,
    flightLog: vi.fn().mockResolvedValue(null),
    importFlightLog: vi.fn().mockResolvedValue(true),
  } as unknown as PlatformApi<never, never>);
  return rematch;
}

describe('the Mission record section', () => {
  it('says when nothing was played, and shows wins and losses per mission', () => {
    connect();
    show(<MissionRecordHistory />);
    const rows = [...document.querySelectorAll('[data-testid="mission-record-table"] tbody tr')];
    // Missions 1-19.
    expect(rows).toHaveLength(19);
    expect(text()).not.toMatch(/Flight Log/);
    expect(text()).toContain('Mission record');
    const cell = (mission: string, kind: string) =>
      document.querySelector(`tr[data-mission="${mission}"] td[data-kind="${kind}"]`)!.textContent;
    expect(cell('m1', 'won')).toBe('');

    act(() =>
      useBombBusters.setState({
        records: [
          record({ mission: 'm1', result: 'won' }),
          record({ mission: 'm1', result: 'lost', reason: 'red-wire', at: 2 }),
          record({ mission: 'm1', result: 'lost', reason: 'detonator', at: 3 }),
          record({ mission: 'm3', result: 'lost', reason: 'red-wire', at: 4 }),
        ],
      }),
    );
    expect(cell('m1', 'won')).toBe('1');
    expect(cell('m1', 'lost')).toBe('2');
    // Played with losses only: a 0 in wins, none for a mission never played.
    expect(cell('m3', 'won')).toBe('0');
    expect(cell('m2', 'won')).toBe('');
    expect(cell('m3', 'lost')).toBe('1');
    // A check mark on the won mission only.
    expect(document.querySelectorAll('tr[data-mission="m1"] svg[aria-label]')).toHaveLength(1);
    expect(document.querySelectorAll('tr[data-mission="m3"] svg[aria-label]')).toHaveLength(0);
  });
});

describe('the mission picker', () => {
  it('groups the printed missions Novice / Intermediate / Expert, and checks the won ones', () => {
    const onChange = vi.fn();
    show(<MissionPicker id="p" value="m2" onChange={onChange} won={new Set(['m1', 'm8'])} />);
    const groups = [...document.querySelectorAll('optgroup')].map((g) => [
      g.label,
      g.querySelectorAll('option').length,
    ]);
    expect(groups).toEqual([
      ['Novice', 3],
      ['Intermediate', 4],
      ['Expert', 1],
      ['Box: missions 9-19', 11],
    ]);
    const options = [...document.querySelectorAll('option')];
    expect(options.map((o) => o.value)).toEqual(Array.from({ length: 19 }, (_, i) => `m${i + 1}`));
    expect(options.filter((o) => o.textContent!.startsWith('✓')).map((o) => o.value)).toEqual([
      'm1',
      'm8',
    ]);
    expect((document.querySelector('select') as HTMLSelectElement).value).toBe('m2');
  });

  it("checks the won missions of the player's record in the lobby form", () => {
    connect();
    localStorage.setItem(
      'bomb-busters:mission-record',
      JSON.stringify([record({ mission: 'm4' })]),
    );
    show(<SetupForm value={{ players: 3, mission: 'm1' }} onChange={() => {}} />);
    const checked = [...document.querySelectorAll('option')]
      .filter((o) => o.textContent!.startsWith('✓'))
      .map((o) => o.value);
    expect(checked).toEqual(['m4']);
    // Players 2-5, the chosen one pressed.
    const radios = [...document.querySelectorAll('[role="radio"]')];
    expect(radios.map((r) => r.textContent)).toEqual(['2', '3', '4', '5']);
    expect(radios.map((r) => r.getAttribute('aria-checked'))).toEqual([
      'false',
      'true',
      'false',
      'false',
    ]);
  });
});

describe('the game-over dialog', () => {
  const none: RematchState = { by: null, config: null, accepted: [] };
  const end = (view: ReturnType<typeof overView>, rematch: RematchState = none) =>
    show(<MissionEnd view={view} presence={presence} rematch={rematch} outcomeId={null} />);

  it("shows the mission's text and Retry sends a rematch with no change", () => {
    const rematch = connect();
    end(overView(true));
    expect(byId('mission-end')!.dataset.result).toBe('won');
    expect(byId('mission-text')!.textContent).not.toBe('');
    click(byId('retry'));
    expect(rematch).toHaveBeenCalledWith();
  });

  it('opens the picker with the next mission preselected and offers it', () => {
    const rematch = connect();
    end(overView(false, 'm3'));
    click(byId('next-mission'));
    expect((document.querySelector('#bomb-busters-next-mission') as HTMLSelectElement).value).toBe(
      'm4',
    );
    click(byId('offer-next-mission'));
    expect(rematch).toHaveBeenCalledWith({ mission: 'm4' });
  });

  it('offers the next mission after mission 8, and none after mission 19', () => {
    connect();
    end(overView(false, 'm8'));
    expect(byId('next-mission')).not.toBeNull();
    act(() => root.unmount());
    root = createRoot(host);
    end(overView(false, 'm19'));
    expect(byId('retry')).not.toBeNull();
    expect(byId('next-mission')).toBeNull();
  });

  it('shows an offer of the next mission to the others, who accept or say not now', () => {
    connect();
    end(overView(true), { by: 'p2', config: { mission: 'm2' }, accepted: ['p2'] });
    expect(byId('rematch-offer')!.textContent).toMatch(/Ben/);
    expect(byId('rematch-offer')!.textContent).toMatch(/Mission 2/);
    expect(byId('accept-rematch')).not.toBeNull();
    expect(byId('decline-rematch')).not.toBeNull();
    expect(byId('retry')).toBeNull();
  });

  it('shows an offer to retry as a retry', () => {
    connect();
    end(overView(false), { by: 'p3', config: { mission: 'm1' }, accepted: ['p3'] });
    expect(byId('rematch-offer')!.textContent).toMatch(/Cy offers to retry/);
  });
});

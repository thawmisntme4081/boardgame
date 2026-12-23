// The user's review of the first Surprise box's board (Bomb Busters 07, task 32, 2026-12-23):
// Rhett's fake Info tokens look like any other token, Label = / Label ≠ stand out (blue / yellow,
// a bigger token, cut wires too), a detector's answer is given by tapping the wire on the stand,
// and the Double Detector toggle keeps its text inside. Driven through the real `Board`.
import {
  SEATS,
  applyMove,
  createGame,
  gameViewFor,
  legalMoves,
  type BombBustersMove,
  type BombBustersView,
  type GameState,
  type MissionId,
  type SeatId,
} from '@bomb-busters/rules';
import type { PlatformApi, RematchState } from '@platform/ui/game';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../i18n';
import { Board } from '../Board';
import { connectPlatform } from '../platform';
import { useBombBusters } from '../store';
import { presence } from '../test/fixtures';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const none: RematchState = { by: null, config: null, accepted: [] };
let host: HTMLElement;
let root: Root;
let sent: BombBustersMove[];
beforeEach(() => {
  localStorage.clear();
  useBombBusters.getState().reset();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  sent = [];
  connectPlatform({
    send: vi.fn(async (move: BombBustersMove) => {
      sent.push(move);
      return true;
    }),
    chooseSeat: vi.fn(),
    rematch: vi.fn().mockResolvedValue(true),
    declineRematch: vi.fn().mockResolvedValue(true),
    leave: vi.fn(),
    signedIn: () => false,
    flightLog: vi.fn().mockResolvedValue(null),
    importFlightLog: vi.fn().mockResolvedValue(true),
  } as unknown as PlatformApi<never, never>);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.body.innerHTML = '';
});

const byId = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const text = () => document.body.textContent ?? '';
const click = (el: Element | null) => {
  expect(el, 'element to click').not.toBeNull();
  return act(async () => {
    el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
};
function show(state: GameState, seat: SeatId) {
  const view = gameViewFor(state, seat) as BombBustersView;
  act(() => useBombBusters.getState().onView(view, null, presence));
  act(() =>
    root.render(<Board view={view} presence={presence} connection="online" rematch={none} />),
  );
  return view;
}
const remount = () => {
  act(() => root.unmount());
  useBombBusters.getState().reset();
  root = createRoot(host);
};

const seatsFor = (players: number): SeatId[] => SEATS.slice(0, players);
function settle(mission: MissionId, players = 3, seed = 1): GameState {
  let state = createGame({ seats: seatsFor(players), mission, seed });
  while (state.phase === 'info') {
    const seat =
      state.turn ??
      state.seats.find((other) => legalMoves(gameViewFor(state, other), other).length)!;
    state = applyMove(state, seat, legalMoves(gameViewFor(state, seat), seat)[0]!);
  }
  return state;
}
/** A copy of `state` with the face of each listed wire replaced (an uncut blue wire). */
function withFaces(state: GameState, faces: Record<string, string>): GameState {
  const next = structuredClone(state);
  for (const [id, face] of Object.entries(faces)) {
    const [seat, stand, position] = id.split(':') as [SeatId, string, string];
    next.stands[seat]![Number(stand) - 1]![Number(position) - 1]!.face = face;
  }
  return next;
}

describe('Rhett`s fake Info tokens are drawn like any other token', () => {
  /** The Info tokens drawn on `seat`'s stands, as their accessible names. */
  const tokensOn = (seat: SeatId) =>
    [
      ...(byId(`seat-${seat}`) ?? document.body).querySelectorAll<HTMLElement>(
        '[role="img"][aria-label^="Info token"]',
      ),
    ].map((token) => token.getAttribute('aria-label')!);

  it('shows a teammate the plain number on Rhett`s stand: no "≠", no marker, no "does not match"', () => {
    const state = settle('m17');
    const rhett = state.captain;
    expect(state.characters[rhett]!.role).toBe('rhett');
    const fakes = state.stands[rhett]!.flat().filter((slot) => slot.info !== null);
    expect(fakes.length).toBeGreaterThan(0);
    const mate = state.seats.find((seat) => seat !== rhett)!;
    show(state, mate);
    const names = tokensOn(rhett);
    expect(names).toHaveLength(fakes.length);
    for (const name of names) expect(name).toMatch(/^Info token \d+$/);
    expect(text()).not.toContain('\u2260');
    expect(document.querySelector('[data-fake]')).toBeNull();
    // The number written on each token is the bare value.
    const drawn = [
      ...document.querySelectorAll<HTMLElement>('[role="img"][aria-label^="Info token"]'),
    ];
    for (const token of drawn) expect(token.textContent).toMatch(/^\d+$/);
  });

  it('shows Rhett his own tokens the same way, and a normal mission`s tokens as before', () => {
    const state = settle('m17');
    const rhett = state.captain;
    show(state, rhett);
    for (const name of tokensOn(rhett)) expect(name).toMatch(/^Info token \d+$/);
    expect(text()).not.toContain('\u2260');
    remount();
    show(settle('m1'), 'p1');
    for (const name of tokensOn('p2')) expect(name).toMatch(/^Info token \d+$/);
  });

  it('has no "infoFake" text left in the English locale', async () => {
    const en = (await import('../locales/en.json')).default as { tiles: Record<string, string> };
    expect(en.tiles).not.toHaveProperty('infoFake');
  });
});

describe('Label = and Label ≠ highlight their two wires', () => {
  const labelled = (kind: 'equal' | 'not-equal', seat: SeatId, cut = false): GameState => {
    const state = settle('m1');
    const wires: [string, string] = [`${seat}:1:1`, `${seat}:1:2`];
    const next = structuredClone(state);
    next.labels = [{ kind, seat, wires: wires as never }];
    if (cut) next.stands[seat]![0]![0]!.status = 'cut';
    return next;
  };
  const kindOf = (id: string) =>
    byId(`wire-${id}`)!.closest('[data-label-kind]')?.getAttribute('data-label-kind') ?? null;

  it('rings the two wires of = in blue and of ≠ in yellow, on a teammate`s stand', () => {
    for (const [kind, ring] of [
      ['equal', 'ring-bb-wire-blue'],
      ['not-equal', 'ring-[#c49300]'],
    ] as const) {
      show(labelled(kind, 'p2'), 'p1');
      expect(kindOf('p2:1:1')).toBe(kind);
      expect(kindOf('p2:1:2')).toBe(kind);
      expect(byId('wire-p2:1:1')!.closest('[data-label-kind]')!.className).toContain(ring);
      expect(byId('wire-p2:1:2')!.closest('[data-label-kind]')!.className).toContain(ring);
      // The neighbours are not marked.
      expect(kindOf('p2:1:3')).toBeNull();
      expect(kindOf('p3:1:1')).toBeNull();
      remount();
    }
  });

  it('does the same on the player`s own stand', () => {
    show(labelled('equal', 'p1'), 'p1');
    expect(kindOf('p1:1:1')).toBe('equal');
    expect(kindOf('p1:1:2')).toBe('equal');
    expect(kindOf('p1:1:3')).toBeNull();
    remount();
    show(labelled('not-equal', 'p1'), 'p1');
    expect(kindOf('p1:1:1')).toBe('not-equal');
    expect(kindOf('p1:1:2')).toBe('not-equal');
  });

  it('keeps the highlight once one of the wires is cut', () => {
    show(labelled('equal', 'p2', true), 'p1');
    expect(kindOf('p2:1:1')).toBe('equal');
    expect(kindOf('p2:1:2')).toBe('equal');
    remount();
    show(labelled('not-equal', 'p1', true), 'p1');
    // The cut wire of an own stand lies in front: its slot stays marked, so does the other wire.
    expect(kindOf('p1:1:2')).toBe('not-equal');
    expect(
      document.querySelectorAll('[data-label-kind="not-equal"]').length,
    ).toBeGreaterThanOrEqual(2);
  });

  it('draws a bigger token, blue with "=" and yellow with "≠", with its accessible name', () => {
    show(labelled('equal', 'p2'), 'p1');
    const equal = byId('label-token')!;
    expect(equal.dataset.kind).toBe('equal');
    expect(equal.textContent).toBe('=');
    expect(equal.className).toContain('bg-bb-wire-blue');
    expect(equal.getAttribute('aria-label')).toMatch(/^= token: .* are the same$/);
    // Bigger than the old 14-22 px token.
    expect(parseInt(equal.style.width, 10)).toBeGreaterThanOrEqual(22);
    remount();
    show(labelled('not-equal', 'p2'), 'p1');
    const differ = byId('label-token')!;
    expect(differ.dataset.kind).toBe('not-equal');
    expect(differ.textContent).toBe('\u2260');
    expect(differ.className).toContain('bg-bb-wire-yellow');
    expect(differ.getAttribute('aria-label')).toMatch(/differ$/);
    expect(parseInt(differ.style.width, 10)).toBeGreaterThanOrEqual(22);
    expect(differ.dataset.wires).toBe('p2:1:1 p2:1:2');
  });

  it('marks no wire when no Label token is on the board', () => {
    show(settle('m1'), 'p1');
    expect(document.querySelector('[data-label-kind]')).toBeNull();
    expect(byId('label-token')).toBeNull();
  });
});

describe('a detector`s answer is given by tapping the wire on the stand', () => {
  /** p1's detector points at p2's first two wires (value 5, both 5s: Ana's own wire is a 5). */
  const asked = (prompt: 'choose-cut' | 'choose-info'): GameState => {
    const state = settle('m1');
    const faces =
      prompt === 'choose-cut'
        ? { 'p1:1:1': '5', 'p2:1:1': '5', 'p2:1:2': '5' }
        : { 'p1:1:1': '5', 'p2:1:1': '7', 'p2:1:2': '8' };
    return {
      ...withFaces(state, faces),
      turn: 'p1',
      pending: {
        kind: 'detector',
        seat: 'p2',
        by: 'p1',
        detector: 'double',
        wires: ['p2:1:1', 'p2:1:2'],
        value: 5,
        prompt,
        own: 'p1:1:1',
      },
    };
  };

  it.each(['choose-cut', 'choose-info'] as const)(
    '%s: a tap on a pointed wire sends the answer at once, with no answer buttons',
    async (prompt) => {
      show(asked(prompt), 'p2');
      // The old button per wire is gone; the hint tells to tap.
      expect(byId('answer-p2:1:1')).toBeNull();
      expect(byId('answer-p2:1:2')).toBeNull();
      expect(byId('answer-hint')).not.toBeNull();
      expect((byId('wire-p2:1:1') as HTMLButtonElement).disabled).toBe(false);
      expect((byId('wire-p2:1:2') as HTMLButtonElement).disabled).toBe(false);
      // Wires that were not pointed at cannot be tapped.
      expect((byId('wire-p2:1:3') as HTMLButtonElement).disabled).toBe(true);
      await click(byId('wire-p2:1:2'));
      expect(sent).toEqual([{ type: prompt, wire: 'p2:1:2' }]);
    },
  );

  it('does not answer on a tap of a wire that is not pointed at', async () => {
    show(asked('choose-cut'), 'p2');
    await click(byId('wire-p2:1:3'));
    expect(sent).toEqual([]);
  });

  it('shows the asker and the third player only the waiting note, with no tappable wire', () => {
    for (const seat of ['p1', 'p3'] as SeatId[]) {
      show(asked('choose-cut'), seat);
      expect(byId('answer-waiting')).not.toBeNull();
      expect(byId('answer-hint')).toBeNull();
      expect((byId('wire-p2:1:1') as HTMLButtonElement).disabled).toBe(true);
      remount();
    }
  });

  it('keeps Rhett`s two steps: the wire is only selected, a value button sends', async () => {
    const dealt = settle('m17');
    const rhett = dealt.captain;
    const by = dealt.seats.find((seat) => seat !== rhett)!;
    const wire = `${rhett}:1:1` as const;
    const state: GameState = {
      ...dealt,
      pending: {
        kind: 'detector',
        seat: rhett,
        by,
        wires: [wire],
        value: 3,
        ray: 9,
        prompt: 'choose-info',
        own: `${by}:1:1`,
        rayOwn: `${by}:1:2`,
      },
    };
    show(state, rhett);
    await click(byId(`wire-${wire}`));
    expect(sent).toEqual([]);
    expect(byId('answer-value-3')).not.toBeNull();
    expect(byId('answer-value-9')).not.toBeNull();
    await click(byId('answer-value-9'));
    expect(sent).toEqual([{ type: 'choose-info', wire, value: 9 }]);
  });

  it('lets Rhett answer without a value when the Info token`s value is not his to choose', async () => {
    const dealt = settle('m17');
    const rhett = dealt.captain;
    const by = dealt.seats.find((seat) => seat !== rhett)!;
    const wires = [`${rhett}:1:1`, `${rhett}:1:2`] as [string, string];
    const state: GameState = {
      ...dealt,
      pending: {
        kind: 'detector',
        seat: rhett,
        by,
        detector: 'double',
        wires,
        value: 3,
        prompt: 'choose-info',
        own: `${by}:1:1`,
      } as never,
    };
    show(state, rhett);
    expect(byId('answer-value-3')).toBeNull();
    await click(byId(`wire-${wires[1]}`));
    expect(sent).toEqual([{ type: 'choose-info', wire: wires[1] }]);
  });
});

describe('the Double Detector toggle keeps its text inside', () => {
  it('grows with its text (no fixed height, no wrapping) instead of clipping it', () => {
    const state = settle('m1');
    const you = state.turn!;
    show(state, you);
    const toggle = byId(`character-${you}`)!;
    expect(toggle).not.toBeNull();
    const classes = toggle.className.split(/\s+/);
    // A minimum height that can grow, never the old fixed `h-10` with `overflow-hidden`.
    expect(classes).toContain('min-h-10');
    expect(classes).not.toContain('h-10');
    for (const label of toggle.querySelectorAll<HTMLElement>(':scope > span:last-child')) {
      expect(label.className).toContain('whitespace-nowrap');
      expect(label.className).toContain('py-1');
    }
    expect(toggle.textContent).toMatch(/Double Detector/);
  });
});

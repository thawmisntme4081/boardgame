// Mission 30's board (Bomb Busters 08, "Speed Mission!"): the speed panel (its step, the Number cards
// with their cut wires, the countdown, what the last stop did, the stopped state), the three cards
// (values, skipped experts), the yellow shot's picker, the mute expert's signal bar, the report
// button, and the end lines (the yellow shot, mission 23's special action, mission 13's), driven
// through the real `Board` with views of a dealt mission patched into each step (React without
// Testing Library: this package has none).
import {
  SEATS,
  SPEED_END_MS,
  SPEED_STAGES,
  applyMove,
  createGame,
  gameViewFor,
  legalMoves,
  speedGoAt,
  type BombBustersMove,
  type BombBustersView,
  type GameState,
  type MissionId,
  type SeatId,
  type SpeedData,
  type SpeedStop,
  type TableView,
  type WireId,
} from '@bomb-busters/rules';
import type { PlatformApi, RematchState } from '@platform/ui/game';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../i18n';
import { Board } from '../Board';
import { stopLine, stopToast, speedStepOf } from '../lib/speed';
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
  vi.useRealTimers();
  act(() => root.unmount());
  host.remove();
  document.body.innerHTML = '';
});

const byId = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const all = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
const text = () => document.body.textContent ?? '';
const textOf = (id: string) => byId(id)?.textContent ?? '';
const click = (el: Element | null) => {
  expect(el, 'element to click').not.toBeNull();
  return act(async () => {
    el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
};

/** The game's own view, as the board gets it (the store follows it like the platform does). */
function show(state: GameState, seat: SeatId, before: TableView | null = null) {
  const view = gameViewFor(state, seat) as BombBustersView;
  act(() => useBombBusters.getState().onView(view, before, presence));
  act(() =>
    root.render(<Board view={view} presence={presence} connection="online" rematch={none} />),
  );
  return view as TableView;
}

const seatsFor = (players: number): SeatId[] => SEATS.slice(0, players);
function settle(game: GameState): GameState {
  let state = game;
  while (state.phase === 'info') {
    const seat =
      state.turn ??
      state.seats.find((other) => legalMoves(gameViewFor(state, other), other).length)!;
    const [token] = legalMoves(gameViewFor(state, seat), seat);
    state = applyMove(state, seat, token!);
  }
  return state;
}

interface Spot {
  step: number;
  open?: boolean;
  cards?: number[];
  data?: Partial<SpeedData>;
  /** The time left on the mission timer (ms); by default the next step is 30 s away. */
  left?: number;
}

/** Mission 30 under way, patched into a step: its open data and the time left on the clock. */
function spot(o: Spot, players = 3): GameState {
  const state = structuredClone(
    settle(createGame({ seats: seatsFor(players), mission: 'm30', seed: 3 })),
  );
  const open = o.open ?? true;
  Object.assign(state.missionData.speed!, { step: o.step, open, cards: o.cards ?? [], ...o.data });
  const timer = state.missionData.timer!;
  timer.popup = null;
  timer.running = true;
  const nextAt = open ? (SPEED_STAGES[o.step]?.at ?? SPEED_END_MS) : speedGoAt(o.step - 1);
  timer.leftMs = o.left ?? SPEED_END_MS - nextAt + 30_000;
  return state;
}

/** Marks the first `n` uncut wires of `value` cut (marks only). */
function cutN(state: GameState, value: number, n: number): void {
  let left = n;
  for (const seat of state.seats) {
    for (const stand of state.stands[seat]!) {
      for (const slot of stand) {
        if (left > 0 && slot.face === String(value) && slot.status === 'uncut') {
          slot.status = 'cut';
          left -= 1;
        }
      }
    }
  }
}

/** Every uncut wire id of `value` ('yellow' for the yellow wires). */
const idsOf = (state: GameState, value: number | 'yellow'): string[] =>
  state.seats.flatMap((seat) =>
    state.stands[seat]!.flatMap((stand, s) =>
      stand.flatMap((slot, p) => {
        const mine = value === 'yellow' ? slot.face.endsWith('.1') : slot.face === String(value);
        return mine && slot.status === 'uncut' ? [`${seat}:${s + 1}:${p + 1}`] : [];
      }),
    ),
  );

/** A value the seat holds, uncut, that is blue. */
const heldBlue = (state: GameState, seat: SeatId): number =>
  Number(
    state.stands[seat]!.flat().find((slot) => slot.status === 'uncut' && /^\d+$/.test(slot.face))!
      .face,
  );

describe('the speed panel', () => {
  it('shows the free step with "Go" and the time left to the first stop', () => {
    const state = spot({ step: 0, left: SPEED_END_MS });
    show(state, state.turn!);
    const panel = byId('speed-panel')!;
    expect(panel.dataset.step).toBe('free');
    expect(panel.dataset.open).toBe('true');
    expect(textOf('speed-state')).toBe('Go');
    expect(byId('speed-clock')!.getAttribute('aria-label')).toBe('Next stop in 1:57');
    expect(textOf('speed-step')).toMatch(/until the first stop/);
    expect(all('speed-card-1')).toHaveLength(0);
    expect(byId('speed-stopped')).toBeNull();
  });

  it('shows nothing in another mission, nor before the setup tokens are placed', () => {
    const other = settle(createGame({ seats: seatsFor(3), mission: 'm1', seed: 3 }));
    show(other, other.turn!);
    expect(byId('speed-panel')).toBeNull();
    act(() => root.unmount());
    root = createRoot(host);
    const info = createGame({ seats: seatsFor(3), mission: 'm30', seed: 3 });
    expect(info.phase).toBe('info');
    show(info, 'p1');
    expect(byId('speed-panel')).toBeNull();
  });

  it('shows the stopped state: Stop, the reason, the countdown to Go, and the cut button off', () => {
    const state = spot({
      step: 1,
      open: false,
      cards: [5],
      data: { stops: [{ stop: 1, card: null, cut: null }] },
      left: SPEED_END_MS - SPEED_STAGES[0]!.at,
    });
    show(state, state.turn!);
    expect(byId('speed-panel')!.dataset.step).toBe('stopped');
    expect(byId('speed-panel')!.dataset.open).toBe('false');
    expect(textOf('speed-state')).toBe('Stop');
    expect(byId('speed-clock')!.getAttribute('aria-label')).toBe('Go in 0:17');
    expect(textOf('speed-step')).toMatch(/Hands off/);
    expect(textOf('speed-stopped')).toMatch(/no wire may be cut until Go/);
    const cutButton = byId('dual-cut') as HTMLButtonElement | null;
    expect(cutButton === null || cutButton.disabled).toBe(true);
    expect(textOf('speed-last-stop')).toMatch(/The first Number card is revealed/);
  });

  it('shows the Number card with how many of its wires are cut, and the step after it is cut', () => {
    const state = spot({ step: 2, cards: [5] });
    cutN(state, 5, 1);
    show(state, state.turn!);
    expect(byId('speed-panel')!.dataset.step).toBe('card');
    expect(byId('speed-card-5')).not.toBeNull();
    expect(byId('speed-card-5')!.textContent).toMatch(/1 of 2 cut/);
    expect(textOf('speed-step')).toMatch(/At least 2 wires of value 5/);
    act(() => root.unmount());
    root = createRoot(host);
    cutN(state, 5, 1);
    show(state, state.turn!);
    expect(byId('speed-panel')!.dataset.step).toBe('cardCut');
    expect(byId('speed-card-5')!.textContent).toMatch(/2 of 2 cut/);
    expect(textOf('speed-step')).toMatch(/5 is cut, well done/);
  });

  it('counts down the time left of the step on this device (display only)', () => {
    vi.useFakeTimers();
    const state = spot({ step: 0, left: 65_000 + (SPEED_END_MS - SPEED_STAGES[0]!.at) });
    show(state, state.turn!);
    expect(byId('speed-clock')!.textContent).toBe('1:05');
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(byId('speed-clock')!.textContent).toBe('1:00');
  });

  it('says it is paused while a seat is held', () => {
    const state = spot({ step: 0 });
    state.missionData.timer!.running = false;
    state.held = ['p3'];
    show(state, 'p1');
    expect(byId('speed-paused')).not.toBeNull();
  });

  it('names what each stop did in the last-stop line', () => {
    const stops: SpeedStop[] = [
      { stop: 2, card: 3, cut: false, dial: true, canceled: 'p2' },
      { stop: 4, card: 3, cut: false, equipment: 'post-it' },
      { stop: 5, card: 4, cut: true, yellows: { p1: 1, p2: 0, p3: 2 } },
      { stop: 6, card: 6, cut: false, mute: 'p3' },
      { stop: 7, card: 6, cut: true, drew: { seat: 'p2', has: false } },
      { stop: 8, card: 3, cut: true, finished: ['p1:1:1', 'p2:1:1'] },
      { stop: 9, card: null, cut: null, shot: 'due' },
    ];
    const state = spot({ step: 2, cards: [5], data: { stops: [] } });
    const view = show(state, 'p1');
    const line = (stop: SpeedStop) => stopLine(view, presence, stop);
    expect(line(stops[0]!)).toBe(
      "Ben's unfinished action is canceled. 3 was not cut in time. The detonator advances 1.",
    );
    expect(line(stops[1]!)).toBe('3 was not cut in time. Post-It is discarded.');
    expect(line(stops[2]!)).toBe('4 was cut in time. Yellow wires in hand: Ana 1, Ben 0, Cy 2.');
    expect(line(stops[3]!)).toBe('6 was not cut in time. Cy may no longer speak.');
    expect(line(stops[4]!)).toBe(
      '6 was cut in time. Ben drew a Number card and has no wire of that number.',
    );
    expect(line(stops[5]!)).toBe('3 was cut in time. Its last 2 wires are cut at once.');
    expect(line(stops[6]!)).toMatch(/must be cut in one shot/);
    expect(line({ stop: 1, card: null, cut: null })).toBe('The first Number card is revealed.');
  });

  it('keeps the yellow counts and the draw on the panel after later stops', () => {
    const stops: SpeedStop[] = [
      { stop: 5, card: 4, cut: true, yellows: { p1: 1, p2: 0, p3: 2 } },
      { stop: 7, card: 6, cut: true, drew: { seat: 'p2', has: true } },
      { stop: 8, card: 3, cut: false },
    ];
    const state = spot({ step: 8, cards: [7, 8, 9], data: { stops } });
    show(state, 'p1');
    expect(textOf('speed-earlier')).toMatch(/Yellow wires in hand: Ana 1, Ben 0, Cy 2/);
    expect(textOf('speed-earlier')).toMatch(/Ben drew a Number card and has a wire of that number/);
    expect(textOf('speed-last-stop')).toMatch(/3 was not cut in time/);
  });

  it('writes the toast of a stop with the Number cards it revealed, never a hidden value', () => {
    const state = spot({ step: 8, cards: [7, 8, 9], data: { stops: [] } });
    const view = show(state, 'p1');
    const stop: SpeedStop = { stop: 8, card: 3, cut: true, finished: ['p1:1:1'] };
    expect(stopToast(view, presence, stop)).toBe(
      'Stop! 3 was cut in time. Its last 1 wire is cut at once. 3 new Number cards: 7, 8, 9. Only these values may be cut now.',
    );
    const drew: SpeedStop = { stop: 7, card: 6, cut: true, drew: { seat: 'p1', has: true } };
    // Stop 7 reveals one card: it is named; the drawn one never.
    const one = spot({ step: 7, cards: [2] });
    expect(stopToast(show(one, 'p1'), presence, drew)).toBe(
      'Stop! 6 was cut in time. Ana drew a Number card and has a wire of that number. New Number card: 2.',
    );
  });

  it('says which step is on, from the view alone', () => {
    const steps = (o: Spot, patch: (s: GameState) => void = () => {}) => {
      const state = spot(o);
      patch(state);
      return speedStepOf(gameViewFor(state, 'p1') as TableView);
    };
    expect(steps({ step: 0 })).toBe('free');
    expect(steps({ step: 1, open: false, cards: [5] })).toBe('stopped');
    expect(steps({ step: 2, cards: [5] })).toBe('card');
    expect(steps({ step: 2, cards: [5] }, (s) => cutN(s, 5, 2))).toBe('cardCut');
    expect(steps({ step: 8, cards: [7, 8, 9] })).toBe('three');
    expect(steps({ step: 9, cards: [] })).toBe('last');
    expect(steps({ step: 9, cards: [7, 8, 9], data: { shot: true } })).toBe('shot');
    expect(steps({ step: 9, open: false, cards: [7, 8, 9], data: { shot: true } })).toBe('shot');
    expect(
      speedStepOf(
        gameViewFor(
          settle(createGame({ seats: seatsFor(3), mission: 'm1', seed: 3 })),
          'p1',
        ) as TableView,
      ),
    ).toBeNull();
  });
});

describe('the three Number cards', () => {
  const three = (turn: SeatId = 'p1') => {
    const state = spot({ step: 8, cards: [7, 8, 9] });
    state.turn = turn;
    return state;
  };

  it('shows the three cards side by side, each of 4 wires, and the rule', () => {
    const state = three();
    show(state, 'p1');
    expect(byId('speed-panel')!.dataset.step).toBe('three');
    for (const value of [7, 8, 9]) {
      expect(byId(`speed-card-${value}`)!.textContent).toMatch(/of 4 cut/);
    }
    expect(textOf('speed-step')).toMatch(/Only wires of 7, 8, 9 may be cut/);
    expect(textOf('speed-only')).toMatch(/Only wires of 7, 8, 9 may be cut now/);
  });

  it('enables only their values in the Solo Cut and the value chips', () => {
    const state = three();
    show(state, 'p1');
    const chips = [...document.querySelectorAll<HTMLButtonElement>('[data-testid^="value-"]')];
    for (const chip of chips) {
      const value = Number(
        chip.dataset.testid?.replace('value-', '') ??
          chip.getAttribute('data-testid')!.replace('value-', ''),
      );
      if (![7, 8, 9].includes(value)) expect(chip.disabled, `value ${value}`).toBe(true);
    }
    // A value held that is not one of the three cannot be picked.
    const own = heldBlue(state, 'p1');
    if (![7, 8, 9].includes(own)) {
      expect(
        byId(`value-${own}`) === null || (byId(`value-${own}`) as HTMLButtonElement).disabled,
      ).toBe(true);
    }
  });

  it('says which experts were skipped', () => {
    const state = spot({
      step: 8,
      cards: [7, 8, 9],
      data: { skipped: { turn: 'p3', seats: ['p1', 'p2'] } },
    });
    state.turn = 'p3';
    show(state, 'p3');
    expect(textOf('speed-skipped')).toBe('Ana, Ben were skipped: no wire of the three numbers.');
    act(() => root.unmount());
    root = createRoot(host);
    const one = spot({
      step: 8,
      cards: [7, 8, 9],
      data: { skipped: { turn: 'p2', seats: ['p1'] } },
    });
    one.turn = 'p2';
    show(one, 'p2');
    expect(textOf('speed-skipped')).toBe('Ana was skipped: no wire of the three numbers.');
  });
});

describe('the yellow shot', () => {
  const shot = (turn: SeatId = 'p1') => {
    const state = spot({ step: 9, cards: [7, 8, 9], data: { shot: true } });
    state.turn = turn;
    return state;
  };

  it('asks the active expert to tap every yellow wire left, and confirms only at that count', async () => {
    const state = shot();
    const yellows = idsOf(state, 'yellow');
    expect(yellows).toHaveLength(4);
    show(state, 'p1');
    expect(byId('speed-panel')!.dataset.step).toBe('shot');
    expect(textOf('cut-yellows-left')).toMatch(/4/);
    const confirm = () => byId('cut-yellows-confirm') as HTMLButtonElement;
    expect(confirm().disabled).toBe(true);
    // Wires on any stand, a teammate's too.
    for (const id of yellows.slice(0, 3)) await click(byId(`wire-${id}`));
    expect(textOf('cut-yellows-picked')).toMatch(/3/);
    expect(confirm().disabled).toBe(true);
    await click(byId(`wire-${yellows[3]}`));
    expect(confirm().disabled).toBe(false);
    await click(byId('cut-yellows-clear'));
    expect(confirm().disabled).toBe(true);
    for (const id of yellows) await click(byId(`wire-${id}`));
    await click(confirm());
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ type: 'cut-yellows' });
    expect(new Set((sent[0] as { wires: string[] }).wires)).toEqual(new Set(yellows));
  });

  it('lets a wrong pick be sent (the server decides); the picker never knows the colors', async () => {
    const state = shot();
    show(state, 'p1');
    const blues = state.stands.p1![0]!.flatMap((slot, p) =>
      slot.status === 'uncut' && /^\d+$/.test(slot.face) ? [`p1:1:${p + 1}`] : [],
    );
    const picks = [...blues.slice(0, 4)];
    for (const id of picks) await click(byId(`wire-${id}`));
    await click(byId('cut-yellows-confirm'));
    expect(sent[0]).toMatchObject({ type: 'cut-yellows', wires: picks });
  });

  it('tells the others who must shoot, and offers them no picker', () => {
    const state = shot('p2');
    show(state, 'p1');
    expect(byId('cut-yellows-confirm')).toBeNull();
    expect(textOf('cut-yellows-waiting')).toMatch(/Waiting for Ben to cut all 4 yellow wires left/);
  });
});

describe('the mute expert and the reports', () => {
  const mute = (seat: SeatId = 'p2', data: Partial<SpeedData> = {}) =>
    spot({ step: 6, cards: [5], data: { mute: seat, ...data } });

  it('shows the banner to every seat, in the first person to the mute expert', () => {
    const state = mute();
    show(state, 'p1');
    expect(textOf('mute-banner')).toMatch(/Ben is mute until the end/);
    act(() => root.unmount());
    root = createRoot(host);
    show(state, 'p2');
    expect(textOf('mute-banner')).toMatch(/You are mute until the end/);
  });

  it('shows no mute panel before anyone is mute', () => {
    const state = spot({ step: 4, cards: [5] });
    show(state, 'p1');
    expect(byId('mute-panel')).toBeNull();
    expect(byId('report-speech')).toBeNull();
  });

  it('gives the mute expert the signal bar (point, thumbs up, thumbs down) and no report button', async () => {
    const state = mute('p2');
    state.turn = 'p1';
    show(state, 'p2');
    expect(byId('ping-point')).not.toBeNull();
    expect(byId('report-speech')).toBeNull();
    await click(byId('ping-up'));
    await click(byId('ping-down'));
    expect(sent).toEqual([
      { type: 'ping', sign: 'up' },
      { type: 'ping', sign: 'down' },
    ]);
  });

  it('points at a teammate`s tile out of turn with one tap', async () => {
    const state = mute('p2');
    state.turn = 'p1';
    show(state, 'p2');
    const target = state.stands.p3![0]!.findIndex((slot) => slot.status === 'uncut');
    await click(byId(`wire-p3:1:${target + 1}`));
    expect(sent).toEqual([{ type: 'ping', wire: `p3:1:${target + 1}` }]);
  });

  it('on the mute expert`s own turn a tap needs "Point at a tile" first', async () => {
    const state = mute('p2');
    state.turn = 'p2';
    show(state, 'p2');
    expect(byId('ping-point')!.getAttribute('aria-pressed')).toBe('false');
    await click(byId('ping-point'));
    expect(byId('ping-point')!.getAttribute('aria-pressed')).toBe('true');
    const target = state.stands.p1![0]!.findIndex((slot) => slot.status === 'uncut');
    await click(byId(`wire-p1:1:${target + 1}`));
    expect(sent).toEqual([{ type: 'ping', wire: `p1:1:${target + 1}` }]);
  });

  it('highlights the pinged tile and says it, for everyone, until it fades', () => {
    vi.useFakeTimers();
    const before = mute('p2');
    const first = show(before, 'p1');
    const target = before.stands.p3![0]!.findIndex((slot) => slot.status === 'uncut');
    const id = `p3:1:${target + 1}`;
    expect(byId('mute-signal')!.textContent).toBe('');
    const after = mute('p2', { ping: { n: 1, wire: id as WireId } });
    show(after, 'p1', first);
    expect(textOf('mute-signal')).toMatch(/Ben points at/);
    expect(byId(`wire-${id}`)!.getAttribute('data-ring')).toBe('pinged');
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(textOf('mute-signal')).toBe('');
    expect(byId(`wire-${id}`)!.getAttribute('data-ring')).not.toBe('pinged');
  });

  it('shows a thumb to everyone, and the same thumb sent again shows again', () => {
    vi.useFakeTimers();
    const first = show(mute('p2'), 'p3');
    const second = show(mute('p2', { ping: { n: 1, sign: 'up' } }), 'p3', first);
    expect(textOf('mute-signal')).toBe('Ben: thumbs up');
    expect(byId('mute-signal')!.querySelector('[data-sign="up"]')).not.toBeNull();
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(textOf('mute-signal')).toBe('');
    show(mute('p2', { ping: { n: 2, sign: 'up' } }), 'p3', second);
    expect(textOf('mute-signal')).toBe('Ben: thumbs up');
  });

  it('offers the report to every other seat, and sends it', async () => {
    const state = mute('p2');
    show(state, 'p3');
    const report = byId('report-speech') as HTMLButtonElement;
    expect(report.textContent).toBe('They spoke: +1');
    expect(report.disabled).toBe(false);
    expect(byId('ping-point')).toBeNull();
    await click(report);
    expect(sent).toEqual([{ type: 'report-speech' }]);
  });

  it('closes the report button while reports are closed, and says to wait', () => {
    const state = mute('p2', { reports: { count: 1, closed: true } });
    show(state, 'p1');
    expect((byId('report-speech') as HTMLButtonElement).disabled).toBe(true);
    expect(textOf('report-wait')).toMatch(/wait a few seconds/);
    act(() => root.unmount());
    root = createRoot(host);
    show(mute('p2', { reports: { count: 1, closed: false } }), 'p1');
    expect((byId('report-speech') as HTMLButtonElement).disabled).toBe(false);
    expect(byId('report-wait')).toBeNull();
  });

  it('keeps the signal bar and the report button between a stop and "Go"', () => {
    const closed = spot({ step: 6, open: false, cards: [5], data: { mute: 'p2' } });
    show(closed, 'p1');
    expect((byId('report-speech') as HTMLButtonElement).disabled).toBe(false);
    act(() => root.unmount());
    root = createRoot(host);
    show(closed, 'p2');
    expect((byId('ping-up') as HTMLButtonElement).disabled).toBe(false);
  });

  it('writes the report in the last-action line', () => {
    const state = mute('p2');
    state.lastAction = {
      type: 'report-speech',
      seat: 'p3',
      mute: 'p2',
      count: 1,
      result: 'advanced',
    };
    show(state, 'p1');
    expect(text()).toContain('Cy reported that Ben spoke: the dial advanced 1.');
  });
});

describe('the end of mission 30, and of 13 and 23', () => {
  /** The ended mission as `seat` sees it: the state ended with `reason`, and its last action. */
  const ended = (
    mission: MissionId,
    reason: string,
    lastAction: unknown = null,
    won = false,
  ): GameState => {
    const state = structuredClone(settle(createGame({ seats: seatsFor(3), mission, seed: 3 })));
    state.phase = 'over';
    state.ended = { won, reason } as never;
    state.lastAction = lastAction as never;
    return state;
  };
  const dialog = () => document.body.textContent ?? '';

  it('says the yellow shot was not exactly the yellow wires left, with the last action line', () => {
    const state = ended('m30', 'yellow-shot', {
      type: 'cut-yellows',
      seat: 'p1',
      wires: ['p1:1:1', 'p2:1:1'],
      result: 'yellow-shot',
    });
    show(state, 'p1');
    expect(dialog()).toContain('The wires named were not exactly the yellow wires left.');
    expect(dialog()).not.toContain('A red wire was cut.');
    expect(dialog()).toContain('but they were not exactly those: the bomb exploded.');
  });

  it('says time ran out, and the detonator after a report', () => {
    show(ended('m30', 'time'), 'p1');
    expect(dialog()).toContain('Time ran out.');
    act(() => root.unmount());
    root = createRoot(host);
    show(
      ended('m30', 'detonator', {
        type: 'report-speech',
        seat: 'p1',
        mute: 'p2',
        count: 3,
        result: 'skull',
      }),
      'p1',
    );
    expect(dialog()).toContain('The detonator reached the skull.');
    expect(dialog()).toContain('the dial reached the skull and the bomb exploded.');
  });

  it('wins with the three Number cards, whatever else is left', () => {
    const state = spot({ step: 8, cards: [7, 8, 9] });
    state.phase = 'over';
    state.ended = { won: true, reason: 'defused' };
    show(state, 'p1');
    expect(dialog()).toContain('The wires of the three Number cards are all cut.');
  });

  it('keeps mission 23`s own line for a wrong "Cut the 4 wires", and the generic one otherwise', () => {
    const wrong = ended('m23', 'red-wire', {
      type: 'cut-four',
      seat: 'p1',
      wires: ['p1:1:1', 'p1:1:2', 'p2:1:1', 'p2:1:2'],
      result: 'red-wire',
    });
    show(wrong, 'p1');
    expect(dialog()).not.toContain('A red wire was cut.');
    expect(dialog()).toContain('The 4 wires named');
    act(() => root.unmount());
    root = createRoot(host);
    show(ended('m23', 'red-wire', null), 'p1');
    expect(dialog()).toContain('A red wire was cut.');
  });

  it('gives a wrong "Cut the 3 red wires" (mission 13) its own end text, as mission 23', () => {
    const state = ended('m13', 'red-wire', {
      type: 'cut-reds',
      seat: 'p1',
      wires: ['p1:1:1', 'p1:1:2', 'p2:1:1'],
      result: 'red-wire',
    });
    show(state, 'p1');
    expect(dialog()).toContain('The 3 wires named were not all red.');
    expect(dialog()).not.toContain('A red wire was cut.');
  });
});

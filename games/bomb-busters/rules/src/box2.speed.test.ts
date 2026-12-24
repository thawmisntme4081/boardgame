// Mission 30, "Speed Mission!" (Bomb Busters 08; Q89, Q92-Q101): the timed steps run from stored
// deadlines (`speed-stop`, `speed-go`), each stop's effect with its card cut and not cut, the lock
// between "Stop" and "Go", a teammate's pending answer at a stop, the three cards (the lock on values,
// skipped experts, the early win), the yellow shot, the mute expert's signals and the reports, a
// held seat's pause, time-up, what a view hides, and a restart with stops passed. Prepared positions
// set both the mission timer (`timer.leftMs`) and `speed.step`, then `e2ePatch` starts the clock again
// (the same `rebase` the test route uses), so every deadline is exact.
import { runDue } from '@platform/engine';
import { describe, expect, it } from 'vitest';
import { bombBusters, e2ePatch } from './definition';
import { cutCount } from './hand';
import { legalMoves } from './legal';
import { SPEED_END_MS, SPEED_STAGES, speedGoAt, type SpeedData } from './missions/speed';
import { canActInView, checkMove, type BombBustersMove } from './moves';
import { card, cut, solo, use } from './box2.helpers.test';
import { prepared } from './box2.helpers.test';
import { deal, why, type Hands } from './test-utils';
import { SKULL, type GameState, type SeatId, type WireId } from './types';
import { gameViewFor } from './views';

const T0 = 1_760_000_000_000;
const END = SPEED_END_MS;
const SECOND = 1000;

const HANDS: Hands = {
  p1: [['1', '2', '3', '3', '4', '9', '1.1', '5.5']],
  p2: [['1', '2', '3', '4', '4', '6', '2.1']],
  p3: [['1', '2', '3', '4', '6', '7', '3.1', '4.1']],
};
/** The deck behind the table: the next Number cards, the top one first. */
const DECK = [3, 4, 6, 7, 2, 9, 1, 12, 11, 10];

const apply = (state: GameState, move: unknown, by: SeatId | 'system', at: number) =>
  bombBusters.apply(state, move as never, { by, at }) as GameState;
const validate = (state: GameState, move: unknown, by: SeatId | 'system', at: number) =>
  bombBusters.validate(state, move as never, { by, at });
const speedOf = (state: GameState): SpeedData => state.missionData.speed!;
const secretOf = (state: GameState) => state.missionSecret.speed!;

interface Spot {
  /** Stops that have come. */
  step: number;
  open?: boolean;
  cards?: number[];
  deck?: number[];
  /** The time left on the mission timer; by default the next step is due 1 second after `T0`. */
  left?: number;
  data?: Partial<SpeedData>;
}

/** The time left on the clock when the step after `step` stops is due `after` ms after `T0`. */
function leftFor(step: number, open: boolean, after = SECOND): number {
  const due = open ? SPEED_STAGES[step]?.at : speedGoAt(step - 1);
  return END - (due ?? END) + after;
}

/** Mission 30 under way with its clock running from `T0` (both `timer.leftMs` and `speed.step` set). */
function spot(hands: Hands, o: Spot, patch: Partial<GameState> = {}): GameState {
  const state = prepared('m30', hands, patch);
  const open = o.open ?? true;
  Object.assign(speedOf(state), { step: o.step, open, cards: o.cards ?? [], ...o.data });
  secretOf(state).deck = [...(o.deck ?? DECK)];
  const timer = state.missionData.timer!;
  timer.running = true;
  timer.popup = null;
  timer.leftMs = o.left ?? leftFor(o.step, open);
  state.missionSecret.timer!.opening = false;
  return e2ePatch(state, {}, T0) as GameState;
}

/** Cuts the first `n` uncut wires of `value`, as if cut by anyone (marks only). */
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

/** Every uncut yellow wire. */
const yellows = (state: GameState): WireId[] =>
  state.seats.flatMap((seat) =>
    state.stands[seat]!.flatMap((stand, s) =>
      stand.flatMap((slot, p) =>
        slot.face.endsWith('.1') && slot.status === 'uncut'
          ? [`${seat}:${s + 1}:${p + 1}` as WireId]
          : [],
      ),
    ),
  );

/** The scheduled speed moves (the stops, "Go" and `speech-ready`), without the clock's `time-up`. */
const steps = (state: GameState) =>
  bombBusters.schedule!(state).filter(({ move }) => move.type !== 'time-up');
/** How long the table stays closed after the stop at `index` (ms): the recording's stop to "Go". */
const closedFor = (index: number): number => speedGoAt(index) - SPEED_STAGES[index]!.at;

const stop = (state: GameState, after = SECOND): GameState =>
  apply(state, { type: 'speed-stop' }, 'system', T0 + after);
const go = (state: GameState, at: number): GameState =>
  apply(state, { type: 'speed-go' }, 'system', at);

/** The position just before stop `index` (0-based) with `card` lying there, cut or not. */
function beforeStop(index: number, card: number | null, cutCard: boolean, patch = {}): GameState {
  const state = spot(HANDS, { step: index, cards: card === null ? [] : [card] }, patch);
  if (card !== null && cutCard) cutN(state, card, 2);
  return state;
}

/** Mission 30 dealt and its setup tokens placed at `T0`: the opening popup is open. */
function begin(players: number): GameState {
  let state = deal('m30', players, 3);
  while (state.phase === 'info') {
    const seat = state.turn!;
    state = apply(state, legalMoves(gameViewFor(state, seat), seat)[0], seat, T0);
  }
  return state;
}

describe('the opening and the clock (Q97, Q98)', () => {
  it.each([2, 3, 4, 5])('%i players: the clock starts when the last seat presses OK', (players) => {
    let state = begin(players);
    expect(state.missionData.timer).toMatchObject({
      lengthMs: END,
      running: false,
      popup: { id: 'opening', acked: [] },
    });
    expect(speedOf(state)).toMatchObject({ step: 0, open: true, cards: [], stops: [], mute: null });
    expect(steps(state)).toEqual([]);
    for (const seat of state.seats) {
      expect(steps(state)).toEqual([]);
      state = apply(state, { type: 'ack-popup' }, seat, T0 + 5 * SECOND);
    }
    expect(state.missionData.timer).toMatchObject({ running: true, popup: null });
    // The first stop is 1:57 after the last OK, the end 11:42 after it.
    expect(steps(state)).toEqual([
      { at: T0 + 5 * SECOND + SPEED_STAGES[0]!.at, move: { type: 'speed-stop' } },
    ]);
    expect(state.missionSecret.timer!.deadline).toBe(T0 + 5 * SECOND + END);
    expect(END).toBe((11 * 60 + 42) * SECOND);
    expect(SPEED_STAGES[0]!.at).toBe((60 + 57) * SECOND);
  });

  it('keeps no Number card faceup and the deck hidden until the first stop', () => {
    const state = spot(HANDS, { step: 0 });
    expect(speedOf(state).cards).toEqual([]);
    expect(secretOf(state).deck).toEqual(DECK);
  });

  it('plays every stop and "Go" at the recording`s times, then time is up at 11:42', () => {
    let state = spot(HANDS, { step: 0, left: END });
    expect(state.missionSecret.timer!.deadline).toBe(T0 + END);
    const ran = runDue(bombBusters, state, T0 + END);
    const expected = SPEED_STAGES.flatMap((stage, i) => [
      { type: 'speed-stop', at: T0 + stage.at },
      { type: 'speed-go', at: T0 + speedGoAt(i) },
    ]);
    expect(ran.moves.map(({ move, at }) => ({ type: move.type, at }))).toEqual([
      ...expected,
      { type: 'time-up', at: T0 + END },
    ]);
    state = ran.state as GameState;
    expect(state.ended).toEqual({ won: false, reason: 'time' });
    expect(speedOf(state).stops).toHaveLength(9);
  });

  it('has the windows of the recording: 20 s, 20 s, 20 s, 20 s, 15 s, 15 s, 15 s, 2 min, 2 min', () => {
    expect(SPEED_STAGES.map((stage) => stage.windowMs / SECOND)).toEqual([
      20, 20, 20, 20, 15, 15, 15, 120, 120,
    ]);
    expect(SPEED_STAGES.map((stage) => stage.reveal)).toEqual([1, 1, 1, 1, 1, 1, 1, 3, 0]);
    expect(speedGoAt(0)).toBe((2 * 60 + 14) * SECOND);
    expect(speedGoAt(8)).toBe(END - 120 * SECOND);
  });
});

describe('a stop and "Go"', () => {
  it('is refused from a player, before it is due, and out of its turn in the order', () => {
    const state = spot(HANDS, { step: 0 });
    const move = { type: 'speed-stop' };
    expect(validate(state, move, 'p1', T0 + SECOND).ok).toBe(false);
    expect(validate(state, move, 'system', T0 + SECOND - 1).ok).toBe(false);
    expect(validate(state, move, 'system', T0 + SECOND).ok).toBe(true);
    // "Go" is not due while the table is open.
    expect(validate(state, { type: 'speed-go' }, 'system', T0 + 10 * SECOND).ok).toBe(false);
    // The wire never carries a system move.
    expect(bombBusters.moveSchema.safeParse(move).success).toBe(false);
    expect(bombBusters.moveSchema.safeParse({ type: 'speed-go' }).success).toBe(false);
    expect(bombBusters.moveSchema.safeParse({ type: 'speech-ready' }).success).toBe(false);
  });

  it('the first stop reveals the first Number card and closes the table', () => {
    const next = stop(spot(HANDS, { step: 0 }));
    expect(speedOf(next)).toMatchObject({
      step: 1,
      open: false,
      cards: [DECK[0]],
      stops: [{ stop: 1, card: null, cut: null }],
    });
    expect(secretOf(next).deck).toEqual(DECK.slice(1));
    expect(next.dial).toBe(spot(HANDS, { step: 0 }).dial);
  });

  it('keeps the table closed until "Go", which comes when the window is over', () => {
    const closed = stop(spot(HANDS, { step: 0 }));
    // Stop at 1:57, "Go" at 2:14 (the 20 s window ends at the next stop, 2:34): 17 s closed.
    expect(closedFor(0)).toBe(17 * SECOND);
    expect(steps(closed)).toEqual([{ at: T0 + SECOND + 17 * SECOND, move: { type: 'speed-go' } }]);
    expect(validate(closed, { type: 'speed-go' }, 'system', T0 + 17 * SECOND).ok).toBe(false);
    expect(validate(closed, { type: 'speed-go' }, 'p1', T0 + 18 * SECOND).ok).toBe(false);
    const open = go(closed, T0 + 18 * SECOND);
    expect(speedOf(open).open).toBe(true);
    // The next stop: 2:34 on the recording.
    expect(steps(open)).toEqual([
      {
        at: T0 + SECOND + (SPEED_STAGES[1]!.at - SPEED_STAGES[0]!.at),
        move: { type: 'speed-stop' },
      },
    ]);
  });

  it('refuses Dual Cut, Solo Cut and Reveal Your Red Wires while closed, and allows them after "Go"', () => {
    const closed = stop(spot(HANDS, { step: 0 }));
    expect(why(closed, 'p1', cut('p2:1:2', 2, 'p1:1:2'))).toBe('speed-stopped');
    expect(why(closed, 'p1', solo(1))).toBe('speed-stopped');
    expect(why(closed, 'p1', { type: 'reveal-red' })).toBe('speed-stopped');
    expect(legalMoves(closed, 'p1').filter((move) => move.type === 'dual-cut')).toEqual([]);
    const open = go(closed, T0 + 18 * SECOND);
    expect(why(open, 'p1', cut('p2:1:2', 2, 'p1:1:2'))).toBe('ok');
    expect(canActInView(gameViewFor(open, 'p1'), 'p1', cut('p2:1:2', 2, 'p1:1:2'))).toBe(true);
    expect(canActInView(gameViewFor(closed, 'p1'), 'p1', cut('p2:1:2', 2, 'p1:1:2'))).toBe(false);
  });

  it('leaves Equipment usable while the table is closed (no card cuts a wire by itself)', () => {
    const closed = stop(
      spot(HANDS, { step: 0 }, { equipment: [card('stabilizer'), card('rewinder')] }),
    );
    expect(why(closed, 'p2', use('rewinder'))).not.toBe('speed-stopped');
  });

  it('uses the stage table for the stops of the first seven cards: every window and reveal', () => {
    for (let index = 0; index < 7; index++) {
      const state = beforeStop(index, index === 0 ? null : 3, true);
      const next = stop(state);
      expect(speedOf(next).cards).toHaveLength(1);
      expect(speedOf(next).open).toBe(false);
      const due = steps(next)[0]!;
      expect(due).toEqual({
        at: T0 + SECOND + closedFor(index),
        move: { type: 'speed-go' },
      });
    }
  });
});

describe('stop 2 at 2:34: card 1 not cut advances the dial, once', () => {
  it('moves the dial 1 when fewer than 2 wires are cut, and reveals the next card', () => {
    const before = beforeStop(1, 3, false);
    cutN(before, 3, 1);
    const next = stop(before);
    expect(next.dial).toBe(before.dial + 1);
    expect(speedOf(next).stops[0]).toMatchObject({ stop: 2, card: 3, cut: false, dial: true });
    // The card on the table (3) is not in the deck: the next one is the deck's top.
    expect(speedOf(next).cards).toEqual([4]);
    expect(secretOf(next).deck).toEqual(DECK.filter((value) => value !== 3).slice(1));
  });

  it('does nothing when 2 wires are cut (by any cut), and the card goes', () => {
    const before = beforeStop(1, 3, true);
    const next = stop(before);
    expect(next.dial).toBe(before.dial);
    expect(speedOf(next).stops[0]).toMatchObject({ card: 3, cut: true });
    expect(speedOf(next).stops[0]!.dial).toBeUndefined();
    expect(speedOf(next).cards).not.toContain(3);
  });

  it('advances at the skull as an explosion (the detonator), the Stabilizer or not', () => {
    for (const stabilized of [false, true]) {
      const before = beforeStop(1, 3, false, { dial: SKULL - 1, stabilized });
      const next = stop(before);
      expect(next.ended).toEqual({ won: false, reason: 'detonator' });
      expect(next.stabilized).toBe(false);
    }
    // Stabilizer on: the dial still moves one space.
    const stable = beforeStop(1, 3, false, { stabilized: true, dial: 2 });
    expect(stop(stable).dial).toBe(3);
  });
});

describe('stop 3 at 3:18: nothing to win or lose', () => {
  it.each([true, false])('card 2 cut = %s changes nothing but the card', (cutCard) => {
    const before = beforeStop(2, 2, cutCard, { equipment: [card('post-it'), card('rewinder')] });
    const next = stop(before);
    expect(next.dial).toBe(before.dial);
    expect(next.equipment).toEqual(before.equipment);
    expect(speedOf(next).stops[0]).toEqual({ stop: 3, card: 2, cut: cutCard });
    expect(speedOf(next).mute).toBeNull();
  });
});

describe('stop 4 at 3:55: card 3 not cut discards the smallest numbered Equipment card', () => {
  const board = [
    card('rewinder'),
    card('post-it', { unlocked: false }),
    card('stabilizer'),
    card('triple-detector', { used: true, usedBy: 'p1' }),
    card('false-bottom' as never),
  ];
  const ids = (state: GameState) => state.equipment.map(({ id }) => id);

  it('discards the card with the smallest number, locked or not; a used card does not count', () => {
    const before = beforeStop(3, 3, false, { equipment: structuredClone(board) });
    const next = stop(before);
    // Triple Detector (3) is facedown: Post-It (4, still locked) goes.
    expect(ids(next)).toEqual(['rewinder', 'stabilizer', 'triple-detector', 'false-bottom']);
    expect(speedOf(next).stops[0]).toMatchObject({
      stop: 4,
      card: 3,
      cut: false,
      equipment: 'post-it',
    });
  });

  it('goes on card by card at each failure, then nothing with none faceup and numbered', () => {
    let state = beforeStop(3, 3, false, { equipment: [card('stabilizer'), card('post-it')] });
    state = stop(state);
    expect(ids(state)).toEqual(['stabilizer']);
    const none = beforeStop(3, 3, false, {
      equipment: [card('rewinder', { used: true, usedBy: 'p2' }), card('false-bottom' as never)],
    });
    const next = stop(none);
    expect(ids(next)).toEqual(['rewinder', 'false-bottom']);
    expect(speedOf(next).stops[0]!.equipment).toBeUndefined();
    expect(stop(beforeStop(3, 3, false)).equipment).toEqual([]);
  });

  it('keeps every card when the card is cut', () => {
    const before = beforeStop(3, 3, true, { equipment: structuredClone(board) });
    const next = stop(before);
    expect(next.equipment).toEqual(before.equipment);
    expect(speedOf(next).stops[0]!.equipment).toBeUndefined();
  });
});

describe('stop 5 at 4:35: card 4 cut publishes the yellow counts', () => {
  it('gives each seat`s count of uncut yellow wires at that moment', () => {
    const before = beforeStop(4, 4, true);
    // p3 already cut one of its yellow wires.
    before.stands.p3![0]![6]!.status = 'cut';
    const next = stop(before);
    expect(speedOf(next).stops[0]).toMatchObject({
      stop: 5,
      card: 4,
      cut: true,
      yellows: { p1: 1, p2: 1, p3: 1 },
    });
  });

  it('says nothing when the card is not cut', () => {
    const next = stop(beforeStop(4, 4, false));
    expect(speedOf(next).stops[0]).toEqual({ stop: 5, card: 4, cut: false });
  });

  it('shows the counts in every view, and nothing of where the wires are', () => {
    const next = stop(beforeStop(4, 4, true));
    for (const seat of ['p1', 'p2', 'p3'] as const) {
      const view = gameViewFor(next, seat);
      expect(view.missionData.speed!.stops[0]!.yellows).toEqual({ p1: 1, p2: 1, p3: 2 });
    }
  });
});

describe('stop 6 at 5:13: card 5 not cut makes the active expert mute', () => {
  it('mutes the seat whose turn it is, and keeps it when its player leaves', () => {
    const before = beforeStop(5, 6, false, { turn: 'p2' });
    let next = stop(before);
    expect(speedOf(next).mute).toBe('p2');
    expect(speedOf(next).stops[0]).toMatchObject({ stop: 6, card: 6, cut: false, mute: 'p2' });
    next = apply(next, { type: 'table:leave', seat: 'p2' }, 'system', T0 + 2 * SECOND);
    expect(speedOf(next).mute).toBe('p2');
    next = apply(next, { type: 'table:join', seat: 'p2' }, 'system', T0 + 3 * SECOND);
    expect(speedOf(next).mute).toBe('p2');
  });

  it('mutes nobody when the card is cut', () => {
    const next = stop(beforeStop(5, 6, true));
    expect(speedOf(next).mute).toBeNull();
    expect(speedOf(next).stops[0]!.mute).toBeUndefined();
  });
});

describe('stop 7 at 5:52: card 6 cut draws a Number card for the active expert', () => {
  it('says whether the active expert has an uncut wire of the drawn value, never the value', () => {
    // The deck's top card is 7: p1 holds none, p3 holds one.
    const has = (turn: SeatId, deck: number[]) => {
      const before = beforeStop(6, 6, true, { turn });
      secretOf(before).deck = deck;
      return stop(before);
    };
    const hasNot = has('p1', [7, 2, 3, 4, 5, 8, 9, 10, 11, 12]);
    expect(speedOf(hasNot).stops[0]!.drew).toEqual({ seat: 'p1', has: false });
    expect(secretOf(hasNot).drawn).toBe(7);
    const yes = has('p3', [7, 2, 3, 4, 5, 8, 9, 10, 11, 12]);
    expect(speedOf(yes).stops[0]!.drew).toEqual({ seat: 'p3', has: true });
    // The drawn card leaves the deck, and the next one lies faceup.
    expect(secretOf(yes).deck).toEqual([3, 4, 5, 8, 9, 10, 11, 12]);
    expect(speedOf(yes).cards).toEqual([2]);
  });

  it('does not count a wire already cut', () => {
    const before = beforeStop(6, 6, true, { turn: 'p3' });
    secretOf(before).deck = [7, 2, 3, 4, 5, 8, 9, 10, 11, 12];
    before.stands.p3![0]![5]!.status = 'cut';
    expect(speedOf(stop(before)).stops[0]!.drew).toEqual({ seat: 'p3', has: false });
  });

  it('draws nothing when the card is not cut', () => {
    const next = stop(beforeStop(6, 6, false));
    expect(secretOf(next).drawn).toBeUndefined();
    expect(speedOf(next).stops[0]!.drew).toBeUndefined();
    expect(secretOf(next).deck).toEqual(DECK.filter((value) => value !== 6).slice(1));
  });
});

describe('stop 8 at 6:30: card 7 cut finishes its wires, then three cards lie there', () => {
  it('cuts the card`s other wires safely, validates the value and reveals three cards', () => {
    const before = spot(HANDS, { step: 7, cards: [3] });
    cutN(before, 3, 2);
    const next = stop(before);
    expect(cutCount(next, 3)).toBe(4);
    expect(next.validated).toContain(3);
    expect(speedOf(next).stops[0]!.finished).toHaveLength(2);
    const deck = DECK.filter((value) => value !== 3);
    expect(speedOf(next).cards).toEqual(deck.slice(0, 3));
    expect(secretOf(next).deck).toEqual(deck.slice(3));
    expect(next.dial).toBe(before.dial);
    expect(next.phase).toBe('playing');
  });

  it('leaves its wires when the card is not cut, and still reveals three cards', () => {
    const before = spot(HANDS, { step: 7, cards: [3] });
    cutN(before, 3, 1);
    const next = stop(before);
    expect(cutCount(next, 3)).toBe(1);
    expect(speedOf(next).stops[0]).toMatchObject({ card: 3, cut: false });
    expect(speedOf(next).stops[0]!.finished).toBeUndefined();
    expect(speedOf(next).cards).toHaveLength(3);
  });

  it('wins when the finished card was the last wires left', () => {
    const lone: Hands = { p1: [['3', '3']], p2: [['3x', '3x']] };
    const before = spot(lone, { step: 7, cards: [3], deck: [1, 2, 4] });
    const next = stop(before);
    expect(next.ended).toEqual({ won: true, reason: 'defused' });
  });
});

describe('the three cards (Q94)', () => {
  // p2 holds two 10s, an 11 and a 12, p3 two 11s and two 12s; p1 holds none of the three.
  const hands: Hands = {
    p1: [['1', '2', '3', '4', '1.1', '5.5']],
    p2: [['10', '10', '11', '12', '4', '2.1']],
    p3: [['11', '11', '12', '12', '3.1', '4.1']],
  };
  const three = (patch: Partial<GameState> = {}, data: Partial<SpeedData> = {}) =>
    spot(hands, { step: 8, cards: [10, 11, 12], data }, { turn: 'p2', ...patch });

  it('allows only the three values: Dual Cut, Solo Cut, yellow and Reveal Your Red Wires refused', () => {
    const state = three();
    expect(why(state, 'p2', cut('p3:1:1', 11, 'p2:1:3'))).toBe('ok');
    expect(why(state, 'p2', cut('p1:1:4', 4, 'p2:1:5'))).toBe('speed-values-only');
    expect(why(state, 'p2', solo(4))).toBe('speed-values-only');
    expect(why(state, 'p2', solo('yellow'))).toBe('speed-values-only');
    expect(why(state, 'p2', { type: 'reveal-red' })).toBe('speed-values-only');
    expect(canActInView(gameViewFor(state, 'p2'), 'p2', cut('p1:1:4', 4, 'p2:1:5'))).toBe(false);
    expect(canActInView(gameViewFor(state, 'p2'), 'p2', cut('p3:1:1', 11, 'p2:1:3'))).toBe(true);
  });

  it('counts both values of an X or Y Ray', () => {
    const state = three({ equipment: [card('x-or-y-ray')] });
    const right = cut('p3:1:1', 11, 'p2:1:3', { ray: { value: 10, own: 'p2:1:1' } });
    expect(why(state, 'p2', right)).toBe('ok');
    const wrong = cut('p3:1:1', 11, 'p2:1:3', { ray: { value: 4, own: 'p2:1:5' } });
    expect(why(state, 'p2', wrong)).toBe('speed-values-only');
  });

  it('skips an expert with none of them, says so, and plays on', () => {
    const state = three({ turn: 'p3' });
    // p1 holds none of the values: after p3 the turn goes to p2.
    const next = apply(state, cut('p2:1:3', 11, 'p3:1:1'), 'p3', T0 + 2 * SECOND);
    expect(next.turn).toBe('p2');
    expect(speedOf(next).skipped).toEqual({ turn: 'p2', seats: ['p1'] });
    // Nobody skipped after p2: the note is gone.
    const after = apply(next, cut('p3:1:3', 12, 'p2:1:4'), 'p2', T0 + 3 * SECOND);
    expect(after.turn).toBe('p3');
    expect(speedOf(after).skipped).toBeUndefined();
  });

  it('skips the active expert at the stop itself when they have none', () => {
    const before = spot(hands, { step: 7, cards: [3], deck: [10, 11, 12] }, { turn: 'p1' });
    const next = stop(before);
    expect(speedOf(next).cards).toEqual([10, 11, 12]);
    expect(next.turn).toBe('p2');
  });

  it('plays the legal moves of the seat from its own view', () => {
    const state = three();
    const view = gameViewFor(state, 'p2');
    expect(legalMoves(view, 'p2').some((move) => move.type === 'dual-cut')).toBe(true);
    for (const move of legalMoves(view, 'p2')) {
      if (move.type === 'dual-cut') expect([10, 11, 12]).toContain(move.value);
    }
    expect(JSON.stringify(view)).not.toContain('missionSecret');
  });

  it('wins at once as the 12th wire of the three cards is cut, with other wires left', () => {
    const near: Hands = {
      p1: [['10', '11', '4', '1.1', '5.5']],
      p2: [['10x', '10x', '10x', '11x', '11x', '11x', '12x', '12x', '12x', '2.1', '4']],
      p3: [['12', '3.1', '4.1', '4']],
    };
    // 3 of each cut; p1 holds the last 10 and 11, p3 the last 12.
    let state = spot(near, { step: 8, cards: [10, 11, 12] }, { turn: 'p1' });
    state = apply(state, solo(10), 'p1', T0 + SECOND);
    // p2 has no wire of the values left: skipped; p3 plays.
    expect(state.turn).toBe('p3');
    state = apply(state, solo(12), 'p3', T0 + 2 * SECOND);
    expect(state.phase).toBe('playing');
    expect(state.turn).toBe('p1');
    state = apply(state, solo(11), 'p1', T0 + 3 * SECOND);
    expect(state.ended).toEqual({ won: true, reason: 'defused' });
    // Yellow, red and other blue wires were left uncut.
    expect(yellows(state)).toHaveLength(4);
  });

  it('wins at the stop itself when the three cards are already cut', () => {
    const cutAll: Hands = {
      p1: [['10x', '11x', '12x', '3', '1.1', '5.5']],
      p2: [['10x', '11x', '12x', '4', '2.1']],
      p3: [['10x', '11x', '12x', '12x', '10x', '11x', '3.1', '4.1']],
    };
    const before = spot(cutAll, { step: 7, cards: [3], deck: [10, 11, 12] });
    // The 7th card (3) has one wire uncut only: not cut, nothing finished.
    const next = stop(before);
    expect(next.ended).toEqual({ won: true, reason: 'defused' });
    expect(speedOf(next).cards).toEqual([10, 11, 12]);
  });

  it('wins when the finished 7th card was the last wire left, with no three cards needed', () => {
    const lone: Hands = { p1: [['3', '3']], p2: [['3x', '3x']] };
    const next = stop(spot(lone, { step: 7, cards: [3], deck: [1, 2, 4] }));
    expect(next.ended).toEqual({ won: true, reason: 'defused' });
  });
});

describe('the yellow shot at 9:16 (Q95, Q100)', () => {
  const shot = (patch: Partial<GameState> = {}, hands = HANDS, deck = [10, 11, 12]) => {
    const before = spot(hands, { step: 8, cards: [10, 11, 12], deck }, { turn: 'p1', ...patch });
    return stop(before, SECOND);
  };

  it('asks the active expert for it, before "Go" too, and lists the other moves as refused', () => {
    const state = shot();
    expect(speedOf(state).shot).toBe(true);
    expect(speedOf(state).stops.at(-1)).toMatchObject({ stop: 9, shot: 'due' });
    expect(bombBusters.actors(state)).toEqual([
      { seat: 'p1', kind: 'prompt', prompt: 'cut-yellows' },
    ]);
    // The table is closed, yet the shot may be made at once; nothing else may.
    expect(why(state, 'p1', { type: 'cut-yellows', wires: yellows(state) })).toBe('ok');
    expect(why(state, 'p1', solo(1))).not.toBe('ok');
    expect(why(state, 'p2', { type: 'cut-yellows', wires: yellows(state) })).toBe('answer-first');
  });

  it('is right on exactly all the yellow wires: cut, cards discarded, the turn passes', () => {
    const state = shot();
    const wires = yellows(state);
    expect(wires).toHaveLength(4);
    const next = apply(state, { type: 'cut-yellows', wires }, 'p1', T0 + 2 * SECOND);
    expect(yellows(next)).toEqual([]);
    expect(speedOf(next).cards).toEqual([]);
    expect(speedOf(next).shot).toBeUndefined();
    expect(next.phase).toBe('playing');
    expect(next.turn).toBe('p2');
    expect(next.lastAction).toMatchObject({ type: 'cut-yellows', seat: 'p1', result: 'cut' });
    // The lock on values has ended: any value may be cut again after "Go".
    const open = go(next, T0 + SECOND + closedFor(8));
    expect(speedOf(open).open).toBe(true);
    expect(why(open, 'p2', cut('p3:1:1', 1, 'p2:1:1'))).toBe('ok');
    // The clock keeps running: time is up at 11:42.
    expect(bombBusters.schedule!(open)).toEqual([
      { at: T0 + leftFor(8, true), move: { type: 'time-up' } },
    ]);
  });

  it('is right in any order, on a teammate`s wires and one`s own', () => {
    const state = shot();
    const wires = yellows(state).reverse();
    expect(apply(state, { type: 'cut-yellows', wires }, 'p1', T0 + 2 * SECOND).ended).toBeNull();
  });

  it.each([
    ['too few', (all: WireId[]) => all.slice(0, 3)],
    [
      'one blue wire instead of a yellow one',
      (all: WireId[]) => [...all.slice(0, 3), 'p1:1:1' as WireId],
    ],
    ['the red wire in', (all: WireId[]) => [...all.slice(0, 3), 'p1:1:8' as WireId]],
    ['one wire only', (all: WireId[]) => all.slice(0, 1)],
  ])('is wrong with %s: the bomb explodes (yellow-shot), nothing is cut', (_name, pick) => {
    const state = shot();
    const wires = pick(yellows(state));
    const next = apply(state, { type: 'cut-yellows', wires }, 'p1', T0 + 2 * SECOND);
    expect(next.ended).toEqual({ won: false, reason: 'yellow-shot' });
    expect(next.lastAction).toMatchObject({ type: 'cut-yellows', result: 'yellow-shot' });
    expect(yellows(next)).toHaveLength(4);
    expect(next.stands.p1![0]![0]!.status).toBe('uncut');
  });

  it('refuses a set of the wrong kind before the shot: more than the yellow wires, none, twice, cut', () => {
    const state = shot();
    const all = yellows(state);
    const check = (wires: WireId[]) => why(state, 'p1', { type: 'cut-yellows', wires });
    expect(check([])).toBe('yellow-wires');
    expect(check([...all, 'p1:1:1' as WireId])).toBe('yellow-wires');
    expect(check([all[0]!, all[0]!])).toBe('same-wire');
    expect(check(['p9:1:1' as WireId])).toBe('no-such-wire');
    const cutOne = structuredClone(state);
    cutOne.stands.p1![0]![0]!.status = 'cut';
    expect(why(cutOne, 'p1', { type: 'cut-yellows', wires: ['p1:1:1' as WireId] })).toBe(
      'already-cut',
    );
    // No shot is due before the last stop.
    const early = spot(HANDS, { step: 3 });
    expect(why(early, 'p1', { type: 'cut-yellows', wires: all })).toBe('no-yellow-shot');
  });

  it('passes by itself when no yellow wire is left: the cards go, play carries on', () => {
    const noYellow: Hands = {
      p1: [['1', '2', '3', '3', '1.1x', '5.5']],
      p2: [['1', '2', '3', '2.1x']],
      p3: [['1', '2', '3', '3.1x', '4.1x']],
    };
    const state = shot({}, noYellow);
    expect(speedOf(state).shot).toBeUndefined();
    expect(speedOf(state).cards).toEqual([]);
    expect(speedOf(state).stops.at(-1)).toMatchObject({ stop: 9, shot: 'passed' });
    expect(bombBusters.actors(state)).toEqual([{ seat: 'p1', kind: 'turn' }]);
  });

  it('counts a sample of the shot in `legalMoves`, own yellow wires first, never the answer', () => {
    const state = shot();
    const moves = legalMoves(gameViewFor(state, 'p1'), 'p1').filter(
      (move) => move.type === 'cut-yellows',
    );
    expect(moves.length).toBeGreaterThan(0);
    for (const move of moves) expect(move.wires).toContain('p1:1:7');
  });

  it('gives the same refusals and `legalMoves` whatever the hidden faces are', () => {
    const a = shot();
    // The same table with the teammates' yellow wires swapped with blue ones.
    const b = structuredClone(a);
    const swap = (id: string, face: string) => {
      const [seat, stand, p] = id.split(':') as [SeatId, string, string];
      b.stands[seat]![Number(stand) - 1]![Number(p) - 1]!.face = face;
    };
    swap('p2:1:7', '6');
    swap('p2:1:6', '2.1');
    for (const state of [a, b]) {
      const view = gameViewFor(state, 'p1');
      const wrong = { type: 'cut-yellows', wires: ['p2:1:1', 'p2:1:2'] } as never;
      expect(checkMove(view, 'p1', wrong)).toEqual(checkMove(gameViewFor(a, 'p1'), 'p1', wrong));
    }
    expect(legalMoves(gameViewFor(a, 'p1'), 'p1')).toEqual(legalMoves(gameViewFor(b, 'p1'), 'p1'));
    expect(bombBusters.actors(a)).toEqual(bombBusters.actors(b));
    // The moves of the table do not read the faces either: the same answer on the views.
    expect(
      canActInView(gameViewFor(a, 'p1'), 'p1', { type: 'cut-yellows', wires: yellows(a) }),
    ).toBe(true);
  });
});

describe('time up and the held seat`s pause', () => {
  it('ends the mission at the deadline, with nothing pending', () => {
    const state = spot(HANDS, { step: 3, left: 30 * SECOND }, {});
    expect(validate(state, { type: 'time-up' }, 'system', T0 + 30 * SECOND - 1).ok).toBe(false);
    const late = runDue(bombBusters, state, T0 + 30 * SECOND);
    const over = late.state as GameState;
    expect(over.ended).toEqual({ won: false, reason: 'time' });
    expect(over.pending).toBeNull();
  });

  it('runs out while a stop`s "Go" is waited for, and during the yellow shot', () => {
    const closed = spot(HANDS, { step: 5, open: false, left: 3 * SECOND });
    expect((runDue(bombBusters, closed, T0 + 10 * SECOND).state as GameState).ended?.reason).toBe(
      'time',
    );
    const asked = stop(
      spot(HANDS, { step: 8, cards: [10, 11, 12], left: END - SPEED_STAGES[8]!.at + SECOND }),
    );
    expect(speedOf(asked).shot).toBe(true);
    const over = runDue(bombBusters, asked, T0 + END).state as GameState;
    expect(over.ended).toEqual({ won: false, reason: 'time' });
  });

  it('schedules the next step and the end together', () => {
    const state = spot(HANDS, { step: 3 });
    const kinds = bombBusters.schedule!(state).map(({ move, at }) => [move.type, at]);
    expect(kinds).toContainEqual(['speed-stop', T0 + SECOND]);
    expect(kinds).toContainEqual(['time-up', T0 + leftFor(3, true)]);
  });

  it('pauses with a held seat: no stop is due, the time left is kept, and a join resumes it', () => {
    const state = spot(HANDS, { step: 0, left: END });
    const left = apply(state, { type: 'table:leave', seat: 'p2' }, 'system', T0 + 10 * SECOND);
    expect(left.held).toEqual(['p2']);
    expect(left.missionSecret.timer!.deadline).toBeNull();
    expect(steps(left)).toEqual([]);
    const view = gameViewFor(left, 'p1', T0 + 500 * SECOND);
    expect(view.missionData.speed!.leftMs).toBe(SPEED_STAGES[0]!.at - 10 * SECOND);
    expect(view.missionData.timer!.running).toBe(false);
    const back = apply(left, { type: 'table:join', seat: 'p2' }, 'system', T0 + 70 * SECOND);
    // 60 seconds were lost to the pause: the first stop moves from T0 + 117 s to T0 + 177 s.
    expect(steps(back)).toEqual([{ at: T0 + 177 * SECOND, move: { type: 'speed-stop' } }]);
    expect(validate(back, { type: 'speed-stop' }, 'system', T0 + 120 * SECOND).ok).toBe(false);
  });

  it('keeps the table`s state across a pause between a stop and "Go"', () => {
    const closed = stop(spot(HANDS, { step: 0 }));
    const held = apply(closed, { type: 'table:leave', seat: 'p3' }, 'system', T0 + 5 * SECOND);
    expect(steps(held)).toEqual([]);
    const back = apply(held, { type: 'table:join', seat: 'p3' }, 'system', T0 + 105 * SECOND);
    // 13 s of the 17 s closed were left when the seat left; "Go" comes 13 s after the join.
    expect(steps(back)).toEqual([{ at: T0 + 118 * SECOND, move: { type: 'speed-go' } }]);
  });
});

describe('a teammate`s pending answer at a stop and a report (Q99)', () => {
  const pendingDetector = () => {
    const state = spot(HANDS, { step: 3, cards: [3], left: leftFor(3, true) });
    // Both wires of p2 are 4s: the answer (which one) is asked of p2.
    return apply(
      state,
      cut('p2:1:4', 4, 'p1:1:5', { detector: 'double', second: 'p2:1:5' }),
      'p1',
      T0,
    );
  };

  it('cancels a Double Detector question: nothing cut, the detector ready, the same expert plays again', () => {
    const asked = pendingDetector();
    expect(asked.pending).not.toBeNull();
    expect(asked.characters.p1!.used).toBe(true);
    const next = stop(asked);
    expect(next.pending).toBeNull();
    expect(next.characters.p1!.used).toBe(false);
    expect(speedOf(next).stops.at(-1)).toMatchObject({ stop: 4, canceled: 'p1' });
    expect(next.turn).toBe('p1');
    expect(next.dial).toBe(asked.dial);
    expect(cutCount(next, 4)).toBe(0);
    const open = go(next, T0 + SECOND + closedFor(3));
    expect(why(open, 'p1', cut('p2:1:4', 4, 'p1:1:5'))).toBe('ok');
    expect(bombBusters.actors(open)).toEqual([{ seat: 'p1', kind: 'turn' }]);
  });

  it('cancels the Walkie-Talkies: no swap, the card ready again', () => {
    const state = spot(HANDS, { step: 2, cards: [3] }, { equipment: [card('walkie-talkies')] });
    const asked = apply(state, use('walkie-talkies', { give: 'p1:1:2', with: 'p2' }), 'p1', T0);
    expect(asked.pending).toMatchObject({ kind: 'swap', seat: 'p2' });
    const next = stop(asked);
    expect(next.pending).toBeNull();
    expect(next.equipment[0]).toMatchObject({ id: 'walkie-talkies', used: false });
    expect(next.stands.p1![0]![1]!.face).toBe('2');
    expect(next.stands.p2![0]![1]!.face).toBe('2');
    expect(speedOf(next).stops.at(-1)!.canceled).toBe('p1');
  });

  it('keeps nothing of the canceled move in the log', () => {
    const next = stop(pendingDetector());
    expect(next.equipmentLog).toEqual([]);
    expect(next.markers).toEqual(pendingDetector().markers);
  });

  it('a report advances the dial and keeps the pending answer', () => {
    const asked = pendingDetector();
    speedOf(asked).mute = 'p3';
    const next = apply(asked, { type: 'report-speech' }, 'p1', T0 + SECOND);
    expect(next.dial).toBe(asked.dial + 1);
    expect(next.pending).toEqual(asked.pending);
  });

  it('a report that reaches the skull explodes the bomb with the answer pending', () => {
    const asked = pendingDetector();
    asked.dial = SKULL - 1;
    speedOf(asked).mute = 'p3';
    const next = apply(asked, { type: 'report-speech' }, 'p2', T0 + SECOND);
    expect(next.ended).toEqual({ won: false, reason: 'detonator' });
    expect(next.pending).toBeNull();
    expect(next.lastAction).toMatchObject({ type: 'report-speech', result: 'skull' });
  });
});

describe('Coffee Mug while the three cards lie there (Q101)', () => {
  const hands: Hands = {
    p1: [['1', '2', '3', '4', '1.1', '5.5']],
    p2: [['10', '10', '11', '4', '2.1']],
    p3: [['11', '11', '12', '12', '3.1', '4.1']],
  };
  it('refuses naming an expert with none of the three values (the server), the view allows it', () => {
    const state = spot(
      hands,
      { step: 8, cards: [10, 11, 12] },
      { turn: 'p2', equipment: [card('coffee-mug')] },
    );
    expect(why(state, 'p2', use('coffee-mug', { next: 'p1' }))).toBe('cannot-play');
    expect(why(state, 'p2', use('coffee-mug', { next: 'p3' }))).toBe('ok');
    // The view cannot tell: p1's wires are hidden.
    expect(canActInView(gameViewFor(state, 'p2'), 'p2', use('coffee-mug', { next: 'p1' }))).toBe(
      true,
    );
  });
});

describe('mute expert and reports (Q96)', () => {
  const muted = (patch: Partial<GameState> = {}) =>
    spot(HANDS, { step: 6, data: { mute: 'p2' } }, { turn: 'p1', ...patch });
  const ping = (extra: object): BombBustersMove => ({ type: 'ping', ...extra }) as never;

  it('lets the mute seat ping a teammate`s uncut wire or a thumb, at any time', () => {
    const state = muted();
    // Not its turn, and still p1's turn: pings are not actions.
    const wire = apply(state, ping({ wire: 'p1:1:2' }), 'p2', T0 + SECOND);
    expect(speedOf(wire).ping).toEqual({ n: 1, wire: 'p1:1:2' });
    expect(wire.turn).toBe('p1');
    const thumb = apply(wire, ping({ sign: 'up' }), 'p2', T0 + 2 * SECOND);
    expect(speedOf(thumb).ping).toEqual({ n: 2, sign: 'up' });
    // The same signal again shows again.
    const again = apply(thumb, ping({ sign: 'up' }), 'p2', T0 + 3 * SECOND);
    expect(speedOf(again).ping).toEqual({ n: 3, sign: 'up' });
    expect(thumb.dial).toBe(state.dial);
  });

  it('pings between "Stop" and "Go", while an answer or the yellow shot is awaited', () => {
    const closed = stop(spot(HANDS, { step: 5, data: { mute: 'p2' } }));
    expect(why(closed, 'p2', ping({ sign: 'down' }))).toBe('ok');
    const asked = stop(spot(HANDS, { step: 8, cards: [10, 11, 12], data: { mute: 'p2' } }));
    expect(speedOf(asked).shot).toBe(true);
    expect(why(asked, 'p2', ping({ wire: 'p3:1:1' }))).toBe('ok');
    expect(bombBusters.actors(asked).map(({ seat }) => seat)).toEqual([asked.turn]);
  });

  it('is never in `actors`, and is refused for the others and for bad signals', () => {
    const state = muted();
    expect(bombBusters.actors(state)).toEqual([{ seat: 'p1', kind: 'turn' }]);
    expect(why(state, 'p1', ping({ sign: 'up' }))).toBe('not-mute');
    expect(why(state, 'p3', ping({ wire: 'p1:1:1' }))).toBe('not-mute');
    expect(why(state, 'p2', ping({}))).toBe('bad-ping');
    expect(why(state, 'p2', ping({ wire: 'p1:1:1', sign: 'up' }))).toBe('bad-ping');
    expect(why(state, 'p2', ping({ wire: 'p2:1:1' }))).toBe('not-a-teammate');
    expect(why(state, 'p2', ping({ wire: 'p9:1:1' }))).toBe('no-such-wire');
    const cutWire = structuredClone(state);
    cutWire.stands.p1![0]![0]!.status = 'cut';
    expect(why(cutWire, 'p2', ping({ wire: 'p1:1:1' }))).toBe('already-cut');
    // Nobody is mute before the stop.
    expect(why(spot(HANDS, { step: 2 }), 'p2', ping({ sign: 'up' }))).toBe('not-mute');
    expect(bombBusters.moveSchema.safeParse(ping({ sign: 'sideways' })).success).toBe(false);
  });

  it('lists the mute seat`s signals and the others` report in `legalMoves`', () => {
    const state = muted();
    const own = legalMoves(gameViewFor(state, 'p2'), 'p2').filter((m) => m.type === 'ping');
    expect(own.length).toBeGreaterThan(2);
    expect(legalMoves(gameViewFor(state, 'p1'), 'p1')).toContainEqual({ type: 'report-speech' });
    expect(legalMoves(gameViewFor(state, 'p2'), 'p2')).not.toContainEqual({
      type: 'report-speech',
    });
  });

  it('reports: the dial advances 1, then reports are closed for 10 seconds', () => {
    const state = muted({ stabilized: true });
    expect(why(state, 'p1', { type: 'report-speech' })).toBe('ok');
    expect(why(state, 'p2', { type: 'report-speech' })).toBe('you-are-mute');
    const next = apply(state, { type: 'report-speech' }, 'p3', T0 + 4 * SECOND);
    expect(next.dial).toBe(state.dial + 1);
    expect(next.stabilized).toBe(true);
    expect(speedOf(next).reports).toEqual({ count: 1, closed: true });
    expect(next.lastAction).toMatchObject({
      type: 'report-speech',
      seat: 'p3',
      mute: 'p2',
      count: 1,
    });
    expect(why(next, 'p1', { type: 'report-speech' })).toBe('report-too-soon');
    // The pause: 10 s of real time, by a scheduled system move.
    const ready = bombBusters.schedule!(next).find(({ move }) => move.type === 'speech-ready');
    expect(ready).toEqual({ at: T0 + 14 * SECOND, move: { type: 'speech-ready' } });
    expect(validate(next, { type: 'speech-ready' }, 'system', T0 + 14 * SECOND - 1).ok).toBe(false);
    expect(validate(next, { type: 'speech-ready' }, 'p1', T0 + 14 * SECOND).ok).toBe(false);
    const open = apply(next, { type: 'speech-ready' }, 'system', T0 + 14 * SECOND);
    expect(speedOf(open).reports).toEqual({ count: 1, closed: false });
    expect(why(open, 'p1', { type: 'report-speech' })).toBe('ok');
    const second = apply(open, { type: 'report-speech' }, 'p1', T0 + 15 * SECOND);
    expect(speedOf(second).reports!.count).toBe(2);
    expect(second.dial).toBe(state.dial + 2);
  });

  it('refuses a report when nobody is mute', () => {
    expect(why(spot(HANDS, { step: 2 }), 'p1', { type: 'report-speech' })).toBe('nobody-mute');
  });

  it('explodes at the skull (the detonator)', () => {
    const state = muted({ dial: SKULL - 1 });
    const next = apply(state, { type: 'report-speech' }, 'p1', T0 + SECOND);
    expect(next.ended).toEqual({ won: false, reason: 'detonator' });
  });

  it('keeps the 10 seconds running while a seat is held, and counts them from the report', () => {
    const state = muted();
    const next = apply(state, { type: 'report-speech' }, 'p1', T0 + SECOND);
    const held = apply(next, { type: 'table:leave', seat: 'p3' }, 'system', T0 + 2 * SECOND);
    expect(bombBusters.schedule!(held)).toEqual([
      { at: T0 + 11 * SECOND, move: { type: 'speech-ready' } },
    ]);
    const ran = runDue(bombBusters, held, T0 + 12 * SECOND);
    expect(speedOf(ran.state as GameState).reports!.closed).toBe(false);
  });

  it('rebase: a prepared position with reports closed starts the pause again', () => {
    const state = spot(HANDS, {
      step: 6,
      data: { mute: 'p2', reports: { count: 1, closed: true } },
    });
    expect(bombBusters.schedule!(state).map(({ move }) => move.type)).toContain('speech-ready');
  });
});

describe('what a view says (Q97, task 40)', () => {
  const allowed = [
    'cards',
    'leftMs',
    'mute',
    'open',
    'ping',
    'reports',
    'shot',
    'skipped',
    'step',
    'stops',
  ];

  it.each(['p1', 'p2', 'p3', 'spectator'])('%s gets the open data only', (viewer) => {
    let state = stop(spot(HANDS, { step: 6, data: { mute: 'p2' } }));
    state = apply(state, { type: 'report-speech' }, 'p1', T0 + 2 * SECOND);
    secretOf(state).drawn = 7;
    const view = bombBusters.view(state, viewer as SeatId, T0 + 3 * SECOND) as never as {
      missionData: { speed: SpeedData };
    };
    expect(Object.keys(view.missionData.speed).every((key) => allowed.includes(key))).toBe(true);
    const json = JSON.stringify(view);
    for (const key of ['missionSecret', 'deck', 'drawn', 'reportsAt', 'deadline']) {
      expect(json, key).not.toContain(`"${key}"`);
    }
    expect(view.missionData.speed.reports).toEqual({ count: 1, closed: true });
  });

  it('sends the time left before the next step, never the deadline, and counts it down', () => {
    const state = spot(HANDS, { step: 0, left: END });
    const at = (now: number) =>
      (gameViewFor(state, 'p1', now).missionData.speed as SpeedData).leftMs;
    expect(at(T0)).toBe(SPEED_STAGES[0]!.at);
    expect(at(T0 + 100 * SECOND)).toBe(SPEED_STAGES[0]!.at - 100 * SECOND);
    expect(at(T0 + 500 * SECOND)).toBe(0);
    const closed = stop(state, SPEED_STAGES[0]!.at);
    const left = (
      gameViewFor(closed, 'p1', T0 + SPEED_STAGES[0]!.at).missionData.speed as SpeedData
    ).leftMs;
    expect(left).toBe(closedFor(0));
  });

  it('never says what the drawn card was, nor the deck: only has / has not', () => {
    const before = beforeStop(6, 6, true, { turn: 'p1' });
    secretOf(before).deck = [7, 1, 2, 3, 4, 5, 8, 9, 10, 11, 12];
    const next = stop(before);
    const view = JSON.stringify(gameViewFor(next, 'p1'));
    expect(view).toContain('"drew":{"seat":"p1","has":false}');
    expect(view).not.toContain('"drawn"');
    expect(JSON.stringify(secretOf(next).deck)).not.toBe('');
  });

  it('shows no yellow wire`s place: the shot`s check reads places only', () => {
    const a = stop(spot(HANDS, { step: 8, cards: [10, 11, 12] }));
    const view = gameViewFor(a, 'p2');
    const faces = view.stands.p3![0]!.filter((wire) => wire.face !== null);
    expect(faces).toEqual([]);
    expect(speedOf(a).shot).toBe(true);
  });
});

describe('a restart with stops passed', () => {
  const reload = (state: GameState): GameState => JSON.parse(JSON.stringify(state)) as GameState;

  it('loads a saved game late and plays every due stop in order, each at its own time', () => {
    const saved = reload(spot(HANDS, { step: 0, left: END }));
    const late = runDue(bombBusters, saved, T0 + 8 * 60 * SECOND);
    const types = late.moves.map(({ move }) => move.type);
    // 8 minutes in: stops at 1:57, 2:34, 3:18, 3:55, 4:35, 5:13, 5:52, 6:30 and their "Go"s.
    expect(types).toEqual(SPEED_STAGES.slice(0, 8).flatMap(() => ['speed-stop', 'speed-go']));
    expect(late.moves.map(({ at }) => at)).toEqual(
      SPEED_STAGES.slice(0, 8).flatMap((stage, i) => [T0 + stage.at, T0 + speedGoAt(i)]),
    );
    const state = late.state as GameState;
    expect(speedOf(state).step).toBe(8);
    expect(speedOf(state).cards).toHaveLength(3);
  });

  it('gives the same game stop by stop with a reload at every step as without', () => {
    let straight = spot(HANDS, { step: 0, left: END });
    let loaded = reload(straight);
    for (let i = 0; i < 20; i++) {
      const due = bombBusters.schedule!(straight).sort((a, b) => a.at - b.at)[0];
      expect(bombBusters.schedule!(loaded)).toEqual(bombBusters.schedule!(straight));
      if (!due || straight.phase !== 'playing') break;
      straight = apply(straight, due.move, 'system', due.at);
      loaded = apply(loaded, due.move, 'system', due.at);
      loaded = reload(loaded);
      expect(loaded).toEqual(straight);
      for (const seat of ['p1', 'p2', 'p3', 'spectator'] as const) {
        expect(bombBusters.view(loaded, seat as SeatId, due.at)).toEqual(
          bombBusters.view(straight, seat as SeatId, due.at),
        );
      }
    }
    expect(straight.ended?.reason).toBe('time');
  });

  it('opens the yellow shot after a reload and keeps asking the same seat', () => {
    const asked = reload(stop(spot(HANDS, { step: 8, cards: [10, 11, 12] })));
    expect(bombBusters.actors(asked)).toEqual([
      { seat: 'p1', kind: 'prompt', prompt: 'cut-yellows' },
    ]);
    expect(speedOf(asked).shot).toBe(true);
  });
});

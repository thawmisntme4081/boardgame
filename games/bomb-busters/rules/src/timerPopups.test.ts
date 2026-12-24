// Mission 19, "In the Belly of the Beast" (Bomb Busters 07): the mission timer's two popups. The
// clock waits for every OK, jumps from 10 minutes left to 5, and nothing else may happen meanwhile.
import { runDue } from '@platform/engine';
import { describe, expect, it } from 'vitest';
import { bombBusters, e2ePatch } from './definition';
import { legalMoves } from './legal';
import { canActInView } from './moves';
import { deal, seatsFor, why } from './test-utils';
import type { BombBustersState, GameState, SeatId } from './types';
import { gameViewFor } from './views';

const MINUTE = 60_000;
const T0 = 1_760_000_000_000;
const ACK = { type: 'ack-popup' } as const;

const apply = (state: BombBustersState, move: unknown, by: SeatId | 'system', at: number) =>
  bombBusters.apply(state, move as never, { by, at }) as GameState;
const validate = (state: BombBustersState, move: unknown, by: SeatId | 'system', at: number) =>
  bombBusters.validate(state, move as never, { by, at });
const timer = (state: GameState) => state.missionData.timer!;
const deadlineOf = (state: GameState) => state.missionSecret.timer!.deadline;

/** Mission 19 dealt and its setup tokens placed at `T0`: the opening popup is open. */
function begin(players = 3): GameState {
  let state = deal('m19', players, 3);
  while (state.phase === 'info') {
    const seat = state.turn!;
    state = apply(state, legalMoves(gameViewFor(state, seat), seat)[0], seat, T0);
  }
  return state;
}
/** Every seat still asked presses OK at `at`. */
const ackAll = (state: GameState, at: number): GameState =>
  bombBusters.actors(state).reduce((next, { seat }) => apply(next, ACK, seat as SeatId, at), state);
/** The clock running since `T0`. */
const running = (players = 3) => ackAll(begin(players), T0);
/** The surprise popup open, 5 minutes after the start. */
const surprised = (players = 3) => runDue(bombBusters, running(players), T0 + 5 * MINUTE);

describe('the opening popup', () => {
  it.each([2, 3, 4, 5])('stops the clock at 15 minutes until all %i players press', (players) => {
    expect(timer(deal('m19', players, 3)).popup).toBeNull();
    let state = begin(players);
    expect(timer(state)).toEqual({
      lengthMs: 15 * MINUTE,
      leftMs: 15 * MINUTE,
      running: false,
      popup: { id: 'opening', acked: [] },
    });
    for (const seat of seatsFor(players)) {
      expect(deadlineOf(state)).toBeNull();
      expect(bombBusters.schedule!(state)).toEqual([]);
      state = apply(state, ACK, seat, T0 + MINUTE);
    }
    expect(timer(state)).toMatchObject({ popup: null, running: true });
    expect(deadlineOf(state)).toBe(T0 + 16 * MINUTE);
    // The usual turns: the Captain first.
    expect(state.turn).toBe(state.captain);
  });

  it('lets every seat press OK once, and do nothing else', () => {
    const state = apply(begin(), ACK, 'p2', T0);
    expect(bombBusters.actors(state)).toEqual(
      ['p1', 'p3'].map((seat) => ({ seat, kind: 'prompt', prompt: 'ack-popup' })),
    );
    expect(why(state, 'p2', ACK)).toBe('already-acked');
    expect(why(state, state.turn!, { type: 'reveal-red' })).toBe('popup-open');
    expect(why(state, 'p1', { type: 'use-equipment', card: 'rewinder', params: {} } as never)).toBe(
      'popup-open',
    );
    for (const seat of seatsFor(3)) {
      const view = gameViewFor(state, seat, T0);
      expect(legalMoves(view, seat)).toEqual(seat === 'p2' ? [] : [ACK]);
      expect(canActInView(view, seat, ACK)).toBe(seat !== 'p2');
    }
    expect(bombBusters.moveSchema.safeParse(ACK).success).toBe(true);
    expect(why(running(), 'p1', ACK)).toBe('no-popup');
    expect(why(deal('m10', 3, 3), 'p1', ACK)).toBe('no-popup');
    expect(why(deal('m9', 3, 3), 'p1', ACK)).toBe('not-in-mission');
  });

  it('waits for a held seat, whose earlier OK stays valid (Q70)', () => {
    let state = apply(begin(), ACK, 'p1', T0);
    state = apply(state, { type: 'table:leave', seat: 'p1' }, 'system', T0);
    state = apply(state, { type: 'table:leave', seat: 'p2' }, 'system', T0);
    state = apply(state, ACK, 'p3', T0);
    expect(bombBusters.actors(state).map(({ seat }) => seat)).toEqual(['p2']);
    state = apply(state, { type: 'table:join', seat: 'p2' }, 'system', T0 + MINUTE);
    state = apply(state, ACK, 'p2', T0 + MINUTE);
    // Every OK is in, but p1's seat is still empty: the clock starts when it is taken.
    expect(timer(state)).toMatchObject({ popup: null, running: false });
    state = apply(state, { type: 'table:join', seat: 'p1' }, 'system', T0 + 2 * MINUTE);
    expect(deadlineOf(state)).toBe(T0 + 17 * MINUTE);
  });
});

describe('the surprise popup', () => {
  it('comes at 10 minutes left, sets the clock to 5, then time runs out', () => {
    const state = running();
    expect(bombBusters.schedule!(state)).toEqual([
      { at: T0 + 5 * MINUTE, move: { type: 'timer-popup' } },
    ]);
    const popup = { type: 'timer-popup' };
    expect(validate(state, popup, 'system', T0 + 5 * MINUTE - 1).ok).toBe(false);
    expect(validate(state, popup, 'p1', T0 + 5 * MINUTE).ok).toBe(false);
    expect(bombBusters.moveSchema.safeParse(popup).success).toBe(false);
    const open = apply(state, popup, 'system', T0 + 5 * MINUTE);
    expect(timer(open)).toMatchObject({
      leftMs: 5 * MINUTE,
      running: false,
      popup: { id: 'surprise', acked: [] },
    });
    expect(bombBusters.schedule!(open)).toEqual([]);
    const again = ackAll(open, T0 + 7 * MINUTE);
    expect(bombBusters.schedule!(again)).toEqual([
      { at: T0 + 12 * MINUTE, move: { type: 'time-up' } },
    ]);
    const over = runDue(bombBusters, again, T0 + 12 * MINUTE).state as GameState;
    expect(over.ended).toEqual({ won: false, reason: 'time' });
  });

  it('opens on a load long after the deadline: the mission is not lost', () => {
    const late = runDue(bombBusters, running(), T0 + 600 * MINUTE);
    expect(late.moves).toEqual([
      { move: { type: 'timer-popup' }, by: 'system', at: T0 + 5 * MINUTE },
    ]);
    expect((late.state as GameState).phase).toBe('playing');
    expect(validate(running(), { type: 'time-up' }, 'system', T0 + 600 * MINUTE).ok).toBe(false);
  });

  it('opens on a table move that lands after its moment', () => {
    const leave = { type: 'table:leave', seat: 'p2' };
    const state = apply(running(), leave, 'system', T0 + 20 * MINUTE);
    expect(state.phase).toBe('playing');
    expect(timer(state)).toMatchObject({ leftMs: 5 * MINUTE, popup: { id: 'surprise' } });
  });

  it('is delayed by a held seat as the rest of the clock', () => {
    let state = running();
    state = apply(state, { type: 'table:leave', seat: 'p2' }, 'system', T0 + MINUTE);
    expect(bombBusters.schedule!(state)).toEqual([]);
    state = apply(state, { type: 'table:join', seat: 'p2' }, 'system', T0 + 60 * MINUTE);
    expect(bombBusters.schedule!(state)).toEqual([
      { at: T0 + 64 * MINUTE, move: { type: 'timer-popup' } },
    ]);
  });

  it('keeps a pending answer for after the popup', () => {
    const pending = { kind: 'swap', seat: 'p2', by: 'p1', give: 'p1:1:1', prompt: 'choose-swap' };
    const asked = { ...running(), turn: 'p1', pending } as GameState;
    const open = runDue(bombBusters, asked, T0 + 5 * MINUTE).state as GameState;
    expect(open.pending).toEqual(pending);
    const give = legalMoves(asked, 'p2')[0]!;
    expect(why(open, 'p2', give)).toBe('popup-open');
    const closed = ackAll(open, T0 + 6 * MINUTE);
    expect(why(closed, 'p2', give)).toBe('ok');
    expect(bombBusters.actors(closed)).toEqual([
      { seat: 'p2', kind: 'prompt', prompt: 'choose-swap' },
    ]);
  });

  it('is announced by no view before it happens', () => {
    for (const state of [deal('m19', 3, 3), begin(), running()]) {
      for (const viewer of [...seatsFor(3), 'watcher']) {
        const json = JSON.stringify(gameViewFor(state, viewer, T0 + MINUTE));
        for (const word of ['surprise', 'deadline', 'missionSecret', '"opening":']) {
          expect(json).not.toContain(word);
        }
      }
    }
    expect(gameViewFor(surprised().state as GameState, 'p1').missionData.timer!.popup!.id).toBe(
      'surprise',
    );
  });
});

describe('a prepared position (E2E test route)', () => {
  const patched = (patch: object) => {
    const state = running();
    const missionData = { ...state.missionData, timer: { ...timer(state), ...patch } };
    return bombBusters.schedule!(e2ePatch(state, { missionData }, T0));
  };
  it('runs from the time left the patch says, the surprise still to come above 10 minutes', () => {
    expect(patched({ leftMs: 10 * MINUTE + 2000 })).toEqual([
      { at: T0 + 2000, move: { type: 'timer-popup' } },
    ]);
    expect(patched({ leftMs: 3000 })).toEqual([{ at: T0 + 3000, move: { type: 'time-up' } }]);
    expect(patched({ popup: { id: 'surprise', acked: [] } })).toEqual([]);
  });
});

describe('the popups through the whole mission, 2 to 5 players', () => {
  it.each([2, 3, 4, 5])(
    '%i players: opening, 10 minutes, surprise, 5 minutes, time-up',
    (players) => {
      const seats = seatsFor(players);
      let state = begin(players);
      expect(bombBusters.actors(state).map(({ seat }) => seat)).toEqual(seats);
      // The clock starts at the last OK, wherever the OKs were pressed from.
      state = ackAll(state, T0 + 3000);
      expect(deadlineOf(state)).toBe(T0 + 3000 + 15 * MINUTE);
      const due = bombBusters.schedule!(state);
      expect(due).toEqual([{ at: T0 + 3000 + 5 * MINUTE, move: { type: 'timer-popup' } }]);
      // The surprise: 5 minutes shown, nothing scheduled, everyone is asked.
      state = runDue(bombBusters, state, due[0]!.at).state as GameState;
      expect(timer(state)).toMatchObject({ leftMs: 5 * MINUTE, running: false });
      expect(bombBusters.actors(state).map(({ seat }) => seat)).toEqual(seats);
      // The clock runs from the last OK: 5 minutes later, and not before, time is up.
      state = ackAll(state, T0 + 9 * MINUTE);
      expect(timer(state)).toMatchObject({ leftMs: 5 * MINUTE, running: true, popup: null });
      expect(runDue(bombBusters, state, T0 + 14 * MINUTE - 1).moves).toEqual([]);
      const over = runDue(bombBusters, state, T0 + 14 * MINUTE).state as GameState;
      expect(over.phase).toBe('over');
      expect(over.ended).toEqual({ won: false, reason: 'time' });
      expect(bombBusters.outcome!(over)).toMatchObject({ kind: 'coop', won: false });
    },
  );
});

describe('everything but OK is refused while a popup is open', () => {
  it('refuses every move another seat had a moment before, with popup-open', () => {
    const ready = running();
    const moves = (state: GameState) =>
      state.seats.flatMap((seat) =>
        legalMoves(gameViewFor(state, seat), seat).map((move) => ({ seat, move })),
      );
    const before = moves(ready);
    expect(before.length).toBeGreaterThan(0);
    for (const open of [begin(), surprised().state as GameState]) {
      // The same moves, now: only `ack-popup` is legal, the rest says why.
      for (const seat of open.seats) {
        expect(legalMoves(gameViewFor(open, seat), seat)).toEqual([ACK]);
      }
      for (const { seat, move } of before) {
        expect(why(open, seat, move), `${seat} ${JSON.stringify(move)}`).toBe('popup-open');
      }
    }
  });

  it('refuses Equipment, the special actions and the Double Detector answer too', () => {
    const open = begin();
    for (const move of [
      { type: 'reveal-red' },
      { type: 'solo-cut', value: 1 },
      { type: 'use-equipment', card: 'post-it', params: {} },
      { type: 'cut-reds', wires: ['p1:1:1', 'p2:1:1', 'p3:1:1'] },
      { type: 'snip' },
      { type: 'choose-cut', wire: 'p1:1:1' },
      { type: 'dual-cut', target: 'p2:1:1', value: 1, own: 'p1:1:1' },
    ]) {
      for (const seat of seatsFor(3)) {
        expect(why(open, seat, move as never), JSON.stringify(move)).not.toBe('ok');
      }
    }
  });

  it('allows the OK of a seat that has not pressed even in the surprise, then no second one', () => {
    const open = surprised().state as GameState;
    expect(why(open, 'p3', ACK)).toBe('ok');
    const one = apply(open, ACK, 'p3', T0 + 6 * MINUTE);
    expect(why(one, 'p3', ACK)).toBe('already-acked');
    expect(timer(one).popup).toEqual({ id: 'surprise', acked: ['p3'] });
  });
});

describe('the scheduled moves of the timer stay the platform`s', () => {
  it('refuses a second timer-popup, and time-up while the surprise is open or before it', () => {
    const open = surprised().state as GameState;
    expect(validate(open, { type: 'timer-popup' }, 'system', T0 + 99 * MINUTE).ok).toBe(false);
    expect(validate(open, { type: 'time-up' }, 'system', T0 + 99 * MINUTE).ok).toBe(false);
    // Before the surprise, even a late time-up is refused: the surprise comes first.
    expect(validate(running(), { type: 'time-up' }, 'system', T0 + 99 * MINUTE).ok).toBe(false);
    // After it the final deadline is valid only when due, and only from the system.
    const again = ackAll(open, T0 + 6 * MINUTE);
    expect(validate(again, { type: 'time-up' }, 'system', T0 + 11 * MINUTE - 1).ok).toBe(false);
    expect(validate(again, { type: 'time-up' }, 'p1', T0 + 11 * MINUTE).ok).toBe(false);
    expect(validate(again, { type: 'time-up' }, 'system', T0 + 11 * MINUTE).ok).toBe(true);
  });

  it('mission 10 never has a popup, and a timer-popup is refused there', () => {
    let state = deal('m10', 3, 3);
    while (state.phase === 'info') {
      const seat = state.turn!;
      state = apply(state, legalMoves(gameViewFor(state, seat), seat)[0], seat, T0);
    }
    expect(timer(state)).not.toHaveProperty('popup');
    expect(state.missionSecret.timer).toEqual({ deadline: T0 + 15 * MINUTE });
    expect(validate(state, { type: 'timer-popup' }, 'system', T0 + 99 * MINUTE).ok).toBe(false);
    expect(why(state, 'p1', ACK)).toBe('no-popup');
    expect(bombBusters.schedule!(state)).toEqual([
      { at: T0 + 15 * MINUTE, move: { type: 'time-up' } },
    ]);
    // 15 minutes, 5 minutes: nothing happens in between.
    expect(runDue(bombBusters, state, T0 + 5 * MINUTE).moves).toEqual([]);
  });
});

describe('a held seat while the clock runs, in the 5 minutes after the surprise', () => {
  it('pauses the clock with the time kept, and starts it again when the seat is taken', () => {
    let state = ackAll(surprised().state as GameState, T0 + 6 * MINUTE);
    state = apply(state, { type: 'table:leave', seat: 'p2' }, 'system', T0 + 8 * MINUTE);
    expect(timer(state)).toMatchObject({ running: false, leftMs: 3 * MINUTE });
    expect(bombBusters.schedule!(state)).toEqual([]);
    expect(runDue(bombBusters, state, T0 + 500 * MINUTE).moves).toEqual([]);
    state = apply(state, { type: 'table:join', seat: 'p2' }, 'system', T0 + 20 * MINUTE);
    expect(bombBusters.schedule!(state)).toEqual([
      { at: T0 + 23 * MINUTE, move: { type: 'time-up' } },
    ]);
  });
});

describe('a restart (the state rebuilt from storage)', () => {
  const reloaded = (state: GameState): GameState => JSON.parse(JSON.stringify(state)) as GameState;

  it('keeps waiting for the OKs of an open popup, with the ones already pressed', () => {
    const open = apply(begin(), ACK, 'p2', T0);
    const again = reloaded(open);
    expect(again).toEqual(open);
    expect(bombBusters.schedule!(again)).toEqual([]);
    expect(runDue(bombBusters, again, T0 + 999 * MINUTE).moves).toEqual([]);
    expect(bombBusters.actors(again).map(({ seat }) => seat)).toEqual(['p1', 'p3']);
    expect(why(again, 'p2', ACK)).toBe('already-acked');
  });

  it('opens the surprise on a load after its moment, and the mission is not lost', () => {
    const load = runDue(bombBusters, reloaded(running()), T0 + 6 * MINUTE);
    const state = load.state as GameState;
    expect(state.phase).toBe('playing');
    expect(timer(state)).toMatchObject({ leftMs: 5 * MINUTE, popup: { id: 'surprise' } });
  });

  it('loses the mission on a load after the final deadline, once the surprise is done', () => {
    const after = ackAll(surprised().state as GameState, T0 + 6 * MINUTE);
    const state = runDue(bombBusters, reloaded(after), T0 + 60 * MINUTE).state as GameState;
    expect(state.ended).toEqual({ won: false, reason: 'time' });
  });
});

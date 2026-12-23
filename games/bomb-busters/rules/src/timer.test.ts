// Mission 10, "A Rough Patch" (Bomb Busters 07; Q30-Q34, Q61): the mission timer as a stored
// deadline (`schedule` / `time-up`, paused while a seat is held, never in a view) and "Snip!".
import { nextDue, runDue } from '@platform/engine';
import { describe, expect, it } from 'vitest';
import { bombBusters, e2ePatch, outcome } from './definition';
import { legalMoves } from './legal';
import { deal, seatsFor } from './test-utils';
import type { BombBustersState, GameState, SeatId } from './types';
import { gameViewFor } from './views';

const MINUTE = 60_000;
/** A real-looking clock (ms since epoch), far from any small number a view could show by chance. */
const T0 = 1_760_000_000_000;

const apply = (state: BombBustersState, move: unknown, by: SeatId | 'system', at: number) =>
  bombBusters.apply(state, move as never, { by, at });
const validate = (state: BombBustersState, move: unknown, by: SeatId | 'system', at: number) =>
  bombBusters.validate(state, move as never, { by, at });

/** Mission 10 dealt, its setup tokens placed from `at`, the last at `at`: play has begun. */
function begin(players: number, seed = 3, at = T0): GameState {
  let state: BombBustersState = deal('m10', players, seed);
  while ((state as GameState).phase === 'info') {
    const game = state as GameState;
    const seat = game.turn!;
    const [token] = legalMoves(gameViewFor(game, seat), seat);
    state = apply(state, token, seat, at);
  }
  return state as GameState;
}
const deadlineOf = (state: GameState) => state.missionSecret.timer!.deadline;
const timerView = (state: GameState, now: number, seat: SeatId = 'p1') =>
  gameViewFor(state, seat, now).missionData.timer!;

describe('the timer starts when play begins', () => {
  it.each([
    [2, 12],
    [3, 15],
    [4, 15],
    [5, 15],
  ])('%i players: %i minutes, stored as a deadline', (players, minutes) => {
    const dealt = deal('m10', players, 3);
    // Not while the setup tokens are placed: the timer waits at its full length.
    expect(dealt.missionData.timer).toEqual({
      lengthMs: minutes * MINUTE,
      leftMs: minutes * MINUTE,
      running: false,
    });
    expect(deadlineOf(dealt)).toBeNull();
    expect(bombBusters.schedule!(dealt)).toEqual([]);
    const state = begin(players);
    expect(state.phase).toBe('playing');
    expect(deadlineOf(state)).toBe(T0 + minutes * MINUTE);
    expect(state.missionData.timer).toMatchObject({ running: true });
  });

  it('does not start while a setup token is still to place', () => {
    const dealt = deal('m10', 3, 3);
    const seat = dealt.turn!;
    const [token] = legalMoves(gameViewFor(dealt, seat), seat);
    const next = apply(dealt, token, seat, T0) as GameState;
    expect(next.phase).toBe('info');
    expect(deadlineOf(next)).toBeNull();
  });

  it('shows the time left at the view`s own clock, never the deadline', () => {
    const state = begin(3);
    const deadline = deadlineOf(state)!;
    const at = (now: number) => timerView(state, now);
    expect(at(T0)).toEqual({ lengthMs: 15 * MINUTE, leftMs: 15 * MINUTE, running: true });
    expect(at(T0 + 5 * MINUTE).leftMs).toBe(10 * MINUTE);
    expect(at(deadline).leftMs).toBe(0);
    expect(at(deadline + 1000).leftMs).toBe(0);
    // A view made before the start (a clock at 0) cannot say more than the full length.
    expect(at(0).leftMs).toBe(15 * MINUTE);
    for (const seat of seatsFor(3)) {
      const json = JSON.stringify(gameViewFor(state, seat, T0 + 1000));
      expect(json).not.toContain('deadline');
      expect(json).not.toContain(String(deadline));
      expect(json).not.toContain('missionSecret');
    }
  });
});

describe('time-up', () => {
  it('is scheduled at the deadline, and valid only from the system and once due', () => {
    const state = begin(3);
    const deadline = deadlineOf(state)!;
    expect(bombBusters.schedule!(state)).toEqual([{ at: deadline, move: { type: 'time-up' } }]);
    expect(nextDue(bombBusters, state)).toBe(deadline);
    expect(validate(state, { type: 'time-up' }, 'system', deadline - 1)).toEqual({
      ok: false,
      reason: 'time-left',
    });
    expect(validate(state, { type: 'time-up' }, 'system', deadline)).toEqual({ ok: true });
    expect(validate(state, { type: 'time-up' }, 'system', deadline + 5000)).toEqual({ ok: true });
    // Never from a player, in a table that waits, nor for a mission without a timer.
    expect(validate(state, { type: 'time-up' }, 'p1', deadline)).toMatchObject({ ok: false });
    expect(validate(deal('m9', 3, 3), { type: 'time-up' }, 'system', deadline)).toEqual({
      ok: false,
      reason: 'no-such-move',
    });
    const waiting = bombBusters.setup({
      config: { players: 3, mission: 'm10' },
      seats: ['p1'],
      host: 'p1',
      seed: 3,
    });
    expect(validate(waiting, { type: 'time-up' }, 'system', deadline)).toMatchObject({ ok: false });
  });

  it('is not in the move schema a client may send', () => {
    expect(bombBusters.moveSchema.safeParse({ type: 'time-up' }).success).toBe(false);
  });

  it('ends the mission lost, reason `time`, and clears the deadline and what is pending', () => {
    const state = begin(3);
    const deadline = deadlineOf(state)!;
    const over = apply(state, { type: 'time-up' }, 'system', deadline) as GameState;
    expect(over.phase).toBe('over');
    expect(over.ended).toEqual({ won: false, reason: 'time' });
    expect(deadlineOf(over)).toBeNull();
    expect(over.missionData.timer).toMatchObject({ leftMs: 0, running: false });
    expect(outcome(over)).toEqual({ kind: 'coop', won: false, reasons: ['time'] });
    expect(bombBusters.schedule!(over)).toEqual([]);
    expect(timerView(over, deadline + 9000).leftMs).toBe(0);
  });

  it('is made by the platform`s runDue, at its own time, when a load finds the deadline passed', () => {
    const state = begin(2);
    const deadline = deadlineOf(state)!;
    // The server was down: it loads the saved game long after the deadline.
    const late = runDue(bombBusters, state, deadline + 3 * 60 * MINUTE);
    expect(late.moves).toEqual([{ move: { type: 'time-up' }, by: 'system', at: deadline }]);
    expect((late.state as GameState).ended).toEqual({ won: false, reason: 'time' });
    // Nothing is due before.
    expect(runDue(bombBusters, state, deadline - 1).moves).toEqual([]);
  });

  it('ends a mission after a move made past the deadline that time-up has not handled yet', () => {
    const state = begin(3);
    const deadline = deadlineOf(state)!;
    const after = apply(
      state,
      { type: 'table:leave', seat: 'p2' },
      'system',
      deadline + 10,
    ) as GameState;
    expect(after.ended).toEqual({ won: false, reason: 'time' });
  });

  it('keeps the mission`s own end: a won mission has no deadline left', () => {
    const state = begin(2) as GameState;
    expect(
      deadlineOf({ ...state, phase: 'over', ended: { won: true, reason: 'defused' } }),
    ).not.toBeNull();
    // The clock freezes on the next move after the mission ended.
    const ended = apply(
      { ...state, phase: 'over', ended: { won: true, reason: 'defused' } },
      { type: 'table:leave', seat: 'p2' },
      'system',
      T0 + MINUTE,
    ) as GameState;
    expect(deadlineOf(ended)).toBeNull();
    expect(ended.missionData.timer!.running).toBe(false);
  });
});

describe('a seat given up pauses the timer', () => {
  it('keeps the time left while a seat is held, and resumes when it is taken over', () => {
    const state = begin(3);
    const t1 = T0 + 4 * MINUTE;
    const held = apply(state, { type: 'table:leave', seat: 'p2' }, 'system', t1) as GameState;
    expect(held.held).toEqual(['p2']);
    expect(deadlineOf(held)).toBeNull();
    expect(held.missionData.timer).toMatchObject({ running: false, leftMs: 11 * MINUTE });
    expect(bombBusters.schedule!(held)).toEqual([]);
    // Hours pass: nothing is due, the time left stays, and time-up is refused.
    expect(runDue(bombBusters, held, t1 + 5 * 60 * MINUTE).moves).toEqual([]);
    expect(timerView(held, t1 + 5 * 60 * MINUTE)).toMatchObject({
      running: false,
      leftMs: 11 * MINUTE,
    });
    expect(validate(held, { type: 'time-up' }, 'system', t1 + 6 * 60 * MINUTE)).toEqual({
      ok: false,
      reason: 'no-timer',
    });
    // Taken over much later: the 11 minutes left run from now.
    const t2 = t1 + 2 * 60 * MINUTE;
    const back = apply(held, { type: 'table:join', seat: 'p2' }, 'system', t2) as GameState;
    expect(back.held).toEqual([]);
    expect(deadlineOf(back)).toBe(t2 + 11 * MINUTE);
    expect(timerView(back, t2 + MINUTE)).toMatchObject({ running: true, leftMs: 10 * MINUTE });
  });

  it('stays paused until every held seat is taken over', () => {
    const state = begin(4);
    let next = apply(
      state,
      { type: 'table:leave', seat: 'p2' },
      'system',
      T0 + MINUTE,
    ) as GameState;
    next = apply(next, { type: 'table:leave', seat: 'p3' }, 'system', T0 + 2 * MINUTE) as GameState;
    expect(next.held).toEqual(['p2', 'p3']);
    // The second leave does not move the time left (nothing runs).
    expect(next.missionData.timer!.leftMs).toBe(14 * MINUTE);
    next = apply(next, { type: 'table:join', seat: 'p2' }, 'system', T0 + 10 * MINUTE) as GameState;
    expect(deadlineOf(next)).toBeNull();
    next = apply(next, { type: 'table:join', seat: 'p3' }, 'system', T0 + 11 * MINUTE) as GameState;
    expect(deadlineOf(next)).toBe(T0 + 11 * MINUTE + 14 * MINUTE);
  });

  it('does not stop while a teammate`s answer is pending', () => {
    const state = begin(3);
    const pending = {
      ...state,
      pending: { kind: 'swap', seat: 'p2', by: 'p1', give: 'p1:1:1', prompt: 'choose-swap' },
    } as GameState;
    const next = apply(
      pending,
      { type: 'table:join', seat: 'p3' },
      'system',
      T0 + MINUTE,
    ) as GameState;
    expect(deadlineOf(next)).toBe(deadlineOf(state));
    expect(next.missionData.timer!.running).toBe(true);
  });
});

describe('the prepared position (E2E test route)', () => {
  it('starts the timer again from now with the time left the patch says', () => {
    const state = begin(2);
    const patched = e2ePatch(state, { turn: 'p1' }, T0 + 3 * MINUTE) as GameState;
    // The game's time left at that moment (9 of 12 minutes) runs from `now`.
    expect(deadlineOf(patched)).toBe(T0 + 3 * MINUTE + 9 * MINUTE);
    const short = e2ePatch(
      state,
      {
        missionData: {
          ...state.missionData,
          timer: { lengthMs: 12 * MINUTE, leftMs: 5000, running: true },
        },
      },
      T0,
    ) as GameState;
    expect(deadlineOf(short)).toBe(T0 + 5000);
    expect(bombBusters.schedule!(short)).toEqual([{ at: T0 + 5000, move: { type: 'time-up' } }]);
  });
});

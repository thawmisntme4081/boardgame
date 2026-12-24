// The mission timer (module `timer`; missions 10, 19 and 30; Q30): once setup is complete (the setup Info tokens placed),
// the timer runs in real time; when it reaches 0 the mission is lost (reason `time`). It stops for
// good when the mission ends, and it is paused while a seat is held (a player left: `held`), the
// time left kept, until the seat is taken over. It does not stop while a teammate's answer is
// pending.
//
// The timer is a stored deadline, never a live timer (the machine may stop while players are
// away): `schedule` asks the platform for the system move `time-up` at the deadline, the platform
// makes it when due (`runDue`, also when a saved game loads, so a deadline that passed while the
// server was down expires at once), and `time-up` is accepted only from `'system'` once due.
// The clock follows every move (`clock`, run by the definition's `apply` with the move's time,
// table moves included): it starts when play begins, pauses while a seat is held, resumes when
// the last held seat is taken over, and freezes when the mission ends.
//
// Popups (mission 19's recording as text, mission 30's opening; the setup's `timerPopups`, none in
// mission 10): `opening` when play begins, before the clock starts, and `surprise` (mission 19) when `atMs` are left (the system move
// `timer-popup`, scheduled from the deadline), which sets the time left to `toMs`. While a popup is
// open the clock is stopped, with no deadline, until every seat has pressed OK. A surprise whose
// moment passed while the server was down opens on load; time cannot run out before it.
//
// Hidden information: the deadline is only in `missionSecret`; a view gets the time left at its
// own `now` and whether the timer runs (the client's countdown is display only). The popups still
// to come are in `missionSecret` too, so no view announces the surprise.
import { endMission } from '../hand';
import { fail, ok, type Board, type Check, type GameState, type SeatId } from '../types';
import type { MissionModule } from './modules';
import type { TimerPopups } from './types';

/** "OK" on the open popup: the last seat's closes it and the clock runs from that moment. */
export interface AckPopupMove {
  type: 'ack-popup';
}

/** An open popup: the clock is stopped until every seat is in `acked`. */
export interface TimerPopup {
  id: 'opening' | 'surprise';
  /** The seats that have pressed OK (an OK stays the seat's when its player leaves, Q70). */
  acked: SeatId[];
}

/** The timer's open data. */
export interface TimerData {
  /** The mission's length (ms). */
  lengthMs: number;
  /**
   * The time left (ms). In a view: at the view's `now`. In the state: as of the last move (the
   * full length until play begins, the time kept while paused, 0 once time ran out).
   */
  leftMs: number;
  /** Whether it runs now: play goes on, no seat is held and no popup is open. */
  running: boolean;
  /** The popup open now; `null` or missing (a mission without popups): none. */
  popup?: TimerPopup | null;
}

/** The timer's hidden data (never in a view). */
export interface TimerSecret {
  /** The deadline (ms since epoch) while the timer runs, else `null`. */
  deadline: number | null;
  /** The opening popup is still to come (missing: no). */
  opening?: boolean;
  /** The surprise still to come; `null` or missing: it happened, or the mission has none. */
  surprise?: NonNullable<TimerPopups['surprise']> | null;
}

/** The popup open on `board` (a state or a view), while play goes on. */
const openPopup = (board: Board): TimerPopup | null =>
  (board.phase === 'playing' && board.missionData.timer?.popup) || null;

/**
 * Whether `seat` may press OK now (on a state or a view: open data only). A held seat's OK is
 * waited for, so whoever takes the seat over presses it.
 */
export function checkAckPopup(board: Board, seat: SeatId): Check {
  const popup = openPopup(board);
  if (!popup) return fail('no-popup');
  return popup.acked.includes(seat) ? fail('already-acked') : ok;
}

/** Whether the timer should run on `state`: play goes on, no seat is held, no popup is open. */
const shouldRun = (state: GameState, data: TimerData): boolean =>
  state.phase === 'playing' && state.held.length === 0 && !data.popup;

/** When the surprise is due (ms since epoch), or `null` while the clock is stopped or without one. */
const surpriseAt = ({ deadline, surprise }: TimerSecret): number | null =>
  deadline !== null && surprise ? deadline - surprise.atMs : null;

/** The surprise happens (on a draft): the time left jumps and the clock stops for its popup. */
function openSurprise(data: TimerData, secret: TimerSecret): void {
  if (!secret.surprise) return;
  data.leftMs = secret.surprise.toMs;
  data.running = false;
  data.popup = { id: 'surprise', acked: [] };
  secret.surprise = null;
  secret.deadline = null;
}

/** The mission is lost to the timer (on a draft): nothing pending any more, the clock at 0. */
function timeUp(state: GameState, data: TimerData, secret: TimerSecret): void {
  data.leftMs = 0;
  data.running = false;
  secret.deadline = null;
  state.pending = null;
  state.stabilized = false;
  endMission(state, 'time');
}

/** The time left (ms) on the mission timer at `now`, as a view shows it (0 without a timer). */
export function timerLeft(state: GameState, now: number): number {
  const data = state.missionData.timer;
  const deadline = state.missionSecret.timer?.deadline ?? null;
  if (!data) return 0;
  if (!data.running || deadline === null) return data.leftMs;
  // Never more than the length, so a view made without a clock says nothing of the deadline.
  return Math.min(data.lengthMs, Math.max(0, deadline - now));
}

export const timerModule: MissionModule<'timer'> = {
  id: 'timer',
  setup(state, setup) {
    const lengthMs = setup.timerMs ?? 0;
    state.missionData.timer = { lengthMs, leftMs: lengthMs, running: false };
    state.missionSecret.timer = { deadline: null };
    if (!setup.timerPopups) return;
    state.missionData.timer.popup = null;
    state.missionSecret.timer.opening = setup.timerPopups.opening;
    const { surprise } = setup.timerPopups;
    state.missionSecret.timer.surprise = surprise ? { ...surprise } : null;
  },
  view(state, _viewer, now) {
    const data = state.missionData.timer;
    return data && { ...data, leftMs: timerLeft(state, now) };
  },
  schedule(state) {
    const secret = state.missionSecret.timer;
    if (state.phase !== 'playing' || !secret || secret.deadline === null) return [];
    const surprise = surpriseAt(secret);
    return surprise !== null
      ? [{ at: surprise, move: { type: 'timer-popup' } }]
      : [{ at: secret.deadline, move: { type: 'time-up' } }];
  },
  checkSystem(state, move, at) {
    if (move.type !== 'time-up' && move.type !== 'timer-popup') return null;
    const secret = state.missionSecret.timer;
    if (state.phase !== 'playing' || !secret || secret.deadline === null) return fail('no-timer');
    const surprise = surpriseAt(secret);
    if (move.type === 'timer-popup') {
      if (surprise === null) return fail('no-popup');
      return at >= surprise ? ok : fail('time-left');
    }
    // The surprise comes first, however late: the clock jumps, it does not run out.
    return surprise === null && at >= secret.deadline ? ok : fail('time-left');
  },
  playSystem(state, move) {
    const data = state.missionData.timer;
    const secret = state.missionSecret.timer;
    if (!data || !secret) return;
    if (move.type === 'timer-popup') openSurprise(data, secret);
    else timeUp(state, data, secret);
  },
  popup(board) {
    const popup = openPopup(board);
    return popup && board.seats.filter((seat) => !popup.acked.includes(seat));
  },
  checkMove: (board, seat, move) => (move.type === 'ack-popup' ? checkAckPopup(board, seat) : null),
  playMove(state, seat, move) {
    const data = state.missionData.timer;
    if (move.type !== 'ack-popup' || !data?.popup) return;
    data.popup.acked.push(seat);
    // The last OK: `clock` then starts the countdown from this move's time.
    if (state.seats.every((other) => data.popup?.acked.includes(other))) data.popup = null;
  },
  moves: (board): AckPopupMove[] => (openPopup(board) ? [{ type: 'ack-popup' }] : []),
  clock(state, at) {
    const data = state.missionData.timer;
    const secret = state.missionSecret.timer;
    if (!data || !secret) return;
    if (state.phase === 'playing' && secret.opening) {
      secret.opening = false;
      data.popup = { id: 'opening', acked: [] };
    }
    // A move after the surprise's moment that `timer-popup` has not handled yet (a seat left at that
    // very moment): the popup opens now, before any time-up.
    const surprise = surpriseAt(secret);
    if (state.phase === 'playing' && surprise !== null && at >= surprise) {
      openSurprise(data, secret);
    }
    if (secret.deadline !== null) {
      // A move after the deadline that `time-up` has not handled yet (a seat left at that very
      // moment): time ran out first, unless the move itself ended the mission.
      if (state.phase === 'playing' && at >= secret.deadline) {
        timeUp(state, data, secret);
        return;
      }
      data.leftMs = Math.max(0, secret.deadline - at);
    }
    const run = shouldRun(state, data);
    if (run && secret.deadline === null) secret.deadline = at + data.leftMs;
    if (!run) secret.deadline = null;
    data.running = run;
  },
  rebase(state, now) {
    const data = state.missionData.timer;
    const secret = state.missionSecret.timer;
    if (!data || !secret) return;
    // The popups the position is past are no longer to come.
    if (data.running || data.popup) secret.opening = false;
    if (secret.surprise && (data.popup?.id === 'surprise' || data.leftMs < secret.surprise.atMs)) {
      secret.surprise = null;
    }
    if (data.popup) data.running = false;
    secret.deadline = data.running ? now + data.leftMs : null;
  },
};

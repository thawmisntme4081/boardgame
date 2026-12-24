// Mission 30's mute expert (Q96), part of the module `speed`: from the stop that made them mute until
// the end of the mission, whoever sits in the seat, they may no longer speak.
//
// - `ping { wire }` or `ping { sign }`, from that seat only: an uncut wire on a teammate's stand, or a
//   thumb up or down, shown to everyone. It changes nothing in the game. Only the last one is kept,
//   numbered, so the same signal sent again shows again.
// - `report-speech`, from any other seat: the mute expert spoke, so the dial advances 1, whatever the
//   Stabilizer (at the skull the bomb explodes, `detonator`). Reports are then closed for 10 seconds
//   (`report-too-soon`): a deadline stored with the move's time (the module's `clock`) and the
//   system move `speech-ready` that opens them again.
// - Both are allowed at any time while the mission goes on: whoever's turn it is, between "Stop" and
//   "Go", and while a teammate's answer or the yellow shot is awaited (`isSignalMove` in `moves.ts`).
//   Nobody owes them, so they are never in `actors`.
//
// Hidden information: none here. A ping's check reads the wire's place only, and a view says whether
// reports are closed, never until when.
import { endMission, handOf } from '../hand';
import {
  SKULL,
  fail,
  ok,
  slotAt,
  type Board,
  type Check,
  type GameState,
  type SeatId,
  type WireId,
} from '../types';

/** How long reports stay closed after one (ms). */
export const REPORT_PAUSE_MS = 10_000;

export type PingSign = 'up' | 'down';

/** The mute expert's signal: a teammate's uncut wire, or a thumb (exactly one of the two). */
export interface PingMove {
  type: 'ping';
  wire?: WireId;
  sign?: PingSign;
}

/** "They spoke": the mute expert said something aloud. */
export interface ReportSpeechMove {
  type: 'report-speech';
}

/** The last signal (public). */
export interface SpeedPing {
  /** Its number, from 1: the same signal sent again has another one. */
  n: number;
  wire?: WireId;
  sign?: PingSign;
}

/** The reports so far (public). */
export interface SpeedReports {
  count: number;
  /** No report may be made for now. */
  closed: boolean;
}

/** The mute expert while the mission goes on, on a state or a view. */
const muteSeat = (board: Board): SeatId | null =>
  board.phase === 'playing' ? (board.missionData.speed?.mute ?? null) : null;

/** Whether `seat` may send this signal now (on a state or a view: only the wire's place is read). */
export function checkPing(board: Board, seat: SeatId, { wire, sign }: PingMove): Check {
  if (muteSeat(board) !== seat) return fail('not-mute');
  if ((wire === undefined) === (sign === undefined)) return fail('bad-ping');
  if (wire === undefined) return ok;
  const found = slotAt(board, wire);
  if (!found) return fail('no-such-wire');
  if (found.seat === seat) return fail('not-a-teammate');
  return found.slot.status === 'uncut' ? ok : fail('already-cut');
}

/** Whether `seat` may report the mute expert now (on a state or a view). */
export function checkReportSpeech(board: Board, seat: SeatId): Check {
  const mute = muteSeat(board);
  if (mute === null) return fail('nobody-mute');
  if (mute === seat) return fail('you-are-mute');
  return board.missionData.speed?.reports?.closed ? fail('report-too-soon') : ok;
}

/** Shows the signal (on a draft; it must be legal). */
export function ping(state: GameState, { wire, sign }: PingMove): void {
  const data = state.missionData.speed!;
  data.ping = { n: (data.ping?.n ?? 0) + 1, ...(wire && { wire }), ...(sign && { sign }) };
}

/** Plays a report (on a draft; it must be legal). The module's `clock` then stores the deadline. */
export function reportSpeech(state: GameState, seat: SeatId): void {
  const data = state.missionData.speed!;
  const count = (data.reports?.count ?? 0) + 1;
  data.reports = { count, closed: true };
  state.dial += 1;
  const skull = state.dial >= SKULL;
  state.lastAction = {
    type: 'report-speech',
    seat,
    mute: data.mute!,
    count,
    result: skull ? 'skull' : 'advanced',
  };
  if (!skull) return;
  // A teammate's answer may be pending: nothing more happens.
  state.pending = null;
  state.stabilized = false;
  endMission(state, 'detonator');
}

/** Every signal and the report, before the checks (for `legalMoves`). */
export function muteMoves(board: Board, seat: SeatId): (PingMove | ReportSpeechMove)[] {
  const mute = muteSeat(board);
  if (mute === null) return [];
  if (mute !== seat) return [{ type: 'report-speech' }];
  const wires = board.seats
    .filter((other) => other !== seat)
    .flatMap((other) => handOf(board, other).map(({ id }) => id));
  return [
    { type: 'ping', sign: 'up' },
    { type: 'ping', sign: 'down' },
    ...wires.map((wire): PingMove => ({ type: 'ping', wire })),
  ];
}

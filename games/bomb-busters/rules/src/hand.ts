// A player's hand (both stands together, page 3), the counts the rules read and the helpers the
// actions share. The reads use only what a player's view holds too: the player's own faces, the
// cut wires (faceup) and the public setup counts, so the checks give the same answer on the state
// and on a view.
import { BLUE_COPIES, tileOf, type NamedValue, type PlayValue } from './wires';
import {
  fail,
  ok,
  wiresOf,
  type Board,
  type Check,
  type EndReason,
  type GameState,
  type PerSeat,
  type SeatId,
  type Slot,
  type WireId,
} from './types';

/** Whether a wire is still in a hand (not cut, not a revealed red wire). */
export const isInHand = (slot: Slot): boolean => slot.status === 'uncut';

/** What a slot's tile counts as in play, or `null` when its face is hidden. */
export const valueOf = (slot: Slot): PlayValue | null =>
  slot.face === null ? null : tileOf(slot.face).value;

/** The wires still in `seat`'s hand, both stands, left to right. */
export function handOf<S extends Slot>(
  board: { stands: PerSeat<S[][]> },
  seat: SeatId,
): { id: WireId; slot: S }[] {
  return wiresOf(board, seat).filter(({ slot }) => isInHand(slot));
}

/** Whether `seat` still has a wire in hand. */
export const hasWires = (board: Board, seat: SeatId): boolean => handOf(board, seat).length > 0;

/** The wires of `value` in `seat`'s hand (the seat's own faces must be known). */
export const heldOf = (board: Board, seat: SeatId, value: PlayValue) =>
  handOf(board, seat).filter(({ slot }) => valueOf(slot) === value);

/** The values `seat` could name from its hand: its blue numbers and yellow, each once. */
export function namedValuesIn(board: Board, seat: SeatId): NamedValue[] {
  const values = new Set<NamedValue>();
  for (const { slot } of handOf(board, seat)) {
    const value = valueOf(slot);
    if (value !== null && value !== 'red') values.add(value);
  }
  return [...values];
}

/** How many wires of `value` are cut, on every stand (cut wires are faceup for everyone). */
export function cutCount(board: Board, value: PlayValue): number {
  let count = 0;
  for (const seat of board.seats) {
    for (const { slot } of wiresOf(board, seat)) {
      if (slot.status === 'cut' && valueOf(slot) === value) count += 1;
    }
  }
  return count;
}

/** How many wires of a value the mission dealt: 4 per blue number in play, the yellow count. */
export function inPlayCount(board: Board, value: NamedValue): number {
  if (value === 'yellow') return board.inPlay.yellow;
  return board.inPlay.blue.includes(value) ? BLUE_COPIES : 0;
}

/**
 * How many wires of `value` are still uncut outside `seat`'s hand: the dealt count, less the
 * cut ones and the seat's own. Read from public counts, so a view gives the same answer.
 */
export const uncutElsewhere = (board: Board, seat: SeatId, value: NamedValue): number =>
  inPlayCount(board, value) - cutCount(board, value) - heldOf(board, seat, value).length;

/** Whether it is `seat`'s turn to play an action (Dual Cut, Solo Cut, Reveal Your Red Wires). */
export function checkActionTurn(board: Board, seat: SeatId): Check {
  if (board.phase === 'over') return fail('game-over');
  if (board.phase !== 'playing') return fail('not-playing');
  if (board.turn !== seat) return fail('not-your-turn');
  return ok;
}

/** Ends the mission (on a draft). */
export function endMission(state: GameState, reason: EndReason): void {
  state.phase = 'over';
  state.ended = { won: reason === 'defused', reason };
}

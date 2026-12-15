// The setup Info tokens (rulebook page 4): starting with the Captain and going clockwise, each
// player puts one Info token in front of one of their own blue wires, showing its value. One
// token per player even with two stands; never a yellow token; a player with no blue wire
// places none (Q15). Play starts with the Captain after the last token (`beginPlay`).
import { handOf, valueOf } from './hand';
import { beginPlay } from './turns';
import {
  clockwiseFrom,
  fail,
  ok,
  slotAt,
  type Board,
  type Check,
  type GameState,
  type SeatId,
  type WireId,
} from './types';

export interface PlaceInfoMove {
  type: 'place-info';
  /** One of the player's own uncut blue wires. */
  wire: WireId;
}

/** Whether `seat` has a blue wire in hand (to place its setup token on). */
const hasBlue = (board: Board, seat: SeatId) =>
  handOf(board, seat).some(({ slot }) => typeof valueOf(slot) === 'number');

/**
 * The first seat to place a token after `after` (or from the Captain when `after` is not
 * given), in clockwise order from the Captain; `null` once every seat has had its chance.
 */
function nextInfoSeat(board: Board, after?: SeatId): SeatId | null {
  const order = clockwiseFrom(board.seats, board.captain);
  const from = after === undefined ? 0 : order.indexOf(after) + 1;
  return order.slice(from).find((seat) => hasBlue(board, seat)) ?? null;
}

/** The setup tokens begin, with the Captain or the first seat after it with a blue wire. */
export function startInfo(state: GameState): GameState {
  const first = nextInfoSeat(state);
  if (first === null) return beginPlay(state);
  state.phase = 'info';
  state.turn = first;
  return state;
}

export function checkPlaceInfo(board: Board, seat: SeatId, move: PlaceInfoMove): Check {
  if (board.phase !== 'info') return fail('not-info-phase');
  if (board.turn !== seat) return fail('not-your-turn');
  const found = slotAt(board, move.wire);
  if (!found) return fail('no-such-wire');
  if (found.seat !== seat) return fail('not-your-wire');
  if (found.slot.status !== 'uncut') return fail('already-cut');
  if (typeof valueOf(found.slot) !== 'number') return fail('not-blue');
  return ok;
}

/** Places the token (on a draft; the move must be legal) and passes to the next seat. */
export function placeInfo(state: GameState, seat: SeatId, move: PlaceInfoMove): void {
  const found = slotAt(state, move.wire)!;
  const value = valueOf(found.slot) as number;
  found.slot.info = value;
  state.lastAction = {
    type: 'place-info',
    seat,
    wire: move.wire,
    value,
  };
  const next = nextInfoSeat(state, seat);
  if (next === null) beginPlay(state);
  else state.turn = next;
}

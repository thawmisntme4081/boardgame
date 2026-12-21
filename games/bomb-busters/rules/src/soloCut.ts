// Solo Cut (rulebook page 6): when every wire of a value still uncut is in the active player's
// hand (both stands), they cut them all on their own. Settled with the user: a Solo Cut cuts
// every remaining wire of the value, 2 or 4, never 2 of 4 (Q9); for yellow, the player holds
// every remaining yellow wire, whether 1, 2 or 3 (Q10). "Red" may not be named (Q7).
import { cutWires } from './equipment';
import { checkActionTurn, heldOf, uncutElsewhere } from './hand';
import { fail, ok, type Board, type Check, type GameState, type SeatId } from './types';
import { isNamedValue, type NamedValue, type PlayValue } from './wires';

export interface SoloCutMove {
  type: 'solo-cut';
  /** The value cut ("red" is refused: `cannot-name-red`). */
  value: PlayValue;
}

/** The Solo Cut's own rules, whoever's turn it is (the turn is checked by `checkSoloCut`). */
export function checkSoloCutRule(board: Board, seat: SeatId, move: SoloCutMove): Check {
  if (move.value === 'red') return fail('cannot-name-red');
  if (!isNamedValue(move.value)) return fail('bad-value');
  if (heldOf(board, seat, move.value).length === 0) return fail('value-not-in-hand');
  // Counted from the public setup and the cut wires, so a view gives the same answer.
  if (uncutElsewhere(board, seat, move.value) > 0) return fail('not-all-in-hand');
  return ok;
}

export function checkSoloCut(board: Board, seat: SeatId, move: SoloCutMove): Check {
  const turn = checkActionTurn(board, seat);
  return turn.ok ? checkSoloCutRule(board, seat, move) : turn;
}

/** Cuts every wire of the value in the hand (on a draft; the move must be legal). */
export function soloCut(state: GameState, seat: SeatId, move: SoloCutMove): void {
  const value = move.value as NamedValue;
  const wires = heldOf(state, seat, value).map(({ id }) => id);
  cutWires(state, wires);
  state.lastAction = { type: 'solo-cut', seat, value, wires };
}

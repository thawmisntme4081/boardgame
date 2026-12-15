// Reveal Your Red Wires (rulebook page 6): only when every wire left in the active player's hand
// is red. They are revealed faceup at their places: not cut, and the bomb does not explode. Red
// wires leave a hand only this way (Q7).
import { checkActionTurn, handOf, valueOf } from './hand';
import { fail, ok, type Board, type Check, type GameState, type SeatId } from './types';

export interface RevealRedMove {
  type: 'reveal-red';
}

/** The action's own rule, whoever's turn it is (the turn is checked by `checkRevealRed`). */
export function checkRevealRedRule(board: Board, seat: SeatId): Check {
  const hand = handOf(board, seat);
  if (hand.length === 0) return fail('no-wires');
  if (hand.some(({ slot }) => valueOf(slot) !== 'red')) return fail('not-all-red');
  return ok;
}

export function checkRevealRed(board: Board, seat: SeatId): Check {
  const turn = checkActionTurn(board, seat);
  return turn.ok ? checkRevealRedRule(board, seat) : turn;
}

/** Reveals the red wires (on a draft; the move must be legal). */
export function revealRed(state: GameState, seat: SeatId): void {
  const wires = handOf(state, seat);
  for (const { slot } of wires) slot.status = 'revealed';
  state.lastAction = { type: 'reveal-red', seat, wires: wires.map(({ id }) => id) };
}

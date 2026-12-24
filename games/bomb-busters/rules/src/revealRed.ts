// Reveal Your Red Wires (rulebook page 6): only when every wire left in the active player's hand
// is red. They are revealed faceup at their places: not cut, and the bomb does not explode. Red
// wires leave a hand only this way (Q7), and so do the wires a mission treats as red (mission 11,
// `actsAsRed`, Q39). A player with a wire they do not see (mission 38, `blindWire`) may reveal once all the
// others are red and that one may be red too; if it is not, the bomb explodes and nothing is revealed.
import { tileOf } from './wires';
import {
  actsAsRed,
  blindMayBeRed,
  blindWireOf,
  checkActionTurn,
  endMission,
  handOf,
  seenHandOf,
} from './hand';
import { missionCheckAction } from './missions/modules';
import { fail, ok, type Board, type Check, type GameState, type SeatId } from './types';

export interface RevealRedMove {
  type: 'reveal-red';
}

/** The action's own rule, whoever's turn it is (the turn is checked by `checkRevealRed`). */
export function checkRevealRedRule(board: Board, seat: SeatId): Check {
  const hand = handOf(board, seat);
  if (hand.length === 0) return fail('no-wires');
  if (seenHandOf(board, seat).some(({ slot }) => !actsAsRed(board, slot)))
    return fail('not-all-red');
  if (blindWireOf(board, seat) && !blindMayBeRed(board, seat)) return fail('not-all-red');
  return ok;
}

export function checkRevealRed(board: Board, seat: SeatId, move: RevealRedMove): Check {
  const turn = checkActionTurn(board, seat);
  if (!turn.ok) return turn;
  // A mission rule may refuse it now (mission 18: the indicated seat cuts the card's value).
  const mission = missionCheckAction(board, seat, move);
  return mission.ok ? checkRevealRedRule(board, seat) : mission;
}

/** Reveals the red wires (on a draft; the move must be legal). */
export function revealRed(state: GameState, seat: SeatId): void {
  const wires = handOf(state, seat);
  const blind = blindWireOf(state, seat);
  if (blind && !wires.every(({ slot }) => actsAsRed(state, slot))) {
    state.lastAction = { type: 'reveal-red', seat, wires: [], result: blind.reason };
    endMission(state, blind.reason);
    return;
  }
  for (const { slot } of wires) {
    slot.status = 'revealed';
    // The red marker of that wire's space leaves the Number track (with "?" markers, only the
    // one of this face; wires that merely act as red, mission 11, have none). The face is public
    // once revealed, so this leaks nothing.
    const at = state.markers.findIndex(
      (marker) => marker.color === 'red' && marker.face === slot.face,
    );
    if (tileOf(slot.face).color === 'red' && at >= 0) state.markers.splice(at, 1);
  }
  state.lastAction = { type: 'reveal-red', seat, wires: wires.map(({ id }) => id) };
}

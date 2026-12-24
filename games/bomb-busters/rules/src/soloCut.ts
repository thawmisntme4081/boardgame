// Solo Cut (rulebook page 6): when every wire of a value still uncut is in the active player's
// hand (both stands), they cut them all on their own. Settled with the user: a Solo Cut cuts
// every remaining wire of the value, 2 or 4, never 2 of 4 (Q9); for yellow, the player holds
// every remaining yellow wire, whether 1, 2 or 3 (Q10). "Red" may not be named (Q7). A mission
// module may explode the bomb when the value is named (`onNamed`: a locked value, missions 9, 16).
// The value whose wires act as red (mission 11) may be named (Q62, settled with the user): the
// Solo Cut is accepted as usual (the player holds every remaining wire of it) and the bomb
// explodes (reason `red-wire`), as pointing at one of those wires in a Dual Cut does.
import { cutWires } from './equipment';
import { checkActionTurn, endMission, heldOf, uncutElsewhere } from './hand';
import {
  missionActsAsRed,
  missionCheckAction,
  missionCheckClue,
  missionNamed,
  missionOnNamed,
} from './missions/modules';
import { fail, type Board, type Check, type GameState, type SeatId } from './types';
import { isNamedValue, type NamedValue, type PlayValue } from './wires';

export interface SoloCutMove {
  type: 'solo-cut';
  /** The value cut ("red" is refused: `cannot-name-red`). */
  value: PlayValue;
  /** The clue it is named with (mission 25): the table sees the clue, not the number. */
  clue?: string;
}

/** The Solo Cut's own rules, whoever's turn it is (the turn is checked by `checkSoloCut`). */
export function checkSoloCutRule(board: Board, seat: SeatId, move: SoloCutMove): Check {
  if (move.value === 'red') return fail('cannot-name-red');
  if (!isNamedValue(move.value)) return fail('bad-value');
  if (heldOf(board, seat, move.value).length === 0) return fail('value-not-in-hand');
  // Counted from the public setup and the cut wires, so a view gives the same answer.
  if (uncutElsewhere(board, seat, move.value) > 0) return fail('not-all-in-hand');
  return missionCheckClue(board, move.clue, move.value);
}

export function checkSoloCut(board: Board, seat: SeatId, move: SoloCutMove): Check {
  const turn = checkActionTurn(board, seat);
  if (!turn.ok) return turn;
  // A mission rule may refuse it now (mission 18: only the indicated seat's cut of the value).
  const mission = missionCheckAction(board, seat, move);
  return mission.ok ? checkSoloCutRule(board, seat, move) : mission;
}

/**
 * Cuts every wire of the value in the hand (on a draft; the move must be legal), unless a mission
 * rule explodes the bomb as soon as the value is named (missions 9 and 16: a locked value) or the
 * value's wires act as red (mission 11, Q62: `red-wire`, nothing cut). A number said aloud where the
 * mission forbids it moves the dial first (mission 25, `named`): at the skull nothing is cut.
 */
export function soloCut(state: GameState, seat: SeatId, move: SoloCutMove): void {
  const value = move.value as NamedValue;
  const aloud = missionNamed(state, seat, move);
  const action = {
    type: 'solo-cut' as const,
    seat,
    value,
    ...(move.clue !== undefined && { clue: move.clue }),
    ...(aloud && { aloud }),
  };
  if (aloud === 'skull') {
    state.lastAction = { ...action, wires: [], result: 'detonator' };
    return;
  }
  const exploded = missionOnNamed(state, [value]);
  if (exploded) {
    state.lastAction = { ...action, wires: [], result: exploded };
    endMission(state, exploded);
    return;
  }
  if (typeof value === 'number' && missionActsAsRed(state, value)) {
    state.lastAction = { ...action, wires: [], result: 'red-wire' };
    endMission(state, 'red-wire');
    return;
  }
  const wires = heldOf(state, seat, value).map(({ id }) => id);
  cutWires(state, wires);
  state.lastAction = { ...action, wires };
}

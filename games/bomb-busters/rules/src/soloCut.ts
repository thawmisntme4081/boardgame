// Solo Cut (rulebook page 6): when every wire of a value still uncut is in the active player's
// hand (both stands), they cut them all on their own. Settled with the user: a Solo Cut cuts
// every remaining wire of the value, 2 or 4, never 2 of 4 (Q9); for yellow, the player holds
// every remaining yellow wire, whether 1, 2 or 3 (Q10). "Red" may not be named (Q7). A mission
// module may explode the bomb when the value is named (`onNamed`: a locked value, missions 9, 16).
// The value whose wires act as red (mission 11) may be named (Q62, settled with the user): the
// Solo Cut is accepted as usual (the player holds every remaining wire of it) and the bomb
// explodes (reason `red-wire`), as pointing at one of those wires in a Dual Cut does. The player's
// Constraint cards may refuse it (missions 31 on, `constraints.ts`).
// A player with a wire they do not see (mission 38, `blindWire`) may add it (`blind`) when it could be the one
// wire of the value missing from the others they hold; if it is not, the bomb explodes. Without `blind` that
// wire counts as one elsewhere, whatever it is.
import { checkConstraints } from './constraints';
import { cutWires } from './equipment';
import {
  blindMayBe,
  blindWireOf,
  checkActionTurn,
  endMission,
  heldOf,
  uncutElsewhere,
  valueOf,
} from './hand';
import {
  missionActsAsRed,
  missionCheckAction,
  missionCheckClue,
  missionCheckTada,
  missionNamed,
  missionOnNamed,
} from './missions/modules';
import { fail, slotAt, type Board, type Check, type GameState, type SeatId } from './types';
import { isNamedValue, type NamedValue, type PlayValue } from './wires';

export interface SoloCutMove {
  type: 'solo-cut';
  /** The value cut ("red" is refused: `cannot-name-red`). */
  value: PlayValue;
  /** The clue it is named with (mission 25): the table sees the clue, not the number. */
  clue?: string;
  /** The player adds the wire they do not see (mission 38): it explodes the bomb if it is not of the value. */
  blind?: true;
  /** The player announces the cut with "Ta-da!" (mission 42, `allowsTada`). */
  tada?: true;
}

/** The Solo Cut's own rules, whoever's turn it is (the turn is checked by `checkSoloCut`). */
export function checkSoloCutRule(board: Board, seat: SeatId, move: SoloCutMove): Check {
  if (move.value === 'red') return fail('cannot-name-red');
  if (!isNamedValue(move.value)) return fail('bad-value');
  if (heldOf(board, seat, move.value).length === 0) return fail('value-not-in-hand');
  const constraint = checkConstraints(board, seat, move);
  if (!constraint.ok) return constraint;
  // Counted from the public setup and the cut wires, so a view gives the same answer.
  const elsewhere = uncutElsewhere(board, seat, move.value);
  if (move.blind) {
    if (!blindWireOf(board, seat)) return fail('no-flipped-wire');
    // Every wire left of the value is one the player sees: the other cannot be of it.
    if (!blindMayBe(board, seat, move.value)) return fail('flipped-not-that-value');
  }
  if (elsewhere > (move.blind ? 1 : 0)) return fail('not-all-in-hand');
  return missionCheckClue(board, move.clue, move.value);
}

export function checkSoloCut(board: Board, seat: SeatId, move: SoloCutMove): Check {
  const turn = checkActionTurn(board, seat);
  if (!turn.ok) return turn;
  // A mission rule may refuse it now (mission 18: only the indicated seat's cut of the value).
  const mission = missionCheckAction(board, seat, move);
  if (!mission.ok) return mission;
  const tada = missionCheckTada(board, move.tada);
  return tada.ok ? checkSoloCutRule(board, seat, move) : tada;
}

/**
 * Cuts every wire of the value in the hand (on a draft; the move must be legal), unless a mission
 * rule explodes the bomb as soon as the value is named (missions 9 and 16: a locked value) or the
 * value's wires act as red (mission 11, Q62: `red-wire`, nothing cut). A number said aloud where the
 * mission forbids it moves the dial first (mission 25, `named`): at the skull nothing is cut. The player's
 * blind wire, when added, is cut too, or explodes the bomb with nothing cut (mission 38).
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
    ...(move.tada && { tada: move.tada }),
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
  const blind = move.blind ? blindWireOf(state, seat) : null;
  if (blind && valueOf(slotAt(state, blind.wire)!.slot) !== value) {
    state.lastAction = { ...action, wires: [], result: blind.reason };
    endMission(state, blind.reason);
    return;
  }
  const wires = heldOf(state, seat, value).map(({ id }) => id);
  if (blind) wires.push(blind.wire);
  cutWires(state, wires);
  state.lastAction = { ...action, wires };
}

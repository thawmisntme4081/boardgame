// Dual Cut (rulebook page 5; yellow wires page 6): the active player points at a teammate's
// wire and names its value, a blue number or yellow, that they hold themselves. Right: that wire
// and one of the player's own of the value are cut at their places. Wrong: a red wire explodes
// the bomb; a blue or yellow wire moves the dial one section and gets an Info token with its real
// value (a yellow token for a yellow wire), unless the dial reaches the skull: then the mission
// ends at once with no token (Q17). Settled with the user: "red" may not be named (Q7); a wire
// with an Info token may be pointed at (Q8); the player names in the move which of their own
// wires is cut, used only on success (Q16). With the Double Detector (`detector: 'double'`), a
// second wire of the same teammate is pointed at too: `detector.ts`.
import { checkDoubleDetector, doubleDetector } from './detector';
import { checkActionTurn, endMission, heldOf, valueOf } from './hand';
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
} from './types';
import { isNamedValue, type NamedValue, type PlayValue } from './wires';

export interface DualCutMove {
  type: 'dual-cut';
  /** The teammate's wire pointed at. */
  target: WireId;
  /** The value named ("red" is refused: `cannot-name-red`). */
  value: PlayValue;
  /** The player's own wire of that value, cut if the guess is right. */
  own: WireId;
  /** The Double Detector, once per mission: `second` is the other wire pointed at. */
  detector?: 'double';
  /** With the Double Detector: another wire of the same teammate. */
  second?: WireId;
}

/** The Dual Cut's own rules, whoever's turn it is (the turn is checked by `checkDualCut`). */
export function checkDualCutRule(board: Board, seat: SeatId, move: DualCutMove): Check {
  if (move.value === 'red') return fail('cannot-name-red');
  if (!isNamedValue(move.value)) return fail('bad-value');
  const target = slotAt(board, move.target);
  if (!target) return fail('no-such-wire');
  if (target.seat === seat) return fail('not-a-teammate');
  if (target.slot.status !== 'uncut') return fail('already-cut');
  if (heldOf(board, seat, move.value).length === 0) return fail('value-not-in-hand');
  const own = slotAt(board, move.own);
  if (!own) return fail('no-such-wire');
  if (own.seat !== seat) return fail('not-your-wire');
  if (own.slot.status !== 'uncut') return fail('already-cut');
  if (valueOf(own.slot) !== move.value) return fail('wrong-own-wire');
  if (move.detector === 'double') return checkDoubleDetector(board, seat, move);
  if (move.second !== undefined) return fail('bad-detector');
  return ok;
}

export function checkDualCut(board: Board, seat: SeatId, move: DualCutMove): Check {
  const turn = checkActionTurn(board, seat);
  return turn.ok ? checkDualCutRule(board, seat, move) : turn;
}

/** Plays the cut (on a draft; the move must be legal). The turn passes in `moves.ts`. */
export function dualCut(state: GameState, seat: SeatId, move: DualCutMove): void {
  if (move.detector === 'double') {
    doubleDetector(state, seat, move);
    return;
  }
  const value = move.value as NamedValue;
  const target = slotAt(state, move.target)!;
  const actual = valueOf(target.slot);
  const action = { type: 'dual-cut', seat, target: move.target, value } as const;
  if (actual === value) {
    target.slot.status = 'cut';
    slotAt(state, move.own)!.slot.status = 'cut';
    state.lastAction = { ...action, result: 'cut', own: move.own };
    return;
  }
  if (actual === 'red') {
    state.lastAction = { ...action, result: 'red-wire' };
    endMission(state, 'red-wire');
    return;
  }
  state.dial += 1;
  if (state.dial >= SKULL) {
    state.lastAction = { ...action, result: 'detonator' };
    endMission(state, 'detonator');
    return;
  }
  target.slot.info = actual as NamedValue;
  state.lastAction = { ...action, result: 'info' };
}

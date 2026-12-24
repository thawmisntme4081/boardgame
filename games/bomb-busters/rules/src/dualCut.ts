// Dual Cut (rulebook page 5; yellow wires page 6): the active player points at a teammate's
// wire and names its value, a blue number or yellow, that they hold themselves. Right: that wire
// and one of the player's own of the value are cut at their places. Wrong: a red wire explodes
// the bomb; a blue or yellow wire moves the dial one section and gets an Info token with its real
// value (a yellow token for a yellow wire), unless the dial reaches the skull: then the mission
// ends at once with no token (Q17). Settled with the user: "red" may not be named (Q7); a wire
// with an Info token may be pointed at (Q8); the player names in the move which of their own
// wires is cut, used only on success (Q16).
//
// The cards that change a Dual Cut are named in the move itself, and turn facedown when it is
// played: a detector (`detector`: the Double Detector of the character card with `second`, the
// Triple Detector with `second` and `third`, the Super Detector on `target`'s whole stand), the
// X or Y Ray (`ray`: a second value and the player's own wire of it), or both. The Stabilizer is
// flipped before, with `use-equipment` (`stabilized`). How it all resolves: `detector.ts`, which
// also runs the mission modules' `onNamed` hook (a locked value named explodes the bomb at once,
// missions 9 and 16; the move itself stays legal).
import { checkDetector, resolveDualCut } from './detector';
import { checkCardReady } from './equipment';
import { checkActionTurn, heldOf, valueOf } from './hand';
import { missionCheckAction, missionCheckClue } from './missions/modules';
import {
  fail,
  slotAt,
  type Board,
  type Check,
  type DetectorKind,
  type GameState,
  type SeatId,
  type WireId,
} from './types';
import { isNamedValue, type PlayValue } from './wires';

/** The X or Y Ray's part of a Dual Cut: the second value named and the player's own wire of it. */
export interface RayChoice {
  /** Another value than the move's `value`, held by the player; yellow allowed, not red. */
  value: PlayValue;
  /** The player's own wire of that value, cut if the wire cut is of it. */
  own: WireId;
  /** The clue it is named with instead of the number (mission 25). */
  clue?: string;
}

export interface DualCutMove {
  type: 'dual-cut';
  /**
   * The teammate's wire pointed at (with a detector, the first one; with the Super Detector, any
   * uncut wire of the stand pointed at). With a detector or the X or Y Ray, not a wire that ignores
   * Equipment (mission 20's X wires; the Super Detector skips it).
   */
  target: WireId;
  /** The value named ("red" is refused: `cannot-name-red`). */
  value: PlayValue;
  /**
   * The clue it is named with (mission 25, `checkClue`): the table sees the clue, not the number.
   * Without one there, the number is said aloud.
   */
  clue?: string;
  /** The player's own wire of that value, cut if the guess is right. */
  own: WireId;
  /**
   * A detector: `double` (the character card, once per mission), `triple` (Equipment 3) or
   * `super` (Equipment 5).
   */
  detector?: DetectorKind;
  /** With the Double or Triple Detector: another wire of the same teammate. */
  second?: WireId;
  /** With the Triple Detector: a third wire of the same teammate. */
  third?: WireId;
  /** The X or Y Ray (Equipment 10): the second value named. */
  ray?: RayChoice;
}

/** A value the player names, their own wire of it, and the clue it is named with, if any. */
function checkNamed(
  board: Board,
  seat: SeatId,
  { value, own: ownId, clue }: Pick<DualCutMove, 'value' | 'own' | 'clue'>,
): Check {
  if (value === 'red') return fail('cannot-name-red');
  if (!isNamedValue(value)) return fail('bad-value');
  if (heldOf(board, seat, value).length === 0) return fail('value-not-in-hand');
  const own = slotAt(board, ownId);
  if (!own) return fail('no-such-wire');
  if (own.seat !== seat) return fail('not-your-wire');
  if (own.slot.status !== 'uncut') return fail('already-cut');
  if (valueOf(own.slot) !== value) return fail('wrong-own-wire');
  return missionCheckClue(board, clue, value);
}

/** The X or Y Ray's rules: its card ready, a second value held, different from the first. */
function checkRay(board: Board, seat: SeatId, move: DualCutMove, ray: RayChoice): Check {
  const card = checkCardReady(board, 'x-or-y-ray');
  if (!card.ok) return card;
  if (ray.value === move.value) return fail('same-value');
  return checkNamed(board, seat, ray);
}

/** The Dual Cut's own rules, whoever's turn it is (the turn is checked by `checkDualCut`). */
export function checkDualCutRule(board: Board, seat: SeatId, move: DualCutMove): Check {
  if (move.value === 'red') return fail('cannot-name-red');
  if (!isNamedValue(move.value)) return fail('bad-value');
  const target = slotAt(board, move.target);
  if (!target) return fail('no-such-wire');
  if (target.seat === seat) return fail('not-a-teammate');
  if (target.slot.status !== 'uncut') return fail('already-cut');
  const named = checkNamed(board, seat, move);
  if (!named.ok) return named;
  if (move.ray !== undefined) {
    const ray = checkRay(board, seat, move, move.ray);
    if (!ray.ok) return ray;
  }
  return checkDetector(board, seat, move);
}

export function checkDualCut(board: Board, seat: SeatId, move: DualCutMove): Check {
  const turn = checkActionTurn(board, seat);
  if (!turn.ok) return turn;
  // A mission rule may refuse it now (mission 18: only the indicated seat's cut of the value).
  const mission = missionCheckAction(board, seat, move);
  return mission.ok ? checkDualCutRule(board, seat, move) : mission;
}

/** Plays the cut (on a draft; the move must be legal). The turn passes in `moves.ts`. */
export function dualCut(state: GameState, seat: SeatId, move: DualCutMove): void {
  resolveDualCut(state, seat, move);
}

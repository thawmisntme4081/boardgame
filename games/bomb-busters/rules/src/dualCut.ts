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
// X or Y Ray (`ray`: a second value and the player's own wire of it), or both. The Triple Detector and
// the X or Y Ray may be the player's own character card instead (`personal`, missions 31 on). The Stabilizer is
// flipped before, with `use-equipment` (`stabilized`). How it all resolves: `detector.ts`, which
// also runs the mission modules' `onNamed` hook (a locked value named explodes the bomb at once,
// missions 9 and 16; the move itself stays legal). The player's Constraint cards may refuse it
// (missions 31 on, `constraints.ts`). The player's own wire may be one they do not see (mission 38,
// `blindWire`): then the value is any it may still have, no card may change the cut, and a wrong one
// explodes the bomb; nobody else may point at that wire.
import { checkDetector, resolveDualCut } from './detector';
import { checkPersonalInCut } from './characters';
import { checkConstraints } from './constraints';
import { checkCardReady } from './equipment';
import { blindMayBe, blindWireOf, checkActionTurn, heldOf, isBlind, valueOf } from './hand';
import { missionCheckAction, missionCheckClue, missionCheckTada } from './missions/modules';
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
  /** The player's own character card is used, not the Equipment card. */
  personal?: true;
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
  /** The player's own wire of that value (or their blind one, mission 38), cut if the guess is right. */
  own: WireId;
  /**
   * A detector: `double` (the character card, once per mission), `triple` (Equipment 3) or
   * `super` (Equipment 5).
   */
  detector?: DetectorKind;
  /** With `triple` only: the player's own character card is used, not the Equipment card. */
  personal?: true;
  /** With the Double or Triple Detector: another wire of the same teammate. */
  second?: WireId;
  /** With the Triple Detector: a third wire of the same teammate. */
  third?: WireId;
  /** The X or Y Ray (Equipment 10): the second value named. */
  ray?: RayChoice;
  /** The player announces the cut with "Ta-da!" (mission 42, `allowsTada`). */
  tada?: true;
}

/** A value the player names, their own wire of it, and the clue it is named with, if any. */
function checkNamed(
  board: Board,
  seat: SeatId,
  { value, own: ownId, clue }: Pick<DualCutMove, 'value' | 'own' | 'clue'>,
): Check {
  if (value === 'red') return fail('cannot-name-red');
  if (!isNamedValue(value)) return fail('bad-value');
  // The player's blind wire: its face is never looked at here. A value whose uncut wires are all ones the
  // player sees cannot be its value.
  if (blindWireOf(board, seat)?.wire === ownId) {
    if (!blindMayBe(board, seat, value)) return fail('flipped-not-that-value');
    return missionCheckClue(board, clue, value);
  }
  if (heldOf(board, seat, value).length === 0) return fail('value-not-in-hand');
  const own = slotAt(board, ownId);
  if (!own) return fail('no-such-wire');
  if (own.seat !== seat) return fail('not-your-wire');
  if (own.slot.status !== 'uncut') return fail('already-cut');
  if (valueOf(own.slot) !== value) return fail('wrong-own-wire');
  return missionCheckClue(board, clue, value);
}

/** The X or Y Ray's rules: its card (or the player's own character card) ready, a second value held, different from the first. */
function checkRay(board: Board, seat: SeatId, move: DualCutMove, ray: RayChoice): Check {
  const card = ray.personal
    ? checkPersonalInCut(board, seat, 'x-or-y-ray')
    : checkCardReady(board, 'x-or-y-ray');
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
  // A wire its owner does not see is cut by its owner only (mission 38), and without any card.
  if (isBlind(board, move.target)) return fail('flipped-wire');
  const changed = move.detector !== undefined || move.ray !== undefined;
  const blind = blindWireOf(board, seat)?.wire;
  if (changed && blind && (move.own === blind || move.ray?.own === blind)) {
    return fail('flipped-no-equipment');
  }
  const named = checkNamed(board, seat, move);
  if (!named.ok) return named;
  if (move.ray !== undefined) {
    const ray = checkRay(board, seat, move, move.ray);
    if (!ray.ok) return ray;
  }
  const detector = checkDetector(board, seat, move);
  return detector.ok ? checkConstraints(board, seat, move) : detector;
}

export function checkDualCut(board: Board, seat: SeatId, move: DualCutMove): Check {
  const turn = checkActionTurn(board, seat);
  if (!turn.ok) return turn;
  // A mission rule may refuse it now (mission 18: only the indicated seat's cut of the value).
  const mission = missionCheckAction(board, seat, move);
  if (!mission.ok) return mission;
  const tada = missionCheckTada(board, move.tada);
  return tada.ok ? checkDualCutRule(board, seat, move) : tada;
}

/** Plays the cut (on a draft; the move must be legal). The turn passes in `moves.ts`. */
export function dualCut(state: GameState, seat: SeatId, move: DualCutMove): void {
  resolveDualCut(state, seat, move);
}

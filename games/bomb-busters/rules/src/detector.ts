// The Double Detector (rulebook page 7), the personal equipment on every base character card
// (Q4): once per mission, during a Dual Cut, the active player names a value (yellow allowed) and
// points at 2 wires in one teammate's hand instead of 1. Settled with the user (Q11, Q12):
// - exactly one wire matches: success, it is cut (with the player's own wire); nothing is said
//   about the other one, even when it is red;
// - both match: the teammate chooses the one to cut (`choose-cut`), sharing no details;
// - neither matches: failure, the dial advances 1 space; the teammate chooses which of the two
//   gets the Info token, showing that wire's real value (`choose-info`); when exactly one is red
//   the bomb does not explode and the token must go on the other wire, but the teammate is still
//   asked (user decision 2026-12-21), so nobody can tell from the prompt whether a wire was red;
//   a choice of the red wire is refused (`info-on-red`); when both are red the bomb explodes;
//   when the dial reaches the skull the mission ends with no token.
// While an answer is pending nothing else may happen; the turn passes once it is given.
import { endMission, valueOf } from './hand';
import {
  SKULL,
  fail,
  ok,
  parseWireId,
  slotAt,
  type Board,
  type Check,
  type GameState,
  type LastAction,
  type SeatId,
  type WireId,
} from './types';
import type { NamedValue, PlayValue } from './wires';

/** The teammate's answer when both wires match: the wire to cut (one of the two). */
export interface ChooseCutMove {
  type: 'choose-cut';
  wire: WireId;
}

/** The teammate's answer when neither wire matches: the wire for the Info token. */
export interface ChooseInfoMove {
  type: 'choose-info';
  wire: WireId;
}

export type AnswerMove = ChooseCutMove | ChooseInfoMove;

/** The part of a Dual Cut the Double Detector reads. */
interface DetectorCut {
  target: WireId;
  value: PlayValue;
  own: WireId;
  detector?: 'double';
  second?: WireId;
}

/**
 * The Double Detector's own rules for a Dual Cut whose target already passed the plain checks:
 * the seat's card not used yet, and a second wire, another uncut wire of the same teammate.
 */
export function checkDoubleDetector(board: Board, seat: SeatId, move: DetectorCut): Check {
  if (move.second === undefined) return fail('bad-detector');
  const character = board.characters[seat];
  if (!character || character.equipment !== 'double-detector' || character.used) {
    return fail('detector-used');
  }
  if (move.second === move.target) return fail('same-wire');
  const second = slotAt(board, move.second);
  if (!second) return fail('no-such-wire');
  if (second.seat !== parseWireId(move.target)?.seat) return fail('not-same-teammate');
  if (second.slot.status !== 'uncut') return fail('already-cut');
  return ok;
}

/** The answer's own rules (the caller checks that an answer is pending). */
export function checkAnswer(board: Board, seat: SeatId, move: { type: string }): Check {
  const pending = board.pending;
  if (!pending) return fail('no-answer-pending');
  if (seat !== pending.seat || (move.type !== 'choose-cut' && move.type !== 'choose-info')) {
    return fail('answer-first');
  }
  if (pending.prompt !== move.type) return fail('wrong-answer');
  const wire = (move as AnswerMove).wire;
  if (!pending.wires.includes(wire)) return fail('not-pointed');
  // Exactly one red wire: the token goes on the other one (the teammate sees their own faces).
  if (move.type === 'choose-info' && valueOf(slotAt(board, wire)!.slot) === 'red') {
    return fail('info-on-red');
  }
  return ok;
}

type DetectorAction = Extract<LastAction, { type: 'dual-cut' }>;

/** The last action of a Double Detector, before its result. */
const detectorAction = (
  seat: SeatId,
  wires: readonly [WireId, WireId],
  value: NamedValue,
): Omit<DetectorAction, 'result'> => ({
  type: 'dual-cut',
  seat,
  target: wires[0],
  value,
  detector: 'double',
  second: wires[1],
});

/** Success: `wire` and the player's own wire are cut. */
function cutWire(
  state: GameState,
  action: Omit<DetectorAction, 'result'>,
  wire: WireId,
  own: WireId,
) {
  slotAt(state, wire)!.slot.status = 'cut';
  slotAt(state, own)!.slot.status = 'cut';
  state.lastAction = { ...action, result: 'cut', own, wire };
}

/** Failure below the skull: the dial advances and `wire` gets an Info token with its value. */
function infoOn(state: GameState, action: Omit<DetectorAction, 'result'>, wire: WireId) {
  state.dial += 1;
  const slot = slotAt(state, wire)!.slot;
  slot.info = valueOf(slot) as NamedValue;
  state.lastAction = { ...action, result: 'info', wire };
}

/**
 * Plays a Double Detector (on a draft; the move must be legal): the card turns facedown, then
 * either the cut resolves at once or the teammate's answer is pending (`state.pending`).
 */
export function doubleDetector(state: GameState, seat: SeatId, move: DetectorCut): void {
  state.characters[seat]!.used = true;
  const value = move.value as NamedValue;
  const wires: [WireId, WireId] = [move.target, move.second!];
  const actual = wires.map((id) => valueOf(slotAt(state, id)!.slot));
  const action = detectorAction(seat, wires, value);
  const pending = (prompt: 'choose-cut' | 'choose-info') => {
    state.pending = {
      seat: parseWireId(move.target)!.seat,
      by: seat,
      wires,
      value,
      prompt,
      own: move.own,
    };
  };
  const matching = wires.filter((_, i) => actual[i] === value);
  if (matching.length === 2) return pending('choose-cut');
  if (matching.length === 1) return cutWire(state, action, matching[0]!, move.own);
  const notRed = wires.filter((_, i) => actual[i] !== 'red');
  if (notRed.length === 0) {
    state.lastAction = { ...action, result: 'red-wire' };
    endMission(state, 'red-wire');
    return;
  }
  if (state.dial + 1 >= SKULL) {
    state.dial += 1;
    state.lastAction = { ...action, result: 'detonator' };
    endMission(state, 'detonator');
    return;
  }
  // With exactly one red wire the teammate is asked too, the red one refused (`checkAnswer`).
  pending('choose-info');
}

/** Plays the teammate's answer (on a draft; it must be legal). The turn passes in `moves.ts`. */
export function answer(state: GameState, move: AnswerMove): void {
  const pending = state.pending!;
  state.pending = null;
  const action = detectorAction(pending.by, pending.wires, pending.value);
  if (move.type === 'choose-cut') cutWire(state, action, move.wire, pending.own);
  else infoOn(state, action, move.wire);
}

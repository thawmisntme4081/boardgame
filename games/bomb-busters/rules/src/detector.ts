// The detectors and how every Dual Cut resolves. A detector points at several wires of one
// teammate instead of 1: the Double Detector (rulebook page 7, the personal equipment on every
// base character card, Q4: 2 wires, yellow allowed), the Triple Detector (Equipment 3: 3 wires,
// not yellow) and the Super Detector (Equipment 5: every uncut wire of one of the teammate's
// stands, not yellow); "works like the Double Detector" with that many wires. The X or Y Ray
// (Equipment 10) names a second value, yellow allowed, both held by the active player; alone it
// points at 1 wire, and it combines with any detector "to indicate 2 values along with several
// wires" (page 6). With the Triple or Super Detector neither value may be yellow (each card's
// condition holds). Settled with the user (Q11, Q12), for any number of wires pointed at and
// either value named:
// - exactly one wire matches: success, it is cut (with the player's own wire of its value);
//   nothing is said about the others, even when one is red;
// - 2 or more match: the teammate chooses the one to cut among them (`choose-cut`), sharing no
//   details (the player's own wire cut is the one of the chosen wire's value);
// - none matches: failure, the dial advances 1 space; with 2 or more wires the teammate chooses
//   which one gets the Info token, showing that wire's real value (`choose-info`), never a red
//   one (`info-on-red`), and is asked even when only one is not red (user decision 2026-12-21),
//   so nobody can tell from the prompt whether a wire was red; when every wire pointed at is red
//   the bomb explodes; when the dial reaches the skull the mission ends with no token.
// The Stabilizer (Equipment 9, `stabilized`, flipped before the action): no dial move on a
// failure and no explosion on red wires; a wrong blue or yellow wire still gets its Info token
// (red has none, so red wires only get nothing: `red-stabilized`).
// The Triple Detector and the X or Y Ray may also be the active player's own character card (`personal`,
// `characters.ts`; missions 31 on): the same rules, but the character card turns facedown.
// While an answer is pending nothing else may happen; the turn passes once it is given.
// A mission module may explode the bomb as soon as the values are named (`onNamed`: a value the
// Sequence card locks, missions 9 and 16), before any wire is looked at and whatever the
// Stabilizer.
// A wire that acts as red (mission 11's value, `actsAsRed`; Q37) is a red wire for all of the
// above: it never matches, even when its value is named (naming it stays allowed, so a miss on
// other wires is an ordinary failure), pointed at alone or with only such wires it explodes the
// bomb (`red-stabilized` with the Stabilizer), and it never gets the Info token.
// A mission module may change a failure (`onFailedCut`, once not every wire pointed at is red): the
// bomb explodes at once, before the skull and any prompt, with no token (mission 14: the rookie's
// failed cut, whatever the Stabilizer), or the token shows another value than the wire's (mission
// 17: on Rhett's wire, the value stated, Q51, Q53; with a detector Rhett still chooses the wire as
// the owner). With the X or Y Ray on Rhett's wires Rhett also chooses which of the two values the
// token shows (Q66): the `choose-info` answer carries it (`value`), and Rhett is asked even when
// the X or Y Ray points at a single wire (the pending answer then has no detector).
// A Constraint card may change a failure (missions 31 on, `constrainedFailure`): with H, the active
// player's or the owner's, no token is placed and the owner is asked nothing; with the active player's
// L the dial advances 2. The explosions above stay as they are.
// When the player's own wire is one they do not see (mission 38's flipped wire, `blindWire`), the cut has no
// card and is right only if both wires are of the value named: any other result explodes the bomb at once
// with the module's reason (the mission refuses such a cut while the Stabilizer is on).
// A wire that ignores Equipment (mission 20's X wires, `ignoresEquipment`; Q73) may not be pointed
// at with a detector or the X or Y Ray (`ignores-equipment`); the Super Detector skips it among the
// wires of the stand, and is refused on a stand with no other uncut wire. The player's own wire of
// the value is not pointed at, so it may be such a wire.
// A mission module may act when the values are named, before anything else (`named`, mission 25): a
// number said aloud moves the dial 1 (the cut then resolves as usual), and at the skull the mission is
// over, no wire is looked at (the cards named are used all the same). A value named with a clue is
// kept with the clue in the state and left out of the views, so what reads the values named works on
// either through `namedValues` (`naming.ts`).
import type { DualCutMove } from './dualCut';
import { checkPersonalInCut, markCharacterReady, markCharacterUsed } from './characters';
import { constrainedFailure, type ConstrainedFailure } from './constraints';
import {
  checkCardReady,
  cutWires,
  markCardReady,
  markCardUsed,
  type EquipmentId,
} from './equipment';
import { actsAsRed, blindWireOf, endMission, ignoresEquipment, infoTokenOf, valueOf } from './hand';
import { missionNamed, missionOnFailedCut, missionOnNamed } from './missions/modules';
import { namedValues } from './naming';
import {
  SKULL,
  fail,
  ok,
  parseWireId,
  slotAt,
  wireId,
  type Aloud,
  type Board,
  type Check,
  type DetectorKind,
  type GameState,
  type LastAction,
  type PendingDetector,
  type SeatId,
  type StatePendingDetector,
  type WireId,
} from './types';
import type { NamedValue } from './wires';

/** The teammate's answer when 2 or more wires match: the wire to cut (a matching one). */
export interface ChooseCutMove {
  type: 'choose-cut';
  wire: WireId;
}

/** The teammate's answer when no wire matches: the wire for the Info token (not a red one). */
export interface ChooseInfoMove {
  type: 'choose-info';
  wire: WireId;
  /**
   * The value the token shows, only when the owner chooses it among the values named (mission 17:
   * Rhett after the X or Y Ray, Q66; `infoChoices`); refused otherwise (`no-info-value`).
   */
  value?: NamedValue;
}

export type AnswerMove = ChooseCutMove | ChooseInfoMove;

/** The Equipment card of each detector that is one (the Double Detector is a character card). */
export const DETECTOR_CARDS: Record<
  Exclude<DetectorKind, 'double'>,
  Extract<EquipmentId, 'triple-detector' | 'super-detector'>
> = {
  triple: 'triple-detector',
  super: 'super-detector',
};

/** Another wire pointed at by a detector: uncut, of the same teammate as `target`, not repeated. */
function checkPointedWire(
  board: Board,
  target: WireId,
  id: WireId | undefined,
  before: readonly WireId[],
): Check {
  if (id === undefined) return fail('bad-detector');
  if (before.includes(id)) return fail('same-wire');
  const found = slotAt(board, id);
  if (!found) return fail('no-such-wire');
  if (found.seat !== parseWireId(target)?.seat) return fail('not-same-teammate');
  if (found.slot.status !== 'uncut') return fail('already-cut');
  return ok;
}

/**
 * The detector's own rules for a Dual Cut whose target, values and own wires already passed the
 * plain checks: no detector and no other wire; the Double Detector's card unused and a `second`
 * wire; the Triple Detector's card (or the player's own, `personal`) ready, `second` and `third`; the Super Detector's card ready and
 * no other wire (it points at `target`'s whole stand); the other wires uncut, of the same
 * teammate, all different; no yellow named with the Triple or Super Detector; then, with a detector
 * or the X or Y Ray, no wire pointed at that ignores Equipment.
 */
export function checkDetector(board: Board, seat: SeatId, move: DualCutMove): Check {
  const detector = checkDetectorRule(board, seat, move);
  if (!detector.ok || (move.detector === undefined && move.ray === undefined)) return detector;
  const pointed = pointedWires(board, move);
  // The Super Detector has skipped those wires already: something must be left.
  return pointed.length > 0 && !pointed.some((wire) => ignoresEquipment(board, wire))
    ? ok
    : fail('ignores-equipment');
}

/** `checkDetector` without the wires that ignore Equipment. */
function checkDetectorRule(board: Board, seat: SeatId, move: DualCutMove): Check {
  const { detector, target, second, third, personal } = move;
  if (personal && detector !== 'triple') return fail('bad-detector');
  if (detector === undefined) {
    return second === undefined && third === undefined ? ok : fail('bad-detector');
  }
  if (detector === 'double') {
    if (second === undefined || third !== undefined) return fail('bad-detector');
    const character = board.characters[seat];
    if (character?.equipment !== 'double-detector') return fail('no-detector');
    if (character.used) return fail('detector-used');
    return checkPointedWire(board, target, second, [target]);
  }
  if (detector !== 'triple' && detector !== 'super') return fail('bad-detector');
  const wires = detector === 'triple' ? 3 : 1;
  if ((second !== undefined) !== wires > 1 || (third !== undefined) !== wires > 2) {
    return fail('bad-detector');
  }
  const card = personal
    ? checkPersonalInCut(board, seat, 'triple-detector')
    : checkCardReady(board, DETECTOR_CARDS[detector]);
  if (!card.ok) return card;
  if (move.value === 'yellow' || move.ray?.value === 'yellow') return fail('detector-no-yellow');
  if (detector === 'super') return ok;
  const other = checkPointedWire(board, target, second, [target]);
  return other.ok ? checkPointedWire(board, target, third, [target, second!]) : other;
}

/**
 * The wires a Dual Cut points at (the move must have passed its checks): `target`, then `second`
 * and `third`; for the Super Detector every uncut wire of `target`'s stand, left to right, but those
 * that ignore Equipment.
 */
export function pointedWires(board: Board, move: DualCutMove): WireId[] {
  if (move.detector === 'super') {
    const place = parseWireId(move.target)!;
    const stand = board.stands[place.seat]?.[place.stand - 1] ?? [];
    return stand.flatMap((slot, p) => {
      const id = wireId(place.seat, place.stand, p + 1);
      return slot.status === 'uncut' && !ignoresEquipment(board, id) ? [id] : [];
    });
  }
  return [move.target, move.second, move.third].filter((id): id is WireId => id !== undefined);
}

/** The detector answer's own rules (the caller checks that a detector is pending). */
export function checkAnswer(board: Board, seat: SeatId, move: { type: string }): Check {
  const pending = board.pending;
  if (!pending || pending.kind === 'swap') return fail('no-answer-pending');
  const answers = ['choose-cut', 'choose-info', 'choose-swap'];
  if (seat !== pending.seat || !answers.includes(move.type)) return fail('answer-first');
  if (pending.prompt !== move.type) return fail('wrong-answer');
  const wire = (move as AnswerMove).wire;
  if (!pending.wires.includes(wire)) return fail('not-pointed');
  // The teammate sees their own faces, so these read the same on their view.
  const slot = slotAt(board, wire)!.slot;
  const actual = valueOf(slot);
  const red = actsAsRed(board, slot);
  const matches = !red && namedValues(pending).some((value) => value === actual);
  if (move.type === 'choose-cut' && !matches) {
    return fail('not-a-match');
  }
  if (move.type === 'choose-info' && red) return fail('info-on-red');
  if (move.type === 'choose-info') {
    const choices = infoChoices(board, pending);
    const chosen = (move as ChooseInfoMove).value;
    if (choices === null) return chosen === undefined ? ok : fail('no-info-value');
    return chosen !== undefined && choices.includes(chosen) ? ok : fail('choose-info-value');
  }
  return ok;
}

/**
 * The values the answering owner chooses the Info token's among, after a failed Dual Cut (mission
 * 17: Rhett after the X or Y Ray, Q66), or `null` when the token's value is not theirs to choose.
 * Reads only the `Board`, so the teammate's view gives the same answer.
 */
export function infoChoices(board: Board, pending: PendingDetector): NamedValue[] | null {
  const rule = missionOnFailedCut(board, {
    by: pending.by,
    owner: pending.seat,
    values: namedValues(pending),
  });
  return rule && 'choose' in rule ? rule.choose : null;
}

type DualCutAction = Extract<LastAction, { type: 'dual-cut' }>;
type ActionBase = Omit<DualCutAction, 'result'>;

/** What a Dual Cut named, as its last action shows it and its answer needs it. */
interface Named {
  detector?: DetectorKind;
  /** The Triple Detector, the X or Y Ray: the active player's own character card. */
  personal?: true;
  rayPersonal?: true;
  second?: WireId;
  third?: WireId;
  /** The values named, `value` first, then the X or Y Ray's. */
  values: NamedValue[];
  /** The active player's own wire of each value, in the same order (never in a view). */
  owns: WireId[];
  /** The clues the values were named with (mission 25). */
  clue?: string;
  rayClue?: string;
  /** A number was said aloud (mission 25). */
  aloud?: Aloud;
  /** Announced with "Ta-da!" (mission 42). */
  tada?: true;
}

/** The last action of a Dual Cut, before its result; `target` is the first wire pointed at. */
function actionOf(
  state: GameState,
  seat: SeatId,
  pointed: readonly WireId[],
  named: Named,
): ActionBase {
  const { detector, second, third, values, clue, rayClue, aloud, tada } = named;
  const { personal, rayPersonal } = named;
  return {
    type: 'dual-cut',
    seat,
    target: pointed[0]!,
    value: values[0]!,
    ...(detector && { detector, pointed: [...pointed] }),
    ...(personal && { personal }),
    ...(rayPersonal && { rayPersonal }),
    ...(second && { second }),
    ...(third && { third }),
    ...(values[1] !== undefined && { ray: values[1] }),
    ...(clue !== undefined && { clue }),
    ...(rayClue !== undefined && { rayClue }),
    ...(aloud && { aloud }),
    ...(tada && { tada }),
    ...(state.stabilized && { stabilized: true as const }),
  };
}

/** Success: `wire` and the player's own wire of its value are cut. */
function cutWire(state: GameState, action: ActionBase, named: Named, wire: WireId) {
  const actual = valueOf(slotAt(state, wire)!.slot) as NamedValue;
  const own = named.owns[named.values.indexOf(actual)]!;
  cutWires(state, [wire, own]);
  state.lastAction = { ...action, result: 'cut', own, ...(action.detector && { wire }) };
}

/** A failed Dual Cut of `action` on `owner`'s wires, as the mission modules' `onFailedCut` sees it. */
const failedCut = (action: ActionBase, owner: SeatId) => ({
  by: action.seat,
  owner,
  values: namedValues(action),
});

/** Advances the dial for a failure (not with the Stabilizer), no further than the skull. */
function advance(state: GameState, steps: number): void {
  if (!state.stabilized) state.dial = Math.min(SKULL, state.dial + steps);
}

/** The Constraint card that moved the dial further (L; not under the Stabilizer), for the last action. */
const dialCardOf = (state: GameState, { dialCard }: ConstrainedFailure) =>
  dialCard && !state.stabilized ? { dialCard } : {};

/**
 * Failure: the dial advances (not with the Stabilizer) and `wire` gets an Info
 * token with its real value (or the mission's token for it, `infoTokenOf`: mission 21's parity,
 * mission 24's count; none for a value with 4 wires on the stand: `noToken`, nothing is placed),
 * unless a mission rule says it shows another (mission 17: the value stated, or the one the owner
 * `chosen` among those named) or a Constraint card allows no token (H: nothing then says which wire).
 */
function infoOn(state: GameState, action: ActionBase, wire: WireId, chosen?: NamedValue) {
  const { seat: owner, slot } = slotAt(state, wire)!;
  const failure = constrainedFailure(state, action.seat, owner);
  advance(state, failure.steps);
  // The dial may have moved while the teammate was asked (mission 30's reports): at the skull the bomb
  // explodes, with no token.
  if (state.dial >= SKULL) {
    state.lastAction = { ...action, result: 'detonator', ...dialCardOf(state, failure) };
    endMission(state, 'detonator');
    return;
  }
  if (failure.tokenCard) {
    state.lastAction = {
      ...action,
      result: 'info',
      noToken: true,
      tokenCard: failure.tokenCard,
      ...dialCardOf(state, failure),
    };
    return;
  }
  const rule = missionOnFailedCut(state, failedCut(action, owner));
  let token = infoTokenOf(state, wire);
  if (rule && 'info' in rule) token = rule.info;
  else if (rule && 'choose' in rule) token = chosen ?? rule.choose[0]!;
  if (token !== null) slot.info = token;
  state.lastAction = {
    ...action,
    result: 'info',
    ...(token === null && { noToken: true as const }),
    ...dialCardOf(state, failure),
    ...(action.detector && { wire }),
  };
}

/**
 * Plays a Dual Cut (on a draft; the move must be legal): the cards it names turn facedown (the
 * character card for the Double Detector and a personal card, the Equipment cards for the others
 * and the X or Y Ray, each logged but the Double Detector), then either the cut resolves at once or the teammate's answer is pending
 * (`state.pending`).
 */
export function resolveDualCut(state: GameState, seat: SeatId, move: DualCutMove): void {
  const { detector, ray } = move;
  const aloud = missionNamed(state, seat, move);
  const personal = move.personal && { personal: true as const };
  const rayPersonal = ray?.personal && { personal: true as const };
  if (detector === 'double' || personal || rayPersonal) markCharacterUsed(state, seat);
  if (detector && detector !== 'double') {
    if (!personal) markCardUsed(state, seat, DETECTOR_CARDS[detector]);
    state.equipmentLog.push({ card: DETECTOR_CARDS[detector], seat, ...personal });
  }
  if (ray) {
    if (!rayPersonal) markCardUsed(state, seat, 'x-or-y-ray');
    state.equipmentLog.push({ card: 'x-or-y-ray', seat, ...rayPersonal });
  }
  const pointed = pointedWires(state, move);
  const named: Named = {
    ...(detector && { detector }),
    ...personal,
    ...(rayPersonal && { rayPersonal: true as const }),
    ...(move.second && { second: move.second }),
    ...(move.third && { third: move.third }),
    values: [move.value, ...(ray ? [ray.value] : [])] as NamedValue[],
    owns: [move.own, ...(ray ? [ray.own] : [])],
    ...(move.clue !== undefined && { clue: move.clue }),
    ...(ray?.clue !== undefined && { rayClue: ray.clue }),
    ...(aloud && { aloud }),
    ...(move.tada && { tada: move.tada }),
  };
  const action = actionOf(state, seat, pointed, named);
  // Saying a number aloud took the dial to the skull: the mission is over, no wire is looked at.
  if (aloud === 'skull') {
    state.lastAction = { ...action, result: 'detonator' };
    return;
  }
  // A mission rule may explode the bomb as soon as the values are named (missions 9 and 16: a
  // locked value), whatever the wires; the cards named are used all the same.
  const exploded = missionOnNamed(state, named.values);
  if (exploded) {
    state.lastAction = { ...action, result: exploded };
    endMission(state, exploded);
    return;
  }
  const slots = pointed.map((id) => slotAt(state, id)!.slot);
  // A wire that acts as red (red, or mission 11's value) never matches.
  const red = slots.map((slot) => actsAsRed(state, slot));
  const matching = pointed.filter(
    (_, i) => !red[i] && named.values.includes(valueOf(slots[i]!) as NamedValue),
  );
  const blind = blindWireOf(state, seat);
  if (blind && move.own === blind.wire) {
    const own = slotAt(state, blind.wire)!.slot;
    const right = !actsAsRed(state, own) && valueOf(own) === move.value && matching.length === 1;
    if (right) return cutWire(state, action, named, matching[0]!);
    state.lastAction = { ...action, result: blind.reason };
    endMission(state, blind.reason);
    return;
  }
  if (matching.length === 1) return cutWire(state, action, named, matching[0]!);
  const ask = (prompt: 'choose-cut' | 'choose-info') => {
    state.pending = {
      kind: 'detector',
      seat: parseWireId(move.target)!.seat,
      by: seat,
      ...(detector && { detector }),
      ...personal,
      ...(rayPersonal && { rayPersonal: true as const }),
      wires: pointed,
      value: named.values[0]!,
      ...(named.values[1] !== undefined && { ray: named.values[1], rayOwn: named.owns[1]! }),
      ...(named.clue !== undefined && { clue: named.clue }),
      ...(named.rayClue !== undefined && { rayClue: named.rayClue }),
      ...(aloud && { aloud }),
      ...(named.tada && { tada: named.tada }),
      prompt,
      own: move.own,
      ...(named.second && { second: named.second }),
      ...(named.third && { third: named.third }),
    };
  };
  if (matching.length > 1) return ask('choose-cut');
  if (red.every(Boolean)) {
    if (state.stabilized) {
      state.lastAction = { ...action, result: 'red-stabilized' };
      return;
    }
    state.lastAction = { ...action, result: 'red-wire' };
    endMission(state, 'red-wire');
    return;
  }
  // A mission rule may explode the bomb on a failure (mission 14: the rookie's cut), at once.
  const owner = parseWireId(move.target)!.seat;
  const rule = missionOnFailedCut(state, failedCut(action, owner));
  if (rule && 'explode' in rule) {
    state.lastAction = { ...action, result: rule.explode };
    endMission(state, rule.explode);
    return;
  }
  const failure = constrainedFailure(state, seat, owner);
  if (!state.stabilized && state.dial + failure.steps >= SKULL) {
    advance(state, failure.steps);
    state.lastAction = { ...action, result: 'detonator', ...dialCardOf(state, failure) };
    endMission(state, 'detonator');
    return;
  }
  // With 2 or more wires the teammate is asked, a red one refused (`checkAnswer`); so is an owner
  // who chooses the token's value (mission 17: Rhett after the X or Y Ray, Q66), even for 1 wire. With
  // no token to place (Constraint card H) nobody is asked.
  if (failure.tokenCard) return infoOn(state, action, pointed[0]!);
  if (pointed.length > 1 || (rule && 'choose' in rule)) return ask('choose-info');
  infoOn(state, action, pointed[0]!);
}

/** Plays the teammate's answer (on a draft; it must be legal). The turn passes in `moves.ts`. */
export function answer(state: GameState, move: AnswerMove): void {
  const pending = state.pending as StatePendingDetector;
  state.pending = null;
  const named: Named = {
    ...(pending.detector && { detector: pending.detector }),
    ...(pending.personal && { personal: true as const }),
    ...(pending.rayPersonal && { rayPersonal: true as const }),
    ...(pending.second && { second: pending.second }),
    ...(pending.third && { third: pending.third }),
    values: [pending.value, ...(pending.ray !== undefined ? [pending.ray] : [])],
    owns: [pending.own, ...(pending.rayOwn ? [pending.rayOwn] : [])],
    ...(pending.clue !== undefined && { clue: pending.clue }),
    ...(pending.rayClue !== undefined && { rayClue: pending.rayClue }),
    ...(pending.aloud && { aloud: pending.aloud }),
    ...(pending.tada && { tada: pending.tada }),
  };
  const action = actionOf(state, pending.by, pending.wires, named);
  if (move.type === 'choose-cut') cutWire(state, action, named, move.wire);
  else infoOn(state, action, move.wire, move.value);
}

/**
 * Cancels the teammate's pending answer, if any (on a draft; mission 30's stops, Q99): nothing is cut
 * nor swapped, no token is placed and the dial does not move, the character card or the Equipment
 * cards of the unfinished action are ready again, and the turn stays where it is (a Stabilizer
 * flipped this turn stays on). The Equipment log, which only grows, keeps its entries. Returns who
 * had caused it, or `null` when nothing was pending.
 */
export function cancelAnswer(state: GameState): SeatId | null {
  const pending = state.pending;
  if (!pending) return null;
  state.pending = null;
  if (pending.kind === 'swap') {
    if (pending.personal) markCharacterReady(state, pending.by);
    else markCardReady(state, 'walkie-talkies');
    return pending.by;
  }
  const { detector, personal, rayPersonal } = pending;
  if (detector === 'double' || personal || rayPersonal) markCharacterReady(state, pending.by);
  if (detector && detector !== 'double' && !personal) {
    markCardReady(state, DETECTOR_CARDS[detector]);
  }
  if (pending.ray !== undefined && !rayPersonal) markCardReady(state, 'x-or-y-ray');
  return pending.by;
}

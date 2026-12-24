// Using an Equipment card (rulebook page 6; Bomb Busters 05): `use-equipment { card, params }`,
// from any seat, at the moments the card's text allows, once per card, only once the card is
// unlocked. It is not an action: the turn does not pass (unless the card's effect says so), and a
// player may use several cards in a row. While a teammate's answer is pending nothing may happen
// (Q12: `checkMove` refuses with `answer-first` before reaching here). Two players using a card at
// the same moment: the first move the server receives wins, the second is refused
// (`equipment-used`), as Pandemic's event cards.
//
// The moments:
// - `any-time`: any seated player, whoever's turn it is, during play;
// - `your-turn`: only the seat whose turn it is;
// - `start-of-turn`: the seat whose turn it is, before its action. Every action ends the turn
//   (`afterAction` passes it), and the one that does not at once, a Double Detector waiting for an
//   answer, blocks every move: so while it is your turn and no answer is pending, you have not
//   acted yet this turn, which is what "before a Dual Cut" needs.
//
// A new character's General Radar and Walkie-Talkies (missions 31 on, `characters.ts`) are used with
// the same move and `personal: true`: the card's checks and effect, but its owner's character card
// turns facedown, at the character's own moment (`CHARACTER_MOMENTS`).
//
// Each card's own rules are an entry of `EQUIPMENT_EFFECTS` (its choices in `params`, its
// `check`, `apply` and the `moves` listed by `legalMoves`); a card without one is refused with
// `equipment-not-ready`. The Triple and Super Detectors and the X or Y Ray are not used with this
// move but named in a `dual-cut` (`dualCut.ts`, `detector.ts`): `use-in-dual-cut`.
import {
  CHARACTER_CARDS,
  CHARACTER_MOMENTS,
  characterOf,
  checkCharacterReady,
  markCharacterUsed,
} from './characters';
import { checkConstrainedCard } from './constraints';
import {
  DUAL_CUT_CARDS,
  EQUIPMENT,
  FALSE_BOTTOM,
  checkCardReady,
  markCardUsed,
  type EquipmentId,
} from './equipment';
import {
  coffeeMug,
  emergencyBatteries,
  generalRadar,
  labelEqual,
  labelNotEqual,
  postIt,
  rewinder,
  stabilizer,
} from './equipmentEffects';
import { missionCheckEquipment } from './missions/modules';
import {
  NEW_CHARACTERS,
  fail,
  type Board,
  type Check,
  type GameState,
  type SeatId,
  type WireId,
} from './types';
import { walkieTalkies } from './walkieTalkies';

/** No choices (the placeholder of a card whose effect is not written yet). */
export type NoParams = Record<string, never>;

/** A Label card's 2 adjacent wires of the user's own stand. */
export interface LabelParams {
  wires: [WireId, WireId];
}

/**
 * Each card's choices in its `use-equipment` move. Every card starts with none; the card's task
 * replaces its entry (and its schema in `definition.ts`).
 */
export interface EquipmentParams {
  'label-not-equal': LabelParams;
  /**
   * The user's uncut wire put facedown in front of `with`, the teammate who then chooses the wire
   * they give back (`choose-swap`).
   */
  'walkie-talkies': { give: WireId; with: SeatId };
  /** Never used with `use-equipment`: named in a `dual-cut` (`detector: 'triple'`). */
  'triple-detector': NoParams;
  'post-it': { wire: WireId };
  /** Never used with `use-equipment`: named in a `dual-cut` (`detector: 'super'`). */
  'super-detector': NoParams;
  rewinder: NoParams;
  /** One or two used character cards, by their seat. */
  'emergency-batteries': { characters: SeatId[] };
  /** `clue`: the clue the number is asked with (mission 25), instead of saying it. */
  'general-radar': { value: number; clue?: string };
  /** Flipped before the action: no choice. */
  stabilizer: NoParams;
  /** Never used with `use-equipment`: named in a `dual-cut` (`ray`). */
  'x-or-y-ray': NoParams;
  /** The seat that plays next. */
  'coffee-mug': { next: SeatId };
  'label-equal': LabelParams;
}

/** Using card `K`, with its choices. */
export interface UseEquipmentMoveOf<K extends EquipmentId> {
  type: 'use-equipment';
  card: K;
  params: EquipmentParams[K];
  /** The user's own character card is used, not the Equipment card (missions 31 on, `characters.ts`). */
  personal?: true;
}

/**
 * False Bottom named in a `use-equipment`: always refused (`instant-effect`), since the game
 * plays it itself as soon as it unlocks (`cutWires`).
 */
export interface UseFalseBottomMove {
  type: 'use-equipment';
  card: typeof FALSE_BOTTOM;
  params: NoParams;
}

/** Using any Equipment card: a union discriminated by `card`. */
export type UseEquipmentMove =
  { [K in EquipmentId]: UseEquipmentMoveOf<K> }[EquipmentId] | UseFalseBottomMove;

/** One card's own rules, after the common ones (on the board, unlocked, unused, its moment). */
export interface EquipmentEffect<K extends EquipmentId> {
  /** Whether the choices are allowed. Reads only the `Board`, so a view gives the same answer. */
  check(board: Board, seat: SeatId, move: UseEquipmentMoveOf<K>): Check;
  /**
   * Plays the card (on a draft; the move is legal). The card is already facedown. The turn does
   * not pass unless the effect changes it.
   */
  apply(state: GameState, seat: SeatId, move: UseEquipmentMoveOf<K>): void;
  /**
   * The moves `legalMoves` lists for `seat` (each is checked afterwards): every choice, or a
   * sample when there are too many.
   */
  moves(board: Board, seat: SeatId): UseEquipmentMoveOf<K>[];
}

/** Each card's effect (the Dual Cut cards have none: they are named in a `dual-cut`). */
export const EQUIPMENT_EFFECTS: { [K in EquipmentId]?: EquipmentEffect<K> } = {
  'label-not-equal': labelNotEqual,
  'label-equal': labelEqual,
  'post-it': postIt,
  rewinder,
  'emergency-batteries': emergencyBatteries,
  'coffee-mug': coffeeMug,
  'general-radar': generalRadar,
  stabilizer,
  'walkie-talkies': walkieTalkies,
};

/** The effect of `card`, or `undefined` while it is not written. */
export const effectOf = <K extends EquipmentId>(card: K): EquipmentEffect<K> | undefined =>
  EQUIPMENT_EFFECTS[card] as EquipmentEffect<K> | undefined;

/** Whether `seat` may use `move`'s card now (the caller checks the phase, the seat, Q12). */
export function checkUseEquipment(board: Board, seat: SeatId, move: UseEquipmentMove): Check {
  // An instant effect: nobody uses it, the game plays it when it unlocks (Q36).
  if (move.card === FALSE_BOTTOM) return fail('instant-effect');
  const ready = move.personal
    ? checkCharacterReady(board, seat, move.card)
    : checkCardReady(board, move.card);
  if (!ready.ok) return ready;
  if (board.phase !== 'playing') return fail('not-playing');
  // A mission rule may refuse the card (mission 18: General Radar is run by the game only).
  const mission = missionCheckEquipment(board, seat, move);
  if (!mission.ok) return mission;
  // So may the user's Constraint card (missions 31 on: G, and H for the Post-It).
  const constraint = checkConstrainedCard(board, seat, move.personal ? 'character' : move.card);
  if (!constraint.ok) return constraint;
  // The detectors and the X or Y Ray are named in the Dual Cut itself (`dualCut.ts`).
  if (DUAL_CUT_CARDS.includes(move.card)) return fail('use-in-dual-cut');
  const character = move.personal ? characterOf(move.card) : null;
  const moment = character ? CHARACTER_MOMENTS[character] : EQUIPMENT[move.card].moment;
  if (moment !== 'any-time' && board.turn !== seat) return fail('not-your-turn');
  const effect = effectOf(move.card);
  if (!effect) return fail('equipment-not-ready');
  return (effect as EquipmentEffect<EquipmentId>).check(board, seat, move);
}

/**
 * Uses the card (on a draft; the move must be legal): it (or the user's character card) turns
 * facedown, then its effect.
 */
export function playEquipment(state: GameState, seat: SeatId, move: UseEquipmentMove): void {
  if (move.card === FALSE_BOTTOM) throw new Error('instant-effect');
  if (move.personal) markCharacterUsed(state, seat);
  else markCardUsed(state, seat, move.card);
  (effectOf(move.card) as EquipmentEffect<EquipmentId>).apply(state, seat, move);
}

/**
 * The Equipment moves `seat` could make now, before the checks: each unlocked, unused card on the
 * board whose effect is written, with its effect's choices, then the same for its own character card.
 */
export function equipmentCandidates(board: Board, seat: SeatId): UseEquipmentMove[] {
  const movesOf = (card: EquipmentId): UseEquipmentMove[] => {
    const effect = effectOf(card) as EquipmentEffect<EquipmentId> | undefined;
    return (effect?.moves(board, seat) ?? []) as UseEquipmentMove[];
  };
  const cards = board.equipment.flatMap((onBoard) =>
    onBoard.id === FALSE_BOTTOM || onBoard.used || !onBoard.unlocked ? [] : movesOf(onBoard.id),
  );
  const own = NEW_CHARACTERS.map((character) => CHARACTER_CARDS[character])
    .filter((card) => checkCharacterReady(board, seat, card).ok)
    .flatMap(movesOf)
    .map((move) => ({ ...move, personal: true }) as UseEquipmentMove);
  return [...cards, ...own];
}

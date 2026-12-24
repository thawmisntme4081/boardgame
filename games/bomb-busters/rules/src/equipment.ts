// The Equipment cards (rulebook pages 4, 6; the 12 cards' texts read from the user's photo,
// settled in Bomb Busters 05): their data, the cards a mission puts on the board, and their
// unlocking. A card is usable once 2 blue wires of its value are cut (the first time; Q21), used
// once by anyone at the moments its text allows (`equipmentUse.ts`), then lies facedown. The
// cards on the board, and whether each is unlocked or used, are open to every player.
//
// False Bottom (no number) comes with the Surprise boxes (mission 9 on, Q19 (A), Q24): in the draw
// of a mission whose `EquipmentSetup` says so and that deals 2 yellow wires or more (Q35), it
// unlocks once 2 yellow wires are cut and is played at once (Q36, an instant effect, never with
// `use-equipment`): 2 numbered cards from the rest of the deck (hidden, `equipmentDeck`) join the
// board, locked or unlocked by the wires already cut (`cutWires`).
//
// A mission module may add a condition to unlocking (`unlock`: mission 12's Number card on each
// card, whose pair must be cut too) and put its pieces on the cards False Bottom brings
// (`equipmentAdded`).
import { cutCount } from './hand';
import type { EquipmentSetup } from './missions';
import { missionAfterCut, missionEquipmentAdded, missionUnlock } from './missions/modules';
import {
  fail,
  ok,
  slotAt,
  type Aloud,
  type Board,
  type Check,
  type GameState,
  type PerSeat,
  type SeatId,
  type WireId,
} from './types';

/**
 * When a card may be used: `any-time` by any player, even outside their turn; `your-turn` by the
 * active player during their turn; `start-of-turn` by the active player before their action;
 * `instant` by nobody: the game plays it as soon as it unlocks (False Bottom).
 */
export type EquipmentMoment = 'any-time' | 'your-turn' | 'start-of-turn' | 'instant';

/**
 * What a card does, by kind: `token` puts a token in front of wires, `dial` moves the detonator
 * dial, `turn` changes who plays next, `radar` asks every player a question, `detector` changes
 * a Dual Cut or the Double Detectors, `swap` moves wires between stands, `draw` brings more
 * Equipment cards into play (False Bottom).
 */
export type EquipmentKind = 'token' | 'dial' | 'turn' | 'radar' | 'detector' | 'swap' | 'draw';

export const EQUIPMENT_IDS = [
  'label-not-equal',
  'walkie-talkies',
  'triple-detector',
  'post-it',
  'super-detector',
  'rewinder',
  'emergency-batteries',
  'general-radar',
  'stabilizer',
  'x-or-y-ray',
  'coffee-mug',
  'label-equal',
] as const;
export type EquipmentId = (typeof EQUIPMENT_IDS)[number];

export interface EquipmentCard {
  id: EquipmentId;
  /** The number in the top-left corner: 2 cut blue wires of it unlock the card. */
  value: number;
  /** The card's name as printed (US edition), for reference; the client shows its own texts. */
  name: string;
  moment: EquipmentMoment;
  kind: EquipmentKind;
}

const card = (
  id: EquipmentId,
  value: number,
  name: string,
  moment: EquipmentMoment,
  kind: EquipmentKind,
): EquipmentCard => ({ id, value, name, moment, kind });

/** The 12 numbered cards, by id (the texts are in the phase 05 file, "Settled"). */
export const EQUIPMENT: Record<EquipmentId, EquipmentCard> = {
  'label-not-equal': card('label-not-equal', 1, 'Label ≠', 'any-time', 'token'),
  'walkie-talkies': card('walkie-talkies', 2, 'Walkie-Talkies', 'any-time', 'swap'),
  'triple-detector': card('triple-detector', 3, 'Triple Detector', 'your-turn', 'detector'),
  'post-it': card('post-it', 4, 'Post-It', 'any-time', 'token'),
  'super-detector': card('super-detector', 5, 'Super Detector', 'your-turn', 'detector'),
  rewinder: card('rewinder', 6, 'Rewinder', 'any-time', 'dial'),
  // It flips used character cards faceup, so their personal equipment works again.
  'emergency-batteries': card(
    'emergency-batteries',
    7,
    'Emergency Batteries',
    'any-time',
    'detector',
  ),
  'general-radar': card('general-radar', 8, 'General Radar', 'any-time', 'radar'),
  stabilizer: card('stabilizer', 9, 'Stabilizer', 'start-of-turn', 'detector'),
  'x-or-y-ray': card('x-or-y-ray', 10, 'X or Y Ray', 'your-turn', 'detector'),
  'coffee-mug': card('coffee-mug', 11, 'Coffee Mug', 'your-turn', 'turn'),
  'label-equal': card('label-equal', 12, 'Label =', 'any-time', 'token'),
};

for (const id of EQUIPMENT_IDS) {
  if (EQUIPMENT[id].id !== id) throw new Error(`equipment ${id}: wrong id`);
}
if (new Set(EQUIPMENT_IDS.map((id) => EQUIPMENT[id].value)).size !== EQUIPMENT_IDS.length) {
  throw new Error('equipment: two cards share a value');
}

export const isEquipmentId = (id: unknown): id is EquipmentId =>
  typeof id === 'string' && (EQUIPMENT_IDS as readonly string[]).includes(id);

/** The 13th Equipment card (Surprise boxes, mission 9 on): no number. */
export const FALSE_BOTTOM = 'false-bottom';

/** A card that may lie on the board: a numbered card, or False Bottom. */
export type BoardCardId = EquipmentId | typeof FALSE_BOTTOM;

/** A card's data as the board shows it: False Bottom has no value. */
export interface BoardCard {
  id: BoardCardId;
  /** The number in the top-left corner; `null` for False Bottom. */
  value: number | null;
  /** The card's name as printed (US edition), for reference; the client shows its own texts. */
  name: string;
  moment: EquipmentMoment;
  kind: EquipmentKind;
}

/**
 * False Bottom: "Take 2 Equipment cards and put them in the game with the others. Depending on the
 * wire values already cut, it is possible for these cards to be used immediately." Instant effect.
 */
export const FALSE_BOTTOM_CARD: BoardCard = {
  id: FALSE_BOTTOM,
  value: null,
  name: 'False Bottom',
  moment: 'instant',
  kind: 'draw',
};

/** The data of any card on the board. */
export const boardCardOf = (id: BoardCardId): BoardCard =>
  id === FALSE_BOTTOM ? FALSE_BOTTOM_CARD : EQUIPMENT[id];

/** Where a card lies in the board's row: by value, False Bottom last. */
const boardOrder = (id: BoardCardId): number => boardCardOf(id).value ?? EQUIPMENT_IDS.length + 1;

/** An Equipment card on the board (open to every player). */
export interface BoardEquipment {
  id: BoardCardId;
  /**
   * 2 blue wires of its value have been cut (False Bottom: 2 yellow wires): usable (it stays so).
   */
  unlocked: boolean;
  /** Used: the card lies facedown. */
  used: boolean;
  /**
   * The Number card lying on it (mission 12, module `red-tape`): its pair must be cut too before
   * the card unlocks; `discarded` once that pair is cut.
   */
  number?: { value: number; discarded: boolean };
  /**
   * Who used it; `null` while unused. False Bottom, which the game plays itself, names the active
   * player whose cut unlocked it.
   */
  usedBy: SeatId | null;
}

/** How many blue wires of a card's value (yellow wires for False Bottom) unlock it. */
export const UNLOCK_CUTS = 2;

/** How many cards False Bottom brings into play. */
export const FALSE_BOTTOM_DRAW = 2;

/**
 * The cards a mission deals from the deck already shuffled with the seed (`createGame`): none,
 * or one per player, the first cards of the deck, a card whose value is in `redraw` (mission 3: 11
 * and 12) discarded and replaced by the next one; `board` sorted by value (False Bottom last).
 * `deck` is the rest, in order, for False Bottom's draw: the numbered cards only, the discarded
 * ones left out (so a card the mission discards is replaced in False Bottom's draw too, Q61).
 */
export function dealEquipment(
  setup: EquipmentSetup,
  players: number,
  shuffled: readonly BoardCardId[],
): { board: BoardEquipment[]; deck: EquipmentId[] } {
  if (setup.kind === 'none') return { board: [], deck: [] };
  const kept = shuffled.filter((id) => {
    const value = boardCardOf(id).value;
    return value === null || !setup.redraw.includes(value);
  });
  const board = kept
    .slice(0, players)
    .sort((a, b) => boardOrder(a) - boardOrder(b))
    .map((id): BoardEquipment => ({ id, unlocked: false, used: false, usedBy: null }));
  const deck = kept.slice(players).filter((id): id is EquipmentId => id !== FALSE_BOTTOM);
  return { board, deck };
}

/** The cards a mission puts on the board (page 4; Q2): see `dealEquipment`. */
export const equipmentOnBoard = (
  setup: EquipmentSetup,
  players: number,
  shuffled: readonly BoardCardId[],
): BoardEquipment[] => dealEquipment(setup, players, shuffled).board;

/**
 * The cards a mission shuffles for its draw: the 12 numbered ones, and False Bottom when the
 * mission's setup puts it in the deck and deals 2 yellow wires or more (Q35: with fewer it could
 * never unlock).
 */
export function equipmentDeckFor(setup: EquipmentSetup, yellowDealt: number): BoardCardId[] {
  const falseBottom = setup.kind === 'per-player' && setup.falseBottom === true;
  return falseBottom && yellowDealt >= UNLOCK_CUTS
    ? [...EQUIPMENT_IDS, FALSE_BOTTOM]
    : [...EQUIPMENT_IDS];
}

/**
 * The cards played as part of a Dual Cut (named in the `dual-cut` move, never with
 * `use-equipment`): the Triple and Super Detectors and the X or Y Ray.
 */
export const DUAL_CUT_CARDS: readonly EquipmentId[] = [
  'triple-detector',
  'super-detector',
  'x-or-y-ray',
];

/** Whether `card` is on the board, unlocked and unused (open data, so a view answers the same). */
export function checkCardReady(board: Board, card: EquipmentId): Check {
  const onBoard = board.equipment.find((entry) => entry.id === card);
  if (!onBoard) return fail('not-on-board');
  if (onBoard.used) return fail('equipment-used');
  if (!onBoard.unlocked) return fail('equipment-locked');
  return ok;
}

/** Turns `card` facedown, used by `seat` (on a draft; the card must be ready). */
export function markCardUsed(state: GameState, seat: SeatId, card: BoardCardId): void {
  const onBoard = state.equipment.find((entry) => entry.id === card)!;
  onBoard.used = true;
  onBoard.usedBy = seat;
}

/** Turns `card` faceup again (on a draft): the action it was used for was canceled (mission 30). */
export function markCardReady(state: GameState, card: BoardCardId): void {
  const onBoard = state.equipment.find((entry) => entry.id === card)!;
  onBoard.used = false;
  onBoard.usedBy = null;
}

/**
 * Unlocks every card whose value now has 2 cut blue wires, and False Bottom once 2 yellow wires
 * are cut (Q35), when the mission's modules allow it too (`unlock`, asked for every locked card
 * so each module moves its pieces) (on a draft).
 */
export function unlockEquipment(state: GameState): void {
  for (const onBoard of state.equipment) {
    if (onBoard.unlocked) continue;
    const allowed = missionUnlock(state, onBoard);
    const value = boardCardOf(onBoard.id).value;
    if (allowed && cutCount(state, value ?? 'yellow') >= UNLOCK_CUTS) onBoard.unlocked = true;
  }
}

/** Puts cards on the board, in the row's order (by value, False Bottom last) (on a draft). */
export function addToBoard(state: GameState, cards: readonly BoardEquipment[]): void {
  state.equipment = [...state.equipment, ...cards].sort(
    (a, b) => boardOrder(a.id) - boardOrder(b.id),
  );
}

/**
 * False Bottom, played as soon as it unlocks (Q36; on a draft): it turns facedown, the next 2
 * cards of the hidden deck (shuffled with the seed at setup, so drawn at random) join the board,
 * the mission's modules put their pieces on them (`equipmentAdded`: mission 12's Number cards),
 * then every card whose wires are already cut unlocks. Logged with the cards added and the active
 * player, whose cut unlocked it (every cut happens on someone's turn).
 */
function playFalseBottom(state: GameState): void {
  const card = state.equipment.find((entry) => entry.id === FALSE_BOTTOM);
  if (!card || !card.unlocked || card.used) return;
  // Every cut happens on someone's turn; the Captain stands in should none be active.
  const seat = state.turn ?? state.captain;
  markCardUsed(state, seat, FALSE_BOTTOM);
  const added = state.equipmentDeck.splice(0, FALSE_BOTTOM_DRAW);
  const cards = added.map((id): BoardEquipment => ({
    id,
    unlocked: false,
    used: false,
    usedBy: null,
  }));
  addToBoard(state, cards);
  missionEquipmentAdded(state, cards);
  state.equipmentLog.push({ card: FALSE_BOTTOM, seat, added });
  unlockEquipment(state);
}

/**
 * Cuts wires at their places (on a draft; each must be in a hand), runs the mission modules'
 * `afterCut` hooks, and unlocks the Equipment cards this brings into play, playing False Bottom at
 * once if it unlocks. Every cut of the game goes through here: Dual Cut, Double Detector, Solo
 * Cut, and the Equipment that cuts.
 */
export function cutWires(state: GameState, wires: readonly WireId[]): void {
  for (const id of wires) slotAt(state, id)!.slot.status = 'cut';
  missionAfterCut(state, wires);
  unlockEquipment(state);
  playFalseBottom(state);
}

/**
 * A "≠" or "=" token (Label cards), public: it lies in front of 2 adjacent wires of one stand, as
 * the owner put it (so it says only what the card's rule says). `wires` are in stand order.
 */
export interface LabelToken {
  kind: 'not-equal' | 'equal';
  seat: SeatId;
  wires: [WireId, WireId];
}

/**
 * What an Equipment card did, as every player saw it at the table, in the order played (public).
 * A client shows a toast for each entry it has not seen (the log only grows).
 */
export type EquipmentLogEntry =
  | { card: 'label-not-equal' | 'label-equal'; seat: SeatId; wires: [WireId, WireId] }
  | { card: 'post-it'; seat: SeatId; wire: WireId }
  | { card: 'rewinder'; seat: SeatId }
  | { card: 'emergency-batteries'; seat: SeatId; characters: SeatId[] }
  | { card: 'coffee-mug'; seat: SeatId; next: SeatId }
  /**
   * The Walkie-Talkies, logged once both wires changed stands: `seat` used the card and swapped
   * with `with`; `gave` is `seat`'s wire, `got` the teammate's, each from its place before the
   * swap to its place after it (places only, never values). `personal`: `seat`'s own character card.
   */
  | {
      card: 'walkie-talkies';
      seat: SeatId;
      with: SeatId;
      gave: { from: WireId; to: WireId };
      got: { from: WireId; to: WireId };
      personal?: true;
    }
  /**
   * A card that changes a Dual Cut: the detectors and the X or Y Ray are logged with the Dual Cut
   * that used them (its wires and result are in `lastAction`), the Stabilizer when it is flipped.
   * `personal`: `seat`'s own character card, not the Equipment card.
   */
  | {
      card: 'triple-detector' | 'super-detector' | 'x-or-y-ray' | 'stabilizer';
      seat: SeatId;
      personal?: true;
    }
  /**
   * `answers[seat][stand]`: that stand has an uncut blue wire of `value` (stands from 0). `value` is
   * missing in a view when it was named with `clue` (mission 25); `aloud`: the number was said aloud
   * (`skull`: the bomb exploded, nobody answered, `answers` is empty). `personal`: `seat`'s own
   * character card.
   */
  | {
      card: 'general-radar';
      seat: SeatId;
      value?: number;
      clue?: string;
      aloud?: Aloud;
      personal?: true;
      answers: PerSeat<boolean[]>;
    }
  /**
   * False Bottom played itself once 2 yellow wires were cut, on `seat`'s turn: the cards it put
   * on the board.
   */
  | { card: typeof FALSE_BOTTOM; seat: SeatId; added: EquipmentId[] };

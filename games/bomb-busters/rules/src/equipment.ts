// The Equipment cards (rulebook pages 4, 6; the 12 cards' texts read from the user's photo,
// settled in Bomb Busters 05): their data, the cards a mission puts on the board, and their
// unlocking. A card is usable once 2 blue wires of its value are cut (the first time; Q21), used
// once by anyone at the moments its text allows (`equipmentUse.ts`), then lies facedown. The
// cards on the board, and whether each is unlocked or used, are open to every player.
//
// False Bottom (no number) comes only with the Surprise boxes (mission 9 on, Q24): not here.
import { cutCount } from './hand';
import type { EquipmentSetup } from './missions';
import {
  fail,
  ok,
  slotAt,
  type Board,
  type Check,
  type GameState,
  type PerSeat,
  type SeatId,
  type WireId,
} from './types';

/**
 * When a card may be used: `any-time` by any player, even outside their turn; `your-turn` by the
 * active player during their turn; `start-of-turn` by the active player before their action.
 */
export type EquipmentMoment = 'any-time' | 'your-turn' | 'start-of-turn';

/**
 * What a card does, by kind: `token` puts a token in front of wires, `dial` moves the detonator
 * dial, `turn` changes who plays next, `radar` asks every player a question, `detector` changes
 * a Dual Cut or the Double Detectors, `swap` moves wires between stands.
 */
export type EquipmentKind = 'token' | 'dial' | 'turn' | 'radar' | 'detector' | 'swap';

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
  // It flips used character cards faceup, so their Double Detectors work again.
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

/** An Equipment card on the board (open to every player). */
export interface BoardEquipment {
  id: EquipmentId;
  /** 2 blue wires of its value have been cut: usable (it stays so). */
  unlocked: boolean;
  /** Used: the card lies facedown. */
  used: boolean;
  /** Who used it; `null` while unused. */
  usedBy: SeatId | null;
}

/** How many blue wires of a card's value must be cut to unlock it. */
export const UNLOCK_CUTS = 2;

/**
 * The cards a mission puts on the board (page 4; Q2), from the deck already shuffled with the
 * seed (`createGame`): none, or one per player, the first cards of the deck, a card whose value is
 * in `redraw` (mission 3: 11 and 12) discarded and replaced by the next one. Sorted by value.
 */
export function equipmentOnBoard(
  setup: EquipmentSetup,
  players: number,
  shuffled: readonly EquipmentId[],
): BoardEquipment[] {
  if (setup.kind === 'none') return [];
  return shuffled
    .filter((id) => !setup.redraw.includes(EQUIPMENT[id].value))
    .slice(0, players)
    .sort((a, b) => EQUIPMENT[a].value - EQUIPMENT[b].value)
    .map((id) => ({ id, unlocked: false, used: false, usedBy: null }));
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
export function markCardUsed(state: GameState, seat: SeatId, card: EquipmentId): void {
  const onBoard = state.equipment.find((entry) => entry.id === card)!;
  onBoard.used = true;
  onBoard.usedBy = seat;
}

/** Unlocks every card whose value now has 2 cut blue wires (on a draft). */
export function unlockEquipment(state: GameState): void {
  for (const onBoard of state.equipment) {
    if (!onBoard.unlocked && cutCount(state, EQUIPMENT[onBoard.id].value) >= UNLOCK_CUTS) {
      onBoard.unlocked = true;
    }
  }
}

/**
 * Cuts wires at their places (on a draft; each must be in a hand) and unlocks the Equipment cards
 * this brings into play. Every cut of the game goes through here: Dual Cut, Double Detector, Solo
 * Cut, and the Equipment that cuts.
 */
export function cutWires(state: GameState, wires: readonly WireId[]): void {
  for (const id of wires) slotAt(state, id)!.slot.status = 'cut';
  unlockEquipment(state);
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
   * swap to its place after it (places only, never values).
   */
  | {
      card: 'walkie-talkies';
      seat: SeatId;
      with: SeatId;
      gave: { from: WireId; to: WireId };
      got: { from: WireId; to: WireId };
    }
  /**
   * A card that changes a Dual Cut: the detectors and the X or Y Ray are logged with the Dual Cut
   * that used them (its wires and result are in `lastAction`), the Stabilizer when it is flipped.
   */
  | { card: 'triple-detector' | 'super-detector' | 'x-or-y-ray' | 'stabilizer'; seat: SeatId }
  /** `answers[seat][stand]`: that stand has an uncut blue wire of `value` (stands from 0). */
  | { card: 'general-radar'; seat: SeatId; value: number; answers: PerSeat<boolean[]> };

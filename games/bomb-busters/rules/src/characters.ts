// The new characters (Bomb Busters 09; Q102-Q108): from mission 31 on an expert may hold one of 4
// character cards instead of the Double Detector (picked in `missions/characterPick.ts`). Each is the
// Equipment card of the same name as a personal power, once per mission: its owner uses it with
// `personal: true`, in a Dual Cut (`dualCut.ts`, `detector.ts`: the Triple Detector, the X or Y Ray) or
// with `use-equipment` (`equipmentUse.ts`: General Radar, the Walkie-Talkies). The character card then
// lies facedown instead of an Equipment card; the Equipment card of the same name is another card
// (Q106).
import type { BoardCardId, EquipmentId, EquipmentMoment } from './equipment';
import type { UseEquipmentMove } from './equipmentUse';
import { missionCheckEquipment } from './missions/modules';
import {
  NEW_CHARACTERS,
  fail,
  ok,
  type Board,
  type Check,
  type GameState,
  type NewCharacter,
  type SeatId,
} from './types';

/** The Equipment card each new character works like. */
export const CHARACTER_CARDS: Record<NewCharacter, EquipmentId> = {
  'triple-detector': 'triple-detector',
  'xy-ray': 'x-or-y-ray',
  'general-radar': 'general-radar',
  'walkie-talkies': 'walkie-talkies',
};

/**
 * When a new character's power may be used: as its card (`EQUIPMENT`) for the detectors; the personal
 * General Radar and Walkie-Talkies may be used at any time (the user's answer, 2026-12-24).
 */
export const CHARACTER_MOMENTS: Record<NewCharacter, EquipmentMoment> = {
  'triple-detector': 'your-turn',
  'xy-ray': 'your-turn',
  'general-radar': 'any-time',
  'walkie-talkies': 'any-time',
};

/** The new character that works like `card`, or `null` when none does. */
export const characterOf = (card: BoardCardId): NewCharacter | null =>
  NEW_CHARACTERS.find((character) => CHARACTER_CARDS[character] === card) ?? null;

/**
 * Whether `seat`'s own character card works like `card` and is still unused (open data, so a view
 * answers the same).
 */
export function checkCharacterReady(board: Board, seat: SeatId, card: BoardCardId): Check {
  const character = board.characters[seat];
  if (!character || character.equipment !== characterOf(card)) return fail('not-your-character');
  return character.used ? fail('character-used') : ok;
}

/**
 * Whether `seat` may name its own Triple Detector or X or Y Ray in a Dual Cut: its card is ready and
 * the mission does not refuse it that Equipment (Q108: what forbids the cards forbids the personal
 * ones too).
 */
export function checkPersonalInCut(
  board: Board,
  seat: SeatId,
  card: 'triple-detector' | 'x-or-y-ray',
): Check {
  const ready = checkCharacterReady(board, seat, card);
  if (!ready.ok) return ready;
  const move: UseEquipmentMove = { type: 'use-equipment', card, params: {}, personal: true };
  return missionCheckEquipment(board, seat, move);
}

/** Turns `seat`'s character card facedown (on a draft). */
export function markCharacterUsed(state: GameState, seat: SeatId): void {
  state.characters[seat]!.used = true;
}

/** Turns `seat`'s character card faceup again (on a draft): its action was canceled (mission 30). */
export function markCharacterReady(state: GameState, seat: SeatId): void {
  state.characters[seat]!.used = false;
}

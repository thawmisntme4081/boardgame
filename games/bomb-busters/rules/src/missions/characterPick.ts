// The character pick (module `character-pick`; Q102-Q107), before the setup Info tokens of every
// mission from 31 on (but 34): one after the other, clockwise from the Captain's left, each expert but
// the Captain keeps their Double Detector or takes one of the 4 new characters instead (`pick-character
// { card }`), one of each existing (`character-taken`). All in the open. The Captain keeps the Captain
// card and its Double Detector (Q103). Every deal starts with a new pick (Q155). What each character
// does: `characters.ts`.
import {
  NEW_CHARACTERS,
  clockwiseFrom,
  fail,
  ok,
  type Board,
  type Check,
  type NewCharacter,
  type PerSeat,
  type SeatId,
} from '../types';
import type { MissionModule } from './modules';

/** The card an expert plays with: the Double Detector they were dealt, or a new character. */
export type CharacterChoice = 'double-detector' | NewCharacter;

/** Every choice of the pick step, the card to keep first. */
export const CHARACTER_CHOICES: readonly CharacterChoice[] = ['double-detector', ...NEW_CHARACTERS];

export interface PickCharacterMove {
  type: 'pick-character';
  card: CharacterChoice;
}

/** The open data. */
export interface CharacterPickData {
  /** The experts who pick, in turn order (everyone but the Captain). */
  order: SeatId[];
  /** What each expert who has picked chose. */
  picks: PerSeat<CharacterChoice>;
}

/** The expert who picks now (on a state or a view), or `null` when no pick is due. */
export function pickingSeat(board: Board): SeatId | null {
  const data = board.missionData['character-pick'];
  if (board.phase !== 'info' || !data) return null;
  return data.order.find((seat) => data.picks[seat] === undefined) ?? null;
}

/** Whether an expert has already taken the new character `card` (never the Double Detector). */
export const characterTaken = (board: Board, card: CharacterChoice): boolean =>
  card !== 'double-detector' &&
  Object.values(board.missionData['character-pick']?.picks ?? {}).includes(card);

/** Whether `seat` may pick `card` now (on a state or a view: open data only). */
export function checkPickCharacter(board: Board, seat: SeatId, card: CharacterChoice): Check {
  const picking = pickingSeat(board);
  if (picking === null) return fail('no-pick-due');
  if (picking !== seat) return fail('not-your-turn');
  return characterTaken(board, card) ? fail('character-taken') : ok;
}

export const characterPickModule: MissionModule<'character-pick'> = {
  id: 'character-pick',
  setup(state) {
    const order = clockwiseFrom(state.seats, state.captain).slice(1);
    state.missionData['character-pick'] = { order, picks: {} };
  },
  setupStep(board) {
    const seat = pickingSeat(board);
    return seat && { seat, prompt: 'pick-character' };
  },
  checkMove: (board, seat, move) =>
    move.type === 'pick-character' ? checkPickCharacter(board, seat, move.card) : null,
  playMove(state, seat, move) {
    if (move.type !== 'pick-character') return;
    state.missionData['character-pick']!.picks[seat] = move.card;
    state.characters[seat]!.equipment = move.card;
    state.lastAction = { type: 'pick-character', seat, card: move.card };
  },
  moves: (board, seat) =>
    pickingSeat(board) === seat
      ? CHARACTER_CHOICES.map((card) => ({ type: 'pick-character', card }))
      : [],
};

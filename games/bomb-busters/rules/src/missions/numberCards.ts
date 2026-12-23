// The Number cards (first Surprise box, Q26): a deck of 12 cards, values 1 to 12, used by several
// mission modules (the Sequence card's a, b, c; mission 11's red value; mission 12's cards on the
// Equipment; missions 15 and 18's decks). Each module shuffles its own deck in its `setup` hook,
// after the deal and the Equipment draw, so a seed deals the same wires and cards with or without
// it; the cards still facedown stay in `missionSecret` (their order is never in a view).
import { shuffle } from '../shuffle';
import type { GameState } from '../types';
import { BLUE_VALUES } from '../wires';

/** The 12 Number cards, by value. */
export const NUMBER_CARDS: readonly number[] = BLUE_VALUES;

/** The Number deck shuffled with the state's seeded RNG (on a draft: the RNG moves on). */
export function shuffleNumberCards(state: GameState): number[] {
  const deck = shuffle(NUMBER_CARDS, state.rngState);
  state.rngState = deck.rngState;
  return deck.items;
}

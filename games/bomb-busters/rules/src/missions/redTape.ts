// Mission 12's red tape (module `red-tape`; Q42, Q43): one Number card lies faceup on each
// Equipment card in play (`BoardEquipment.number`), drawn from the shuffled Number deck after the
// Equipment draw, so no two cards show the same value. A card unlocks once 2 wires of its own value
// (False Bottom: 2 yellow wires) and 2 wires of its Number card's value are cut, in any order
// (`unlock`); the Number card is discarded as soon as its pair is cut, and one pair counts for
// every card it matches (any cut counts, as Q28). A Number card equal to its card's own value: the
// one pair is both (Q43). False Bottom's 2 new cards take the next Number cards of the deck when
// they join the board (`equipmentAdded`), discarded at once if their pair is already cut.
//
// The Number cards on the Equipment cards are open; the deck left stays hidden in `missionSecret`.
import type { BoardEquipment } from '../equipment';
import { cutCount } from '../hand';
import type { GameState } from '../types';
import type { MissionModule } from './modules';
import { shuffleNumberCards } from './numberCards';

/** How many cut wires of a Number card's value discard it (a pair, as an Equipment card's own). */
const PAIR = 2;

/** The Number cards left in the deck, in their shuffled order (hidden). */
export interface RedTapeSecret {
  deck: number[];
}

/** Puts the next Number card of the deck on each card (on a draft). */
function coverCards(state: GameState, cards: readonly BoardEquipment[]): void {
  const secret = state.missionSecret['red-tape'];
  if (!secret) return;
  for (const card of cards) {
    const value = secret.deck.shift();
    if (value !== undefined) card.number = { value, discarded: false };
  }
}

export const redTapeModule: MissionModule<'red-tape'> = {
  id: 'red-tape',
  setup(state) {
    state.missionSecret['red-tape'] = { deck: shuffleNumberCards(state) };
    coverCards(state, state.equipment);
  },
  equipmentAdded: coverCards,
  unlock(state, card) {
    const number = card.number;
    if (!number) return true;
    if (!number.discarded && cutCount(state, number.value) >= PAIR) number.discarded = true;
    return number.discarded;
  },
};

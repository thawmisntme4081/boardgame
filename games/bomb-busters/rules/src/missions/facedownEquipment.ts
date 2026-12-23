// Mission 15's facedown Equipment (module `facedown-equipment`; Q49, Q50): the Equipment cards
// are drawn as usual but lie facedown, nobody may look at them, and they never unlock by the usual
// 2-wire rule. The 12 Number cards are shuffled into a deck and its top card is turned faceup.
// When the 4 wires of the faceup Number card are all cut (by any means, `afterCut`), the leftmost
// facedown card flips: it joins the board's cards unlocked, usable at once and once, whatever its
// number; then the next Number card is turned faceup, and one whose 4 wires are already cut is
// discarded and replaced, with no card gained. Once no facedown card is left (or the deck is
// empty) the Number cards do nothing more.
//
// Hidden information: until it flips, a card's id is only in `missionSecret` (with the deck's
// order), never in `equipment` nor in any view; the open data says how many cards are facedown,
// the faceup Number card, how many cards the deck has left, and a log of every flip and discard
// (for the client's toasts).
import { addToBoard, type BoardCardId } from '../equipment';
import { cutCount, inPlayCount } from '../hand';
import { shuffle } from '../shuffle';
import type { GameState, SeatId } from '../types';
import type { MissionModule } from './modules';
import { shuffleNumberCards } from './numberCards';

/** What the Number cards did, in order (public; the log only grows). */
export type FacedownEvent =
  /** The faceup Number card's wires were all cut on `seat`'s turn: `card` flipped. */
  | { kind: 'flip'; number: number; card: BoardCardId; seat: SeatId }
  /** A Number card turned faceup with its wires already cut: discarded, no card gained. */
  | { kind: 'discard'; number: number };

/** The open data: never a facedown card's id. */
export interface FacedownData {
  /** How many Equipment cards still lie facedown (left of the board's faceup ones). */
  facedown: number;
  /** The faceup Number card; `null` once the Number cards do nothing more. */
  card: number | null;
  /** How many Number cards are left facedown in the deck. */
  deck: number;
  log: FacedownEvent[];
}

/** The hidden data: the facedown cards, leftmost first, and the deck's order. */
export interface FacedownSecret {
  cards: BoardCardId[];
  deck: number[];
}

/** Whether every dealt wire of `value` is cut (a value not in play counts as cut). */
const allCut = (state: GameState, value: number): boolean =>
  cutCount(state, value) >= inPlayCount(state, value);

/**
 * Turns the next Number card faceup (on a draft), discarding those whose wires are already cut;
 * none once no facedown card is left or the deck is empty.
 */
function revealNext(state: GameState, data: FacedownData, secret: FacedownSecret): void {
  data.card = null;
  while (secret.cards.length > 0 && secret.deck.length > 0) {
    const next = secret.deck.shift()!;
    if (!allCut(state, next)) {
      data.card = next;
      break;
    }
    data.log.push({ kind: 'discard', number: next });
  }
  data.deck = secret.deck.length;
}

export const facedownEquipmentModule: MissionModule<'facedown-equipment'> = {
  id: 'facedown-equipment',
  setup(state) {
    // The cards dealt are sorted by value: shuffled again, so the leftmost tells nothing.
    const cards = shuffle(
      state.equipment.map((card) => card.id),
      state.rngState,
    );
    state.rngState = cards.rngState;
    state.equipment = [];
    const secret: FacedownSecret = { cards: cards.items, deck: shuffleNumberCards(state) };
    const data: FacedownData = { facedown: secret.cards.length, card: null, deck: 0, log: [] };
    revealNext(state, data, secret);
    state.missionSecret['facedown-equipment'] = secret;
    state.missionData['facedown-equipment'] = data;
  },
  afterCut(state) {
    const data = state.missionData['facedown-equipment'];
    const secret = state.missionSecret['facedown-equipment'];
    if (!data || !secret) return;
    while (data.card !== null && secret.cards.length > 0 && allCut(state, data.card)) {
      const id = secret.cards.shift()!;
      addToBoard(state, [{ id, unlocked: true, used: false, usedBy: null }]);
      data.facedown = secret.cards.length;
      // Every cut happens on someone's turn; the Captain stands in should none be active.
      data.log.push({
        kind: 'flip',
        number: data.card,
        card: id,
        seat: state.turn ?? state.captain,
      });
      revealNext(state, data, secret);
    }
  },
};

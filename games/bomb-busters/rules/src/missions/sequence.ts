// The Sequence card (missions 9 and 16; mission 36's line of 5 cards is `movingSequence.ts`, module `sequence`; Q26-Q28): 3 Number cards drawn faceup
// in a line, a, b, c from left to right, and the Sequence card above a. Side A: no b wire may be
// cut until 2 a wires are cut, no c wire until 2 a and 2 b wires are cut; side B: the same with
// all 4 wires. Once a card's wires are cut it turns facedown and the Sequence card moves to the
// next one; once a and b are done no ordering rule is left. The other values are free.
//
// All of it is open (the three values, the cards done, where the Sequence card is); the 9 Number
// cards left in the deck stay hidden in `missionSecret`.
//
// Locked values (Q27, Q28): a cut that names a value still locked (a Dual Cut with any detector,
// the X or Y Ray's second value included, or a Solo Cut) is accepted and explodes the bomb at once,
// whatever the wire (`onNamed`, reason `locked`); naming a free value while pointing at a locked
// wire is an ordinary Dual Cut. Every cut of a and b counts, whatever made it (`afterCut`). A
// player who holds only wires they cannot cut explodes the bomb when their turn begins (Q60,
// `startTurn`).
import { cutCount, endMission, handOf, valueOf } from '../hand';
import type { Board, GameState, SeatId } from '../types';
import type { NamedValue, PlayValue } from '../wires';
import type { MissionModule } from './modules';
import { shuffleNumberCards } from './numberCards';
import type { SequenceSide } from './types';

/** How many wires of a card must be cut before the next card's value is free, per side. */
export const SEQUENCE_CUTS: Record<SequenceSide, number> = { A: 2, B: 4 };

/** How many Number cards are drawn faceup (a, b, c). */
export const SEQUENCE_CARDS = 3;

/** The Sequence card's open data. */
export interface SequenceData {
  side: SequenceSide;
  /** The values of a, b and c, left to right. */
  cards: number[];
  /**
   * How many cards are done (turned facedown, from the left): 0, 1 or 2. The Sequence card lies
   * above `cards[done]`; c is never turned (nothing is locked behind it).
   */
  done: number;
}

/** The Number cards left in the deck, in their shuffled order (hidden, never used again). */
export interface SequenceSecret {
  deck: number[];
}

/** An end of mission 36's line of Number cards. */
export type LineEnd = 'left' | 'right';

/** The value of the card next to the Sequence card in mission 36's line, or `null` when there is none. */
export function nextInLine({ line, end }: { line: number[]; end: LineEnd | null }): number | null {
  if (end === null) return null;
  return (end === 'left' ? line[0] : line.at(-1)) ?? null;
}

/**
 * The values the Sequence card still locks on `board` (a state or a view): b and c while a is not
 * done, c while b is not done, none after (missions 9 and 16); in mission 36 every card of the line but
 * the one next to the Sequence card. Empty without such a module.
 */
export function lockedValues(board: Board): number[] {
  const moving = board.missionData['moving-sequence'];
  if (moving) return moving.line.filter((value) => value !== nextInLine(moving));
  const data = board.missionData.sequence;
  if (!data) return [];
  return data.cards.slice(data.done + 1);
}

/**
 * Whether `seat` holds only wires they cannot cut: at least one wire of a locked value, and every
 * other wire locked or red (Q27, Q60). Read on the state (the seat's own faces).
 */
export function holdsOnlyLocked(board: Board, seat: SeatId): boolean {
  const locked = lockedValues(board);
  if (locked.length === 0) return false;
  const values = handOf(board, seat).map(({ slot }) => valueOf(slot));
  const isLocked = (value: PlayValue | null) => typeof value === 'number' && locked.includes(value);
  return values.some(isLocked) && values.every((value) => value === 'red' || isLocked(value));
}

/** Whether one of `values` is locked (Q27: naming it is the attempt). */
export function namesLocked(board: Board, values: readonly NamedValue[]): boolean {
  const locked = lockedValues(board);
  return values.some((value) => typeof value === 'number' && locked.includes(value));
}

export const sequenceModule: MissionModule<'sequence'> = {
  id: 'sequence',
  setup(state: GameState, setup) {
    const deck = shuffleNumberCards(state);
    const cards = deck.splice(0, SEQUENCE_CARDS);
    state.missionData.sequence = { side: setup.sequence ?? 'A', cards, done: 0 };
    state.missionSecret.sequence = { deck };
  },
  // Naming a locked value is the attempt (Q27): the bomb explodes, whatever the wire pointed at.
  onNamed: (board, values) => (namesLocked(board, values) ? 'locked' : null),
  // Any cut counts (Q28): once enough wires of the card under the Sequence card are cut, it turns
  // facedown and the Sequence card moves on (both a and b at once if b's wires were already cut).
  afterCut(state) {
    const data = state.missionData.sequence;
    if (!data) return;
    const needed = SEQUENCE_CUTS[data.side];
    while (data.done < SEQUENCE_CARDS - 1 && cutCount(state, data.cards[data.done]!) >= needed) {
      data.done += 1;
    }
  },
  // Q60 (assumption): checked when the player's turn begins, red wires counting as wires they
  // cannot cut.
  startTurn(state) {
    if (state.turn !== null && holdsOnlyLocked(state, state.turn)) endMission(state, 'locked');
  },
};

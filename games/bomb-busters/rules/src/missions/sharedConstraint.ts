// The shared Constraint card of missions 32 and 37 (modules `constraint-shared`, `constraint-joker`): the
// 12 cards are shuffled with the seed into a facedown deck and the top one is turned faceup; it binds
// every expert, the Captain included. Reveal Your Red Wires is free of it, as of any Constraint card
// (`constraints.ts`). When and why the card is replaced is each module's own.
//
// Open: the visible card, how many cards the deck still holds, every replacement so far, the experts
// skipped just before this turn (no allowed action under the card: no penalty, the dial does not move).
// Hidden: the deck and its order (`missionSecret`). With the deck empty a replacement only removes the
// visible card, and no constraint binds any more.
import { CONSTRAINT_IDS, type ConstraintId } from '../constraints';
import { shuffle } from '../shuffle';
import { nextInOrder } from '../turns';
import type { Board, GameState, SeatId } from '../types';

/** A replacement of the visible card, as the table saw it. */
export interface ConstraintReplacement {
  /**
   * `captain`: the Captain chose to (mission 32); `cut`: the 4th wire of `value` was cut (mission 37);
   * `round`: no expert could play for a whole round, the dial advanced 1 (mission 37); `stuck`: no expert
   * could play and the Captain could not replace the card (mission 32, Q157).
   */
  reason: 'captain' | 'cut' | 'round' | 'stuck';
  from: ConstraintId;
  /** The new card; `null` when the deck was empty. */
  to: ConstraintId | null;
  value?: number;
  /** With `round`: the dial reached the skull, the bomb exploded and the card stayed (`to` is `from`). */
  skull?: true;
}

/** The open data. */
export interface SharedConstraintData {
  /** The faceup card binding everyone; `null` once the deck ran out. */
  card: ConstraintId | null;
  /** How many cards the facedown deck holds. */
  deck: number;
  /** Every replacement, in order (the list only grows). */
  replaced: ConstraintReplacement[];
  /** The experts skipped just before `turn`'s turn, in turn order; `null` when nobody was. */
  skipped: { turn: SeatId; seats: SeatId[] } | null;
}

/** The hidden data: the deck, the top card first. */
export interface SharedConstraintSecret {
  deck: ConstraintId[];
}

/** The shared card's open data on `board` (a state or a view), or `null` in a mission without one. */
export const sharedConstraintOf = (board: Board): SharedConstraintData | null =>
  board.missionData['constraint-shared'] ?? board.missionData['constraint-joker'] ?? null;

/** The deck shuffled with the seed, and its top card turned faceup (on a draft). */
export function dealSharedConstraint(state: GameState): {
  data: SharedConstraintData;
  secret: SharedConstraintSecret;
} {
  const { items, rngState } = shuffle(CONSTRAINT_IDS, state.rngState);
  state.rngState = rngState;
  const [card, ...deck] = items as [ConstraintId, ...ConstraintId[]];
  return {
    data: { card, deck: deck.length, replaced: [], skipped: null },
    secret: { deck },
  };
}

/** Discards the visible card, if any, and shows the next one of the deck (on a draft). */
export function replaceConstraint(
  data: SharedConstraintData,
  secret: SharedConstraintSecret,
  why: Pick<ConstraintReplacement, 'reason' | 'value'>,
): void {
  if (data.card === null) return;
  const from = data.card;
  data.card = secret.deck.shift() ?? null;
  data.deck = secret.deck.length;
  data.replaced.push({ ...why, from, to: data.card });
}

/** `constraintsOn` for both modules: the visible card binds every seat. */
export function sharedConstraintsOn(board: Board): ConstraintId[] {
  const card = sharedConstraintOf(board)?.card;
  return card ? [card] : [];
}

/**
 * `nextTurn` for both modules (on a draft): the usual order, telling the table who was skipped. While
 * nobody can play under the visible card, `nobody` must replace it (or end the mission). `played` is not
 * the turn's seat when an Equipment card left that seat with no allowed action (`skipIfStuck`): it is then
 * skipped too, and the order goes on after it.
 */
export function passSharedTurn(
  state: GameState,
  data: SharedConstraintData,
  played: SeatId | null,
  nobody: () => void,
): boolean {
  const from = played === null ? null : (state.turn ?? played);
  let stuck = from !== null && from !== played ? [from] : [];
  let next = nextInOrder(state, from);
  while (!next && data.card !== null) {
    nobody();
    if (state.phase !== 'playing') return true;
    stuck = [];
    next = nextInOrder(state, from);
  }
  // Without a constraint someone always has an action (`turns.ts`).
  if (!next) return false;
  const seats = [...stuck, ...next.skipped];
  state.turn = next.turn;
  data.skipped = seats.length > 0 ? { turn: next.turn, seats } : null;
  return true;
}

/** `startTurn` for both modules: a turn given by the Coffee Mug skipped nobody (on a draft). */
export function forgetSkipped(state: GameState): void {
  const data = sharedConstraintOf(state);
  if (data && data.skipped?.turn !== state.turn) data.skipped = null;
}

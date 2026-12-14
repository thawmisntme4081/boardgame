// The end of the game and the score (rulebook page 7). The end is triggered as soon as a player
// holds 12 goods or has 10 cards in their compound; the round is finished, then one more round
// is played. Score = goods + the prestige of the compound's cards; ties go to the most metal,
// then energy, then blueprints in hand; still tied, the players share the place.
import type { Outcome } from '@platform/engine';
import { prestigeOf } from './build';
import {
  END_COMPOUND,
  END_GOODS,
  type Board,
  type GameState,
  type PerSeat,
  type PlayerState,
  type SeatId,
} from './types';

/** Whether a player meets the end trigger (goods are never spent in the base game). */
export const meetsEndTrigger = (player: PlayerState): boolean =>
  player.goods >= END_GOODS || player.compound.length >= END_COMPOUND;

/**
 * Records the round in which the end was first triggered (on a draft). Reaching it again later,
 * in the extra round too, changes nothing.
 */
export function noteEndTrigger(state: GameState): void {
  if (state.endTriggered !== null) return;
  if (state.seats.some((seat) => meetsEndTrigger(state.players[seat] as PlayerState))) {
    state.endTriggered = state.round;
  }
}

/** The extra round is being played (the one after the trigger's): the game ends with it. */
export const isLastRound = (board: Pick<Board, 'endTriggered' | 'round'>): boolean =>
  board.endTriggered !== null && board.round > board.endTriggered;

/** A player's score: goods + prestige. */
export function scoreOf(board: Board, seat: SeatId): number {
  const player = board.players[seat] as PlayerState;
  return player.goods + prestigeOf(player.compound).reduce((total, value) => total + value, 0);
}

/** What decides a place, in order: score, then the tie breaks (metal, energy, hand size). */
function rankKey(board: Board, seat: SeatId, handSize: number): number[] {
  const player = board.players[seat] as PlayerState;
  return [scoreOf(board, seat), player.metal, player.energy, handSize];
}

const compareKeys = (a: number[], b: number[]): number => {
  for (let i = 0; i < a.length; i++) {
    const diff = (b[i] ?? 0) - (a[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
};

/**
 * The ranking (first place first; equal players share a place), given each seat's hand size: the
 * state knows every hand, a view only their counts, so both rank the same way.
 */
export function rankingOf(board: Board, handSizes: PerSeat<number>): SeatId[][] {
  const keyed = board.seats
    .map((seat) => ({ seat, key: rankKey(board, seat, handSizes[seat] ?? 0) }))
    .sort((a, b) => compareKeys(a.key, b.key));
  const ranking: SeatId[][] = [];
  let previous: number[] | null = null;
  for (const { seat, key } of keyed) {
    if (previous && compareKeys(previous, key) === 0) ranking[ranking.length - 1]?.push(seat);
    else ranking.push([seat]);
    previous = key;
  }
  return ranking;
}

/** The final ranking (first place first; equal players share a place) and the scores. */
export function outcome(state: GameState): Outcome | null {
  if (state.phase !== 'over') return null;
  const handSizes: PerSeat<number> = {};
  for (const seat of state.seats) handSizes[seat] = (state.hands[seat] ?? []).length;
  const ranking = rankingOf(state, handSizes);
  const scores: Record<string, number> = {};
  for (const seat of state.seats) scores[seat] = scoreOf(state, seat);
  return { kind: 'competitive', ranking, scores };
}

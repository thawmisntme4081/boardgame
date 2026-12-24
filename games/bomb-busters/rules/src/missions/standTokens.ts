// The Info tokens that lie beside a tile stand, not in front of a wire (public): mission 22's
// "negative" setup tokens, the random setup tokens of missions 39 and 41 whose value the expert does not
// hold, and the tokens of the second yellow cut that no wire could take (missions
// 22 and 27). Each module keeps its own in its open data; `standTokens` gathers them for the client.
// (Mission 13's set-aside setup token belongs to an expert, not to a stand: `missionData['red-alert']`.)
import { wiresOf, type Board, type SeatId } from '../types';
import type { NamedValue } from '../wires';

/** A token beside a stand. */
export interface StandToken {
  seat: SeatId;
  /** The stand it lies beside (1 or 2, as in a wire id). */
  stand: number;
  value: NamedValue;
  /**
   * `missing`: at setup, the expert had no wire of the value on either stand (missions 22, 39 and 41);
   * `received`: a token chosen during play that found no wire to go on, either because the expert has
   * none of the value or because each one has a token already (Q86 d).
   */
  kind: 'missing' | 'received';
}

/** Every token beside a stand on `board` (a state or a view), whichever module put it there. */
export function standTokens(board: Board): StandToken[] {
  const data = board.missionData;
  return [
    ...(data['negative-tokens']?.tokens ?? []),
    ...(data['random-info']?.tokens ?? []),
    ...(data['token-gift']?.beside ?? []),
    ...(data['token-line']?.beside ?? []),
  ];
}

/** How many Info tokens of each value the box holds. */
const TOKENS_PER_VALUE = 2;

/**
 * How many Info tokens of `value` the supply still has on `board` (a state or a view): those in front of
 * a wire, cut ones included, or beside a stand are out of it (mission 39, Q158).
 */
export function infoTokensLeft(board: Board, value: NamedValue): number {
  const placed = board.seats
    .flatMap((seat) => wiresOf(board, seat))
    .filter(({ slot }) => slot.info === value).length;
  const beside = standTokens(board).filter((token) => token.value === value).length;
  return Math.max(0, TOKENS_PER_VALUE - placed - beside);
}

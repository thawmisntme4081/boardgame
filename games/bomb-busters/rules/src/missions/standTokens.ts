// The Info tokens that lie beside a tile stand, not in front of a wire (public): mission 22's
// "negative" setup tokens, and the tokens of the second yellow cut that no wire could take (missions
// 22 and 27). Each module keeps its own in its open data; `standTokens` gathers them for the client.
// (Mission 13's set-aside setup token belongs to an expert, not to a stand: `missionData['red-alert']`.)
import type { Board, SeatId } from '../types';
import type { NamedValue } from '../wires';

/** A token beside a stand. */
export interface StandToken {
  seat: SeatId;
  /** The stand it lies beside (1 or 2, as in a wire id). */
  stand: number;
  value: NamedValue;
  /**
   * `missing`: at setup, the expert had no wire of the value on either stand (mission 22);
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
    ...(data['token-gift']?.beside ?? []),
    ...(data['token-line']?.beside ?? []),
  ];
}

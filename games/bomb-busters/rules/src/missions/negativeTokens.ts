// Mission 22's setup (module `negative-tokens`; Q76): instead of the usual setup Info token, each
// expert, from the Captain clockwise, puts 2 tokens of values they do NOT hold beside their stands
// (`place-negatives { values }`): 2 different values missing from the whole hand (both stands), a
// blue value 1-12 or yellow, never red. An expert missing only 1 places 1, and one missing none is
// skipped. With 2 stands the first value goes beside the first stand and the second beside the
// second. The supply is unlimited, so several experts may choose the same value.
//
// The tokens are public and stay as placed for the whole mission. They say nothing of the wires an
// expert receives later (the Walkie-Talkies).
import { heldOf } from '../hand';
import { endInfoStep } from '../info';
import { fail, ok, type Board, type Check, type GameState, type SeatId } from '../types';
import { BLUE_VALUES, isNamedValue, type NamedValue, type PlayValue } from '../wires';
import type { MissionModule } from './modules';
import type { StandToken } from './standTokens';

/** The setup step: the values the sender does not hold, one token each. */
export interface PlaceNegativesMove {
  type: 'place-negatives';
  /** Beside the first stand, then the second ("red" is refused: `cannot-name-red`). */
  values: PlayValue[];
}

/** The open data: the tokens placed at setup. */
export interface NegativeTokensData {
  tokens: StandToken[];
}

/** How many tokens an expert places, when that many values are missing from their hand. */
export const NEGATIVE_TOKENS = 2;

/** The values missing from `seat`'s hand, both stands (on the state or on the seat's own view). */
export const missingValues = (board: Board, seat: SeatId): NamedValue[] =>
  [...BLUE_VALUES, 'yellow' as const].filter((value) => heldOf(board, seat, value).length === 0);

/** How many tokens `seat` places: 2, or as many values as are missing from their hand. */
export const negativesToPlace = (board: Board, seat: SeatId): number =>
  Math.min(NEGATIVE_TOKENS, missingValues(board, seat).length);

/** Whether `seat` may place tokens of `values` now (on the state or on the seat's own view). */
export function checkPlaceNegatives(
  board: Board,
  seat: SeatId,
  values: readonly PlayValue[],
): Check {
  if (board.phase !== 'info') return fail('not-info-phase');
  if (board.turn !== seat) return fail('not-your-turn');
  if (values.includes('red')) return fail('cannot-name-red');
  if (!values.every(isNamedValue)) return fail('bad-value');
  if (values.length !== negativesToPlace(board, seat)) return fail('negative-count');
  if (new Set(values).size !== values.length) return fail('repeated-value');
  return values.some((value) => heldOf(board, seat, value).length > 0) ? fail('value-in-hand') : ok;
}

/** Puts the tokens beside the stands (on a draft; the move must be legal); the next expert's step. */
function placeNegatives(state: GameState, seat: SeatId, values: readonly NamedValue[]): void {
  const stands = state.stands[seat]!.length;
  state.missionData['negative-tokens']!.tokens.push(
    ...values.map((value, i): StandToken => ({
      seat,
      stand: Math.min(i + 1, stands),
      value,
      kind: 'missing',
    })),
  );
  state.lastAction = { type: 'place-negatives', seat, values: [...values] };
  endInfoStep(state, seat);
}

/**
 * The choices `legalMoves` lists: every pair of missing values, in one order only (with two stands
 * the other order, each token beside the other stand, is legal too).
 */
function negativeMoves(board: Board, seat: SeatId): PlaceNegativesMove[] {
  if (board.phase !== 'info' || board.turn !== seat) return [];
  const missing = missingValues(board, seat);
  if (missing.length < NEGATIVE_TOKENS) return [{ type: 'place-negatives', values: missing }];
  return missing.flatMap((first, i) =>
    missing
      .slice(i + 1)
      .map((second): PlaceNegativesMove => ({ type: 'place-negatives', values: [first, second] })),
  );
}

export const negativeTokensModule: MissionModule<'negative-tokens'> = {
  id: 'negative-tokens',
  setup(state) {
    state.missionData['negative-tokens'] = { tokens: [] };
  },
  infoStep: {
    ownMove: () => true,
    skips: (board, seat) => negativesToPlace(board, seat) === 0,
  },
  checkMove: (board, seat, move) =>
    move.type === 'place-negatives' ? checkPlaceNegatives(board, seat, move.values) : null,
  playMove(state, seat, move) {
    if (move.type === 'place-negatives') placeNegatives(state, seat, move.values as NamedValue[]);
  },
  moves: negativeMoves,
};

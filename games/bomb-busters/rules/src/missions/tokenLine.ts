// Mission 27's token line (module `token-line`; Q86): right after the first 2 yellow wires are cut,
// as many Info tokens as experts are drawn with the seed from the full set of 26 (two of each value
// 1-12 and two yellow, whatever is on the table already, so a value may come twice) and laid faceup
// in a line, public. Each expert from the Captain clockwise takes one (`take-token { value }`: any
// token of the line, even one they cannot put in front of a wire while another would fit) and places
// it at once (`place-token`). When it starts, who is awaited and where a token goes:
// `yellowTokens.ts`. (The mission's character cards are module `no-detectors`.)
import { shuffle } from '../shuffle';
import { fail, ok, type Board, type Check, type SeatId } from '../types';
import { BLUE_VALUES, type NamedValue, type PlayValue } from '../wires';
import type { MissionModule } from './modules';
import {
  checkPlaceToken,
  choosesNow,
  newTokenRound,
  placeToken,
  placeTokenMoves,
  roundBegins,
  roundWaitsFor,
  tokenChosen,
  type TokenRoundData,
} from './yellowTokens';

/** Taking a token of the line. */
export interface TakeTokenMove {
  type: 'take-token';
  /** A value still in the line (`not-in-line` otherwise). */
  value: PlayValue;
}

/** The round's open data and the line. */
export interface TokenLineData extends TokenRoundData {
  /** The tokens still in the line, in the order drawn; empty until the second yellow wire is cut. */
  line: NamedValue[];
}

/** The full set of Info tokens: two of each value 1-12 and two yellow. */
export const INFO_TOKEN_SET: readonly NamedValue[] = [...BLUE_VALUES, 'yellow' as const].flatMap(
  (value) => [value, value],
);

/** Whether `seat` may take a token of `value` now (on a state or a view: open data only). */
export function checkTakeToken(board: Board, seat: SeatId, value: PlayValue): Check {
  const data = board.missionData['token-line'];
  if (!data || !choosesNow(data, seat)) return fail('no-token-due');
  return data.line.some((token) => token === value) ? ok : fail('not-in-line');
}

export const tokenLineModule: MissionModule<'token-line'> = {
  id: 'token-line',
  setup(state) {
    state.missionData['token-line'] = { ...newTokenRound(), line: [] };
  },
  afterCut(state) {
    const data = state.missionData['token-line'];
    if (!data || !roundBegins(state, data)) return;
    const tokens = shuffle(INFO_TOKEN_SET, state.rngState);
    state.rngState = tokens.rngState;
    data.line = tokens.items.slice(0, state.seats.length);
  },
  waitsFor: (board) => roundWaitsFor(board.missionData['token-line'], 'take-token'),
  checkMove(board, seat, move) {
    if (move.type === 'take-token') return checkTakeToken(board, seat, move.value);
    if (move.type !== 'place-token') return null;
    return checkPlaceToken(board, board.missionData['token-line'], seat, move);
  },
  // Every step belongs to the cut's action, which ends once nobody is awaited.
  playMove(state, seat, move) {
    const data = state.missionData['token-line']!;
    if (move.type === 'take-token') {
      const value = move.value as NamedValue;
      data.line.splice(data.line.indexOf(value), 1);
      tokenChosen(data, seat, value);
      state.lastAction = { type: 'take-token', seat, value };
    } else if (move.type === 'place-token') placeToken(state, data, move);
    return true;
  },
  moves(board, seat) {
    const data = board.missionData['token-line'];
    if (!data || !choosesNow(data, seat)) return placeTokenMoves(board, data, seat);
    return [...new Set(data.line)].map((value) => ({ type: 'take-token', value }));
  },
};

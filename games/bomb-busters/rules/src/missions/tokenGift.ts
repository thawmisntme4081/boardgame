// Mission 22's exchange (module `token-gift`; Q77): right after the first 2 yellow wires are cut,
// each expert from the Captain clockwise chooses a token of any value, 1-12 or yellow (the supply is
// unlimited), and gives it to the player on their left (`give-token { value }`), who places it at
// once (`place-token`); with 2 players each gives to the other. When it starts, who is awaited and
// where a token goes: `yellowTokens.ts`.
import { fail, ok, clockwiseFrom, type Board, type Check, type SeatId } from '../types';
import { BLUE_VALUES, isNamedValue, type NamedValue, type PlayValue } from '../wires';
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
} from './yellowTokens';

/** Giving a token to the player on the sender's left. */
export interface GiveTokenMove {
  type: 'give-token';
  /** 1-12 or yellow ("red" is refused: `cannot-name-red`). */
  value: PlayValue;
}

/** The player on `seat`'s left: the next one clockwise. */
export const leftOf = (board: Board, seat: SeatId): SeatId =>
  clockwiseFrom(board.seats, seat)[1] ?? seat;

/** Whether `seat` may give a token of `value` now (on a state or a view: open data only). */
export function checkGiveToken(board: Board, seat: SeatId, value: PlayValue): Check {
  if (!choosesNow(board.missionData['token-gift'], seat)) return fail('no-token-due');
  if (value === 'red') return fail('cannot-name-red');
  return isNamedValue(value) ? ok : fail('bad-value');
}

export const tokenGiftModule: MissionModule<'token-gift'> = {
  id: 'token-gift',
  setup(state) {
    state.missionData['token-gift'] = newTokenRound();
  },
  afterCut(state) {
    const data = state.missionData['token-gift'];
    if (data) roundBegins(state, data);
  },
  waitsFor: (board) => roundWaitsFor(board.missionData['token-gift'], 'give-token'),
  checkMove(board, seat, move) {
    if (move.type === 'give-token') return checkGiveToken(board, seat, move.value);
    if (move.type !== 'place-token') return null;
    return checkPlaceToken(board, board.missionData['token-gift'], seat, move);
  },
  // Every step belongs to the cut's action, which ends once nobody is awaited.
  playMove(state, seat, move) {
    const data = state.missionData['token-gift']!;
    if (move.type === 'give-token') {
      const to = leftOf(state, seat);
      const value = move.value as NamedValue;
      tokenChosen(data, to, value);
      state.lastAction = { type: 'give-token', seat, to, value };
    } else if (move.type === 'place-token') placeToken(state, data, move);
    return true;
  },
  moves(board, seat) {
    const data = board.missionData['token-gift'];
    if (!choosesNow(data, seat)) return placeTokenMoves(board, data, seat);
    return [...BLUE_VALUES, 'yellow' as const].map((value) => ({ type: 'give-token', value }));
  },
};

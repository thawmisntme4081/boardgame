// Every move a player can make, one entry point for the server and the client.
import { build, checkBuild, type BuildMove } from './build';
import { checkDone, done, type DoneMove } from './endRound';
import { checkMarketMove, isMarketMove, playMarketMove, type MarketMove } from './market';
import { noteEndTrigger } from './outcome';
import { activate, checkActivate, type ActivateMove } from './recipes';
import {
  checkChooseDice,
  checkTakeExtraDie,
  chooseDice,
  takeExtraDie,
  type WaitingMove,
} from './waiting';
import { checkPlaceHq, placeHq, type PlaceHqMove } from './work';
import { fail, type Board, type Check, type GameState, type SeatId } from './types';

export type FactoriesMove =
  MarketMove | PlaceHqMove | BuildMove | ActivateMove | WaitingMove | DoneMove;

/** Whether `seat` may make `move` now. Reads only the `Board`, so a view works as well. */
export function checkMove(board: Board, seat: SeatId, move: FactoriesMove): Check {
  if (board.phase === 'over') return fail('game-over');
  if (!board.seats.includes(seat)) return fail('not-seated');
  if (isMarketMove(move)) return checkMarketMove(board, seat, move);
  switch (move.type) {
    case 'place-hq':
      return checkPlaceHq(board, seat, move);
    case 'build':
      return checkBuild(board, seat, move);
    case 'activate':
      return checkActivate(board, seat, move);
    case 'choose-dice':
      return checkChooseDice(board, seat, move);
    case 'take-extra-die':
      return checkTakeExtraDie(board, seat, move);
    case 'done':
      return checkDone(board, seat, move);
  }
}

/** Plays a move (it must be legal: see `checkMove`) and returns the new state. */
export function applyMove(game: GameState, seat: SeatId, move: FactoriesMove): GameState {
  const check = checkMove(game, seat, move);
  if (!check.ok) throw new Error(`Illegal ${move.type}: ${check.reason}`);
  const state = structuredClone(game);
  if (isMarketMove(move)) playMarketMove(state, seat, move);
  else if (move.type === 'place-hq') placeHq(state, seat, move);
  else if (move.type === 'build') build(state, seat, move);
  else if (move.type === 'activate') activate(state, seat, move);
  else if (move.type === 'choose-dice') chooseDice(state, seat, move);
  else if (move.type === 'take-extra-die') takeExtraDie(state, seat, move);
  else done(state, seat, move);
  noteEndTrigger(state);
  return state;
}

/**
 * Whether `seat` may make `move` now, read from the seat's own view: the same checks the server
 * runs on the full state (the client uses it to highlight what can be done).
 */
export const canActInView = (view: Board, seat: SeatId, move: FactoriesMove): boolean =>
  checkMove(view, seat, move).ok;

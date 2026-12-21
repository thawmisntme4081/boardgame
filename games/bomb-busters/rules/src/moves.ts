// Every move a player can make, one entry point for the server and the client.
import {
  answer,
  checkAnswer,
  type AnswerMove,
  type ChooseCutMove,
  type ChooseInfoMove,
} from './detector';
import { checkDualCut, dualCut, type DualCutMove } from './dualCut';
import { checkPlaceInfo, placeInfo, type PlaceInfoMove } from './info';
import { checkRevealRed, revealRed, type RevealRedMove } from './revealRed';
import { checkSoloCut, soloCut, type SoloCutMove } from './soloCut';
import { afterAction } from './turns';
import { fail, type Board, type Check, type GameState, type SeatId } from './types';

export type BombBustersMove =
  PlaceInfoMove | DualCutMove | SoloCutMove | RevealRedMove | ChooseCutMove | ChooseInfoMove;
export type {
  AnswerMove,
  ChooseCutMove,
  ChooseInfoMove,
  DualCutMove,
  PlaceInfoMove,
  RevealRedMove,
  SoloCutMove,
};

/** Whether `seat` may make `move` now. Reads only the `Board`, so a view works as well. */
export function checkMove(board: Board, seat: SeatId, move: BombBustersMove): Check {
  if (board.phase === 'over') return fail('game-over');
  if (!board.seats.includes(seat)) return fail('not-seated');
  // A Double Detector waits for the teammate's answer: nothing else may happen (Q12).
  if (board.pending) return checkAnswer(board, seat, move);
  switch (move.type) {
    case 'place-info':
      return checkPlaceInfo(board, seat, move);
    case 'dual-cut':
      return checkDualCut(board, seat, move);
    case 'solo-cut':
      return checkSoloCut(board, seat, move);
    case 'reveal-red':
      return checkRevealRed(board, seat);
    case 'choose-cut':
    case 'choose-info':
      return fail('no-answer-pending');
  }
}

/** Plays a move (it must be legal: see `checkMove`) and returns the new state. */
export function applyMove(game: GameState, seat: SeatId, move: BombBustersMove): GameState {
  const check = checkMove(game, seat, move);
  if (!check.ok) throw new Error(`Illegal ${move.type}: ${check.reason}`);
  const state = structuredClone(game);
  if (move.type === 'place-info') {
    placeInfo(state, seat, move);
    return state;
  }
  if (move.type === 'dual-cut') dualCut(state, seat, move);
  else if (move.type === 'solo-cut') soloCut(state, seat, move);
  else if (move.type === 'reveal-red') revealRed(state, seat);
  else answer(state, move);
  // The action ends (and the turn passes) once the teammate has answered.
  if (!state.pending) afterAction(state);
  return state;
}

/**
 * Whether `seat` may make `move` now, read from the seat's own view: the same checks the server
 * runs on the full state (the client uses it to highlight what can be done).
 */
export const canActInView = (view: Board, seat: SeatId, move: BombBustersMove): boolean =>
  checkMove(view, seat, move).ok;

// Every move a player can make, one entry point for the server and the client.
import {
  answer,
  checkAnswer,
  type AnswerMove,
  type ChooseCutMove,
  type ChooseInfoMove,
} from './detector';
import { checkDualCut, dualCut, type DualCutMove } from './dualCut';
import { checkUseEquipment, playEquipment, type UseEquipmentMove } from './equipmentUse';
import { checkPlaceInfo, placeInfo, type PlaceInfoMove } from './info';
import { checkRevealRed, revealRed, type RevealRedMove } from './revealRed';
import { checkSoloCut, soloCut, type SoloCutMove } from './soloCut';
import { afterAction } from './turns';
import { fail, type Board, type Check, type GameState, type SeatId } from './types';
import { checkSwapAnswer, swapWires, type ChooseSwapMove } from './walkieTalkies';

export type BombBustersMove =
  | PlaceInfoMove
  | DualCutMove
  | SoloCutMove
  | RevealRedMove
  | ChooseCutMove
  | ChooseInfoMove
  | ChooseSwapMove
  | UseEquipmentMove;
export type {
  AnswerMove,
  ChooseCutMove,
  ChooseInfoMove,
  ChooseSwapMove,
  DualCutMove,
  PlaceInfoMove,
  RevealRedMove,
  SoloCutMove,
  UseEquipmentMove,
};

/** Whether `seat` may make `move` now. Reads only the `Board`, so a view works as well. */
export function checkMove(board: Board, seat: SeatId, move: BombBustersMove): Check {
  if (board.phase === 'over') return fail('game-over');
  if (!board.seats.includes(seat)) return fail('not-seated');
  // A detector or the Walkie-Talkies wait for a teammate's answer: nothing else may happen, no
  // Equipment either (Q12).
  if (board.pending?.kind === 'swap') return checkSwapAnswer(board, seat, move);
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
    case 'choose-swap':
      return fail('no-answer-pending');
    case 'use-equipment':
      return checkUseEquipment(board, seat, move);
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
  // Equipment is not an action: the turn passes only if the card's effect says so.
  if (move.type === 'use-equipment') {
    playEquipment(state, seat, move);
    return state;
  }
  // The Walkie-Talkies' answer: the wires change stands, the turn does not pass.
  if (move.type === 'choose-swap') {
    swapWires(state, move);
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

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
import type { IndicateMove } from './missions/batRadar';
import { missionCheckMove, missionPlayMove, missionPopup } from './missions/modules';
import type { ChooseRedStandMove, CutRedsMove } from './missions/redAlert';
import type { SnipMove } from './missions/snip';
import type { AckPopupMove } from './missions/timer';
import { checkRevealRed, revealRed, type RevealRedMove } from './revealRed';
import { checkSoloCut, soloCut, type SoloCutMove } from './soloCut';
import { afterAction } from './turns';
import { fail, type Board, type Check, type GameState, type SeatId } from './types';
import { checkSwapAnswer, swapWires, type ChooseSwapMove } from './walkieTalkies';

/**
 * The moves a mission module brings (checked and played by its module, `missions/modules.ts`):
 * mission 10's `snip`, mission 18's `indicate`, mission 13's `cut-reds` (the turn's action) and
 * `choose-red-stand` (a setup step, before the blue wires are dealt), mission 19's `ack-popup`.
 */
export type MissionMove = SnipMove | IndicateMove | CutRedsMove | ChooseRedStandMove | AckPopupMove;

/** The move types of `MissionMove`. */
const MISSION_MOVE_TYPES: readonly string[] = [
  'snip',
  'indicate',
  'cut-reds',
  'choose-red-stand',
  'ack-popup',
] satisfies MissionMove['type'][];

/** Whether `move` is a mission module's move. */
export const isMissionMove = (move: { type: string }): move is MissionMove =>
  MISSION_MOVE_TYPES.includes(move.type);

/** The actions of a turn (a mission module may refuse one: `checkAction`). */
export type ActionMove = DualCutMove | SoloCutMove | RevealRedMove;

export type BombBustersMove =
  | MissionMove
  | PlaceInfoMove
  | DualCutMove
  | SoloCutMove
  | RevealRedMove
  | ChooseCutMove
  | ChooseInfoMove
  | ChooseSwapMove
  | UseEquipmentMove;
/** The mission timer ran out: made by the platform when the module schedules it. */
export interface TimeUpMove {
  type: 'time-up';
}
/** The mission timer's surprise popup opens (mission 19): made by the platform at its moment. */
export interface TimerPopupMove {
  type: 'timer-popup';
}

/**
 * Moves only the platform makes, as `'system'`, when a mission module's `schedule` says so
 * (never in the client's move schema).
 */
export type BombBustersSystemMove = TimeUpMove | TimerPopupMove;

/** The move types of `BombBustersSystemMove`. */
const SYSTEM_MOVE_TYPES: readonly string[] = [
  'time-up',
  'timer-popup',
] satisfies BombBustersSystemMove['type'][];

/** Whether `move` is one only the platform makes for a mission module. */
export const isSystemMove = (move: { type: string }): move is BombBustersSystemMove =>
  SYSTEM_MOVE_TYPES.includes(move.type);

export type {
  AckPopupMove,
  AnswerMove,
  ChooseCutMove,
  ChooseRedStandMove,
  CutRedsMove,
  ChooseInfoMove,
  ChooseSwapMove,
  DualCutMove,
  IndicateMove,
  PlaceInfoMove,
  RevealRedMove,
  SnipMove,
  SoloCutMove,
  UseEquipmentMove,
};

/** Whether `seat` may make `move` now. Reads only the `Board`, so a view works as well. */
export function checkMove(board: Board, seat: SeatId, move: BombBustersMove): Check {
  if (board.phase === 'over') return fail('game-over');
  if (!board.seats.includes(seat)) return fail('not-seated');
  // A popup waits for every seat's OK (mission 19): nothing else may happen, a pending answer
  // included.
  if (move.type === 'ack-popup') return missionCheckMove(board, seat, move);
  if (missionPopup(board)) return fail('popup-open');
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
      return checkRevealRed(board, seat, move);
    case 'choose-cut':
    case 'choose-info':
    case 'choose-swap':
      return fail('no-answer-pending');
    case 'use-equipment':
      return checkUseEquipment(board, seat, move);
    case 'snip':
    case 'indicate':
    case 'cut-reds':
    case 'choose-red-stand':
      return missionCheckMove(board, seat, move);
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
  // A mission move (Snip!, mission 18's indicate) is not an action, unless its module says it
  // was the turn's action (mission 13's "cut the 3 red wires"): the action then ends as usual.
  if (isMissionMove(move)) {
    if (missionPlayMove(state, seat, move) && !state.pending) afterAction(state);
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

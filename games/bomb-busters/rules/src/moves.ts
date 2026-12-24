// Every move a player can make, one entry point for the server and the client.
import { constraintsOf } from './constraints';
import {
  answer,
  checkAnswer,
  type AnswerMove,
  type ChooseCutMove,
  type ChooseInfoMove,
} from './detector';
import { checkDualCut, dualCut, type DualCutMove } from './dualCut';
import { checkUseEquipment, playEquipment, type UseEquipmentMove } from './equipmentUse';
import { checkPlaceInfo, placeInfo, startInfo, type PlaceInfoMove } from './info';
import type { IndicateMove } from './missions/batRadar';
import type { PickCharacterMove } from './missions/characterPick';
import type { PickConstraintMove } from './missions/constraintChoice';
import type { CircusAct, JuggleMove, MagicMove, ThrowMove } from './missions/circusActs';
import type { SwapConstraintMove } from './missions/constraintShared';
import type { CutFourMove } from './missions/cutFour';
import type { PutInfoMove } from './missions/nobleWires';
import {
  missionCheckMove,
  missionPlayMove,
  missionPopup,
  missionWaitsFor,
} from './missions/modules';
import type { PutNumberMove } from './missions/guessing';
import type { PlaceSequenceMove } from './missions/movingSequence';
import type { PingMove, ReportSpeechMove } from './missions/mute';
import type { AckPopupMove } from './missions/popup';
import type { PlaceNegativesMove } from './missions/negativeTokens';
import type { ChooseRedStandMove, CutRedsMove } from './missions/redAlert';
import type { SnipMove } from './missions/snip';
import type { GiveTokenMove } from './missions/tokenGift';
import type { TakeTokenMove } from './missions/tokenLine';
import type { CutYellowsMove } from './missions/yellowShot';
import type { PointTripwireMove } from './missions/tripwires';
import type { AccuseMove } from './missions/weakestLink';
import type { PlaceTokenMove } from './missions/yellowTokens';
import { checkRevealRed, revealRed, type RevealRedMove } from './revealRed';
import { checkSoloCut, soloCut, type SoloCutMove } from './soloCut';
import { afterAction, skipIfStuck } from './turns';
import { fail, type Board, type Check, type GameState, type SeatId } from './types';
import { checkSwapAnswer, swapWires, type ChooseSwapMove } from './walkieTalkies';

/**
 * The moves a mission module brings (checked and played by its module, `missions/modules.ts`):
 * mission 10's `snip`, mission 18's `indicate`, mission 13's `cut-reds` (the turn's action) and
 * `choose-red-stand` (a setup step, before the blue wires are dealt), mission 19's `ack-popup`,
 * mission 22's `place-negatives` (its setup step) and, after the second yellow cut, `give-token`
 * (mission 27: `take-token`) then `place-token`, the `cut-four` of missions 23 and 39 (the turn's action),
 * mission 29's `put-number` (the guess, before the active expert plays) and mission 30's
 * `cut-yellows` (the yellow shot, the turn's action at the last stop), `ping`
 * (the mute expert's signals) and `report-speech` (the mute expert spoke), `pick-character` (a
 * setup step from mission 31 on) and mission 31's `pick-constraint` (the setup step after it), and mission 32's
 * `swap-constraint` (the Captain's, before their action), and mission 34's `accuse` (the guess, before the
 * active expert's action), and mission 36's `place-sequence` (the Captain's setup step, then after a cut
 * that takes a card off the line), mission 39's `put-info` (the tokens after its `cut-four`, part of that
 * action), and mission 41's
 * `point-tripwire` (the turn's action), and mission 42's circus moves (`magic`, `juggle` and `throw`), awaited during an event
 * (`circusActs.ts`).
 */
export type MissionMove =
  | SnipMove
  | IndicateMove
  | CutRedsMove
  | ChooseRedStandMove
  | AckPopupMove
  | PlaceNegativesMove
  | GiveTokenMove
  | TakeTokenMove
  | PlaceTokenMove
  | CutFourMove
  | PutNumberMove
  | CutYellowsMove
  | PingMove
  | ReportSpeechMove
  | PickCharacterMove
  | PickConstraintMove
  | SwapConstraintMove
  | PlaceSequenceMove
  | AccuseMove
  | PutInfoMove
  | PointTripwireMove
  | CircusAct;

/** The move types of `MissionMove`. */
const MISSION_MOVE_TYPES: readonly string[] = [
  'snip',
  'indicate',
  'cut-reds',
  'choose-red-stand',
  'ack-popup',
  'place-negatives',
  'give-token',
  'take-token',
  'place-token',
  'cut-four',
  'put-number',
  'cut-yellows',
  'ping',
  'report-speech',
  'pick-character',
  'pick-constraint',
  'swap-constraint',
  'accuse',
  'place-sequence',
  'put-info',
  'point-tripwire',
  'magic',
  'juggle',
  'throw',
] satisfies MissionMove['type'][];

/** Whether `move` is a mission module's move. */
export const isMissionMove = (move: { type: string }): move is MissionMove =>
  MISSION_MOVE_TYPES.includes(move.type);

/**
 * Whether `move` only says something to the table (mission 30's `ping` and `report-speech`): allowed
 * at any time, while an answer is awaited too.
 */
export const isSignalMove = (move: { type: string }): move is PingMove | ReportSpeechMove =>
  move.type === 'ping' || move.type === 'report-speech';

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
/** Mission 30's next "Stop": made by the platform at its moment. */
export interface SpeedStopMove {
  type: 'speed-stop';
}
/** Mission 30's "Go" after a stop: wires may be cut again. */
export interface SpeedGoMove {
  type: 'speed-go';
}
/** Mission 30's reports of the mute expert speaking are open again, after their pause. */
export interface SpeechReadyMove {
  type: 'speech-ready';
}

/** Mission 42's next event begins: made by the platform at its moment. */
export interface CircusEventMove {
  type: 'circus-event';
}
/** Mission 42's event has been on long enough for everyone to read it. */
export interface CircusGoMove {
  type: 'circus-go';
}

/**
 * Moves only the platform makes, as `'system'`, when a mission module's `schedule` says so
 * (never in the client's move schema).
 */
export type BombBustersSystemMove =
  | TimeUpMove
  | TimerPopupMove
  | SpeedStopMove
  | SpeedGoMove
  | SpeechReadyMove
  | CircusEventMove
  | CircusGoMove;

/** The move types of `BombBustersSystemMove`. */
const SYSTEM_MOVE_TYPES: readonly string[] = [
  'time-up',
  'timer-popup',
  'speed-stop',
  'speed-go',
  'speech-ready',
  'circus-event',
  'circus-go',
] satisfies BombBustersSystemMove['type'][];

/** Whether `move` is one only the platform makes for a mission module. */
export const isSystemMove = (move: { type: string }): move is BombBustersSystemMove =>
  SYSTEM_MOVE_TYPES.includes(move.type);

export type {
  AccuseMove,
  AckPopupMove,
  AnswerMove,
  ChooseCutMove,
  ChooseRedStandMove,
  CutFourMove,
  CutRedsMove,
  CutYellowsMove,
  ChooseInfoMove,
  ChooseSwapMove,
  DualCutMove,
  GiveTokenMove,
  IndicateMove,
  JuggleMove,
  MagicMove,
  PickCharacterMove,
  PickConstraintMove,
  PingMove,
  PlaceInfoMove,
  PlaceNegativesMove,
  PlaceSequenceMove,
  PlaceTokenMove,
  PointTripwireMove,
  PutInfoMove,
  PutNumberMove,
  ReportSpeechMove,
  RevealRedMove,
  SnipMove,
  SoloCutMove,
  SwapConstraintMove,
  TakeTokenMove,
  ThrowMove,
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
  if (isSignalMove(move)) return missionCheckMove(board, seat, move);
  // A mission module waits for one seat's answer (mission 22's tokens, mission 29's guess) or setup
  // step (the character pick): only that move.
  const awaited = missionWaitsFor(board);
  if (awaited && (seat !== awaited.seat || move.type !== awaited.prompt)) {
    return fail('answer-first');
  }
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
    case 'place-negatives':
    case 'give-token':
    case 'take-token':
    case 'place-token':
    case 'cut-four':
    case 'put-number':
    case 'cut-yellows':
    case 'pick-character':
    case 'pick-constraint':
    case 'swap-constraint':
    case 'accuse':
    case 'place-sequence':
    case 'put-info':
    case 'point-tripwire':
    case 'magic':
    case 'juggle':
    case 'throw':
      return missionCheckMove(board, seat, move);
  }
}

/** Whether the action is over: no teammate's answer pending and no module waiting for a seat. */
const actionDone = (state: GameState): boolean => !state.pending && !missionWaitsFor(state);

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
  // was the turn's action (missions 13, 23 and 30's special actions) or belongs to it (mission 22's tokens):
  // the action then ends as usual, once nothing more is awaited.
  if (isMissionMove(move)) {
    // A setup step (missions 31 on): then the next one, or the setup Info tokens.
    const setupStep = game.phase === 'info' && missionWaitsFor(game) !== null;
    if (missionPlayMove(state, seat, move) && actionDone(state)) afterAction(state);
    if (setupStep) startInfo(state);
    return state;
  }
  // Equipment is not an action: the turn passes only if the card's effect says so.
  if (move.type === 'use-equipment') {
    playEquipment(state, seat, move);
    // It may have left the active player nothing their Constraint card allows (missions 31 on: a
    // Post-It on the last wire H let them point at).
    if (actionDone(state) && state.turn && constraintsOf(state, state.turn).length > 0) {
      skipIfStuck(state);
    }
    return state;
  }
  // The Walkie-Talkies' answer: the wires change stands, the turn does not pass, unless it
  // left the active player without an action (mission 26).
  if (move.type === 'choose-swap') {
    swapWires(state, move);
    skipIfStuck(state);
    return state;
  }
  if (move.type === 'dual-cut') dualCut(state, seat, move);
  else if (move.type === 'solo-cut') soloCut(state, seat, move);
  else if (move.type === 'reveal-red') revealRed(state, seat);
  else answer(state, move);
  // The action ends (and the turn passes) once the teammate has answered, and every seat a mission
  // module waits for.
  if (actionDone(state)) afterAction(state);
  return state;
}

/**
 * Whether `seat` may make `move` now, read from the seat's own view: the same checks the server
 * runs on the full state (the client uses it to highlight what can be done).
 */
export const canActInView = (view: Board, seat: SeatId, move: BombBustersMove): boolean =>
  checkMove(view, seat, move).ok;

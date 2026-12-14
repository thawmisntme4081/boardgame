// The contractors whose effect waits for the work phase (rulebook page 13). Hired Hands is used
// when the dice are rolled (`startWork`). Foreman: instead of rolling, the player chooses the
// values of up to 4 dice and rolls the rest (`choose-dice`, before any other work move).
// Specialist: an extra die of a chosen value, taken at any moment of that work phase
// (`take-extra-die`); lost at the end of the round if never taken.
import { rollDie } from './setup';
import { checkStillWorking, checkWorking, newDie } from './work';
import {
  DICE_PER_PLAYER,
  FOREMAN_DICE,
  fail,
  isDieValue,
  ok,
  type Board,
  type Check,
  type GameState,
  type PlayerState,
  type SeatId,
} from './types';

/**
 * Foreman's roll: one entry per die to roll, its chosen value or `null` to roll it. At most
 * `FOREMAN_DICE` values are chosen.
 */
export type ChooseDiceMove = { type: 'choose-dice'; values: (number | null)[] };

/** Specialist's extra die, of the chosen value. */
export type TakeExtraDieMove = { type: 'take-extra-die'; value: number };

export type WaitingMove = ChooseDiceMove | TakeExtraDieMove;

/**
 * The dice Foreman's player rolls: their own 4. With extra dice waiting too (Hired Hands) it
 * would be more, but a player hires once per market phase, so both never wait at once.
 */
export const FOREMAN_ROLL = DICE_PER_PLAYER;

export function checkChooseDice(board: Board, seat: SeatId, move: ChooseDiceMove): Check {
  const open = checkStillWorking(board, seat);
  if (!open.ok) return open;
  if ((board.players[seat] as PlayerState).waiting !== 'foreman') return fail('no-foreman');
  const { values } = move;
  if (!Array.isArray(values) || values.length !== FOREMAN_ROLL) return fail('bad-values');
  if (!values.every((value) => value === null || isDieValue(value))) return fail('bad-value');
  const chosen = values.filter((value) => value !== null).length;
  return chosen > FOREMAN_DICE ? fail('too-many-chosen') : ok;
}

/** Foreman's dice (it must be legal: see `checkChooseDice`) on a draft: unchosen ones rolled. */
export function chooseDice(state: GameState, seat: SeatId, move: ChooseDiceMove): void {
  const player = state.players[seat] as PlayerState;
  player.dice = move.values.map((value) => newDie(value ?? rollDie(state)));
  delete player.waiting;
}

export function checkTakeExtraDie(board: Board, seat: SeatId, move: TakeExtraDieMove): Check {
  const working = checkWorking(board, seat);
  if (!working.ok) return working;
  if ((board.players[seat] as PlayerState).waiting !== 'specialist') return fail('no-specialist');
  return isDieValue(move.value) ? ok : fail('bad-value');
}

/** Specialist's die (it must be legal: see `checkTakeExtraDie`) on a draft. */
export function takeExtraDie(state: GameState, seat: SeatId, move: TakeExtraDieMove): void {
  const player = state.players[seat] as PlayerState;
  player.dice.push(newDie(move.value, true));
  delete player.waiting;
}

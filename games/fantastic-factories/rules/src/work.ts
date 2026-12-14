// The work phase (rulebook pages 5–7): everyone rolls at once, then places workers on the
// Headquarters and on compound cards, builds and activates cards, in any order, until "Done".
// The Headquarters (pages 5–6): Research draws a blueprint, Generate (1–3) gives energy equal to
// the die, Mine (4–6) gives 1 metal; at most three workers per floor; a matching bonus.
import { drawInto, rollDie } from './setup';
import {
  DICE_PER_PLAYER,
  FLOOR_SLOTS,
  FLOORS,
  HIRED_HANDS_DICE,
  fail,
  ok,
  type Board,
  type Check,
  type Die,
  type Floor,
  type GameState,
  type PlayerState,
  type SeatId,
} from './types';

export type PlaceHqMove = { type: 'place-hq'; die: number; floor: Floor };

/** The die values each floor takes. */
export const FLOOR_VALUES: Readonly<Record<Floor, readonly number[]>> = {
  research: [1, 2, 3, 4, 5, 6],
  generate: [1, 2, 3],
  mine: [4, 5, 6],
};

/** A die of `value`, unplaced; white when `extra`. */
export const newDie = (value: number, extra = false): Die => ({
  value,
  place: null,
  ...(extra && { extra: true as const }),
});

/**
 * The work phase starts: every player rolls their dice (on a draft), in seat order. Hired Hands
 * adds two rolled extra dice; a player with Foreman rolls nothing yet (`choose-dice` does).
 */
export function startWork(state: GameState): void {
  state.phase = 'work';
  state.market = null;
  for (const seat of state.seats) {
    const player = state.players[seat] as PlayerState;
    player.done = false;
    if (player.waiting === 'foreman') {
      player.dice = [];
      continue;
    }
    player.dice = Array.from({ length: DICE_PER_PLAYER }, () => newDie(rollDie(state)));
    if (player.waiting === 'hired-hands') {
      for (let i = 0; i < HIRED_HANDS_DICE; i++) player.dice.push(newDie(rollDie(state), true));
      delete player.waiting;
    }
  }
}

/** The dice on one floor of a player's Headquarters. */
export const floorWorkers = (player: PlayerState, floor: Floor): Die[] =>
  player.dice.filter((die) => die.place?.kind === 'hq' && die.place.floor === floor);

/** The values of the dice on one floor of a player's Headquarters. */
export const floorDice = (player: PlayerState, floor: Floor): number[] =>
  floorWorkers(player, floor).map((die) => die.value);

/**
 * The matching bonus a floor's dice give in all: +2 when three dice match, +1 when two do,
 * whatever the order they were placed in.
 */
export function matchingBonus(values: readonly number[]): number {
  const counts = new Map<number, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  const most = Math.max(0, ...counts.values());
  return most >= 3 ? 2 : most === 2 ? 1 : 0;
}

/** What one worker on `floor` gives without the bonus: blueprints, energy or metal. */
const baseGain = (floor: Floor, value: number): number => (floor === 'generate' ? value : 1);

/** What a floor's workers gave in all: each one's gain, plus the matching bonus. */
export function floorGain(
  floor: Floor,
  values: readonly number[],
): { total: number; bonus: number } {
  const bonus = matchingBonus(values);
  return { total: values.reduce((sum, value) => sum + baseGain(floor, value), bonus), bonus };
}

/** A player's own unplaced die `index`, or why it cannot be used. */
export function checkDie(player: PlayerState, index: number): Check {
  const die = Number.isInteger(index) ? player.dice[index] : undefined;
  if (!die) return fail('bad-die');
  return die.place ? fail('die-placed') : ok;
}

/** Whether `seat` may still act in this work phase (Foreman's dice are chosen first). */
export function checkWorking(board: Board, seat: SeatId): Check {
  const open = checkStillWorking(board, seat);
  if (!open.ok) return open;
  return (board.players[seat] as PlayerState).waiting === 'foreman'
    ? fail('choose-dice-first')
    : ok;
}

/** Whether `seat` is in the work phase and has not pressed "Done". */
export function checkStillWorking(board: Board, seat: SeatId): Check {
  if (board.phase !== 'work') return fail('wrong-phase');
  return (board.players[seat] as PlayerState).done ? fail('already-done') : ok;
}

export function checkPlaceHq(board: Board, seat: SeatId, move: PlaceHqMove): Check {
  const working = checkWorking(board, seat);
  if (!working.ok) return working;
  if (!FLOORS.includes(move.floor)) return fail('bad-floor');
  const player = board.players[seat] as PlayerState;
  const die = checkDie(player, move.die);
  if (!die.ok) return die;
  if (floorDice(player, move.floor).length >= FLOOR_SLOTS) return fail('floor-full');
  const value = (player.dice[move.die] as Die).value;
  return FLOOR_VALUES[move.floor].includes(value) ? ok : fail('wrong-value');
}

/** A worker on the Headquarters (on a draft): its gain, plus the bonus it adds to the floor. */
export function placeHq(state: GameState, seat: SeatId, move: PlaceHqMove): void {
  const player = state.players[seat] as PlayerState;
  const die = player.dice[move.die] as Die;
  const before = floorGain(move.floor, floorDice(player, move.floor)).total;
  die.place = { kind: 'hq', floor: move.floor };
  const gain = floorGain(move.floor, floorDice(player, move.floor)).total - before;
  if (move.floor === 'research') drawInto(state, seat, gain);
  else if (move.floor === 'generate') player.energy += gain;
  else player.metal += gain;
}

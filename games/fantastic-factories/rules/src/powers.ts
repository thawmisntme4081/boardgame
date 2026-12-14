// The cards whose activation is not a plain recipe (rulebook pages 10-12): the Training cards
// change unplaced dice (Dojo, Fitness Center, Gymnasium, Temp Agency) and Golem, Robot and Mega
// Factory give an extra (white) die, discarded at the end of the round. Each card at most once
// per round, like every card. Training may change any unplaced die, extra dice included.
import { blueprintOf, type BlueprintId, type CardPower } from './cards';
import { rollDie } from './setup';
import { checkDie, newDie } from './work';
import {
  DIE_MAX,
  DIE_MIN,
  fail,
  isDieValue,
  ok,
  type Check,
  type Die,
  type GameState,
  type PlayerState,
  type SeatId,
} from './types';

/** What a Training card costs, in energy. */
export const TRAINING_ENERGY = 1;
/** What Robot costs, in metal. */
export const ROBOT_METAL = 1;
/** The goods Mega Factory manufactures. */
export const MEGA_FACTORY_GOODS = 2;
/** The dice Mega Factory needs (X=X=X). */
export const MEGA_FACTORY_DICE = 3;

/** The parts of an `activate` move a power reads. */
export interface PowerMove {
  card: BlueprintId;
  /** Training: the dice changed (not placed). Mega Factory: the three dice on its slots. */
  dice: number[];
  discard?: BlueprintId[];
  option?: number;
  /** Golem's X, or the value of Mega Factory's extra die. */
  value?: number;
}

/** The power of a built card, if it has one. */
export const powerOf = (card: BlueprintId): CardPower | undefined => blueprintOf(card).power;

/** Whether a power asks for a chosen value (`value` in the move). */
export const powerTakesValue = (power: CardPower): boolean =>
  power === 'golem' || power === 'mega-factory';

/** A die's value after Dojo, Fitness Center or Gymnasium. */
export function changedValue(power: 'flip' | 'down' | 'up', value: number): number {
  if (power === 'flip') return DIE_MIN + DIE_MAX - value;
  return power === 'down' ? value - 1 : value + 1;
}

/** The dice a power needs in its move, or `null` for "one or more" (Temp Agency). */
function diceCount(power: CardPower): number | null {
  switch (power) {
    case 'flip':
    case 'down':
    case 'up':
      return 1;
    case 'reroll':
      return null;
    case 'golem':
    case 'robot':
      return 0;
    case 'mega-factory':
      return MEGA_FACTORY_DICE;
  }
}

/** Whether `player` may use the power of a built, unused card (the caller checked those). */
export function checkPower(player: PlayerState, move: PowerMove, power: CardPower): Check {
  if (move.option !== undefined && move.option !== 0) return fail('bad-option');
  if ((move.discard ?? []).length > 0) return fail('bad-discard');
  if (powerTakesValue(power)) {
    if (!isDieValue(move.value)) return fail('bad-value');
  } else if (move.value !== undefined) {
    return fail('bad-value');
  }

  if (new Set(move.dice).size !== move.dice.length) return fail('bad-die');
  for (const index of move.dice) {
    const die = checkDie(player, index);
    if (!die.ok) return die;
  }
  const count = diceCount(power);
  if (count === null ? move.dice.length === 0 : move.dice.length !== count) {
    return fail('wrong-dice');
  }
  const values = move.dice.map((index) => (player.dice[index] as Die).value);

  switch (power) {
    case 'flip':
    case 'reroll':
      return player.energy >= TRAINING_ENERGY ? ok : fail('cannot-pay');
    case 'down':
      if (values[0] === DIE_MIN) return fail('cannot-lower');
      return player.energy >= TRAINING_ENERGY ? ok : fail('cannot-pay');
    case 'up':
      if (values[0] === DIE_MAX) return fail('cannot-raise');
      return player.energy >= TRAINING_ENERGY ? ok : fail('cannot-pay');
    case 'golem':
      return player.energy >= (move.value as number) ? ok : fail('cannot-pay');
    case 'robot':
      return player.metal >= ROBOT_METAL ? ok : fail('cannot-pay');
    case 'mega-factory':
      return values.every((value) => value === values[0]) ? ok : fail('wrong-dice');
  }
}

/** Uses a card's power (it must be legal: see `checkPower`) on a draft. */
export function usePower(state: GameState, seat: SeatId, move: PowerMove, power: CardPower): void {
  const player = state.players[seat] as PlayerState;
  const dice = move.dice.map((index) => player.dice[index] as Die);
  const built = player.compound.find((entry) => entry.card === move.card);
  if (built) built.activated = true;
  switch (power) {
    case 'flip':
    case 'down':
    case 'up':
      player.energy -= TRAINING_ENERGY;
      for (const die of dice) die.value = changedValue(power, die.value);
      return;
    case 'reroll': {
      player.energy -= TRAINING_ENERGY;
      // In the order of the dice, whatever order the move named them in.
      const order = [...move.dice].sort((a, b) => a - b);
      for (const index of order) (player.dice[index] as Die).value = rollDie(state);
      return;
    }
    case 'golem':
      player.energy -= move.value as number;
      player.dice.push(newDie(move.value as number, true));
      return;
    case 'robot':
      player.metal -= ROBOT_METAL;
      player.dice.push(newDie(rollDie(state), true));
      return;
    case 'mega-factory':
      for (const die of dice) die.place = { kind: 'card', card: move.card };
      player.goods += MEGA_FACTORY_GOODS;
      player.dice.push(newDie(move.value as number, true));
      if (built) built.made = { goods: MEGA_FACTORY_GOODS };
      return;
  }
}

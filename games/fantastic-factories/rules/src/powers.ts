// The cards whose activation is not a plain recipe (rulebook pages 10-12): the Training cards
// change unplaced dice (Dojo, Fitness Center, Gymnasium, Temp Agency) and Golem, Robot and Mega
// Factory give an extra (white) die, discarded at the end of the round; Black Market turns a
// discarded blueprint into its build cost. Each card at most once per round, like every card.
// Training may change any unplaced die, extra dice included.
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
  type Made,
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
/** The most metal and energy together Black Market gives. */
export const BLACK_MARKET_MAX = 4;

/** Black Market's metal and energy, chosen by the player when the card costs more than 4. */
export interface Split {
  metal: number;
  energy: number;
}

/** The parts of an `activate` move a power reads. */
export interface PowerMove {
  card: BlueprintId;
  /** Training: the dice changed (not placed). Mega Factory: the three dice on its slots. */
  dice: number[];
  discard?: BlueprintId[];
  option?: number;
  /** Golem's X, or the value of Mega Factory's extra die. */
  value?: number;
  /** Black Market: the metal and energy taken, when the discarded card costs more than 4. */
  split?: Split;
}

/**
 * What Black Market gives for discarding `card`: its full build cost (Megalith's discount
 * ignored), and whether the player must split `BLACK_MARKET_MAX` between metal and energy.
 */
export function blackMarketValue(card: BlueprintId): Split & { split: boolean } {
  const { metal, energy } = blueprintOf(card);
  return { metal, energy, split: metal + energy > BLACK_MARKET_MAX };
}

/** Every split Black Market allows for `card`, the most metal first; empty when none is asked. */
export function blackMarketSplits(card: BlueprintId): Split[] {
  const cost = blackMarketValue(card);
  if (!cost.split) return [];
  const splits: Split[] = [];
  for (let metal = Math.min(cost.metal, BLACK_MARKET_MAX); metal >= 0; metal--) {
    const energy = BLACK_MARKET_MAX - metal;
    if (energy <= cost.energy) splits.push({ metal, energy });
  }
  return splits;
}

/** What Black Market gives for `card` with the move's split (it must be legal). */
function blackMarketGain(card: BlueprintId, split: Split | undefined): Split {
  const cost = blackMarketValue(card);
  return cost.split && split ? split : { metal: cost.metal, energy: cost.energy };
}

function checkSplit(card: BlueprintId, split: Split | undefined): Check {
  if (!blackMarketValue(card).split) return split === undefined ? ok : fail('bad-split');
  if (split === undefined) return fail('split-needed');
  return blackMarketSplits(card).some(
    (allowed) => allowed.metal === split.metal && allowed.energy === split.energy,
  )
    ? ok
    : fail('bad-split');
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
    case 'black-market':
      return 1;
  }
}

/**
 * Whether `player`, holding `hand`, may use a power (the caller checked that the card is built
 * and unused, or copied by Replicator).
 */
export function checkPower(
  player: PlayerState,
  hand: readonly BlueprintId[],
  move: PowerMove,
  power: CardPower,
): Check {
  if (move.option !== undefined && move.option !== 0) return fail('bad-option');
  const discard = move.discard ?? [];
  if (power === 'black-market') {
    if (discard.length !== 1) return fail('bad-discard');
    if (!hand.includes(discard[0] as BlueprintId)) return fail('not-in-hand');
    const split = checkSplit(discard[0] as BlueprintId, move.split);
    if (!split.ok) return split;
  } else {
    if (discard.length > 0) return fail('bad-discard');
    if (move.split !== undefined) return fail('bad-split');
  }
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
    case 'black-market':
      // Any die: its value does not matter.
      return ok;
  }
}

/**
 * Uses a power (it must be legal: see `checkPower`) on a draft; dice placed by it go on
 * `move.card` (Replicator's own card when it copies). Returns what it gave, for the card to show.
 * The caller marks the card activated.
 */
export function usePower(
  state: GameState,
  seat: SeatId,
  move: PowerMove,
  power: CardPower,
): Made | undefined {
  const player = state.players[seat] as PlayerState;
  const dice = move.dice.map((index) => player.dice[index] as Die);
  switch (power) {
    case 'flip':
    case 'down':
    case 'up':
      player.energy -= TRAINING_ENERGY;
      for (const die of dice) die.value = changedValue(power, die.value);
      return undefined;
    case 'reroll': {
      player.energy -= TRAINING_ENERGY;
      // In the order of the dice, whatever order the move named them in.
      const order = [...move.dice].sort((a, b) => a - b);
      for (const index of order) (player.dice[index] as Die).value = rollDie(state);
      return undefined;
    }
    case 'golem':
      player.energy -= move.value as number;
      player.dice.push(newDie(move.value as number, true));
      return undefined;
    case 'robot':
      player.metal -= ROBOT_METAL;
      player.dice.push(newDie(rollDie(state), true));
      return undefined;
    case 'mega-factory':
      for (const die of dice) die.place = { kind: 'card', card: move.card };
      player.goods += MEGA_FACTORY_GOODS;
      player.dice.push(newDie(move.value as number, true));
      return { goods: MEGA_FACTORY_GOODS };
    case 'black-market': {
      for (const die of dice) die.place = { kind: 'card', card: move.card };
      const card = (move.discard as BlueprintId[])[0] as BlueprintId;
      const hand = state.hands[seat] as BlueprintId[];
      hand.splice(hand.indexOf(card), 1);
      state.blueprintDiscard.push(card);
      const gain = blackMarketGain(card, move.split);
      player.metal += gain.metal;
      player.energy += gain.energy;
      const made: Made = {};
      if (gain.metal > 0) made.metal = gain.metal;
      if (gain.energy > 0) made.energy = gain.energy;
      return made;
    }
  }
}

// Activating a compound card (rulebook page 5): pay everything left of the arrow (dice on its
// worker slots, resources, blueprints from the hand), gain everything right of it at once; each
// card at most once per round. One engine for every plain recipe in the card data (`cards.ts`);
// the cards with a power (Training, Golem, Robot, Mega Factory) go to `powers.ts`.
import {
  blueprintOf,
  type Amount,
  type BlueprintId,
  type DiceCondition,
  type RecipeGain,
  type RecipeOption,
} from './cards';
import { checkPower, powerOf, usePower } from './powers';
import { drawInto } from './setup';
import { checkDie, checkWorking } from './work';
import {
  fail,
  ok,
  type Board,
  type Check,
  type Die,
  type GameState,
  type Made,
  type PlayerState,
  type SeatId,
} from './types';

export type ActivateMove = {
  type: 'activate';
  card: BlueprintId;
  /** The player's unplaced dice put on the card's worker slots (indexes into their dice). */
  dice: number[];
  /** The blueprints discarded from the hand, when the recipe asks for some. */
  discard?: BlueprintId[];
  /** Which of the card's recipes (Harvester, Manufactory, Motherlode); 0 when it has one. */
  option?: number;
  /** A chosen value: Golem's X, or the value of Mega Factory's extra die (`powers.ts`). */
  value?: number;
};

/** The dice a condition needs. */
export function diceNeeded(condition: DiceCondition): number {
  return condition.kind === 'none' ? 0 : condition.kind === 'one' ? 1 : condition.count;
}

/** Whether these die values meet the condition. */
export function meetsCondition(condition: DiceCondition, values: readonly number[]): boolean {
  if (values.length !== diceNeeded(condition)) return false;
  switch (condition.kind) {
    case 'none':
      return true;
    case 'one':
      return condition.values === undefined || condition.values.includes(values[0] as number);
    case 'same':
      return values.every((value) => value === values[0]);
    case 'run': {
      const sorted = [...values].sort((a, b) => a - b);
      return sorted.every((value, i) => value === (sorted[0] as number) + i);
    }
    case 'sum':
      return values.reduce((total, value) => total + value, 0) >= condition.min;
  }
}

/** X on a recipe: the value of its die, or of its matching dice (0 when it has neither). */
export const xOf = (condition: DiceCondition, values: readonly number[]): number =>
  condition.kind === 'one' || condition.kind === 'same' ? (values[0] ?? 0) : 0;

const amount = (value: Amount | undefined, x: number): number =>
  value === undefined ? 0 : value === 'X' ? x : value;

/** The recipe option a move picks, or why it cannot be activated. */
export function recipeOption(
  card: BlueprintId,
  option: number | undefined,
): { ok: true; recipe: RecipeOption } | { ok: false; reason: string } {
  const data = blueprintOf(card);
  if (!data.recipe) {
    return {
      ok: false,
      reason: data.type === 'monument' ? 'cannot-activate' : 'not-available-yet',
    };
  }
  const index = option ?? 0;
  const recipe = Number.isInteger(index) ? data.recipe[index] : undefined;
  if (!recipe) return { ok: false, reason: 'bad-option' };
  return { ok: true, recipe };
}

export function checkActivate(board: Board, seat: SeatId, move: ActivateMove): Check {
  const working = checkWorking(board, seat);
  if (!working.ok) return working;
  const player = board.players[seat] as PlayerState;
  const built = player.compound.find((entry) => entry.card === move.card);
  if (!built) return fail('not-built');
  if (built.activated) return fail('already-activated');
  const power = powerOf(move.card);
  if (power) return checkPower(player, move, power);
  if (move.value !== undefined) return fail('bad-value');
  const option = recipeOption(move.card, move.option);
  if (!option.ok) return option;
  const { dice, cost } = option.recipe;

  if (new Set(move.dice).size !== move.dice.length) return fail('bad-die');
  for (const index of move.dice) {
    const die = checkDie(player, index);
    if (!die.ok) return die;
  }
  const values = move.dice.map((index) => (player.dice[index] as Die).value);
  if (!meetsCondition(dice, values)) return fail('wrong-dice');

  const x = xOf(dice, values);
  if (player.energy < amount(cost.energy, x) || player.metal < amount(cost.metal, x)) {
    return fail('cannot-pay');
  }
  const discard = move.discard ?? [];
  if (discard.length !== (cost.discard ?? 0)) return fail('bad-discard');
  if (new Set(discard).size !== discard.length) return fail('bad-discard');
  const hand = board.hands[seat] ?? [];
  return discard.every((card) => hand.includes(card)) ? ok : fail('not-in-hand');
}

/** Activates a card (it must be legal: see `checkActivate`) on a draft. */
export function activate(state: GameState, seat: SeatId, move: ActivateMove): void {
  const power = powerOf(move.card);
  if (power) {
    usePower(state, seat, move, power);
    return;
  }
  const player = state.players[seat] as PlayerState;
  const { recipe } = recipeOption(move.card, move.option) as { ok: true; recipe: RecipeOption };
  const values = move.dice.map((index) => (player.dice[index] as Die).value);
  const x = xOf(recipe.dice, values);
  for (const index of move.dice) {
    (player.dice[index] as Die).place = { kind: 'card', card: move.card };
  }
  player.energy -= amount(recipe.cost.energy, x);
  player.metal -= amount(recipe.cost.metal, x);
  const hand = state.hands[seat] as BlueprintId[];
  for (const card of move.discard ?? []) {
    hand.splice(hand.indexOf(card), 1);
    state.blueprintDiscard.push(card);
  }
  const made = madeBy(recipe.gain, x);
  player.goods += made.goods ?? 0;
  player.metal += made.metal ?? 0;
  player.energy += made.energy ?? 0;
  drawInto(state, seat, made.draw ?? 0);
  const built = player.compound.find((entry) => entry.card === move.card);
  if (built) {
    built.activated = true;
    built.made = made;
  }
}

/** A recipe's gain with X resolved, keeping only what is above 0. */
export function madeBy(gain: RecipeGain, x: number): Made {
  const made: Made = {};
  for (const key of ['goods', 'metal', 'energy', 'draw'] as const) {
    const value = amount(gain[key], x);
    if (value > 0) made[key] = value;
  }
  return made;
}

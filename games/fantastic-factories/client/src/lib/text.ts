// The plain board's lines for cards, recipes and players, from the card data (texts from the
// game's locale files; the drawn cards come in Fantastic Factories 03).
import {
  blueprintOf,
  contractorKindOf,
  contractorOf,
  kindOf,
  type Amount,
  type BlueprintId,
  type ContractorId,
  type DiceCondition,
  type RecipeCost,
  type RecipeGain,
  type RecipeOption,
  type SeatId,
  type Tool,
} from '@factories/rules';
import { seatInfo, type SeatPresence } from '@platform/ui/game';
import { t } from '../i18n';

export const cardName = (card: BlueprintId): string => t(`cards.${kindOf(card)}`);

export const contractorName = (card: ContractorId): string =>
  t(`contractors.${contractorKindOf(card)}`);

/** A contractor space in words: name, effect, the tool to hire with and any energy to pay. */
export function contractorLabel(card: ContractorId, tool: Tool): string {
  const { energy } = contractorOf(card);
  const label = t('market.contractorLabel', {
    name: contractorName(card),
    text: t(`contractorText.${contractorKindOf(card)}`),
    tool: t(`tools.${tool}`),
  });
  return energy > 0 ? `${label} ${t('market.extraCost', { count: energy })}` : label;
}

/** A blueprint's name, type, tool, cost and prestige. */
export function cardLine(card: BlueprintId): string {
  const data = blueprintOf(card);
  return t('card.line', {
    name: cardName(card),
    type: t(`types.${data.type}`),
    tool: t(`tools.${data.tool}`),
    metal: data.metal,
    energy: data.energy,
    prestige: data.prestige,
  });
}

function diceText(dice: DiceCondition): string {
  switch (dice.kind) {
    case 'none':
      return t('recipe.noDie');
    case 'one':
      return dice.values
        ? t('recipe.dieOf', { values: dice.values.join('/') })
        : t('recipe.anyDie');
    case 'same':
      return t('recipe.same', { count: dice.count });
    case 'run':
      return t('recipe.run');
    case 'sum':
      return t('recipe.sum', { min: dice.min });
  }
}

const KEYS = ['goods', 'metal', 'energy', 'discard', 'draw'] as const;

function amounts(part: RecipeCost & RecipeGain): string[] {
  return KEYS.flatMap((key) => {
    const amount = part[key] as Amount | undefined;
    return amount === undefined ? [] : [t(`recipe.${key}`, { amount })];
  });
}

/** One recipe: its dice and cost, an arrow, its gain. */
export function recipeText(option: RecipeOption): string {
  const cost = [diceText(option.dice), ...amounts(option.cost)].join(', ');
  return t('recipe.line', { cost, gain: amounts(option.gain).join(', ') });
}

/** What one recipe gives, in words ("4 metal"). */
export const gainText = (option: RecipeOption): string => amounts(option.gain).join(', ');

/** A card's recipes, one after the other, or why it has none. */
export function recipesText(card: BlueprintId): string {
  const data = blueprintOf(card);
  if (data.recipe) return data.recipe.map(recipeText).join(' / ');
  if (data.power) return t(`powers.${data.power}`);
  if (data.copier) return t('replicator.text');
  if (data.trigger) return t(`triggers.${kindOf(card) as 'laboratory'}`);
  return t('compound.monument');
}

/** A seat's player by name, or "Seat 3" while it is empty (held for whoever takes it). */
export function seatName(presence: SeatPresence | null, seat: SeatId): string {
  return seatInfo(presence, seat)?.name ?? t('board.seat', { n: seat.slice(1) });
}

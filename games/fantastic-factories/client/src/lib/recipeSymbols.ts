// What a card's picture shows of its recipe: the inputs, the outputs and a note. Display only.
// A recipe in the card data is drawn from it; the cards without a plain recipe (those with a
// power: Training, Golem, Robot, Mega Factory; the other Special cards, Black Market and
// Monuments) are drawn from `PRINTED`.
import {
  BLUEPRINTS,
  type Amount,
  type BlueprintKind,
  type DiceCondition,
  type Recipe,
  type RecipeGain,
  type RecipeOption,
} from '@factories/rules';
import type en from '../locales/en.json';

type Words = keyof (typeof en)['art']['words'];
type Notes = keyof (typeof en)['art']['notes'];

export type ResourceSymbol = 'metal' | 'energy' | 'goods' | 'blueprint';

export type Token =
  /** A die space with its condition. */
  | { type: 'die'; condition: string }
  /** An amount of a resource; `amount` is empty when the card gives no number. */
  | { type: 'resource'; resource: ResourceSymbol; amount: string; discard?: boolean }
  | { type: 'word'; word: Words }
  /** Between two outputs: both ("+") or one of them ("/"). */
  | { type: 'joint'; text: '+' | '/' };

export interface CardNote {
  key: Notes;
  values?: Record<string, string | number>;
}

export interface RecipeSymbols {
  inputs: Token[];
  outputs: Token[];
  notes: CardNote[];
}

const die = (condition: string): Token => ({ type: 'die', condition });
const word = (value: Words): Token => ({ type: 'word', word: value });
const resource = (name: ResourceSymbol, amount: Amount | '' = '', discard = false): Token => ({
  type: 'resource',
  resource: name,
  amount: String(amount),
  ...(discard && { discard }),
});

function diceTokens(dice: DiceCondition, usesX: boolean): Token[] {
  switch (dice.kind) {
    case 'none':
      return [];
    case 'one':
      return [die(dice.values ? valuesText(dice.values) : usesX ? 'X' : '?')];
    case 'same':
      return Array.from({ length: dice.count }, () => die('X'));
    case 'run':
      return ['X', 'X+1', 'X+2'].map(die);
    case 'sum':
      return Array.from({ length: dice.count }, () => die('?'));
  }
}

/** "4", or "1-3" for consecutive values. */
function valuesText(values: readonly number[]): string {
  return values.length === 1 ? `${values[0]}` : `${values[0]}-${values[values.length - 1]}`;
}

const GAINS = [
  ['goods', 'goods'],
  ['metal', 'metal'],
  ['energy', 'energy'],
  ['draw', 'blueprint'],
] as const satisfies readonly (readonly [keyof RecipeGain, ResourceSymbol])[];

const gainTokens = (gain: RecipeGain): Token[] =>
  GAINS.flatMap(([key, name]) => {
    const amount = gain[key];
    return amount === undefined ? [] : [resource(name, amount)];
  });

const joined = (tokens: Token[], text: '+' | '/'): Token[] =>
  tokens.flatMap((token, i) => (i === 0 ? [token] : [{ type: 'joint', text }, token]));

/** Several recipes of one card share their inputs; what differs in the gains is split by "/". */
function fromRecipe(recipe: Recipe): RecipeSymbols {
  const first = recipe[0] as RecipeOption;
  // Motherlode: the die's value picks the recipe, so one "?" space and a note per choice.
  const byValue = recipe.some((o) => JSON.stringify(o.dice) !== JSON.stringify(first.dice));
  const usesX = [first.cost, first.gain].some((part) => Object.values(part).includes('X'));
  const { discard, metal, energy } = first.cost;
  const inputs: Token[] = [
    ...(byValue ? [die('?')] : diceTokens(first.dice, usesX)),
    ...(discard === undefined ? [] : [resource('blueprint', discard, true)]),
    ...(metal === undefined ? [] : [resource('metal', metal)]),
    ...(energy === undefined ? [] : [resource('energy', energy)]),
  ];

  const shared = (key: keyof RecipeGain) => recipe.every((o) => o.gain[key] === first.gain[key]);
  const pick = (option: RecipeOption, common: boolean): RecipeGain =>
    Object.fromEntries(
      Object.entries(option.gain).filter(([key]) => shared(key as never) === common),
    );
  const common = recipe.length === 1 ? gainTokens(first.gain) : gainTokens(pick(first, true));
  const choices =
    recipe.length === 1 ? [] : recipe.flatMap((option) => gainTokens(pick(option, false)));
  const outputs: Token[] = [
    ...joined(common, '+'),
    ...(common.length && choices.length ? [{ type: 'joint', text: '+' } as const] : []),
    ...joined(choices, '/'),
  ];

  const notes: CardNote[] = byValue
    ? recipe.map((option) => ({
        key: 'choice',
        values: {
          values: option.dice.kind === 'one' ? valuesText(option.dice.values ?? []) : '',
          amount: Object.values(option.gain)[0] as Amount,
        },
      }))
    : first.dice.kind === 'sum'
      ? [{ key: 'sum', values: { min: first.dice.min } }]
      : [];
  return { inputs, outputs, notes };
}

const printed = (inputs: Token[], outputs: Token[], note?: Notes): RecipeSymbols => ({
  inputs,
  outputs,
  notes: note ? [{ key: note }] : [],
});

const ENERGY_1 = resource('energy', 1);

const PRINTED: Partial<Record<BlueprintKind, RecipeSymbols>> = {
  beacon: printed([], [], 'beacon'),
  'black-market': printed(
    [die('?'), resource('blueprint', 1, true)],
    joined([resource('metal'), resource('energy')], '/'),
    'buildCostUpTo',
  ),
  dojo: printed([ENERGY_1], [word('flip')], 'oppositeSide'),
  'fitness-center': printed([ENERGY_1], [word('minusOne')]),
  golem: printed([resource('energy', 'X')], [die('X')], 'extraDieRound'),
  gymnasium: printed([ENERGY_1], [word('plusOne')]),
  laboratory: printed([word('gainGood')], [resource('blueprint', 1)], 'oncePerRound'),
  'mega-factory': printed(
    [die('X'), die('X'), die('X')],
    joined([resource('goods', 2), die('?')], '+'),
    'extraDie',
  ),
  megalith: printed([], [], 'megalith'),
  obelisk: printed([], [], 'multiple'),
  replicator: printed([ENERGY_1], [word('copyCard')], 'fromMarket'),
  robot: printed([resource('metal', 1)], [die('?')], 'rollExtra'),
  'scrap-yard': printed([word('buildCard')], [resource('metal', 1)], 'oncePerRound'),
  'solar-array': printed([word('buildCard')], [resource('energy', 2)], 'oncePerRound'),
  'temp-agency': printed([ENERGY_1], [word('reroll')], 'anyNumber'),
};

export function recipeSymbols(kind: BlueprintKind): RecipeSymbols {
  const { recipe } = BLUEPRINTS[kind];
  return recipe ? fromRecipe(recipe) : (PRINTED[kind] ?? printed([], []));
}

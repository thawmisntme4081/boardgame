// The blueprint cards (74 cards of 32 kinds), read from the rulebook's appendix (pages 10–12) and
// the reference's table (`docs/reference/fantastic-factories-rules.md`). Recipes are data: the
// recipe engine (`recipes.ts`) reads them; a card without one cannot be activated (yet).

/** The four tool symbols, named by their color. */
export const TOOLS = ['blue', 'green', 'orange', 'pink'] as const;
export type Tool = (typeof TOOLS)[number];

export const CARD_TYPES = ['production', 'utility', 'training', 'special', 'monument'] as const;
export type CardType = (typeof CARD_TYPES)[number];

/** An amount on a recipe: a number, or `'X'`, the value of the die (or of the matching dice). */
export type Amount = number | 'X';

/** The dice a recipe needs on its worker slots. */
export type DiceCondition =
  /** No die. */
  | { kind: 'none' }
  /** One die; of one of `values` when given, of any value otherwise (X = its value). */
  | { kind: 'one'; values?: readonly number[] }
  /** `count` dice of the same value: X=X or X=X=X (X = that value). */
  | { kind: 'same'; count: 2 | 3 }
  /** Three dice of consecutive values (X, X+1, X+2), in any order. */
  | { kind: 'run'; count: 3 }
  /** `count` dice whose values add up to `min` or more. */
  | { kind: 'sum'; count: 3; min: number };

/** What a recipe costs besides its dice (left of the arrow). */
export interface RecipeCost {
  energy?: Amount;
  metal?: Amount;
  /** Blueprints discarded from the hand. */
  discard?: number;
}

/** What a recipe gives (right of the arrow). */
export interface RecipeGain {
  goods?: Amount;
  metal?: Amount;
  energy?: Amount;
  /** Blueprints drawn from the deck. */
  draw?: Amount;
}

/**
 * One way to activate a card: its dice, its cost and its gain. A card with several (Harvester,
 * Manufactory, Motherlode) lets the player choose one.
 */
export interface RecipeOption {
  dice: DiceCondition;
  cost: RecipeCost;
  gain: RecipeGain;
}

export type Recipe = readonly RecipeOption[];

export interface BlueprintKindData {
  id: BlueprintKind;
  name: string;
  type: CardType;
  tool: Tool;
  metal: number;
  energy: number;
  /** Prestige printed on the card; Beacon's depends on the build order (`BEACON_PRESTIGE`). */
  prestige: number;
  copies: number;
  /** More than one may be built (Beacon, Obelisk); every other card is one per name. */
  multiple?: boolean;
  /** Costs 1 metal less per Monument already in the compound (Megalith). */
  monumentDiscount?: boolean;
  /** The plain recipe; absent for Monuments and the cards below. */
  recipe?: Recipe;
  /** What a card that is not a plain recipe does when activated (Training, extra dice). */
  power?: CardPower;
  /** What a card that is never activated gives on its own (Laboratory, Scrap Yard, Solar Array). */
  trigger?: CardTrigger;
  /** Uses a marketplace blueprint's activation (Replicator; `recipes.ts`). */
  copier?: true;
}

/**
 * What a card with a power does when activated (`powers.ts`); each once per round.
 * - `flip` (Dojo), `down` (Fitness Center), `up` (Gymnasium): 1 energy, one unplaced die turned
 *   to 7 minus its value, lowered by 1 (not a 1) or raised by 1 (not a 6); the die stays unplaced.
 * - `reroll` (Temp Agency): 1 energy, one or more unplaced dice rolled again.
 * - `golem`: X energy, an extra die of value X (chosen, 1 to 6).
 * - `robot`: 1 metal, an extra die rolled.
 * - `mega-factory`: three dice of the same value placed on the card, 2 goods and an extra die of
 *   a chosen value.
 * - `black-market`: any die placed on the card and a blueprint discarded from the hand, its full
 *   build cost gained in metal and energy, at most 4 (the player's split when it costs more).
 */
export type CardPower =
  'flip' | 'down' | 'up' | 'reroll' | 'golem' | 'robot' | 'mega-factory' | 'black-market';

/** The cards with a power (the others with a recipe in `RECIPES`, or none yet). */
export const POWERS: Partial<Record<BlueprintKind, CardPower>> = {
  dojo: 'flip',
  'fitness-center': 'down',
  gymnasium: 'up',
  'temp-agency': 'reroll',
  golem: 'golem',
  robot: 'robot',
  'mega-factory': 'mega-factory',
  'black-market': 'black-market',
};

/**
 * What a card gives on its own, once per round (`triggers.ts`): after the player builds another
 * card (Scrap Yard, Solar Array), or after they gain goods (Laboratory draws blueprints).
 */
export interface CardTrigger {
  on: 'build' | 'goods';
  gain: { metal?: number; energy?: number; draw?: number };
}

/** The cards that trigger on their own. */
export const TRIGGERS: Partial<Record<BlueprintKind, CardTrigger>> = {
  laboratory: { on: 'goods', gain: { draw: 1 } },
  'scrap-yard': { on: 'build', gain: { metal: 1 } },
  'solar-array': { on: 'build', gain: { energy: 2 } },
};

export const BLUEPRINT_KINDS = [
  'aluminum-factory',
  'assembly-line',
  'battery-factory',
  'beacon',
  'biolab',
  'black-market',
  'concrete-plant',
  'dojo',
  'fitness-center',
  'foundry',
  'fulfillment-center',
  'golem',
  'gymnasium',
  'harvester',
  'incinerator',
  'laboratory',
  'manufactory',
  'mega-factory',
  'megalith',
  'motherlode',
  'nuclear-plant',
  'obelisk',
  'power-plant',
  'recycling-plant',
  'refinery',
  'replicator',
  'robot',
  'scrap-yard',
  'solar-array',
  'temp-agency',
  'trash-compactor',
  'warehouse',
] as const;
export type BlueprintKind = (typeof BLUEPRINT_KINDS)[number];

/** Beacon's prestige: the 1st built in a compound is worth 2, the 2nd 3, the 3rd 4, the 4th 5. */
export const BEACON_PRESTIGE: readonly number[] = [2, 3, 4, 5];

type CardRow = Omit<BlueprintKindData, 'id' | 'recipe'>;

const ROWS: Record<BlueprintKind, CardRow> = {
  'aluminum-factory': row('Aluminum Factory', 'production', 'pink', 2, 2, 1, 2),
  'assembly-line': row('Assembly Line', 'production', 'orange', 2, 1, 1, 2),
  'battery-factory': row('Battery Factory', 'production', 'green', 2, 1, 1, 2),
  beacon: { ...row('Beacon', 'monument', 'pink', 2, 4, 2, 4), multiple: true },
  biolab: row('Biolab', 'production', 'orange', 1, 3, 1, 2),
  'black-market': row('Black Market', 'utility', 'orange', 3, 2, 1, 2),
  'concrete-plant': row('Concrete Plant', 'production', 'pink', 2, 2, 1, 2),
  dojo: row('Dojo', 'training', 'orange', 1, 1, 0, 2),
  'fitness-center': row('Fitness Center', 'training', 'green', 1, 0, 0, 3),
  foundry: row('Foundry', 'utility', 'orange', 2, 1, 1, 2),
  'fulfillment-center': row('Fulfillment Center', 'production', 'blue', 2, 1, 1, 2),
  golem: row('Golem', 'special', 'blue', 4, 0, 1, 2),
  gymnasium: row('Gymnasium', 'training', 'pink', 1, 0, 0, 3),
  harvester: row('Harvester', 'utility', 'blue', 1, 2, 1, 2),
  incinerator: row('Incinerator', 'utility', 'pink', 2, 1, 1, 2),
  laboratory: row('Laboratory', 'special', 'green', 1, 4, 1, 2),
  manufactory: row('Manufactory', 'production', 'green', 2, 3, 1, 2),
  'mega-factory': row('Mega Factory', 'production', 'orange', 3, 2, 1, 2),
  megalith: { ...row('Megalith', 'monument', 'green', 5, 2, 3, 3), monumentDiscount: true },
  motherlode: row('Motherlode', 'utility', 'pink', 1, 3, 1, 2),
  'nuclear-plant': row('Nuclear Plant', 'production', 'green', 2, 2, 1, 2),
  obelisk: { ...row('Obelisk', 'monument', 'blue', 3, 1, 2, 5), multiple: true },
  'power-plant': row('Power Plant', 'utility', 'orange', 3, 0, 1, 2),
  'recycling-plant': row('Recycling Plant', 'production', 'orange', 2, 0, 1, 3),
  refinery: row('Refinery', 'utility', 'green', 1, 3, 1, 2),
  replicator: row('Replicator', 'special', 'pink', 2, 2, 1, 2),
  robot: row('Robot', 'special', 'blue', 1, 1, 0, 3),
  'scrap-yard': row('Scrap Yard', 'special', 'green', 1, 2, 0, 2),
  'solar-array': row('Solar Array', 'special', 'orange', 1, 2, 0, 2),
  'temp-agency': row('Temp Agency', 'training', 'blue', 1, 0, 0, 2),
  'trash-compactor': row('Trash Compactor', 'production', 'pink', 2, 1, 1, 2),
  warehouse: row('Warehouse', 'production', 'blue', 3, 2, 1, 2),
};

function row(
  name: string,
  type: CardType,
  tool: Tool,
  metal: number,
  energy: number,
  prestige: number,
  copies: number,
): CardRow {
  return { name, type, tool, metal, energy, prestige, copies };
}

const NO_DICE: DiceCondition = { kind: 'none' };
const ANY_DIE: DiceCondition = { kind: 'one' };
const PAIR: DiceCondition = { kind: 'same', count: 2 };
const die = (...values: number[]): DiceCondition => ({ kind: 'one', values });
const recipe = (dice: DiceCondition, cost: RecipeCost, gain: RecipeGain): RecipeOption => ({
  dice,
  cost,
  gain,
});

/**
 * The plain recipes (Production and Utility cards). Training cards, Golem, Robot, Mega Factory
 * and Black Market have a power (`POWERS`); Laboratory, Scrap Yard and Solar Array a trigger
 * (`TRIGGERS`); Replicator copies another card; Monuments have nothing.
 */
export const RECIPES: Partial<Record<BlueprintKind, Recipe>> = {
  // Production.
  'aluminum-factory': [recipe(PAIR, { energy: 5 }, { goods: 2, metal: 1 })],
  'assembly-line': [recipe({ kind: 'run', count: 3 }, {}, { goods: 2 })],
  'battery-factory': [recipe(NO_DICE, { energy: 4 }, { goods: 1 })],
  biolab: [recipe(die(1), { energy: 1 }, { goods: 1 })],
  'concrete-plant': [recipe(PAIR, { metal: 'X' }, { goods: 2 })],
  'fulfillment-center': [recipe(die(4), { energy: 2 }, { goods: 1, metal: 1 })],
  manufactory: [
    recipe(PAIR, {}, { goods: 1, metal: 2 }),
    recipe(PAIR, {}, { goods: 1, energy: 3 }),
    recipe(PAIR, {}, { goods: 1, draw: 2 }),
  ],
  'nuclear-plant': [recipe(die(6), {}, { goods: 1, energy: 1 })],
  'recycling-plant': [recipe(NO_DICE, { discard: 2, energy: 2 }, { goods: 1, draw: 1 })],
  'trash-compactor': [recipe(PAIR, { discard: 2 }, { goods: 2 })],
  warehouse: [recipe({ kind: 'sum', count: 3, min: 14 }, {}, { goods: 2, energy: 2 })],
  // Utility.
  foundry: [recipe(ANY_DIE, { energy: 'X' }, { metal: 'X' })],
  harvester: [recipe(PAIR, {}, { metal: 4 }), recipe(PAIR, {}, { energy: 7 })],
  incinerator: [recipe(NO_DICE, { discard: 1, metal: 1 }, { energy: 6 })],
  motherlode: [recipe(die(1, 2, 3), {}, { metal: 1 }), recipe(die(4, 5, 6), {}, { metal: 2 })],
  'power-plant': [recipe(ANY_DIE, {}, { energy: 'X' })],
  refinery: [recipe(NO_DICE, { discard: 1, energy: 3 }, { metal: 3 })],
};

/** Every blueprint kind with its data. */
export const BLUEPRINTS: Readonly<Record<BlueprintKind, BlueprintKindData>> = Object.fromEntries(
  BLUEPRINT_KINDS.map((id) => {
    const recipe = RECIPES[id];
    const power = POWERS[id];
    const trigger = TRIGGERS[id];
    return [
      id,
      {
        id,
        ...ROWS[id],
        ...(recipe && { recipe }),
        ...(power && { power }),
        ...(trigger && { trigger }),
        ...(id === 'replicator' && { copier: true as const }),
      },
    ];
  }),
) as Record<BlueprintKind, BlueprintKindData>;

/** One blueprint card: its kind and its copy number, as `beacon-3`. */
export type BlueprintId = `${BlueprintKind}-${number}`;

/** Every blueprint card in the game (74), each copy with its own id. */
export const BLUEPRINT_IDS: readonly BlueprintId[] = BLUEPRINT_KINDS.flatMap((kind) =>
  Array.from({ length: ROWS[kind].copies }, (_, i): BlueprintId => `${kind}-${i + 1}`),
);

const KIND_OF = new Map<string, BlueprintKind>(
  BLUEPRINT_KINDS.flatMap((kind) =>
    Array.from({ length: ROWS[kind].copies }, (_, i) => [`${kind}-${i + 1}`, kind] as const),
  ),
);

export const isBlueprintId = (value: string): value is BlueprintId => KIND_OF.has(value);

/** The kind of a blueprint card. */
export function kindOf(card: BlueprintId): BlueprintKind {
  const kind = KIND_OF.get(card);
  if (!kind) throw new Error(`unknown blueprint ${card}`);
  return kind;
}

/** The data of a blueprint card. */
export const blueprintOf = (card: BlueprintId): BlueprintKindData => BLUEPRINTS[kindOf(card)];

/** The checks the card data must pass (the rulebook's totals). */
export const BLUEPRINT_TOTALS = {
  cards: 74,
  byType: { production: 25, utility: 14, training: 10, special: 13, monument: 12 },
  byTool: { blue: 18, green: 18, orange: 19, pink: 19 },
} as const;

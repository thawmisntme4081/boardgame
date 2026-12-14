// The card data against the rulebook's appendix (pages 10–13), typed here again on purpose so a
// slip in `cards.ts` or `contractors.ts` shows up.
import { describe, expect, it } from 'vitest';
import {
  BEACON_PRESTIGE,
  BLUEPRINT_IDS,
  BLUEPRINT_KINDS,
  BLUEPRINT_TOTALS,
  BLUEPRINTS,
  CARD_TYPES,
  kindOf,
  POWERS,
  RECIPES,
  TOOLS,
  type BlueprintKind,
  type CardType,
  type Recipe,
  type Tool,
} from './cards';
import {
  CONTRACTOR_IDS,
  CONTRACTOR_TOTALS,
  contractorDeck,
  CONTRACTORS,
  CONTRACTORS_IN_PLAY,
} from './contractors';

type Row = [BlueprintKind, CardType, Tool, number, number, number, number];
// kind, type, tool, metal, energy, prestige, copies
const RULEBOOK: Row[] = [
  ['aluminum-factory', 'production', 'pink', 2, 2, 1, 2],
  ['assembly-line', 'production', 'orange', 2, 1, 1, 2],
  ['battery-factory', 'production', 'green', 2, 1, 1, 2],
  ['beacon', 'monument', 'pink', 2, 4, 2, 4],
  ['biolab', 'production', 'orange', 1, 3, 1, 2],
  ['black-market', 'utility', 'orange', 3, 2, 1, 2],
  ['concrete-plant', 'production', 'pink', 2, 2, 1, 2],
  ['dojo', 'training', 'orange', 1, 1, 0, 2],
  ['fitness-center', 'training', 'green', 1, 0, 0, 3],
  ['foundry', 'utility', 'orange', 2, 1, 1, 2],
  ['fulfillment-center', 'production', 'blue', 2, 1, 1, 2],
  ['golem', 'special', 'blue', 4, 0, 1, 2],
  ['gymnasium', 'training', 'pink', 1, 0, 0, 3],
  ['harvester', 'utility', 'blue', 1, 2, 1, 2],
  ['incinerator', 'utility', 'pink', 2, 1, 1, 2],
  ['laboratory', 'special', 'green', 1, 4, 1, 2],
  ['manufactory', 'production', 'green', 2, 3, 1, 2],
  ['mega-factory', 'production', 'orange', 3, 2, 1, 2],
  ['megalith', 'monument', 'green', 5, 2, 3, 3],
  ['motherlode', 'utility', 'pink', 1, 3, 1, 2],
  ['nuclear-plant', 'production', 'green', 2, 2, 1, 2],
  ['obelisk', 'monument', 'blue', 3, 1, 2, 5],
  ['power-plant', 'utility', 'orange', 3, 0, 1, 2],
  ['recycling-plant', 'production', 'orange', 2, 0, 1, 3],
  ['refinery', 'utility', 'green', 1, 3, 1, 2],
  ['replicator', 'special', 'pink', 2, 2, 1, 2],
  ['robot', 'special', 'blue', 1, 1, 0, 3],
  ['scrap-yard', 'special', 'green', 1, 2, 0, 2],
  ['solar-array', 'special', 'orange', 1, 2, 0, 2],
  ['temp-agency', 'training', 'blue', 1, 0, 0, 2],
  ['trash-compactor', 'production', 'pink', 2, 1, 1, 2],
  ['warehouse', 'production', 'blue', 3, 2, 1, 2],
];

const pair = { kind: 'same', count: 2 } as const;
const any = { kind: 'one' } as const;
const none = { kind: 'none' } as const;

const RECIPE_TEXT: Partial<Record<BlueprintKind, Recipe>> = {
  'aluminum-factory': [{ dice: pair, cost: { energy: 5 }, gain: { goods: 2, metal: 1 } }],
  'assembly-line': [{ dice: { kind: 'run', count: 3 }, cost: {}, gain: { goods: 2 } }],
  'battery-factory': [{ dice: none, cost: { energy: 4 }, gain: { goods: 1 } }],
  biolab: [{ dice: { kind: 'one', values: [1] }, cost: { energy: 1 }, gain: { goods: 1 } }],
  'concrete-plant': [{ dice: pair, cost: { metal: 'X' }, gain: { goods: 2 } }],
  foundry: [{ dice: any, cost: { energy: 'X' }, gain: { metal: 'X' } }],
  'fulfillment-center': [
    { dice: { kind: 'one', values: [4] }, cost: { energy: 2 }, gain: { goods: 1, metal: 1 } },
  ],
  harvester: [
    { dice: pair, cost: {}, gain: { metal: 4 } },
    { dice: pair, cost: {}, gain: { energy: 7 } },
  ],
  incinerator: [{ dice: none, cost: { discard: 1, metal: 1 }, gain: { energy: 6 } }],
  manufactory: [
    { dice: pair, cost: {}, gain: { goods: 1, metal: 2 } },
    { dice: pair, cost: {}, gain: { goods: 1, energy: 3 } },
    { dice: pair, cost: {}, gain: { goods: 1, draw: 2 } },
  ],
  motherlode: [
    { dice: { kind: 'one', values: [1, 2, 3] }, cost: {}, gain: { metal: 1 } },
    { dice: { kind: 'one', values: [4, 5, 6] }, cost: {}, gain: { metal: 2 } },
  ],
  'nuclear-plant': [
    { dice: { kind: 'one', values: [6] }, cost: {}, gain: { goods: 1, energy: 1 } },
  ],
  'power-plant': [{ dice: any, cost: {}, gain: { energy: 'X' } }],
  'recycling-plant': [{ dice: none, cost: { discard: 2, energy: 2 }, gain: { goods: 1, draw: 1 } }],
  refinery: [{ dice: none, cost: { discard: 1, energy: 3 }, gain: { metal: 3 } }],
  'trash-compactor': [{ dice: pair, cost: { discard: 2 }, gain: { goods: 2 } }],
  warehouse: [
    { dice: { kind: 'sum', count: 3, min: 14 }, cost: {}, gain: { goods: 2, energy: 2 } },
  ],
};

describe('blueprint data', () => {
  it('has the 32 kinds of the rulebook', () => {
    expect([...BLUEPRINT_KINDS].sort()).toEqual(RULEBOOK.map(([kind]) => kind).sort());
  });

  it.each(RULEBOOK)('%s', (kind, type, tool, metal, energy, prestige, copies) => {
    expect(BLUEPRINTS[kind]).toMatchObject({ type, tool, metal, energy, prestige, copies });
  });

  it('adds up to the totals by type and by tool', () => {
    expect(BLUEPRINT_IDS).toHaveLength(74);
    expect(new Set(BLUEPRINT_IDS).size).toBe(74);
    const count = (of: (kind: BlueprintKind) => string, value: string) =>
      BLUEPRINT_IDS.filter((card) => of(kindOf(card)) === value).length;
    const byType = Object.fromEntries(
      CARD_TYPES.map((type) => [type, count((kind) => BLUEPRINTS[kind].type, type)]),
    );
    const byTool = Object.fromEntries(
      TOOLS.map((tool) => [tool, count((kind) => BLUEPRINTS[kind].tool, tool)]),
    );
    expect(byType).toEqual({
      production: 25,
      utility: 14,
      training: 10,
      special: 13,
      monument: 12,
    });
    expect(byTool).toEqual({ blue: 18, green: 18, orange: 19, pink: 19 });
    expect(BLUEPRINT_TOTALS).toEqual({ cards: 74, byType, byTool });
  });

  it('gives a power to the Training cards, Golem, Robot, Mega Factory and Black Market only', () => {
    expect(POWERS).toEqual({
      'black-market': 'black-market',
      dojo: 'flip',
      'fitness-center': 'down',
      gymnasium: 'up',
      'temp-agency': 'reroll',
      golem: 'golem',
      robot: 'robot',
      'mega-factory': 'mega-factory',
    });
    for (const kind of BLUEPRINT_KINDS) expect(BLUEPRINTS[kind].power).toBe(POWERS[kind]);
  });

  it('marks only Beacon and Obelisk as buildable twice, and only Megalith as discounted', () => {
    expect(BLUEPRINT_KINDS.filter((kind) => BLUEPRINTS[kind].multiple)).toEqual([
      'beacon',
      'obelisk',
    ]);
    expect(BLUEPRINT_KINDS.filter((kind) => BLUEPRINTS[kind].monumentDiscount)).toEqual([
      'megalith',
    ]);
    expect(BEACON_PRESTIGE).toEqual([2, 3, 4, 5]);
  });

  it('has the recipes of the rulebook for every Production and Utility card of this phase', () => {
    expect(RECIPES).toEqual(RECIPE_TEXT);
    const due = BLUEPRINT_KINDS.filter(
      (kind) =>
        ['production', 'utility'].includes(BLUEPRINTS[kind].type) &&
        kind !== 'mega-factory' &&
        kind !== 'black-market',
    );
    expect(Object.keys(RECIPES).sort()).toEqual(due.sort());
  });
});

describe('contractor data', () => {
  it.each([
    ['architect', 2, 0, true],
    ['electrician', 2, 0, true],
    ['engineer', 1, 4, false],
    ['foreman', 1, 2, false],
    ['hired-hands', 3, 3, false],
    ['investor', 3, 0, false],
    ['miner', 2, 0, true],
    ['specialist', 3, 0, false],
  ] as const)('%s', (kind, copies, energy, opponent) => {
    expect(CONTRACTORS[kind]).toMatchObject({ copies, energy });
    expect(Boolean(CONTRACTORS[kind].opponent)).toBe(opponent);
  });

  it('has 17 cards, all in the deck', () => {
    expect(CONTRACTOR_IDS).toHaveLength(17);
    expect([...CONTRACTORS_IN_PLAY].sort()).toEqual([
      'architect',
      'electrician',
      'engineer',
      'foreman',
      'hired-hands',
      'investor',
      'miner',
      'specialist',
    ]);
    expect(contractorDeck()).toHaveLength(17);
    expect(CONTRACTOR_TOTALS).toEqual({ cards: 17, inPlay: 17 });
  });
});

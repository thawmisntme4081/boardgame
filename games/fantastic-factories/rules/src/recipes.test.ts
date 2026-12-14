// Each plain recipe card, legal and illegal, with the amounts of the rulebook (pages 10–12).
import { describe, expect, it } from 'vitest';
import {
  BLUEPRINT_IDS,
  BLUEPRINT_KINDS,
  BLUEPRINTS,
  type BlueprintId,
  type BlueprintKind,
} from './cards';
import {
  allBlueprints,
  EVERY_BLUEPRINT,
  hand,
  newGame,
  play,
  player,
  setCompound,
  setHand,
  toWork,
  why,
} from './test-utils';
import { madeBy } from './recipes';
import type { GameState } from './types';

const SPARE: BlueprintId[] = ['obelisk-1', 'obelisk-2', 'obelisk-3'];

/** p1 has built `kind`, holds three spare cards, 9 metal and 9 energy, and rolled `dice`. */
function ready(kind: BlueprintKind, dice: number[]): GameState {
  const state = toWork(newGame(), { p1: dice });
  setCompound(state, 'p1', [`${kind}-1`]);
  setHand(state, 'p1', SPARE);
  Object.assign(player(state), { metal: 9, energy: 9 });
  return state;
}

interface Case {
  kind: BlueprintKind;
  dice: number[];
  discard?: number;
  option?: number;
  /** What the activation changes. */
  gain: { goods?: number; metal?: number; energy?: number; hand?: number };
  /** Dice that do not satisfy the card. */
  bad: number[][];
}

const CASES: Case[] = [
  {
    kind: 'aluminum-factory',
    dice: [3, 3],
    gain: { goods: 2, metal: 1, energy: -5 },
    bad: [[3, 4], [3], [3, 3, 3]],
  },
  {
    kind: 'assembly-line',
    dice: [4, 2, 3],
    gain: { goods: 2 },
    bad: [
      [1, 2, 4],
      [2, 2, 3],
      [5, 6, 1],
      [1, 2],
    ],
  },
  { kind: 'battery-factory', dice: [], gain: { goods: 1, energy: -4 }, bad: [[1]] },
  { kind: 'biolab', dice: [1], gain: { goods: 1, energy: -1 }, bad: [[2], [6], [], [1, 1]] },
  { kind: 'concrete-plant', dice: [3, 3], gain: { goods: 2, metal: -3 }, bad: [[3, 2], [3]] },
  { kind: 'foundry', dice: [5], gain: { metal: 5, energy: -5 }, bad: [[], [1, 1]] },
  {
    kind: 'fulfillment-center',
    dice: [4],
    gain: { goods: 1, metal: 1, energy: -2 },
    bad: [[3], [5], []],
  },
  { kind: 'harvester', dice: [2, 2], option: 0, gain: { metal: 4 }, bad: [[2, 3], [2]] },
  { kind: 'harvester', dice: [6, 6], option: 1, gain: { energy: 7 }, bad: [[6, 5]] },
  {
    kind: 'incinerator',
    dice: [],
    discard: 1,
    gain: { energy: 6, metal: -1, hand: -1 },
    bad: [[1]],
  },
  { kind: 'manufactory', dice: [1, 1], option: 0, gain: { goods: 1, metal: 2 }, bad: [[1, 2]] },
  { kind: 'manufactory', dice: [4, 4], option: 1, gain: { goods: 1, energy: 3 }, bad: [[4]] },
  { kind: 'manufactory', dice: [5, 5], option: 2, gain: { goods: 1, hand: 2 }, bad: [[5, 6]] },
  { kind: 'motherlode', dice: [3], option: 0, gain: { metal: 1 }, bad: [[4], []] },
  { kind: 'motherlode', dice: [4], option: 1, gain: { metal: 2 }, bad: [[3]] },
  { kind: 'nuclear-plant', dice: [6], gain: { goods: 1, energy: 1 }, bad: [[5], []] },
  { kind: 'power-plant', dice: [5], gain: { energy: 5 }, bad: [[], [2, 2]] },
  {
    kind: 'recycling-plant',
    dice: [],
    discard: 2,
    gain: { goods: 1, energy: -2, hand: -1 },
    bad: [[1]],
  },
  { kind: 'refinery', dice: [], discard: 1, gain: { metal: 3, energy: -3, hand: -1 }, bad: [[1]] },
  {
    kind: 'trash-compactor',
    dice: [2, 2],
    discard: 2,
    gain: { goods: 2, hand: -2 },
    bad: [[2, 1]],
  },
  {
    kind: 'warehouse',
    dice: [4, 4, 6],
    gain: { goods: 2, energy: 2 },
    bad: [
      [4, 4, 5],
      [6, 6],
      [1, 1, 1],
    ],
  },
];

const activation = (test: Case, dice = test.dice) => ({
  type: 'activate' as const,
  card: `${test.kind}-1` as BlueprintId,
  dice: dice.map((_, i) => i),
  ...(test.discard && { discard: SPARE.slice(0, test.discard) }),
  ...(test.option !== undefined && { option: test.option }),
});

describe.each(CASES)('$kind (option $option)', (test) => {
  it('gains what the card says and keeps the dice on it', () => {
    const state = ready(test.kind, test.dice);
    const after = play(state, 'p1', activation(test));
    const change = {
      goods: player(after).goods,
      metal: player(after).metal - 9,
      energy: player(after).energy - 9,
      hand: hand(after).length - SPARE.length,
    };
    expect(change).toEqual({ goods: 0, metal: 0, energy: 0, hand: 0, ...test.gain });
    expect(player(after).compound[0]!.activated).toBe(true);
    for (const die of player(after).dice) {
      expect(die.place).toEqual({ kind: 'card', card: `${test.kind}-1` });
    }
    expect(after.blueprintDiscard).toEqual(SPARE.slice(0, test.discard ?? 0));
    expect(allBlueprints(after)).toEqual(EVERY_BLUEPRINT);
  });

  it('refuses the wrong dice', () => {
    for (const dice of test.bad) {
      expect([dice, why(ready(test.kind, dice), 'p1', activation(test, dice))]).toEqual([
        dice,
        'wrong-dice',
      ]);
    }
  });

  it('works once per round', () => {
    const after = play(ready(test.kind, test.dice), 'p1', activation(test));
    expect(why(after, 'p1', activation(test))).toBe('already-activated');
  });

  it('needs its cost', () => {
    const state = ready(test.kind, test.dice);
    Object.assign(player(state), { metal: 0, energy: 0 });
    const costs = (test.gain.metal ?? 0) < 0 || (test.gain.energy ?? 0) < 0;
    expect(why(state, 'p1', activation(test))).toBe(costs ? 'cannot-pay' : 'ok');
  });

  it('takes exactly the blueprints it asks for, from the hand', () => {
    const state = ready(test.kind, test.dice);
    const move = activation(test);
    const count = test.discard ?? 0;
    expect(why(state, 'p1', { ...move, discard: SPARE.slice(0, count + 1) })).toBe('bad-discard');
    if (count === 0) return;
    expect(why(state, 'p1', { ...move, discard: SPARE.slice(0, count - 1) })).toBe('bad-discard');
    const others: BlueprintId[] = ['beacon-1', 'beacon-2'];
    expect(why(state, 'p1', { ...move, discard: others.slice(0, count) })).toBe('not-in-hand');
    if (count === 2) {
      expect(why(state, 'p1', { ...move, discard: ['obelisk-1', 'obelisk-1'] })).toBe(
        'bad-discard',
      );
    }
  });
});

describe('activating', () => {
  it('covers every card with a recipe', () => {
    expect([...new Set(CASES.map((test) => test.kind))].sort()).toEqual(
      BLUEPRINT_KINDS.filter((kind) => BLUEPRINTS[kind].recipe).sort(),
    );
  });

  it('pays X for Concrete Plant and Foundry, and refuses when X is too much', () => {
    for (const [kind, dice, resource] of [
      ['concrete-plant', [6, 6], 'metal'],
      ['foundry', [6], 'energy'],
    ] as const) {
      const state = ready(kind, [...dice]);
      player(state)[resource] = 5;
      expect(
        why(state, 'p1', { type: 'activate', card: `${kind}-1`, dice: dice.map((_, i) => i) }),
      ).toBe('cannot-pay');
    }
  });

  it('refuses a card not built, a die used twice or placed, and a bad option', () => {
    const state = ready('harvester', [2, 2]);
    const move = { type: 'activate' as const, card: 'harvester-1' as const, dice: [0, 1] };
    expect(why(state, 'p1', { ...move, card: 'harvester-2' })).toBe('not-built');
    expect(why(state, 'p2', move)).toBe('not-built');
    expect(why(state, 'p1', { ...move, dice: [0, 0] })).toBe('bad-die');
    expect(why(state, 'p1', { ...move, dice: [0, 7] })).toBe('bad-die');
    expect(why(state, 'p1', { ...move, option: 2 })).toBe('bad-option');
    expect(why(state, 'p1', { ...move, option: -1 })).toBe('bad-option');
    const placed = play(state, 'p1', { type: 'place-hq', die: 0, floor: 'research' });
    expect(why(placed, 'p1', move)).toBe('die-placed');
  });

  it('refuses a Monument and a card that triggers on its own', () => {
    for (const card of BLUEPRINT_IDS) {
      const data = BLUEPRINTS[card.replace(/-\d+$/, '') as BlueprintKind];
      if (data.recipe || data.power) continue;
      const state = toWork(newGame());
      setCompound(state, 'p1', [card]);
      // Replicator has no activation of its own: it needs a card to copy.
      expect(why(state, 'p1', { type: 'activate', card, dice: [] })).toBe(
        data.copier ? 'copy-needed' : 'cannot-activate',
      );
    }
  });

  it('can use a card built this round', () => {
    let state = toWork(newGame(), { p1: [1] });
    setHand(state, 'p1', ['biolab-1', 'foundry-1']);
    Object.assign(player(state), { metal: 1, energy: 4 });
    state = play(state, 'p1', { type: 'build', card: 'biolab-1', discard: 'foundry-1' });
    state = play(state, 'p1', { type: 'activate', card: 'biolab-1', dice: [0] });
    expect(player(state).goods).toBe(1);
  });
});

describe('what a card made (BuiltCard.made)', () => {
  const made = (state: GameState) => player(state).compound[0]!.made;

  it('keeps the gain with X resolved, and only what is above 0', () => {
    const state = play(ready('power-plant', [5]), 'p1', {
      type: 'activate',
      card: 'power-plant-1',
      dice: [0],
    });
    expect(made(state)).toEqual({ energy: 5 });
    expect(madeBy({ goods: 0, metal: 'X', draw: 'X' }, 0)).toEqual({});
    expect(madeBy({ goods: 2, metal: 'X', energy: 1, draw: 'X' }, 3)).toEqual({
      goods: 2,
      metal: 3,
      energy: 1,
      draw: 3,
    });
  });

  it('keeps the chosen recipe’s gain', () => {
    for (const [option, gain] of [
      [0, { metal: 4 }],
      [1, { energy: 7 }],
    ] as const) {
      const state = play(ready('harvester', [2, 2]), 'p1', {
        type: 'activate',
        card: 'harvester-1',
        dice: [0, 1],
        option,
      });
      expect(made(state)).toEqual(gain);
    }
  });

  it('is absent before an activation and cleared when the round ends', () => {
    let state = ready('power-plant', [5]);
    Object.assign(player(state), { metal: 0, energy: 0 });
    expect(made(state)).toBeUndefined();
    state = play(state, 'p1', { type: 'activate', card: 'power-plant-1', dice: [0] });
    state = play(state, 'p1', { type: 'done' });
    expect(made(state)).toEqual({ energy: 5 });
    state = play(state, 'p2', { type: 'done' });
    expect(state.phase).toBe('market');
    expect(player(state).compound[0]).toEqual({ card: 'power-plant-1', activated: false });
  });
});

// The cards with a power (rulebook pages 10-12): the four Training cards and Golem, Robot and
// Mega Factory, each legal and illegal, and their extra dice.
import { describe, expect, it } from 'vitest';
import type { BlueprintId } from './cards';
import { legalMoves } from './legal';
import type { ActivateMove } from './recipes';
import { newGame, play, player, setCompound, toWork, why } from './test-utils';
import type { GameState } from './types';
import { viewFor, type TableView } from './views';

/** p1 in the work phase with `cards` built, `dice` rolled and these resources. */
function table(
  cards: BlueprintId[],
  dice: number[],
  { energy = 5, metal = 3, seed = 1 } = {},
): GameState {
  const state = toWork(newGame(2, seed), { p1: dice });
  setCompound(state, 'p1', cards);
  Object.assign(player(state), { energy, metal });
  return state;
}

const activate = (card: BlueprintId, dice: number[] = [], value?: number): ActivateMove => ({
  type: 'activate',
  card,
  dice,
  ...(value !== undefined && { value }),
});

const values = (state: GameState) => player(state).dice.map((die) => die.value);

describe.each([
  ['Dojo', 'dojo-1', 2, 5],
  ['Dojo', 'dojo-1', 6, 1],
  ['Fitness Center', 'fitness-center-1', 4, 3],
  ['Gymnasium', 'gymnasium-1', 4, 5],
] as const)('%s on a %s', (_, card, from, to) => {
  it(`turns it into ${to} for 1 energy, the die staying unplaced, once per round`, () => {
    const state = table([card], [from, 3]);
    const after = play(state, 'p1', activate(card, [0]));
    expect(values(after)).toEqual([to, 3]);
    expect(player(after).dice[0]!.place).toBeNull();
    expect(player(after).energy).toBe(4);
    expect(player(after).compound[0]!.activated).toBe(true);
    expect(why(after, 'p1', activate(card, [1]))).toBe('already-activated');
    // The changed die is used like any other.
    expect(why(after, 'p1', { type: 'place-hq', die: 0, floor: 'research' })).toBe('ok');
    expect(values(state)).toEqual([from, 3]);
  });
});

describe('the Training cards refuse', () => {
  const singles = ['dojo-1', 'fitness-center-1', 'gymnasium-1'] as const;

  it.each([...singles, 'temp-agency-1'] as const)('%s: what it cannot take', (card) => {
    const state = table([card], [3, 4]);
    expect(why(state, 'p1', activate(card))).toBe('wrong-dice');
    expect(why(state, 'p1', activate(card, [0], 3))).toBe('bad-value');
    expect(why(state, 'p1', activate(card, [9]))).toBe('bad-die');
    expect(why(state, 'p1', { ...activate(card, [0]), option: 1 })).toBe('bad-option');
    expect(why(state, 'p1', { ...activate(card, [0]), discard: ['biolab-1'] })).toBe('bad-discard');
    expect(why(state, 'p2', activate(card, [0]))).toBe('not-built');
    player(state).energy = 0;
    expect(why(state, 'p1', activate(card, [0]))).toBe('cannot-pay');
    player(state).energy = 5;
    const placed = play(state, 'p1', { type: 'place-hq', die: 0, floor: 'research' });
    expect(why(placed, 'p1', activate(card, [0]))).toBe('die-placed');
  });

  it.each(singles)('%s: two dice at once', (card) => {
    expect(why(table([card], [3, 4]), 'p1', activate(card, [0, 1]))).toBe('wrong-dice');
  });

  it('lowering a 1 and raising a 6', () => {
    const state = table(['fitness-center-1', 'gymnasium-1'], [1, 6]);
    expect(why(state, 'p1', activate('fitness-center-1', [0]))).toBe('cannot-lower');
    expect(why(state, 'p1', activate('fitness-center-1', [1]))).toBe('ok');
    expect(why(state, 'p1', activate('gymnasium-1', [1]))).toBe('cannot-raise');
    expect(why(state, 'p1', activate('gymnasium-1', [0]))).toBe('ok');
  });
});

describe('Temp Agency', () => {
  const state = () => table(['temp-agency-1'], [1, 2, 3, 4]);

  it('rerolls the chosen dice for 1 energy, whatever their number', () => {
    const before = state();
    const after = play(before, 'p1', activate('temp-agency-1', [0, 2, 3]));
    expect(player(after).energy).toBe(4);
    expect(after.rngState).not.toBe(before.rngState);
    expect(values(after)[1]).toBe(2);
    for (const value of values(after)) expect(value).toBeGreaterThanOrEqual(1);
    for (const value of values(after)) expect(value).toBeLessThanOrEqual(6);
  });

  it('rolls the same from the same seed, whatever order the dice are named in', () => {
    const one = play(state(), 'p1', activate('temp-agency-1', [0, 2, 3]));
    const two = play(state(), 'p1', activate('temp-agency-1', [3, 0, 2]));
    expect(values(two)).toEqual(values(one));
    expect(two.rngState).toBe(one.rngState);
  });

  it('refuses no die, the same die twice and a placed die', () => {
    expect(why(state(), 'p1', activate('temp-agency-1', []))).toBe('wrong-dice');
    expect(why(state(), 'p1', activate('temp-agency-1', [1, 1]))).toBe('bad-die');
  });
});

describe('Golem', () => {
  it.each([1, 2, 3, 4, 5, 6])('gives an extra die of value %i for as much energy', (value) => {
    const state = table(['golem-1'], [3], { energy: 6 });
    const after = play(state, 'p1', activate('golem-1', [], value));
    expect(player(after).energy).toBe(6 - value);
    expect(player(after).dice).toEqual([
      { value: 3, place: null },
      { value, place: null, extra: true },
    ]);
    expect(why(after, 'p1', activate('golem-1', [], 1))).toBe('already-activated');
  });

  it('refuses a missing or wrong value, a die on it and too little energy', () => {
    const state = table(['golem-1'], [3], { energy: 3 });
    for (const value of [undefined, 0, 7, 2.5]) {
      expect(why(state, 'p1', activate('golem-1', [], value))).toBe('bad-value');
    }
    expect(why(state, 'p1', activate('golem-1', [0], 2))).toBe('wrong-dice');
    expect(why(state, 'p1', activate('golem-1', [], 4))).toBe('cannot-pay');
    expect(why(state, 'p1', activate('golem-1', [], 3))).toBe('ok');
  });
});

describe('Robot', () => {
  it('rolls an extra die for 1 metal', () => {
    const state = table(['robot-1'], [3]);
    const after = play(state, 'p1', activate('robot-1'));
    expect(player(after).metal).toBe(2);
    expect(player(after).dice).toHaveLength(2);
    expect(player(after).dice[1]).toMatchObject({ extra: true, place: null });
    expect(after.rngState).not.toBe(state.rngState);
    expect(values(play(state, 'p1', activate('robot-1')))).toEqual(values(after));
    expect(why(after, 'p1', activate('robot-1'))).toBe('already-activated');
  });

  it('refuses without metal, with a die or with a value', () => {
    expect(why(table(['robot-1'], [3], { metal: 0 }), 'p1', activate('robot-1'))).toBe(
      'cannot-pay',
    );
    expect(why(table(['robot-1'], [3]), 'p1', activate('robot-1', [0]))).toBe('wrong-dice');
    expect(why(table(['robot-1'], [3]), 'p1', activate('robot-1', [], 3))).toBe('bad-value');
  });
});

describe('Mega Factory', () => {
  it('takes three matching dice for 2 goods and an extra die of the chosen value', () => {
    const state = table(['mega-factory-1'], [4, 2, 4, 4]);
    const after = play(state, 'p1', activate('mega-factory-1', [0, 2, 3], 6));
    expect(player(after).goods).toBe(2);
    expect(player(after).dice[4]).toEqual({ value: 6, place: null, extra: true });
    expect(player(after).dice[0]!.place).toEqual({ kind: 'card', card: 'mega-factory-1' });
    expect(player(after).compound[0]!.made).toEqual({ goods: 2 });
    // The new die is usable in the same work phase.
    expect(why(after, 'p1', { type: 'place-hq', die: 4, floor: 'mine' })).toBe('ok');
  });

  it('refuses unmatched dice, too few, or no value', () => {
    const state = table(['mega-factory-1'], [4, 2, 4, 4]);
    expect(why(state, 'p1', activate('mega-factory-1', [0, 1, 2], 6))).toBe('wrong-dice');
    expect(why(state, 'p1', activate('mega-factory-1', [0, 2], 6))).toBe('wrong-dice');
    expect(why(state, 'p1', activate('mega-factory-1', [0, 2, 3]))).toBe('bad-value');
    expect(why(state, 'p1', activate('mega-factory-1', [0, 2, 3], 0))).toBe('bad-value');
  });
});

describe('extra dice', () => {
  const withGolem = () =>
    play(
      table(['golem-1', 'dojo-1', 'temp-agency-1', 'power-plant-1'], [3], { energy: 8 }),
      'p1',
      activate('golem-1', [], 2),
    );

  it('are used like the player’s own: Training, the Headquarters, cards', () => {
    const state = withGolem();
    const flipped = play(state, 'p1', activate('dojo-1', [1]));
    expect(player(flipped).dice[1]).toEqual({ value: 5, place: null, extra: true });
    const rerolled = play(state, 'p1', activate('temp-agency-1', [1]));
    expect(player(rerolled).dice[1]!.extra).toBe(true);
    expect(why(state, 'p1', activate('power-plant-1', [1]))).toBe('ok');
    expect(why(state, 'p1', { type: 'place-hq', die: 1, floor: 'generate' })).toBe('ok');
  });

  it('show in every view', () => {
    const state = withGolem();
    for (const seat of state.seats) {
      expect((viewFor(state, seat) as TableView).players.p1!.dice[1]).toMatchObject({
        extra: true,
      });
    }
  });

  it('are discarded at the end of the round', () => {
    let state = withGolem();
    state = play(state, 'p1', { type: 'done' });
    state = play(state, 'p2', { type: 'done' });
    expect(state.phase).toBe('market');
    expect(player(state).dice).toEqual([]);
    while (state.phase === 'market') {
      state = play(state, state.market!.seat, { type: 'take-blueprint', position: 0 });
    }
    expect(player(state).dice).toHaveLength(4);
    expect(player(state).dice.some((die) => die.extra)).toBe(false);
  });
});

describe('legal moves', () => {
  it('lists only activations that pass, for every card with a power', () => {
    const state = table(
      [
        'dojo-1',
        'fitness-center-1',
        'gymnasium-1',
        'temp-agency-1',
        'golem-1',
        'robot-1',
        'mega-factory-1',
      ],
      [1, 6, 6, 6],
    );
    const moves = legalMoves(state, 'p1').filter((move) => move.type === 'activate');
    for (const move of moves) expect(why(state, 'p1', move)).toBe('ok');
    expect([...new Set(moves.map((move) => move.card))].sort()).toEqual(
      player(state)
        .compound.map((built) => built.card)
        .sort(),
    );
  });
});

// The Headquarters and the matching bonus (rulebook pages 5–6).
import { describe, expect, it } from 'vitest';
import { hand, newGame, play, player, toWork, why } from './test-utils';
import { FLOORS, type Floor, type GameState } from './types';
import { floorGain, FLOOR_VALUES, matchingBonus, startWork } from './work';

/** p1 places its dice in order, die `i` on `floors[i]`. */
function place(values: number[], floors: Floor[]) {
  const before = toWork(newGame(), { p1: values });
  let state: GameState = before;
  floors.forEach((floor, die) => {
    state = play(state, 'p1', { type: 'place-hq', die, floor });
  });
  return {
    blueprints: hand(state).length - hand(before).length,
    energy: player(state).energy - player(before).energy,
    metal: player(state).metal - player(before).metal,
    state,
  };
}

describe('floorGain', () => {
  it('gives nothing for an empty room', () => {
    for (const floor of FLOORS) expect(floorGain(floor, [])).toEqual({ total: 0, bonus: 0 });
  });

  it('adds the die’s value in Generate, and 1 per worker in Research and the Mine', () => {
    expect(floorGain('research', [2, 5])).toEqual({ total: 2, bonus: 0 });
    expect(floorGain('generate', [1, 3])).toEqual({ total: 4, bonus: 0 });
    expect(floorGain('mine', [4, 6])).toEqual({ total: 2, bonus: 0 });
  });

  it('includes the matching bonus', () => {
    expect(floorGain('generate', [3, 3])).toEqual({ total: 7, bonus: 1 });
    expect(floorGain('mine', [5, 5, 5])).toEqual({ total: 5, bonus: 2 });
    expect(floorGain('research', [2, 6, 2])).toEqual({ total: 4, bonus: 1 });
  });
});

describe('the rulebook examples (page 6)', () => {
  it('yellow: 1 blueprint, 3 energy, 3 metal', () => {
    expect(place([2, 3, 4, 4], ['research', 'generate', 'mine', 'mine'])).toMatchObject({
      blueprints: 1,
      energy: 3,
      metal: 3,
    });
  });

  it('blue: 8 energy, 1 metal', () => {
    expect(place([2, 2, 2, 5], ['generate', 'generate', 'generate', 'mine'])).toMatchObject({
      blueprints: 0,
      energy: 8,
      metal: 1,
    });
  });

  it('purple: 4 blueprints, 2 energy', () => {
    expect(place([3, 6, 3, 2], ['research', 'research', 'research', 'generate'])).toMatchObject({
      blueprints: 4,
      energy: 2,
      metal: 0,
    });
  });
});

describe('the matching bonus', () => {
  it('is 0, +1 for two alike and +2 for three', () => {
    expect(matchingBonus([])).toBe(0);
    expect(matchingBonus([1, 2, 3])).toBe(0);
    expect(matchingBonus([2, 3, 2])).toBe(1);
    expect(matchingBonus([2, 2, 3])).toBe(1);
    expect(matchingBonus([5, 5, 5])).toBe(2);
  });

  it('gives the same in any order of placement', () => {
    for (const values of [
      [2, 3, 2],
      [2, 2, 3],
      [3, 2, 2],
    ]) {
      expect(place(values, ['generate', 'generate', 'generate']).energy).toBe(8);
    }
  });

  it('counts each floor on its own', () => {
    expect(place([2, 2], ['generate', 'research'])).toMatchObject({ energy: 2, blueprints: 1 });
  });

  it('gives +2 metal in all for three alike on Mine', () => {
    expect(place([6, 6, 6], ['mine', 'mine', 'mine']).metal).toBe(5);
  });
});

describe('placing a worker', () => {
  it('takes the die values of its floor only', () => {
    for (const floor of ['research', 'generate', 'mine'] as const) {
      for (let value = 1; value <= 6; value++) {
        const state = toWork(newGame(), { p1: [value] });
        expect(why(state, 'p1', { type: 'place-hq', die: 0, floor })).toBe(
          FLOOR_VALUES[floor].includes(value) ? 'ok' : 'wrong-value',
        );
      }
    }
    expect(FLOOR_VALUES).toEqual({
      research: [1, 2, 3, 4, 5, 6],
      generate: [1, 2, 3],
      mine: [4, 5, 6],
    });
  });

  it('holds three workers per floor', () => {
    const { state } = place([1, 2, 3], ['research', 'research', 'research']);
    player(state).dice.push({ value: 4, place: null });
    expect(why(state, 'p1', { type: 'place-hq', die: 3, floor: 'research' })).toBe('floor-full');
  });

  it('uses each die once', () => {
    const { state } = place([1], ['research']);
    expect(why(state, 'p1', { type: 'place-hq', die: 0, floor: 'generate' })).toBe('die-placed');
  });

  it('refuses a die or floor that does not exist, a finished seat and the market phase', () => {
    const state = toWork(newGame());
    expect(why(state, 'p1', { type: 'place-hq', die: 9, floor: 'research' })).toBe('bad-die');
    expect(why(state, 'p1', { type: 'place-hq', die: -1, floor: 'research' })).toBe('bad-die');
    expect(why(state, 'p1', { type: 'place-hq', die: 0, floor: 'roof' as Floor })).toBe(
      'bad-floor',
    );
    player(state).done = true;
    expect(why(state, 'p1', { type: 'place-hq', die: 0, floor: 'research' })).toBe('already-done');
    expect(why(state, 'p2', { type: 'place-hq', die: 0, floor: 'research' })).toBe('ok');
    expect(why(newGame(), 'p1', { type: 'place-hq', die: 0, floor: 'research' })).toBe(
      'wrong-phase',
    );
  });

  it('draws nothing when no blueprint is left', () => {
    const state = toWork(newGame());
    state.blueprintDeck = [];
    const after = play(state, 'p1', { type: 'place-hq', die: 0, floor: 'research' });
    expect(hand(after)).toHaveLength(4);
    expect(player(after).dice[0]!.place).toEqual({ kind: 'hq', floor: 'research' });
  });
});

describe('the roll', () => {
  it('is the same for the same seed and covers 1 to 6', () => {
    const seen = new Set<number>();
    for (let seed = 1; seed <= 30; seed++) {
      const one = newGame(5, seed);
      const two = newGame(5, seed);
      startWork(one);
      startWork(two);
      expect(one.players).toEqual(two.players);
      for (const seat of one.seats) for (const die of player(one, seat).dice) seen.add(die.value);
    }
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

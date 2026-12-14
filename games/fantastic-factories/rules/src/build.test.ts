import { describe, expect, it } from 'vitest';
import { buildCost, prestigeOf } from './build';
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
import type { GameState } from './types';
import type { BlueprintId } from './cards';

function building(cards: BlueprintId[], metal = 9, energy = 9): GameState {
  const state = toWork(newGame());
  setHand(state, 'p1', cards);
  Object.assign(player(state), { metal, energy });
  return state;
}

const build = (card: BlueprintId, discard: BlueprintId) => ({
  type: 'build' as const,
  card,
  discard,
});

describe('building', () => {
  it('moves the card to the compound, discards the tool card and takes the cost', () => {
    const state = building(['biolab-1', 'foundry-1', 'obelisk-1']);
    const after = play(state, 'p1', build('biolab-1', 'foundry-1'));
    expect(player(after)).toMatchObject({ metal: 8, energy: 6 });
    expect(player(after).compound).toEqual([{ card: 'biolab-1', activated: false }]);
    expect(hand(after)).toEqual(['obelisk-1']);
    expect(after.blueprintDiscard).toEqual(['foundry-1']);
    expect(allBlueprints(after)).toEqual(EVERY_BLUEPRINT);
  });

  it('needs another card of the same tool, both in hand', () => {
    const state = building(['biolab-1', 'obelisk-1']);
    expect(why(state, 'p1', build('biolab-1', 'obelisk-1'))).toBe('wrong-tool');
    expect(why(state, 'p1', build('biolab-1', 'biolab-1'))).toBe('same-card');
    expect(why(state, 'p1', build('biolab-1', 'foundry-1'))).toBe('not-in-hand');
    expect(why(state, 'p1', build('foundry-1', 'biolab-1'))).toBe('not-in-hand');
  });

  it('needs the metal and the energy', () => {
    const cards: BlueprintId[] = ['biolab-1', 'foundry-1'];
    expect(why(building(cards, 1, 3), 'p1', build('biolab-1', 'foundry-1'))).toBe('ok');
    expect(why(building(cards, 0, 3), 'p1', build('biolab-1', 'foundry-1'))).toBe('cannot-pay');
    expect(why(building(cards, 1, 2), 'p1', build('biolab-1', 'foundry-1'))).toBe('cannot-pay');
  });

  it('allows one card per name; a second copy can still pay the tool', () => {
    const state = building(['biolab-2', 'foundry-1']);
    setCompound(state, 'p1', ['biolab-1']);
    expect(why(state, 'p1', build('biolab-2', 'foundry-1'))).toBe('already-built');
    expect(why(state, 'p1', build('foundry-1', 'biolab-2'))).toBe('ok');
  });

  it.each(['beacon', 'obelisk'] as const)('allows several of %s', (kind) => {
    const state = building([`${kind}-2`, `${kind}-3`]);
    setCompound(state, 'p1', [`${kind}-1`]);
    expect(why(state, 'p1', build(`${kind}-2`, `${kind}-3`))).toBe('ok');
  });

  it('has no limit on builds in a round', () => {
    let state = building(['obelisk-1', 'obelisk-2', 'obelisk-3', 'obelisk-4']);
    state = play(state, 'p1', build('obelisk-1', 'obelisk-2'));
    state = play(state, 'p1', build('obelisk-3', 'obelisk-4'));
    expect(player(state).compound).toHaveLength(2);
  });

  it('is refused in the market phase and after "Done"', () => {
    const market = newGame();
    setHand(market, 'p1', ['biolab-1', 'foundry-1']);
    expect(why(market, 'p1', build('biolab-1', 'foundry-1'))).toBe('wrong-phase');
    const state = building(['biolab-1', 'foundry-1']);
    player(state).done = true;
    expect(why(state, 'p1', build('biolab-1', 'foundry-1'))).toBe('already-done');
  });
});

describe('Megalith', () => {
  const built = (cards: BlueprintId[]) => cards.map((card) => ({ card, activated: false }));

  it('costs 1 metal less per Monument already built, never below 0', () => {
    const monuments: BlueprintId[] = [
      'obelisk-1',
      'obelisk-2',
      'obelisk-3',
      'beacon-1',
      'beacon-2',
      'beacon-3',
    ];
    const metal = [0, 1, 2, 3, 4, 5, 6].map(
      (n) => buildCost(built(monuments.slice(0, n)), 'megalith-1').metal,
    );
    expect(metal).toEqual([5, 4, 3, 2, 1, 0, 0]);
    expect(buildCost(built(monuments), 'megalith-1').energy).toBe(2);
    expect(buildCost(built(['biolab-1']), 'megalith-1').metal).toBe(5);
    expect(buildCost(built(['obelisk-1']), 'obelisk-2').metal).toBe(3);
  });

  it('is paid with the discount, and only one may be built', () => {
    const state = building(['megalith-1', 'megalith-2', 'megalith-3'], 3, 2);
    setCompound(state, 'p1', ['obelisk-1', 'beacon-1']);
    const after = play(state, 'p1', build('megalith-1', 'megalith-2'));
    expect(player(after)).toMatchObject({ metal: 0, energy: 0 });
    Object.assign(player(after), { metal: 9, energy: 9 });
    hand(after).push('refinery-1');
    expect(why(after, 'p1', build('megalith-3', 'refinery-1'))).toBe('already-built');
  });
});

describe('prestige', () => {
  it('counts Beacons by their build order (2, 3, 4, 5), 14 in all', () => {
    const compound = (
      ['beacon-4', 'obelisk-1', 'beacon-2', 'beacon-1', 'megalith-1', 'beacon-3'] as const
    ).map((card) => ({ card, activated: false }));
    expect(prestigeOf(compound)).toEqual([2, 2, 3, 4, 3, 5]);
  });
});

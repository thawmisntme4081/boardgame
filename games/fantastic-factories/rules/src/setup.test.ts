import { describe, expect, it } from 'vitest';
import { TOOLS } from './cards';
import { createGame, drawBlueprint, drawContractor, drawInto, shuffle } from './setup';
import {
  allBlueprints,
  allContractors,
  EVERY_BLUEPRINT,
  EVERY_CONTRACTOR,
  hand,
  newGame,
} from './test-utils';
import { SEATS } from './types';

describe('createGame', () => {
  it.each([2, 3, 4, 5])('deals a game of %i players', (players) => {
    const state = createGame({ seats: SEATS.slice(0, players), seed: 7 });
    expect(state.phase).toBe('market');
    expect(state.round).toBe(1);
    expect(state.seats).toEqual(SEATS.slice(0, players));
    expect(state.market).toEqual({ seat: state.firstPlayer, played: 0, refreshed: false });
    for (const seat of state.seats) {
      expect(hand(state, seat)).toHaveLength(4);
      expect(state.players[seat]).toEqual({
        metal: 1,
        energy: 2,
        goods: 0,
        compound: [],
        dice: [],
        done: false,
      });
    }
    expect(state.marketplace.blueprints.filter(Boolean)).toHaveLength(4);
    expect(state.marketplace.contractors.filter(Boolean)).toHaveLength(4);
    expect([...state.tools].sort()).toEqual([...TOOLS].sort());
    expect(state.blueprintDeck).toHaveLength(74 - 4 * players - 4);
    expect(state.contractorDeck).toHaveLength(17 - 4);
    expect(allBlueprints(state)).toEqual(EVERY_BLUEPRINT);
    expect(allContractors(state)).toEqual(EVERY_CONTRACTOR);
    expect(state.blueprintDiscard).toEqual([]);
    expect(state.endTriggered).toBeNull();
  });

  it('is the same game for the same seed and another for another seed', () => {
    const seats = SEATS.slice(0, 3);
    expect(createGame({ seats, seed: 42 })).toEqual(createGame({ seats, seed: 42 }));
    expect(createGame({ seats, seed: 42 }).blueprintDeck).not.toEqual(
      createGame({ seats, seed: 43 }).blueprintDeck,
    );
  });

  it('draws the first player and the tool order from the seed', () => {
    const games = Array.from({ length: 60 }, (_, seed) =>
      createGame({ seats: SEATS.slice(0, 5), seed }),
    );
    expect(new Set(games.map((game) => game.firstPlayer)).size).toBe(5);
    expect(new Set(games.map((game) => game.tools.join())).size).toBeGreaterThan(10);
  });

  it('takes a chosen first player and refuses a wrong table', () => {
    const state = createGame({ seats: ['p1', 'p2', 'p3'], seed: 1, firstPlayer: 'p3' });
    expect(state.firstPlayer).toBe('p3');
    expect(state.market?.seat).toBe('p3');
    expect(() => createGame({ seats: [], seed: 1 })).toThrow();
    // One player alone is a game (against The Machine in solo mode).
    expect(createGame({ seats: ['p1'], seed: 1 }).seats).toEqual(['p1']);
    expect(() => createGame({ seats: [...SEATS, 'p1'], seed: 1 })).toThrow();
    expect(() => createGame({ seats: ['p1', 'p2'], seed: 1, firstPlayer: 'p3' })).toThrow();
  });
});

describe('drawing', () => {
  it('shuffles without changing its input', () => {
    const items = [1, 2, 3, 4, 5, 6];
    const shuffled = shuffle(items, 3);
    expect(items).toEqual([1, 2, 3, 4, 5, 6]);
    expect([...shuffled.items].sort()).toEqual(items);
    expect(shuffle(items, 3)).toEqual(shuffled);
  });

  it('makes a new deck from the discard pile when a deck is empty', () => {
    const state = newGame();
    state.blueprintDiscard = state.blueprintDeck.splice(0);
    const pile = [...state.blueprintDiscard];
    const card = drawBlueprint(state);
    expect(pile).toContain(card);
    expect(state.blueprintDiscard).toEqual([]);
    expect(state.blueprintDeck).toHaveLength(pile.length - 1);

    state.contractorDiscard = state.contractorDeck.splice(0);
    const contractors = [...state.contractorDiscard];
    expect(contractors).toContain(drawContractor(state));
    expect(state.contractorDiscard).toEqual([]);
  });

  it('gives nothing when the deck and the discard pile are both empty', () => {
    const state = newGame();
    state.blueprintDeck = [];
    state.contractorDeck = [];
    expect(drawBlueprint(state)).toBeNull();
    expect(drawContractor(state)).toBeNull();
    drawInto(state, 'p1', 3);
    expect(hand(state)).toHaveLength(4);
  });
});

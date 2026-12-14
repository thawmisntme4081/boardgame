import { describe, expect, it } from 'vitest';
import { discardOwed, resourcesOf } from './endRound';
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
import { BLUEPRINT_IDS } from './cards';
import type { GameState } from './types';

/** p1 with `metal`, `energy` and `cards` cards in hand, in a work phase. */
function over(metal: number, energy: number, cards: number, players = 2): GameState {
  const state = toWork(newGame(players));
  setHand(state, 'p1', BLUEPRINT_IDS.slice(0, cards));
  Object.assign(player(state), { metal, energy });
  return state;
}

describe('"Done"', () => {
  it('may be pressed with dice left unplaced', () => {
    const after = play(toWork(newGame()), 'p1', { type: 'done' });
    expect(player(after).done).toBe(true);
    expect(after.phase).toBe('work');
    expect(why(after, 'p1', { type: 'done' })).toBe('already-done');
  });

  it('asks for nothing at the limits', () => {
    const state = over(7, 5, 10);
    expect(discardOwed(player(state), hand(state))).toEqual({ resources: 0, cards: 0 });
    expect(why(state, 'p1', { type: 'done' })).toBe('ok');
    expect(why(state, 'p1', { type: 'done', discard: { metal: 1 } })).toBe('bad-discard');
    expect(why(state, 'p1', { type: 'done', discard: { cards: [hand(state)[0]!] } })).toBe(
      'bad-discard',
    );
  });

  it('takes exactly the excess, chosen by the player', () => {
    const state = over(10, 5, 12);
    const cards = hand(state).slice(3, 5);
    const done = (discard: object) => why(state, 'p1', { type: 'done', discard });
    expect(why(state, 'p1', { type: 'done' })).toBe('must-discard');
    expect(done({ metal: 3 })).toBe('must-discard');
    expect(done({ cards })).toBe('must-discard');
    expect(done({ metal: 2, cards })).toBe('must-discard');
    expect(done({ metal: 4, cards })).toBe('bad-discard');
    expect(done({ metal: 3, cards: hand(state).slice(0, 3) })).toBe('bad-discard');
    for (const [metal, energy] of [
      [3, 0],
      [0, 3],
      [1, 2],
    ]) {
      expect(done({ metal, energy, cards })).toBe('ok');
    }
    const after = play(state, 'p1', { type: 'done', discard: { metal: 1, energy: 2, cards } });
    expect(player(after)).toMatchObject({ metal: 9, energy: 3, done: true });
    expect(hand(after)).toHaveLength(10);
    expect(after.blueprintDiscard).toEqual(cards);
    expect(allBlueprints(after)).toEqual(EVERY_BLUEPRINT);
  });

  it('refuses a discard the player does not have, a negative one and a card twice', () => {
    const state = over(1, 13, 11);
    const card = hand(state)[0]!;
    const done = (discard: object) => why(state, 'p1', { type: 'done', discard });
    expect(done({ metal: 2, cards: [card] })).toBe('bad-discard');
    expect(done({ energy: 14, cards: [card] })).toBe('bad-discard');
    expect(done({ energy: 3, metal: -1, cards: [card] })).toBe('bad-discard');
    expect(done({ energy: 1.5, metal: 0.5, cards: [card] })).toBe('bad-discard');
    expect(done({ energy: 2, cards: [card, card] })).toBe('bad-discard');
    expect(done({ energy: 2, cards: [hand(state, 'p2')[0]] })).toBe('not-in-hand');
  });

  it('lets a player hold more than the limits during the round', () => {
    const state = over(12, 12, 10);
    const after = play(state, 'p1', { type: 'place-hq', die: 3, floor: 'mine' });
    expect(player(after).metal).toBe(13);
  });
});

describe('the end of the work phase', () => {
  it('starts the next round once everyone is done, the token passing on', () => {
    let state = toWork(newGame(3));
    state.firstPlayer = 'p3';
    setCompound(state, 'p1', ['battery-factory-1']);
    player(state).energy = 4;
    state = play(state, 'p1', { type: 'activate', card: 'battery-factory-1', dice: [] });
    state = play(state, 'p2', { type: 'done' });
    state = play(state, 'p1', { type: 'done' });
    expect(state.phase).toBe('work');
    state = play(state, 'p3', { type: 'done' });
    expect(state.phase).toBe('market');
    expect(state.round).toBe(2);
    expect(state.firstPlayer).toBe('p1');
    expect(state.market).toEqual({ seat: 'p1', played: 0, refreshed: false });
    for (const seat of state.seats) {
      expect(player(state, seat)).toMatchObject({ dice: [], done: false });
    }
    expect(player(state).compound[0]!.activated).toBe(false);
    expect(player(state).goods).toBe(1);
  });
});

describe('resourcesOf', () => {
  it('counts metal and energy together, not goods', () => {
    const state = over(7, 6, 0);
    player(state).goods = 9;
    expect(resourcesOf(player(state))).toBe(13);
    expect(discardOwed(player(state), hand(state)).resources).toBe(1);
  });
});

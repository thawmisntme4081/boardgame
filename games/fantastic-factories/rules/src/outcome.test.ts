import { describe, expect, it } from 'vitest';
import type { BlueprintId } from './cards';
import { isLastRound, outcome, scoreOf, standingsOf } from './outcome';
import { hand, newGame, play, player, setCompound, setHand, toWork, why } from './test-utils';
import type { GameState, SeatId } from './types';

const NINE: BlueprintId[] = [
  'obelisk-1',
  'obelisk-2',
  'obelisk-3',
  'obelisk-4',
  'obelisk-5',
  'beacon-1',
  'beacon-2',
  'beacon-3',
  'beacon-4',
];

const finishRound = (state: GameState): GameState => {
  for (const seat of state.seats) state = play(state, seat, { type: 'done' });
  return state;
};

/** One full round: everyone takes a blueprint, then is done. */
function nextRound(state: GameState): GameState {
  while (state.phase === 'market') {
    state = play(state, state.market!.seat, { type: 'take-blueprint', position: 0 });
  }
  return finishRound(state);
}

describe('the end trigger', () => {
  it('is set by the 12th good, and one more round is played', () => {
    let state = toWork(newGame());
    setCompound(state, 'p2', ['battery-factory-1']);
    Object.assign(player(state, 'p2'), { goods: 11, energy: 4 });
    state = play(state, 'p2', { type: 'activate', card: 'battery-factory-1', dice: [] });
    expect(state.endTriggered).toBe(1);
    expect(isLastRound(state)).toBe(false);
    state = finishRound(state);
    expect(state).toMatchObject({ phase: 'market', round: 2 });
    expect(isLastRound(state)).toBe(true);
    expect(outcome(state)).toBeNull();
    state = nextRound(state);
    expect(state.phase).toBe('over');
    expect(state.endTriggered).toBe(1);
    expect(why(state, 'p1', { type: 'done' })).toBe('game-over');
  });

  it('is set by the 10th card, whatever its prestige, but not by the 9th', () => {
    const state = toWork(newGame());
    setCompound(state, 'p1', NINE.slice(0, 8));
    setHand(state, 'p1', ['dojo-1', 'foundry-1', 'biolab-1', 'foundry-2']);
    Object.assign(player(state), { metal: 9, energy: 9 });
    const nine = play(state, 'p1', { type: 'build', card: 'dojo-1', discard: 'foundry-1' });
    expect(nine.endTriggered).toBeNull();
    const ten = play(nine, 'p1', { type: 'build', card: 'biolab-1', discard: 'foundry-2' });
    expect(ten.endTriggered).toBe(1);
  });

  it('is not set by 11 goods, nor by goods and prestige together', () => {
    let state = toWork(newGame());
    setCompound(state, 'p1', NINE);
    player(state).goods = 11;
    state = play(state, 'p2', { type: 'done' });
    expect(state.endTriggered).toBeNull();
  });

  it('does not move when reached again in the extra round', () => {
    let state = toWork(newGame());
    state.round = 4;
    state.endTriggered = 3;
    setCompound(state, 'p1', ['battery-factory-1']);
    Object.assign(player(state), { goods: 12, energy: 4 });
    state = play(state, 'p1', { type: 'activate', card: 'battery-factory-1', dice: [] });
    expect(state.endTriggered).toBe(3);
    expect(finishRound(state).phase).toBe('over');
  });
});

describe('scoring', () => {
  /** A finished 3-player game where each seat has the given goods, metal, energy, cards. */
  function finished(rows: [number, number, number, number][]): GameState {
    const state = newGame(rows.length);
    state.phase = 'over';
    state.market = null;
    rows.forEach(([goods, metal, energy, cards], i) => {
      const seat = `p${i + 1}` as SeatId;
      Object.assign(player(state, seat), { goods, metal, energy });
      state.hands[seat] = hand(state, seat).slice(0, cards);
    });
    return state;
  }
  const ranking = (rows: [number, number, number, number][]) => {
    const result = outcome(finished(rows));
    return result?.kind === 'competitive' ? result.ranking : null;
  };

  it('is goods plus the prestige of the compound', () => {
    const state = finished([
      [5, 0, 0, 0],
      [2, 0, 0, 0],
    ]);
    setCompound(state, 'p2', ['megalith-1', 'beacon-1', 'beacon-2', 'dojo-1']);
    expect(scoreOf(state, 'p2')).toBe(2 + 3 + 2 + 3 + 0);
    expect(outcome(state)).toEqual({
      kind: 'competitive',
      ranking: [['p2'], ['p1']],
      scores: { p1: 5, p2: 10 },
    });
  });

  it('puts the score first', () => {
    expect(
      ranking([
        [3, 9, 9, 4],
        [4, 0, 0, 0],
      ]),
    ).toEqual([['p2'], ['p1']]);
  });

  it('breaks ties by metal, then energy, then blueprints in hand', () => {
    expect(
      ranking([
        [4, 1, 9, 4],
        [4, 2, 0, 0],
      ]),
    ).toEqual([['p2'], ['p1']]);
    expect(
      ranking([
        [4, 2, 1, 4],
        [4, 2, 3, 0],
      ]),
    ).toEqual([['p2'], ['p1']]);
    expect(
      ranking([
        [4, 2, 3, 1],
        [4, 2, 3, 2],
      ]),
    ).toEqual([['p2'], ['p1']]);
  });

  it('shares a place when everything is equal', () => {
    expect(
      ranking([
        [4, 2, 3, 2],
        [1, 0, 0, 0],
        [4, 2, 3, 2],
      ]),
    ).toEqual([['p1', 'p3'], ['p2']]);
    expect(
      ranking([
        [9, 0, 0, 0],
        [1, 0, 0, 0],
        [1, 0, 0, 0],
      ]),
    ).toEqual([['p1'], ['p2', 'p3']]);
  });

  it('has no outcome before the game is over', () => {
    expect(outcome(newGame())).toBeNull();
  });

  describe('standingsOf', () => {
    const standings = (rows: [number, number, number, number][]) => {
      const state = finished(rows);
      const sizes = Object.fromEntries(state.seats.map((s) => [s, hand(state, s).length]));
      return standingsOf(state, sizes);
    };

    it('splits each score into goods and prestige', () => {
      const state = finished([
        [5, 1, 2, 3],
        [2, 0, 0, 0],
      ]);
      setCompound(state, 'p2', ['megalith-1', 'beacon-1', 'beacon-2']);
      expect(standingsOf(state, { p1: 3, p2: 0 })).toEqual([
        {
          seat: 'p2',
          place: 1,
          score: 10,
          goods: 2,
          prestige: 8,
          metal: 0,
          energy: 0,
          cards: 0,
          tieBreak: null,
        },
        {
          seat: 'p1',
          place: 2,
          score: 5,
          goods: 5,
          prestige: 0,
          metal: 1,
          energy: 2,
          cards: 3,
          tieBreak: null,
        },
      ]);
    });

    it('names what broke each tie', () => {
      const lines = standings([
        [4, 1, 1, 1],
        [4, 3, 0, 0],
        [4, 1, 2, 0],
        [4, 1, 1, 2],
      ]);
      expect(lines.map((l) => [l.seat, l.place, l.tieBreak])).toEqual([
        ['p2', 1, null],
        ['p3', 2, 'metal'],
        ['p4', 3, 'energy'],
        ['p1', 4, 'cards'],
      ]);
    });

    it('gives shared places one number and skips the next', () => {
      const lines = standings([
        [4, 2, 3, 2],
        [1, 0, 0, 0],
        [4, 2, 3, 2],
      ]);
      expect(lines.map((l) => [l.seat, l.place, l.tieBreak])).toEqual([
        ['p1', 1, null],
        ['p3', 1, 'shared'],
        ['p2', 3, null],
      ]);
    });
  });
});

import { describe, expect, it } from 'vitest';
import { applyMove, canActInView, checkMove, type FactoriesMove } from './moves';
import { legalMoves } from './legal';
import { agentMove } from './random-play';
import { hand, newGame } from './test-utils';
import { SEATS, type GameState, type SeatId } from './types';
import { outcome } from './outcome';
import { gameViewFor, rankingInView, standingsInView, viewFor } from './views';

const cardIds = (value: unknown): string[] =>
  JSON.stringify(value).match(/(?<=")[a-z][a-z-]*-\d+(?=")/g) ?? [];

describe('views', () => {
  it('shows the viewer their own hand and only counts for the others', () => {
    const state = newGame(3);
    const view = gameViewFor(state, 'p2');
    expect(view.you).toBe('p2');
    expect(view.hands).toEqual({ p2: hand(state, 'p2') });
    expect(view.handCounts).toEqual({ p1: 4, p2: 4, p3: 4 });
    expect(view.blueprintDeckSize).toBe(state.blueprintDeck.length);
    expect(view.contractorDeckSize).toBe(state.contractorDeck.length);
    const shown = new Set(cardIds(view));
    for (const card of [...hand(state, 'p1'), ...hand(state, 'p3'), ...state.blueprintDeck]) {
      expect(shown.has(card)).toBe(false);
    }
    for (const card of state.contractorDeck) expect(shown.has(card)).toBe(false);
    const json = JSON.stringify(view);
    for (const key of ['rngState', 'seed', '"blueprintDeck"', '"contractorDeck"']) {
      expect(json).not.toContain(key);
    }
  });

  it('gives someone watching no hand at all', () => {
    const view = gameViewFor(newGame(), null as never);
    expect(view.you).toBeNull();
    expect(view.hands).toEqual({});
  });

  it('shows both discard piles in full and everyone’s dice', () => {
    const state = newGame();
    state.blueprintDiscard = [state.blueprintDeck.shift()!, state.blueprintDeck.shift()!];
    state.contractorDiscard = [state.contractorDeck.shift()!];
    state.players.p2!.dice = [{ value: 5, place: null }];
    const view = gameViewFor(state, 'p1');
    expect(view.blueprintDiscard).toEqual(state.blueprintDiscard);
    expect(view.contractorDiscard).toEqual(state.contractorDiscard);
    expect(view.players).toEqual(state.players);
  });

  it('is a copy of the state', () => {
    const state = newGame();
    const view = gameViewFor(state, 'p1');
    view.players.p1!.metal = 99;
    view.hands.p1!.pop();
    view.marketplace.blueprints[0] = null;
    expect(state.players.p1!.metal).toBe(1);
    expect(hand(state)).toHaveLength(4);
    expect(state.marketplace.blueprints[0]).not.toBeNull();
  });

  it('shows the waiting table without its seed', () => {
    const waiting = { phase: 'waiting' as const, seated: ['p1' as SeatId], players: 3, seed: 987 };
    expect(viewFor(waiting, 'p1')).toEqual({
      phase: 'waiting',
      you: 'p1',
      seated: ['p1'],
      players: 3,
    });
    expect(viewFor(waiting, 'p2')).toMatchObject({ you: null });
  });
});

describe('rankingInView', () => {
  it('ranks as the outcome does, shared places included, from hand counts only', () => {
    const state = newGame(4);
    state.phase = 'over';
    state.market = null;
    const rows: [SeatId, number, number][] = [
      ['p1', 8, 4],
      ['p2', 12, 2],
      ['p3', 12, 2],
      // Level with p2 and p3 but for one card fewer in hand.
      ['p4', 12, 1],
    ];
    for (const [seat, goods, cards] of rows) {
      state.players[seat]!.goods = goods;
      state.hands[seat] = hand(state, seat).slice(0, cards);
    }
    const result = outcome(state);
    expect(result).toMatchObject({ ranking: [['p2', 'p3'], ['p4'], ['p1']] });
    for (const seat of state.seats) {
      const ranking = rankingInView(gameViewFor(state, seat));
      expect(result?.kind === 'competitive' && result.ranking).toEqual(ranking);
    }
  });
});

describe('canActInView and legalMoves', () => {
  it('agree with the server on the states of random games', () => {
    let compared = 0;
    for (let seed = 1; seed <= 20; seed++) {
      let state: GameState = newGame(2 + (seed % 4), seed);
      let x = seed;
      const random = () => (x = (x * 48271) % 2147483647) / 2147483647;
      for (let step = 0; step < 3000 && state.phase !== 'over'; step++) {
        const next = agentMove(state, random);
        if (step % 7 === 0) {
          for (const seat of state.seats) {
            const view = gameViewFor(state, seat);
            const moves = legalMoves(state, seat);
            expect(legalMoves(view, seat)).toEqual(moves);
            for (const move of moves) {
              expect(canActInView(view, seat, move)).toBe(true);
              expect(() => applyMove(state, seat, move)).not.toThrow();
              compared += 1;
            }
          }
          // A move tried by the wrong seat gets the same answer from the view as from the state.
          for (const seat of SEATS.slice(0, state.seats.length)) {
            const view = gameViewFor(state, seat);
            const move = next.move as FactoriesMove;
            expect(canActInView(view, seat, move)).toBe(checkMove(state, seat, move).ok);
          }
        }
        state = applyMove(state, next.by as SeatId, next.move as FactoriesMove);
      }
    }
    expect(compared).toBeGreaterThan(1000);
  });
});

describe('standingsInView', () => {
  it('counts the hands it cannot see, in the order of the ranking', () => {
    const state = newGame(3);
    state.phase = 'over';
    state.market = null;
    state.hands.p2 = hand(state, 'p2').slice(0, 1);
    const view = gameViewFor(state, 'p1');
    const lines = standingsInView(view);
    expect(lines.map((l) => l.seat)).toEqual(rankingInView(view).flat());
    expect(Object.fromEntries(lines.map((l) => [l.seat, l.cards]))).toEqual({
      p1: 4,
      p2: 1,
      p3: 4,
    });
    expect(lines.map((l) => [l.seat, l.place, l.tieBreak])).toEqual([
      ['p1', 1, null],
      ['p3', 1, 'shared'],
      ['p2', 3, 'cards'],
    ]);
  });
});

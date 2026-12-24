// Missions 31, 32 and 37 (Bomb Busters 09; Q124-Q126, Q130, Q157, Q161, Q162): the Constraint pick of
// mission 31 (with the 2-player pair refusal), the card turning facedown when its holder cannot apply it,
// mission 32's `swap-constraint` and shared card, and mission 37's replacements (a 4th wire, a whole
// round skipped, the deck empty). Every hidden deck stays out of the views.
import { describe, expect, it } from 'vitest';
import { bombBusters } from './definition';
import { legalMoves } from './legal';
import { missionWaitsFor } from './missions/modules';
import { applyMove } from './moves';
import { createGame } from './setup';
import { cut, prepared, use, card } from './box2.helpers.test';
import { seatsFor, why } from './test-utils';
import { SKULL, clockwiseFrom, type GameState, type SeatId } from './types';
import { gameViewFor } from './views';

const picks = (state: GameState, picks: Record<string, string>): GameState => {
  let game = state;
  for (const seat of clockwiseFrom(game.seats, game.captain).slice(1)) {
    game = applyMove(game, seat, {
      type: 'pick-character',
      card: picks[seat] ?? 'double-detector',
    } as never);
  }
  return game;
};
const choose = (card: string) => ({ type: 'pick-constraint', card }) as never;

/** Mission 31 at the Constraint pick (the character pick done with every expert keeping the Double Detector). */
function atConstraintPick(players: number, seed = 5): GameState {
  return picks(createGame({ seats: seatsFor(players), mission: 'm31', seed }), {});
}

describe('mission 31: the Constraint pick (Q124)', () => {
  it('asks the Captain first, then clockwise, after the character pick', () => {
    const game = atConstraintPick(3);
    const order = clockwiseFrom(game.seats, game.captain);
    expect(game.missionData['constraint-choice']!.order).toEqual(order);
    expect(missionWaitsFor(game)).toEqual({ seat: order[0], prompt: 'pick-constraint' });
    expect(legalMoves(game, order[0]!)).toEqual(
      ['A', 'B', 'C', 'D', 'E'].map((card) => ({ type: 'pick-constraint', card })),
    );
    expect(legalMoves(game, order[1]!)).toEqual([]);
  });

  it('refuses a card taken (constraint-taken), a seat out of turn and any other move', () => {
    let game = atConstraintPick(4);
    const [a, b, c] = clockwiseFrom(game.seats, game.captain) as [SeatId, SeatId, SeatId];
    expect(why(game, b, choose('A'))).toBe('answer-first');
    game = applyMove(game, a, choose('C'));
    expect(why(game, b, choose('C'))).toBe('constraint-taken');
    expect(why(game, b, choose('E'))).toBe('ok');
    expect(why(game, c, choose('E'))).toBe('answer-first');
    expect(why(game, b, use('rewinder'))).toBe('answer-first');
  });

  it('shows the cards in the open, to every seat', () => {
    let game = atConstraintPick(3);
    const [a] = clockwiseFrom(game.seats, game.captain) as [SeatId];
    game = applyMove(game, a, choose('B'));
    for (const seat of game.seats) {
      expect(gameViewFor(game, seat).missionData['constraint-choice']!.cards).toEqual({ [a]: 'B' });
    }
  });

  it.each([
    ['A', 'B'],
    ['B', 'A'],
    ['C', 'D'],
    ['D', 'C'],
  ])('with 2 players, %s then %s is refused (constraint-pair)', (first, second) => {
    let game = atConstraintPick(2);
    const [a, b] = clockwiseFrom(game.seats, game.captain) as [SeatId, SeatId];
    game = applyMove(game, a, choose(first));
    expect(why(game, b, choose(second))).toBe('constraint-pair');
    expect(legalMoves(game, b).map((move) => (move as { card: string }).card)).not.toContain(
      second,
    );
    expect(why(game, b, choose('E'))).toBe('ok');
  });

  it('allows the pairs with 3 or more players', () => {
    for (const players of [3, 4, 5]) {
      let game = atConstraintPick(players);
      const [a, b] = clockwiseFrom(game.seats, game.captain) as [SeatId, SeatId];
      game = applyMove(game, a, choose('A'));
      expect(why(game, b, choose('B')), `${players} players`).toBe('ok');
    }
  });

  it('leaves the other cards out and begins the setup tokens once everyone has chosen', () => {
    let game = atConstraintPick(2);
    const [a, b] = clockwiseFrom(game.seats, game.captain) as [SeatId, SeatId];
    game = applyMove(game, a, choose('E'));
    game = applyMove(game, b, choose('A'));
    expect(missionWaitsFor(game)).toBeNull();
    expect(game.phase).toBe('info');
    expect(bombBusters.actors(game).length).toBeGreaterThan(0);
  });
});

describe('mission 31: a card its holder cannot apply turns facedown (Q125, Q161)', () => {
  const hands = {
    p1: [['2', '4', '6']],
    p2: [['1', '3', '5']],
    p3: [['2', '4', '8']],
  };
  function holding(cards: Record<string, string>) {
    const state = prepared('m31', hands, { phase: 'playing' });
    state.missionData['constraint-choice']!.cards = cards;
    state.missionData['constraint-choice']!.flipped = [];
    return state;
  }

  it('flips it as the turn begins, with no skip and no penalty, and the holder plays on', () => {
    const state = holding({ p1: 'A', p2: 'A', p3: 'A' });
    const after = applyMove(state, 'p1', cut('p3:1:1', 2, 'p1:1:1'));
    // p2 holds only odd wires under A: the turn comes to them, the card turns facedown.
    expect(after.turn).toBe('p2');
    expect(after.missionData['constraint-choice']!.flipped).toEqual(['p2']);
    expect(after.dial).toBe(state.dial);
    // No longer bound: an odd value is fine.
    expect(why(after, 'p2', cut('p3:1:2', 3, 'p2:1:2'))).toBe('ok');
  });

  it('keeps a faceup card binding, and checks it again every turn', () => {
    const state = holding({ p1: 'A' });
    expect(why(state, 'p1', cut('p3:1:1', 2, 'p1:1:1'))).toBe('ok');
    const odd = holding({ p1: 'B' });
    expect(why(odd, 'p1', cut('p3:1:1', 2, 'p1:1:1'))).toBe('constraint-value');
  });

  it('flips it too when Equipment used later in the turn leaves no allowed action (Q161)', () => {
    // p2 holds an odd and an even wire under B (odd only): the Walkie-Talkies trade the odd one away.
    const state = prepared(
      'm31',
      { p1: [['2', '4', '6']], p2: [['1', '4']], p3: [['2', '4', '8']] },
      { turn: 'p2' },
    );
    state.missionData['constraint-choice']!.cards = { p2: 'B' };
    state.equipment = [card('walkie-talkies')];
    let game = applyMove(state, 'p2', use('walkie-talkies', { give: 'p2:1:1', with: 'p1' }));
    expect(game.missionData['constraint-choice']!.flipped).toEqual([]);
    game = applyMove(game, 'p1', { type: 'choose-swap', wire: 'p1:1:2' } as never);
    expect(game.missionData['constraint-choice']!.flipped).toEqual(['p2']);
    // No skip, no penalty: p2 plays on with the card turned.
    expect(game.turn).toBe('p2');
    expect(game.dial).toBe(state.dial);
  });
});

describe('mission 32: the shared card and its swap (Q126, Q157, Q162)', () => {
  const hands = {
    p1: [['2', '4', '6', '8']],
    p2: [['1', '3', '5', '7']],
    p3: [['2', '4', '6', '8']],
  };

  it('deals the 12 cards with the seed: one faceup, the deck`s count public, its order hidden', () => {
    const game = createGame({ seats: seatsFor(3), mission: 'm32', seed: 7 });
    const again = createGame({ seats: seatsFor(3), mission: 'm32', seed: 7 });
    const other = createGame({ seats: seatsFor(3), mission: 'm32', seed: 8 });
    const data = game.missionData['constraint-shared']!;
    expect(data.deck).toBe(11);
    expect(data.card).not.toBeNull();
    expect(game.missionSecret['constraint-shared']!.deck).toHaveLength(11);
    expect(again.missionData['constraint-shared']).toEqual(data);
    expect(JSON.stringify(other.missionSecret['constraint-shared'])).not.toBe(
      JSON.stringify(game.missionSecret['constraint-shared']),
    );
    const json = JSON.stringify(gameViewFor(game, game.seats[0]!));
    expect(json).not.toContain('"deck":[');
    for (const seat of game.seats) {
      const shown = gameViewFor(game, seat).missionData['constraint-shared']!;
      expect(shown.deck).toBe(11);
      expect(shown.card).toBe(data.card);
    }
  });

  it('lets the Captain replace the card once per turn, before the action', () => {
    const state = prepared('m32', hands);
    state.missionData['constraint-shared']!.card = 'A';
    state.missionSecret['constraint-shared']!.deck = ['C', 'B', 'D'];
    state.missionData['constraint-shared']!.deck = 3;
    expect(legalMoves(state, 'p1')).toContainEqual({ type: 'swap-constraint' });
    expect(why(state, 'p2', { type: 'swap-constraint' } as never)).toBe('not-captain');
    const after = applyMove(state, 'p1', { type: 'swap-constraint' } as never);
    expect(after.missionData['constraint-shared']).toMatchObject({
      card: 'C',
      deck: 2,
      swapped: true,
    });
    expect(after.turn).toBe('p1');
    expect(why(after, 'p1', { type: 'swap-constraint' } as never)).toBe('already-swapped');
    // Never an action: the turn is still the Captain's.
    expect(after.lastAction).toMatchObject({ type: 'swap-constraint', from: 'A', to: 'C' });
  });

  it('refuses the swap with the deck empty (deck-empty)', () => {
    const state = prepared('m32', hands);
    state.missionData['constraint-shared']!.deck = 0;
    state.missionSecret['constraint-shared']!.deck = [];
    expect(why(state, 'p1', { type: 'swap-constraint' } as never)).toBe('deck-empty');
  });

  it('skips an expert with no allowed action, telling who, with no penalty', () => {
    const state = prepared('m32', hands);
    state.missionData['constraint-shared']!.card = 'A';
    const after = applyMove(state, 'p1', cut('p3:1:1', 2, 'p1:1:1'));
    expect(after.turn).toBe('p3');
    expect(after.dial).toBe(state.dial);
    expect(after.missionData['constraint-shared']!.skipped).toEqual({ turn: 'p3', seats: ['p2'] });
    expect(after.missionData['constraint-shared']!.swapped).toBe(false);
  });

  it('removes the card when nobody can play and the deck is empty, so it never stalls (Q157)', () => {
    const state = prepared('m32', {
      p1: [['1', '2']],
      p2: [['2', '3', '5']],
      p3: [['3', '5', '7']],
    });
    state.missionData['constraint-shared']!.card = 'A';
    state.missionData['constraint-shared']!.deck = 0;
    state.missionSecret['constraint-shared']!.deck = [];
    const after = applyMove(state, 'p1', cut('p2:1:1', 2, 'p1:1:2'));
    const data = after.missionData['constraint-shared']!;
    expect(data.card).toBeNull();
    expect(data.replaced.at(-1)).toMatchObject({ reason: 'stuck', from: 'A', to: null });
    expect(after.phase).toBe('playing');
    expect(after.turn).not.toBeNull();
    expect(after.dial).toBe(state.dial);
  });

  it('replaces the card by itself with the next while cards are left but the Captain has no turn (Q162)', () => {
    const state = prepared('m32', {
      p1: [['2']],
      p2: [['2', '3', '5']],
      p3: [['3', '5', '7']],
    });
    state.missionData['constraint-shared']!.card = 'A';
    state.missionData['constraint-shared']!.deck = 2;
    state.missionSecret['constraint-shared']!.deck = ['B', 'C'];
    const after = applyMove(state, 'p1', cut('p2:1:1', 2, 'p1:1:1'));
    const data = after.missionData['constraint-shared']!;
    expect(data.card).toBe('B');
    expect(data.replaced.at(-1)).toMatchObject({ reason: 'stuck', from: 'A', to: 'B' });
    expect(after.turn).toBe('p2');
    expect(after.dial).toBe(state.dial);
  });
});

describe('mission 37: the replacements (Q130)', () => {
  const hands = {
    p1: [['2', '2', '2', '2', '4']],
    p2: [['2', '2', '2', '2', '3']],
    p3: [['4', '4', '6', '8', '10']],
  };

  function joker(card: string | null, deck: string[]): GameState {
    const state = prepared('m37', hands);
    state.missionData['constraint-joker']!.card = card as never;
    state.missionData['constraint-joker']!.deck = deck.length;
    state.missionSecret['constraint-joker']!.deck = deck as never;
    return state;
  }

  it('shares one card with every expert, hides the deck and offers no swap', () => {
    const game = createGame({ seats: seatsFor(4), mission: 'm37', seed: 3 });
    expect(game.missionData['constraint-joker']!.deck).toBe(11);
    expect(JSON.stringify(gameViewFor(game, 'p1'))).not.toContain(
      JSON.stringify(game.missionSecret['constraint-joker']!.deck),
    );
    expect(why(joker('A', ['B']), 'p1', { type: 'swap-constraint' } as never)).toBe(
      'not-in-mission',
    );
  });

  it('replaces the card when the 4th wire of a value is cut, once per value', () => {
    const state = prepared('m37', {
      p1: [['2', '2', '4']],
      p2: [['2', '2', '3']],
      p3: [['4', '6', '8']],
    });
    state.missionData['constraint-joker']!.card = 'A';
    state.missionData['constraint-joker']!.deck = 2;
    state.missionSecret['constraint-joker']!.deck = ['E', 'F'];
    let after = applyMove(state, 'p1', cut('p2:1:1', 2, 'p1:1:1'));
    expect(after.missionData['constraint-joker']!.card).toBe('A');
    expect(after.turn).toBe('p2');
    after = applyMove(after, 'p2', cut('p1:1:2', 2, 'p2:1:2'));
    const data = after.missionData['constraint-joker']!;
    expect(data.card).toBe('E');
    expect(data.deck).toBe(1);
    expect(data.replaced).toEqual([{ reason: 'cut', value: 2, from: 'A', to: 'E' }]);
  });

  it('advances the dial 1 and replaces the card when nobody can play for a whole round', () => {
    const state = prepared('m37', {
      p1: [['1', '2']],
      p2: [['2', '3', '5']],
      p3: [['3', '5', '7']],
    });
    state.missionData['constraint-joker']!.card = 'A';
    state.missionData['constraint-joker']!.deck = 2;
    state.missionSecret['constraint-joker']!.deck = ['B', 'C'];
    const after = applyMove(state, 'p1', cut('p2:1:1', 2, 'p1:1:2'));
    // Under A (even) nobody holds an even wire after the cut: a whole round is skipped.
    expect(after.dial).toBe(state.dial + 1);
    expect(after.missionData['constraint-joker']!.card).toBe('B');
    expect(after.missionData['constraint-joker']!.replaced.at(-1)).toMatchObject({
      reason: 'round',
    });
  });

  it('explodes the bomb (detonator) when the stuck round reaches the skull', () => {
    const state = prepared('m37', {
      p1: [['1', '2']],
      p2: [['2', '3', '5']],
      p3: [['3', '5', '7']],
    });
    state.missionData['constraint-joker']!.card = 'A';
    state.dial = SKULL - 1;
    const after = applyMove(state, 'p1', cut('p2:1:1', 2, 'p1:1:2'));
    expect(after.phase).toBe('over');
    expect(after.ended).toMatchObject({ won: false, reason: 'detonator' });
  });

  it('only removes the card with the deck empty: no constraint binds any more', () => {
    const state = prepared('m37', {
      p1: [['1', '2']],
      p2: [['2', '3', '5']],
      p3: [['3', '5', '7']],
    });
    state.missionData['constraint-joker']!.card = 'A';
    state.missionData['constraint-joker']!.deck = 0;
    state.missionSecret['constraint-joker']!.deck = [];
    const after = applyMove(state, 'p1', cut('p2:1:1', 2, 'p1:1:2'));
    expect(after.missionData['constraint-joker']!.card).toBeNull();
    expect(after.phase).toBe('playing');
    expect(
      why(
        after,
        after.turn!,
        cut(after.turn === 'p2' ? 'p3:1:1' : 'p2:1:2', 3, `${after.turn}:1:1` as never),
      ),
    ).not.toBe('constraint-value');
  });
});

// Mission 29, "Guessing Game" (Bomb Busters 08; Q88, Q90): the Number cards dealt in hand and facedown,
// the guess put down before the active expert plays, the reveal after the action, the discards and
// the draws, the Coffee Mug, and what each seat sees of the cards.
import { describe, expect, it } from 'vitest';
import { bombBusters } from './definition';
import { legalMoves } from './legal';
import { guesserFor, numberHandOf } from './missions/guessing';
import { missionStartTurn } from './missions/modules';
import { checkMove, type BombBustersMove } from './moves';
import { card, cut, prepared, solo, use } from './box2.helpers.test';
import { deal, play, settle, why } from './test-utils';
import { SKULL, type GameState, type SeatId } from './types';
import { gameViewFor } from './views';

/** The one seat the platform waits for now, and what it is asked. */
const actorOf = (state: GameState) =>
  bombBusters.actors(state)[0] as { seat: SeatId; kind: string; prompt?: string };

const put = (cardValue: number): BombBustersMove => ({ type: 'put-number', card: cardValue });
const secret = (state: GameState) => state.missionSecret.guessing!;
const data = (state: GameState) => state.missionData.guessing!;

/**
 * A position of mission 29 with the Number cards placed by hand: `cards` per seat, the `deck` (top
 * first), then the turn begins again so the guess is owed.
 */
function guessing(
  stands: Parameters<typeof prepared>[1],
  cards: Partial<Record<SeatId, number[]>>,
  deck: number[],
  patch: Partial<GameState> = {},
): GameState {
  const state = prepared('m29', stands, patch);
  const hands: Partial<Record<SeatId, number[]>> = {};
  for (const seat of state.seats) hands[seat] = [...(cards[seat] ?? [])];
  state.missionSecret.guessing = { hands, deck: [...deck], down: null };
  missionStartTurn(state);
  return state;
}

// Two players. Value 9 has its 4 wires cut (a dead card); the values 1-4 are live; 2 players: p1 is
// the Captain and the active expert, p2 the player on the right (the guesser).
const two = {
  p1: [['1', '1', '2', '3', '4', '9x', '9x']],
  p2: [['1', '1', '2', '3', '4', '9x', '9x']],
};

describe('mission 29: dealing the Number cards (Q88 a)', () => {
  it.each([2, 3, 4, 5])(
    'deals 2 cards each and 3 to the player on the Captain`s right, %i players',
    (players) => {
      for (let seed = 1; seed <= 12; seed++) {
        const state = deal('m29', players, seed);
        const { hands, deck } = secret(state);
        const order = [
          ...state.seats.slice(state.seats.indexOf(state.captain)),
          ...state.seats.slice(0, state.seats.indexOf(state.captain)),
        ];
        const right = order[order.length - 1]!;
        for (const seat of state.seats) {
          expect(hands[seat], `${seat} seed ${seed}`).toHaveLength(seat === right ? 3 : 2);
        }
        // The 12 cards: in a hand or in the deck, each once.
        const all = [...Object.values(hands).flat(), ...deck];
        expect([...all].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
        expect(deck).toHaveLength(12 - (players * 2 + 1));
        expect(data(state)).toMatchObject({ deck: deck.length, discarded: [], down: false });
        for (const seat of state.seats) expect(data(state).counts[seat]).toBe(hands[seat]!.length);
      }
    },
  );

  it('shuffles with the seed', () => {
    const decks = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) decks.add(secret(deal('m29', 3, seed)).deck.join());
    expect(decks.size).toBeGreaterThan(10);
  });

  it('asks no guess before the setup tokens are done, then owes one at the first turn', () => {
    const info = deal('m29', 3, 4);
    expect(info.phase).toBe('info');
    expect(data(info).guesser).toBeNull();
    const playing = settle(info);
    expect(playing.phase).toBe('playing');
    expect(data(playing).guesser).toBe(guesserFor(playing, playing.turn!));
    expect(bombBusters.actors(playing)).toEqual([
      { seat: data(playing).guesser, kind: 'prompt', prompt: 'put-number' },
    ]);
  });
});

describe('mission 29: who guesses and the wait (Q88 a)', () => {
  const three = {
    p1: [['1', '2', '3', '4']],
    p2: [['1', '2', '3', '4']],
    p3: [['1', '2', '3', '4']],
  };

  it('is the player on the right of the active expert: the seat before them in table order', () => {
    const state = guessing(three, { p1: [1, 2], p2: [3, 4], p3: [5, 6] }, []);
    expect(data(state).guesser).toBe('p3');
    const second = guessing(three, { p1: [1, 2], p2: [3, 4], p3: [5, 6] }, [], { turn: 'p2' });
    expect(data(second).guesser).toBe('p1');
    const third = guessing(three, { p1: [1, 2], p2: [3, 4], p3: [5, 6] }, [], { turn: 'p3' });
    expect(data(third).guesser).toBe('p2');
  });

  it('is the nearest expert on that side who still has uncut wires', () => {
    const state = guessing(
      { p1: [['1', '2', '3']], p2: [['1', '2', '3']], p3: [['1x', '2x']] },
      { p1: [1, 2], p2: [3, 4], p3: [5, 6] },
      [],
    );
    expect(data(state).guesser).toBe('p2');
  });

  it('has no guess when only one expert has wires, or when the player on the right has no card', () => {
    const alone = guessing(
      { p1: [['1', '2', '3']], p2: [['1x']], p3: [['2x']] },
      { p1: [1, 2], p2: [3, 4], p3: [5, 6] },
      [],
    );
    expect(data(alone).guesser).toBeNull();
    expect(bombBusters.actors(alone)).toEqual([{ seat: 'p1', kind: 'turn' }]);
    expect(why(alone, 'p1', cut('p2:1:1', 1, 'p1:1:1'))).not.toBe('answer-first');
    const none = guessing(three, { p1: [1, 2], p2: [3, 4], p3: [] }, []);
    expect(data(none).guesser).toBeNull();
    expect(guesserFor(none, 'p1')).toBe('p3');
  });

  it('makes everything wait for the guess: the cut, Equipment and the others` moves are refused', () => {
    const state = guessing(three, { p1: [1, 2], p2: [3, 4], p3: [5, 6] }, [7, 8], {
      equipment: [card('rewinder'), card('general-radar'), card('stabilizer'), card('post-it')],
    });
    expect(why(state, 'p1', cut('p2:1:1', 1, 'p1:1:1'))).toBe('answer-first');
    expect(why(state, 'p1', solo(1))).toBe('answer-first');
    expect(why(state, 'p1', { type: 'reveal-red' })).toBe('answer-first');
    expect(why(state, 'p1', use('stabilizer'))).toBe('answer-first');
    expect(why(state, 'p3', use('general-radar', { value: 1 }))).toBe('answer-first');
    expect(why(state, 'p2', use('post-it', { wire: 'p2:1:1' }))).toBe('answer-first');
    expect(why(state, 'p1', put(1))).toBe('answer-first');
    expect(why(state, 'p2', put(3))).toBe('answer-first');
    expect(bombBusters.actors(state)).toEqual([
      { seat: 'p3', kind: 'prompt', prompt: 'put-number' },
    ]);
    expect(legalMoves(state, 'p1')).toEqual([]);
    expect(legalMoves(state, 'p2')).toEqual([]);
    expect(legalMoves(state, 'p3')).toEqual([put(5), put(6)]);
  });

  it('refuses a card the guesser does not hold, and only the guesser`s move', () => {
    const state = guessing(three, { p1: [1, 2], p2: [3, 4], p3: [5, 6] }, []);
    expect(why(state, 'p3', put(1))).toBe('not-your-number');
    expect(why(state, 'p3', put(12))).toBe('not-your-number');
    expect(why(state, 'p3', put(5))).toBe('ok');
    // Nobody else may put a card down, not even on their own cards (answer-first).
    expect(why(state, 'p1', put(1))).toBe('answer-first');
    // No guess owed: the move is refused.
    const owed = play(state, 'p3', put(5));
    expect(why(owed, 'p3', put(6))).toBe('no-guess-due');
  });
});

describe('mission 29: putting the card down', () => {
  const stands = {
    p1: [['1', '1', '2', '3', '4', '9x', '9x']],
    p2: [['1', '1', '2', '3', '4', '9x', '9x']],
  };

  it('takes the card out of the hand, facedown on the table; the count and the flag are public', () => {
    const state = guessing(stands, { p1: [2, 3], p2: [1, 4] }, [5, 6, 7]);
    expect(data(state)).toMatchObject({
      guesser: 'p2',
      down: false,
      counts: { p1: 2, p2: 2 },
      deck: 3,
    });
    const done = play(state, 'p2', put(1));
    expect(secret(done).down).toBe(1);
    expect(data(done).down).toBe(true);
    // Only 1 card is left in the hand, so the player draws at once (Q88 e).
    expect(secret(done).hands.p2).toEqual([4, 5]);
    expect(data(done)).toMatchObject({ counts: { p1: 2, p2: 2 }, deck: 2 });
    expect(secret(done).deck).toEqual([6, 7]);
    // The turn is the active expert's: anything may be done now.
    expect(done.turn).toBe('p1');
    expect(bombBusters.actors(done)).toEqual([{ seat: 'p1', kind: 'turn' }]);
    expect(why(done, 'p1', cut('p2:1:1', 1, 'p1:1:1'))).toBe('ok');
    expect(done.lastAction).toBeNull();
  });

  it('does not draw when the deck is empty', () => {
    const done = play(guessing(stands, { p1: [2, 3], p2: [1, 4] }, []), 'p2', put(1));
    expect(secret(done).hands.p2).toEqual([4]);
    expect(data(done).counts.p2).toBe(1);
  });

  it('discards a drawn card whose 4 wires are cut and draws another', () => {
    const state = guessing(stands, { p1: [2, 3], p2: [1, 4] }, [9, 6, 7]);
    const done = play(state, 'p2', put(1));
    expect(secret(done).hands.p2).toEqual([4, 6]);
    expect(data(done).discarded).toEqual([9]);
    expect(secret(done).deck).toEqual([7]);
  });

  it('a card left in the deck whose wires are cut stays there, unseen, until it is drawn', () => {
    const state = guessing(stands, { p1: [2, 3], p2: [1, 4] }, [5, 9, 7]);
    const done = play(state, 'p2', put(1));
    expect(secret(done).deck).toEqual([9, 7]);
    expect(data(done).discarded).toEqual([]);
  });

  it('does not draw for an expert with no wires left', () => {
    const state = guessing(
      { p1: [['1', '2', '3', '4']], p2: [['1', '2']], p3: [['3x', '4x']] },
      { p1: [1, 2], p2: [3, 4], p3: [5, 6] },
      [7, 8],
      { turn: 'p1' },
    );
    // p3 has no wires: p2 guesses; p3's cards go to the bottom of the deck at the action's end.
    expect(data(state).guesser).toBe('p2');
    const done = play(state, 'p2', put(3));
    expect(secret(done).hands.p2).toEqual([4, 7]);
  });
});

describe('mission 29: the reveal (Q88 b, c)', () => {
  const stands = two;
  const start = (
    cards = { p1: [2, 3], p2: [1, 4] },
    deck = [5, 6, 7, 8],
    patch: Partial<GameState> = {},
  ) => play(guessing(stands, cards, deck, patch), 'p2', put(1));

  it('advances the dial 1 when the active expert cut wires of the card`s value, and gives them the card', () => {
    const state = start();
    const before = state.dial;
    const done = play(state, 'p1', cut('p2:1:1', 1, 'p1:1:1'));
    expect(done.dial).toBe(before + 1);
    expect(data(done).reveal).toEqual({
      guesser: 'p2',
      active: 'p1',
      card: 1,
      result: 'advanced',
      to: 'hand',
    });
    expect(secret(done).hands.p1).toEqual([2, 3, 1]);
    expect(secret(done).down).toBeNull();
    expect(data(done).down).toBe(false);
    expect(data(done).counts.p1).toBe(3);
  });

  it('does not advance the dial when no wire of that value was cut', () => {
    const state = start();
    const done = play(state, 'p1', cut('p2:1:3', 2, 'p1:1:3'));
    expect(done.stands.p2![0]![2]!.status).toBe('cut');
    expect(done.dial).toBe(state.dial);
    expect(data(done).reveal).toMatchObject({ card: 1, result: 'missed', to: 'hand' });
  });

  it('adds nothing to a failed cut, even on the value of the card: only the base penalty', () => {
    const state = start();
    // p1 names 1 and fails on p2's 2: the dial moves once (the failure), not twice.
    const done = play(state, 'p1', cut('p2:1:3', 1, 'p1:1:1'));
    expect(done.lastAction).toMatchObject({ result: 'info' });
    expect(done.dial).toBe(state.dial + 1);
    expect(data(done).reveal).toMatchObject({ card: 1, result: 'missed' });
  });

  it('matches a Solo Cut of the value, and Reveal Your Red Wires never matches', () => {
    const lone = guessing(
      { p1: [['1', '1', '2', '1x', '1x']], p2: [['2', '3', '9x']] },
      { p1: [2, 3], p2: [1, 4] },
      [5, 6],
    );
    const done = play(play(lone, 'p2', put(1)), 'p1', solo(1));
    expect(done.dial).toBe(lone.dial + 1);
    expect(data(done).reveal).toMatchObject({ card: 1, result: 'advanced' });
    const reds = guessing({ p1: [['3.5']], p2: [['1', '2']] }, { p1: [2, 3], p2: [1, 4] }, []);
    const revealed = play(play(reds, 'p2', put(1)), 'p1', { type: 'reveal-red' });
    expect(revealed.dial).toBe(reds.dial);
    expect(data(revealed).reveal).toMatchObject({ card: 1, result: 'missed' });
  });

  it('with the X or Y Ray reads the value cut, not the values named', () => {
    const ray = { equipment: [card('x-or-y-ray')] };
    const stand = { p1: [['1', '2', '3', '4']], p2: [['2', '3', '4', '9x', '9x']] };
    // Names 1 and 3: the wire pointed at is a 3, so the cut value is 3.
    const hit = play(
      play(guessing(stand, { p1: [2, 4], p2: [3, 4] }, [], ray), 'p2', put(3)),
      'p1',
      cut('p2:1:2', 3, 'p1:1:3', { ray: { value: 1, own: 'p1:1:1' } }),
    );
    expect(hit.dial).toBe(guessing(stand, { p1: [2, 4], p2: [3, 4] }, [], ray).dial + 1);
    expect(data(hit).reveal).toMatchObject({ card: 3, result: 'advanced' });
    // The card 1 is the other value named, not the value cut: no match.
    const miss = play(
      play(guessing(stand, { p1: [2, 4], p2: [1, 4] }, [], ray), 'p2', put(1)),
      'p1',
      cut('p2:1:2', 3, 'p1:1:3', { ray: { value: 1, own: 'p1:1:1' } }),
    );
    expect(data(miss).reveal).toMatchObject({ card: 1, result: 'missed' });
  });

  it('does not let the Stabilizer stop the step, and explodes at the skull (`detonator`)', () => {
    const state = guessing(stands, { p1: [2, 3], p2: [1, 4] }, [5], {
      equipment: [card('stabilizer')],
    });
    const stable = play(play(state, 'p2', put(1)), 'p1', use('stabilizer'));
    const done = play(stable, 'p1', cut('p2:1:1', 1, 'p1:1:1'));
    expect(done.dial).toBe(state.dial + 1);
    const edge = play(
      guessing(stands, { p1: [2, 3], p2: [1, 4] }, [5], { dial: SKULL - 1 }),
      'p2',
      put(1),
    );
    const boom = play(edge, 'p1', cut('p2:1:1', 1, 'p1:1:1'));
    expect(boom.ended).toEqual({ won: false, reason: 'detonator' });
    expect(data(boom).reveal).toMatchObject({ card: 1, result: 'skull', to: 'table' });
    // The cut itself happened: the guess is checked after it.
    expect(boom.stands.p2![0]![0]!.status).toBe('cut');
  });

  it('is also revealed after a detector answers', () => {
    const state = guessing(
      { p1: [['1', '2', '3']], p2: [['1', '1', '4', '9x']] },
      { p1: [2, 3], p2: [1, 4] },
      [],
    );
    const asked = play(
      play(state, 'p2', put(1)),
      'p1',
      cut('p2:1:1', 1, 'p1:1:1', { detector: 'double', second: 'p2:1:2' }),
    );
    expect(asked.pending).toMatchObject({ prompt: 'choose-cut' });
    // The action is not over: the card still lies facedown.
    expect(secret(asked).down).toBe(1);
    expect(data(asked).reveal).toBeUndefined();
    const done = play(asked, 'p2', { type: 'choose-cut', wire: 'p2:1:2' });
    expect(done.dial).toBe(state.dial + 1);
    expect(data(done).reveal).toMatchObject({ card: 1, result: 'advanced' });
  });

  it('checks the guess before discarding the card when the cut completes the 4 wires (Q88 c)', () => {
    const state = guessing(
      { p1: [['1', '1x', '2', '3']], p2: [['1', '1x', '4', '9x', '9x']] },
      { p1: [2, 3], p2: [1, 4] },
      [5],
    );
    const down = play(state, 'p2', put(1));
    const done = play(down, 'p1', cut('p2:1:1', 1, 'p1:1:1'));
    // Matched: the dial moved; then the card is discarded, not picked up.
    expect(done.dial).toBe(state.dial + 1);
    expect(done.validated).toContain(1);
    expect(data(done).reveal).toEqual({
      guesser: 'p2',
      active: 'p1',
      card: 1,
      result: 'advanced',
      to: 'discard',
    });
    expect(data(done).discarded).toContain(1);
    expect(secret(done).hands.p1).toEqual([2, 3]);
  });

  it('discards every card whose 4 wires are now cut, wherever it is held', () => {
    const state = guessing(
      { p1: [['1', '1x', '2', '3']], p2: [['1', '1x', '4', '9x', '9x']] },
      { p1: [1, 2], p2: [1, 4] },
      [5, 6],
    );
    // The same value on 2 cards cannot be dealt; the position is artificial: p1 holds the 1, p2 puts 4.
    state.missionSecret.guessing!.hands.p2 = [3, 4];
    state.missionSecret.guessing!.hands.p1 = [1, 2];
    const down = play(state, 'p2', put(3));
    const done = play(down, 'p1', cut('p2:1:1', 1, 'p1:1:1'));
    // p1's 1 is dead now: discarded; p1 keeps the 2 and picks up the 3 revealed.
    expect(data(done).discarded).toEqual([1]);
    expect(secret(done).hands.p1).toEqual([2, 3]);
  });

  it('keeps the reveal in the open data until the next cut begins', () => {
    const state = start();
    const done = play(state, 'p1', cut('p2:1:3', 2, 'p1:1:3'));
    expect(data(done).reveal).toBeDefined();
    expect(gameViewFor(done, 'p1').missionData.guessing!.reveal).toEqual(data(done).reveal);
    expect(gameViewFor(done, 'p2').missionData.guessing!.reveal).toEqual(data(done).reveal);
    // The next turn: the guess is owed again and the old reveal remains until the next cut.
    const next = play(done, actorOf(done).seat, legalMoves(done, actorOf(done).seat)[0]!);
    const cutAgain = play(next, 'p2', cut('p1:1:1', 1, 'p2:1:1'));
    expect(data(cutAgain).reveal).toMatchObject({ guesser: 'p1', active: 'p2' });
  });

  it('ends the mission as defused after a last cut, the guess revealed first', () => {
    const state = guessing(
      { p1: [['1', '1x']], p2: [['1', '1x']] },
      { p1: [2, 3], p2: [1, 4] },
      [],
    );
    const done = play(play(state, 'p2', put(1)), 'p1', cut('p2:1:1', 1, 'p1:1:1'));
    expect(done.phase).toBe('over');
    expect(done.ended).toEqual({ won: true, reason: 'defused' });
    expect(done.dial).toBe(state.dial + 1);
    expect(data(done).reveal).toMatchObject({ card: 1, result: 'advanced', to: 'discard' });
    expect(Object.values(secret(done).hands).flat()).toEqual([]);
  });
});

describe('mission 29: discards, returns and draws (Q88 e, g; Q90)', () => {
  it('returns the cards of an expert with no wires left to the bottom of the deck', () => {
    const state = guessing(
      { p1: [['1', '2', '3']], p2: [['1', '2', '3']], p3: [['4', '1x']] },
      { p1: [1, 2], p2: [3, 4], p3: [5, 6] },
      [7, 8],
    );
    expect(data(state).guesser).toBe('p3');
    const down = play(state, 'p3', put(5));
    const done = play(down, 'p1', cut('p2:1:2', 2, 'p1:1:2'));
    // p3 cut nothing now but is still in play (a wire left): p3 keeps its cards. p3 has the wire 4.
    expect(secret(done).hands.p3).toEqual([6, 7]);
    // Now an expert who has no wire: p3 cuts its last wire in a later turn.
    const empty = guessing(
      { p1: [['1', '2', '3']], p2: [['1', '2', '3']], p3: [['1x', '2x']] },
      { p1: [1, 2], p2: [3, 4], p3: [5, 6] },
      [7, 8],
    );
    // The guess is p2's (p3 has no wires): put 3.
    const next = play(play(empty, 'p2', put(3)), 'p1', cut('p2:1:2', 2, 'p1:1:2'));
    expect(secret(next).hands.p3).toEqual([]);
    expect(secret(next).deck.slice(-2)).toEqual([5, 6]);
    expect(data(next).counts.p3).toBe(0);
  });

  it('discards every Number card, the deck included, when 1 value is left to cut, and stops guessing', () => {
    // 3 is cut out and two 2s are cut: the next Dual Cut on the 2s leaves only the value 1.
    const state = guessing(
      {
        p1: [['1', '1', '2', '2x']],
        p2: [['1', '1', '2', '2x', '3x', '3x', '3x', '3x']],
      },
      { p1: [2, 3], p2: [1, 4] },
      [5, 6, 7],
    );
    const down = play(state, 'p2', put(4));
    const done = play(down, 'p1', cut('p2:1:3', 2, 'p1:1:3'));
    expect(done.validated).toEqual([2, 3]);
    expect(secret(done).deck).toEqual([]);
    expect(Object.values(secret(done).hands).flat()).toEqual([]);
    expect([...data(done).discarded].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(data(done)).toMatchObject({ deck: 0, counts: { p1: 0, p2: 0 } });
    expect(data(done).reveal).toMatchObject({ card: 4, result: 'missed', to: 'discard' });
    // The next turn has no guess: the active expert just plays.
    expect(data(done).guesser).toBeNull();
    expect(bombBusters.actors(done)).toEqual([{ seat: 'p2', kind: 'turn' }]);
  });

  it('draws one card at a time, clockwise from the active expert, when everyone is short (Q90)', () => {
    const stands = {
      p1: [['1', '2', '3', '4']],
      p2: [['1', '2', '3', '4']],
      p3: [['1', '2', '3', '4']],
    };
    // p3 guesses and puts a card down; p1, p2 and p3 are all short: from the active expert (p1)
    // clockwise, one card each, until the deck is empty.
    const state = guessing(stands, { p1: [1], p2: [3], p3: [5, 6] }, [7, 8]);
    const down = play(state, 'p3', put(5));
    expect(secret(down).hands.p1).toEqual([1, 7]);
    expect(secret(down).hands.p2).toEqual([3, 8]);
    expect(secret(down).hands.p3).toEqual([6]);
    expect(secret(down).deck).toEqual([]);
    // After the action p1 picks up the revealed card; the deck being empty, p3 stays short.
    const done = play(down, 'p1', cut('p2:1:2', 2, 'p1:1:2'));
    expect(secret(done).hands.p1).toEqual([1, 7, 5]);
    expect(secret(done).hands.p3).toEqual([6]);
  });

  it('starts the draws at the active expert, not at the guesser', () => {
    const stands = {
      p1: [['1', '2', '3', '4']],
      p2: [['1', '2', '3', '4']],
      p3: [['1', '2', '3', '4']],
    };
    // Only 1 card in the deck: the active expert (p1) gets it, p2 and p3 nothing.
    const state = guessing(stands, { p1: [1], p2: [3], p3: [5, 6] }, [7]);
    const down = play(state, 'p3', put(5));
    expect(secret(down).hands.p1).toEqual([1, 7]);
    expect(secret(down).hands.p2).toEqual([3]);
    expect(secret(down).hands.p3).toEqual([6]);
  });

  it('players short of cards draw again once cards come back to the deck', () => {
    const stands = {
      p1: [['1', '2']],
      p2: [['1', '2', '3', '4']],
      p3: [['1x', '2x']],
    };
    // p3 (no wires) returns its 2 cards: p2, short with 1 card, draws one of them.
    const state = guessing(stands, { p1: [1, 2], p2: [3], p3: [5, 6] }, []);
    // p2 is the guesser (p3 has no wires); it puts its only card down, has none left, deck empty.
    expect(data(state).guesser).toBe('p2');
    const down = play(state, 'p2', put(3));
    expect(secret(down).hands.p2).toEqual([]);
    const done = play(down, 'p1', cut('p2:1:1', 1, 'p1:1:1'));
    // p3's cards went to the bottom of the deck, then p2 (short) drew from it: first the 5, then the 6.
    expect(secret(done).hands.p3).toEqual([]);
    expect(secret(done).hands.p2).toEqual([5, 6]);
    expect(secret(done).deck).toEqual([]);
  });
});

describe('mission 29: the Coffee Mug (Q88 d)', () => {
  it('gives the card put down back to its owner, unrevealed, and the next expert starts with a new guess', () => {
    const stands = {
      p1: [['1', '2', '3', '4']],
      p2: [['1', '2', '3', '4']],
      p3: [['1', '2', '3', '4']],
    };
    const state = guessing(stands, { p1: [1, 2], p2: [3, 4], p3: [5, 6] }, [7, 8, 9], {
      equipment: [card('coffee-mug')],
    });
    const down = play(state, 'p3', put(5));
    expect(secret(down).down).toBe(5);
    const dial = down.dial;
    const done = play(down, 'p1', use('coffee-mug', { next: 'p2' }));
    // The card is back in p3's hand (with the one it drew), no reveal, no dial move.
    expect(secret(done).down).toBeNull();
    expect(secret(done).hands.p3).toContain(5);
    expect(secret(done).hands.p3).toHaveLength(3);
    expect(data(done).reveal).toBeUndefined();
    expect(done.dial).toBe(dial);
    // p2 is active: the player on its right (p1) owes the guess.
    expect(done.turn).toBe('p2');
    expect(data(done)).toMatchObject({ guesser: 'p1', down: false });
    expect(bombBusters.actors(done)).toEqual([
      { seat: 'p1', kind: 'prompt', prompt: 'put-number' },
    ]);
  });
});

describe('mission 29: what each seat sees of the cards', () => {
  const stands = {
    p1: [['1', '2', '3', '4']],
    p2: [['1', '2', '3', '4']],
    p3: [['1', '2', '3', '4']],
  };
  const state = () => guessing(stands, { p1: [1, 2], p2: [3, 4], p3: [5, 6] }, [7, 8, 9]);

  it('gives a seat its own hand only, sorted, and the public counts', () => {
    const position = state();
    for (const seat of ['p1', 'p2', 'p3'] as const) {
      const view = gameViewFor(position, seat);
      const open = view.missionData.guessing!;
      expect(open.hands).toEqual({
        [seat]: [...secret(position).hands[seat]!].sort((a, b) => a - b),
      });
      expect(open.counts).toEqual({ p1: 2, p2: 2, p3: 2 });
      expect(open.deck).toBe(3);
      expect(open.discarded).toEqual([]);
      expect(open.guesser).toBe('p3');
      expect(open).not.toHaveProperty('card');
    }
  });

  it('gives a watcher no hand at all', () => {
    const view = gameViewFor(state(), 'nobody' as never);
    expect(view.missionData.guessing).not.toHaveProperty('hands');
    expect(view.missionData.guessing).not.toHaveProperty('card');
  });

  it('shows the card put down to the player who put it only, and the flag to everyone', () => {
    const down = play(state(), 'p3', put(5));
    expect(gameViewFor(down, 'p3').missionData.guessing).toMatchObject({ card: 5, down: true });
    for (const seat of ['p1', 'p2'] as const) {
      const open = gameViewFor(down, seat).missionData.guessing!;
      expect(open).not.toHaveProperty('card');
      expect(open.down).toBe(true);
      // The seat's own hand is its own: never the guesser's cards.
      expect(JSON.stringify(open.hands)).toBe(
        JSON.stringify({ [seat]: secret(down).hands[seat]!.sort((a, b) => a - b) }),
      );
    }
  });

  it('never carries the deck, its order, the hidden hands or the secret in any view', () => {
    const down = play(state(), 'p3', put(5));
    for (const seat of ['p1', 'p2', 'p3'] as const) {
      const text = JSON.stringify(gameViewFor(down, seat));
      expect(text).not.toContain('missionSecret');
      expect(text).not.toContain(JSON.stringify(secret(down).deck));
      expect(text).not.toContain('"deck":[');
      for (const other of ['p1', 'p2', 'p3'] as const) {
        if (other === seat) continue;
        expect(text).not.toContain(JSON.stringify(secret(down).hands[other]));
      }
    }
  });

  it('reads the seat`s cards through one helper on the state and on its own view', () => {
    const position = state();
    expect(numberHandOf(position, 'p3')).toEqual([5, 6]);
    const view = gameViewFor(position, 'p3');
    expect(numberHandOf(view, 'p3')).toEqual([5, 6]);
    // Another seat's cards are not known from a view.
    expect(numberHandOf(view, 'p1')).toBeNull();
    // The same check on the state and on the guesser's view.
    expect(checkMove(view, 'p3', put(5))).toEqual({ ok: true });
    expect(checkMove(view, 'p3', put(1))).toEqual({ ok: false, reason: 'not-your-number' });
    expect(legalMoves(view, 'p3')).toEqual(legalMoves(position, 'p3'));
  });

  it('shows the revealed card, the discards and who guessed to everyone', () => {
    const down = play(state(), 'p3', put(5));
    const done = play(down, 'p1', cut('p2:1:1', 1, 'p1:1:1'));
    for (const seat of ['p1', 'p2', 'p3'] as const) {
      const open = gameViewFor(done, seat).missionData.guessing!;
      expect(open.reveal).toMatchObject({ guesser: 'p3', active: 'p1', card: 5 });
      expect(open.discarded).toEqual(data(done).discarded);
    }
  });
});

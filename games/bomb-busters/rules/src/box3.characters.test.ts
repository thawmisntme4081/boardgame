// The 4 new characters and their pick step (Bomb Busters 09; Q102-Q108, Q155, Q160): the pick order and
// its refusals, the cards one of each, missions 1-30 and 34 with no pick, then each personal power used
// once (a Triple Detector, an X or Y Ray, a General Radar, the Walkie-Talkies), forbidden by Constraint
// card G and by the missions that forbid Equipment (27, 28).
import { describe, expect, it } from 'vitest';
import { CHARACTER_CARDS, CHARACTER_MOMENTS } from './characters';
import { bombBusters } from './definition';
import { legalMoves } from './legal';
import { missionWaitsFor } from './missions/modules';
import { applyMove, canActInView, checkMove, type BombBustersMove } from './moves';
import { createGame } from './setup';
import { prepared, cut, solo, use } from './box2.helpers.test';
import { seatsFor, why } from './test-utils';
import { NEW_CHARACTERS, clockwiseFrom, type GameState, type SeatId } from './types';
import { gameViewFor } from './views';

const NEW = ['triple-detector', 'xy-ray', 'general-radar', 'walkie-talkies'] as const;
const pick = (card: string): BombBustersMove => ({ type: 'pick-character', card }) as never;

/** Mission 33 (a pick, then even / odd tokens) dealt for `players`, at the first pick. */
const dealt = (players: number, mission: 'm31' | 'm33' | 'm35' = 'm33', seed = 3): GameState =>
  createGame({ seats: seatsFor(players), mission, seed });

describe('the data of the new characters', () => {
  it('has 4 characters, each working like the Equipment card of its name', () => {
    expect([...NEW_CHARACTERS]).toEqual([...NEW]);
    expect(CHARACTER_CARDS).toEqual({
      'triple-detector': 'triple-detector',
      'xy-ray': 'x-or-y-ray',
      'general-radar': 'general-radar',
      'walkie-talkies': 'walkie-talkies',
    });
  });

  it('lets the General Radar and the Walkie-Talkies be used at any time (Q160)', () => {
    expect(CHARACTER_MOMENTS).toEqual({
      'triple-detector': 'your-turn',
      'xy-ray': 'your-turn',
      'general-radar': 'any-time',
      'walkie-talkies': 'any-time',
    });
  });
});

/** The seats from the Captain on (the Captain is drawn with the seed). */
const crew = (game: GameState): SeatId[] => clockwiseFrom(game.seats, game.captain);

describe('the pick step', () => {
  it('asks the experts from the Captain`s left, clockwise, in the open', () => {
    const game = dealt(4);
    const [captain, first, second, third] = crew(game) as [SeatId, SeatId, SeatId, SeatId];
    expect(game.phase).toBe('info');
    expect(game.missionData['character-pick']!.order).toEqual([first, second, third]);
    expect(missionWaitsFor(game)).toEqual({ seat: first, prompt: 'pick-character' });
    expect(bombBusters.actors(game)).toEqual([expect.objectContaining({ seat: first })]);
    expect(captain).toBe(game.captain);
    // The open data is the same in every seat's view.
    for (const seat of game.seats) {
      expect(gameViewFor(game, seat).missionData['character-pick']).toEqual(
        game.missionData['character-pick'],
      );
    }
  });

  it('lists 5 choices (keep, or one of the 4) for the picker and nothing for the others', () => {
    const game = dealt(3);
    const [captain, first, second] = crew(game) as [SeatId, SeatId, SeatId];
    expect(legalMoves(game, first)).toEqual(
      ['double-detector', ...NEW].map((card) => ({ type: 'pick-character', card })),
    );
    expect(legalMoves(game, captain)).toEqual([]);
    expect(legalMoves(game, second)).toEqual([]);
  });

  it('refuses every other move and every other seat until the pick is made (answer-first)', () => {
    const game = dealt(3);
    const [captain, first, second] = crew(game) as [SeatId, SeatId, SeatId];
    expect(why(game, second, pick('xy-ray'))).toBe('answer-first');
    expect(why(game, captain, pick('xy-ray'))).toBe('answer-first');
    expect(why(game, first, { type: 'place-info', wire: `${first}:1:1`, value: 1 } as never)).toBe(
      'answer-first',
    );
    expect(why(game, first, use('rewinder'))).toBe('answer-first');
  });

  it('passes the pick on in order, and a card taken is gone for the next (character-taken)', () => {
    let game = dealt(4);
    const [, first, second, third] = crew(game) as [SeatId, SeatId, SeatId, SeatId];
    game = applyMove(game, first, pick('xy-ray'));
    expect(game.characters[first]!.equipment).toBe('xy-ray');
    expect(game.lastAction).toEqual({ type: 'pick-character', seat: first, card: 'xy-ray' });
    expect(why(game, second, pick('xy-ray'))).toBe('character-taken');
    expect(why(game, second, pick('triple-detector'))).toBe('ok');
    game = applyMove(game, second, pick('triple-detector'));
    // The Double Detector may be kept by any number of experts.
    game = applyMove(game, third, pick('double-detector'));
    expect(game.characters[third]!.equipment).toBe('double-detector');
    expect(game.missionData['character-pick']!.picks).toEqual({
      [first]: 'xy-ray',
      [second]: 'triple-detector',
      [third]: 'double-detector',
    });
    // Nobody is asked any more: the setup Info tokens begin.
    expect(missionWaitsFor(game)).toBeNull();
    expect(why(game, first, pick('general-radar'))).toBe('no-pick-due');
  });

  it('keeps the Double Detector of the Captain, who never picks (Q103)', () => {
    const game = dealt(3);
    const [captain, first, second] = crew(game) as [SeatId, SeatId, SeatId];
    expect(game.characters[captain]).toMatchObject({ captain: true, equipment: 'double-detector' });
    let after = applyMove(game, first, pick('general-radar'));
    after = applyMove(after, second, pick('walkie-talkies'));
    expect(after.characters[captain]!.equipment).toBe('double-detector');
    expect(after.characters[first]!.equipment).toBe('general-radar');
    expect(after.characters[second]!.equipment).toBe('walkie-talkies');
  });

  it('works with 2 players (one pick) and with 5 (four)', () => {
    expect(dealt(2).missionData['character-pick']!.order).toHaveLength(1);
    expect(dealt(5).missionData['character-pick']!.order).toHaveLength(4);
  });

  it('starts every deal with a new pick (Q155): nothing is kept from a former one', () => {
    const first = dealt(3, 'm33', 1);
    const [, picker] = crew(first) as [SeatId, SeatId];
    const picked = applyMove(first, picker, pick('xy-ray'));
    const next = createGame({
      seats: seatsFor(3),
      mission: 'm35',
      seed: 2,
      previous: picked,
    } as never);
    expect(next.missionData['character-pick']!.picks).toEqual({});
    expect(missionWaitsFor(next)?.prompt).toBe('pick-character');
    for (const seat of next.seats) expect(next.characters[seat]!.equipment).toBe('double-detector');
  });

  it('is on every mission from 31 but 34, and on none before', () => {
    const missions = ['m31', 'm32', 'm33', 'm35', 'm36', 'm37', 'm38', 'm39', 'm40', 'm41', 'm42'];
    for (const mission of missions) {
      const game = createGame({ seats: seatsFor(3), mission: mission as never, seed: 4 });
      expect(missionWaitsFor(game)?.prompt, mission).toBe('pick-character');
    }
    for (const mission of ['m1', 'm8', 'm19', 'm20', 'm30', 'm34']) {
      const game = createGame({ seats: seatsFor(3), mission: mission as never, seed: 4 });
      expect(game.missionData['character-pick'], mission).toBeUndefined();
      expect(missionWaitsFor(game)?.prompt, mission).not.toBe('pick-character');
    }
  });

  it('is answered from a seat`s own view as from the state (canActInView)', () => {
    const game = dealt(3);
    const [, first, second] = crew(game) as [SeatId, SeatId, SeatId];
    expect(canActInView(gameViewFor(game, first), first, pick('xy-ray'))).toBe(true);
    expect(canActInView(gameViewFor(game, second), second, pick('xy-ray'))).toBe(false);
    expect(checkMove(gameViewFor(game, second), second, pick('xy-ray')).ok).toBe(false);
  });
});

const HANDS = {
  p1: [['1', '2', '3', '4', '6', '1.1', '5.5']],
  p2: [['1', '2', '3', '3', '5', '7']],
  p3: [['2', '3', '4', '5', '6', '8']],
};

/** A mission with `seat` holding the new character `card`. */
function holding(mission: 'm33' | 'm27' | 'm28' | 'm32', seat: SeatId, card: (typeof NEW)[number]) {
  const state = prepared(mission, HANDS);
  state.characters[seat]!.equipment = card;
  return state;
}

describe('the personal Triple Detector (Q102)', () => {
  it('names 3 wires of one teammate, once, and its card lies facedown', () => {
    let state = holding('m33', 'p1', 'triple-detector');
    const move = cut('p2:1:1', 3, 'p1:1:3', {
      detector: 'triple',
      personal: true,
      second: 'p2:1:2',
      third: 'p2:1:3',
    });
    expect(why(state, 'p1', move)).toBe('ok');
    state = applyMove(state, 'p1', move);
    expect(state.characters.p1!.used).toBe(true);
    // Again: the card is facedown.
    expect(
      why(
        state,
        'p1',
        cut('p2:1:4', 3, 'p1:1:3', {
          detector: 'triple',
          personal: true,
          second: 'p2:1:5',
          third: 'p2:1:6',
        }),
      ),
    ).not.toBe('ok');
  });

  it('is refused to a seat whose card is not it (not-your-character)', () => {
    const state = holding('m33', 'p1', 'general-radar');
    const move = cut('p2:1:1', 3, 'p1:1:3', {
      detector: 'triple',
      personal: true,
      second: 'p2:1:2',
      third: 'p2:1:3',
    });
    expect(why(state, 'p1', move)).toBe('not-your-character');
  });

  it('leaves the Equipment card of the same name in play (Q106)', () => {
    const state = holding('m33', 'p1', 'triple-detector');
    state.equipment = [
      { id: 'triple-detector', unlocked: true, used: false, usedBy: null },
    ] as never;
    const card = cut('p2:1:1', 3, 'p1:1:3', {
      detector: 'triple',
      second: 'p2:1:2',
      third: 'p2:1:3',
    });
    expect(why(state, 'p1', card)).toBe('ok');
    const after = applyMove(state, 'p1', card);
    expect(after.characters.p1!.used).toBe(false);
    expect(after.equipment[0]!.used).toBe(true);
  });
});

describe('the personal X or Y Ray (Q102)', () => {
  it('names a second value, once', () => {
    let state = holding('m33', 'p1', 'xy-ray');
    const move = cut('p2:1:1', 3, 'p1:1:3', { ray: { value: 4, own: 'p1:1:4', personal: true } });
    expect(why(state, 'p1', move)).toBe('ok');
    state = applyMove(state, 'p1', move);
    expect(state.characters.p1!.used).toBe(true);
  });

  it('is refused to another character (not-your-character) and once used (character-used)', () => {
    const other = holding('m33', 'p1', 'triple-detector');
    const move = cut('p2:1:1', 3, 'p1:1:3', { ray: { value: 4, own: 'p1:1:4', personal: true } });
    expect(why(other, 'p1', move)).toBe('not-your-character');
    const used = holding('m33', 'p1', 'xy-ray');
    used.characters.p1!.used = true;
    expect(why(used, 'p1', move)).toBe('character-used');
  });
});

describe('the Double Detector of a seat that has another card (Q103)', () => {
  it('is refused (no-detector)', () => {
    const state = holding('m33', 'p1', 'xy-ray');
    const move = cut('p2:1:1', 3, 'p1:1:3', { detector: 'double', second: 'p2:1:2' });
    expect(why(state, 'p1', move)).toBe('no-detector');
  });
});

describe('the personal General Radar and Walkie-Talkies (Q102, Q160)', () => {
  it('uses the General Radar from the character card at any time, once', () => {
    const state = holding('m33', 'p3', 'general-radar');
    // p3 is not the active expert: the card works at any time.
    const move = { ...use('general-radar', { value: 3 }), personal: true } as BombBustersMove;
    expect(why(state, 'p3', move)).toBe('ok');
    const after = applyMove(state, 'p3', move);
    expect(after.characters.p3!.used).toBe(true);
    expect(why(after, 'p3', move)).toBe('character-used');
  });

  it('refuses the personal Radar to another character', () => {
    const state = holding('m33', 'p3', 'walkie-talkies');
    const move = { ...use('general-radar', { value: 3 }), personal: true } as BombBustersMove;
    expect(why(state, 'p3', move)).toBe('not-your-character');
  });

  it('swaps with the Walkie-Talkies from the character card and waits for the teammate`s answer', () => {
    const state = holding('m33', 'p1', 'walkie-talkies');
    const move = {
      ...use('walkie-talkies', { give: 'p1:1:2', with: 'p2' }),
      personal: true,
    } as BombBustersMove;
    expect(why(state, 'p1', move)).toBe('ok');
    const after = applyMove(state, 'p1', move);
    expect(after.pending?.kind).toBe('swap');
    expect(after.characters.p1!.used).toBe(true);
    expect(why(after, 'p1', move)).not.toBe('ok');
  });
});

describe('what forbids Equipment forbids the personal cards too (Q108, Q111)', () => {
  it('refuses a personal power under Constraint card G', () => {
    const state = holding('m32', 'p1', 'xy-ray');
    state.missionData['constraint-shared']!.card = 'G';
    const move = cut('p2:1:1', 3, 'p1:1:3', { ray: { value: 4, own: 'p1:1:4', personal: true } });
    expect(why(state, 'p1', move)).toBe('constraint-equipment');
    const radar = holding('m32', 'p1', 'general-radar');
    radar.missionData['constraint-shared']!.card = 'G';
    expect(
      why(radar, 'p1', { ...use('general-radar', { value: 3 }), personal: true } as never),
    ).toBe('constraint-equipment');
    // The Double Detector is a character card too.
    const double = prepared('m32', HANDS);
    double.missionData['constraint-shared']!.card = 'G';
    expect(
      why(double, 'p1', cut('p2:1:1', 3, 'p1:1:3', { detector: 'double', second: 'p2:1:2' })),
    ).toBe('constraint-equipment');
  });

  it('keeps the plain cuts under G', () => {
    const state = prepared('m32', HANDS);
    state.missionData['constraint-shared']!.card = 'G';
    expect(why(state, 'p1', cut('p2:1:1', 3, 'p1:1:3'))).toBe('ok');
    expect(why(state, 'p1', solo(1))).not.toBe('constraint-equipment');
  });

  it('is refused in mission 28 (the Equipment hook) and in 27 (no character card at all)', () => {
    const move = cut('p2:1:1', 3, 'p1:1:3', { ray: { value: 4, own: 'p1:1:4', personal: true } });
    const careless = prepared('m28', HANDS);
    careless.characters.p1!.equipment = 'xy-ray';
    expect(why(careless, 'p1', move)).not.toBe('ok');
    const none = prepared('m27', HANDS);
    expect(none.characters.p1!.equipment).toBe('none');
    expect(why(none, 'p1', move)).toBe('not-your-character');
  });
});

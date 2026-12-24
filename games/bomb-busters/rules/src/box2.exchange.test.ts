// Missions 22 and 27 (Bomb Busters 08; Q76, Q77, Q86, Q91): the "negative" tokens of mission 22's
// setup, the exchange of tokens after the second yellow wire is cut (mission 22: each expert gives a
// token to the player on their left; mission 27: each takes one from a random line), the seat the
// mission then waits for, and mission 27's character cards without a Double Detector.
import { describe, expect, it } from 'vitest';
import { bombBusters } from './definition';
import { startInfo } from './info';
import { valueOf } from './hand';
import { legalMoves } from './legal';
import { standTokens } from './missions/standTokens';
import { INFO_TOKEN_SET } from './missions/tokenLine';
import { checkMove, type BombBustersMove } from './moves';
import { card, cut, prepared, solo, use } from './box2.helpers.test';
import { deal, play, settle, why } from './test-utils';
import type { GameState, SeatId } from './types';
import { gameViewFor } from './views';

/** The one seat the platform waits for now, and what it is asked. */
const actorOf = (state: GameState) =>
  bombBusters.actors(state)[0] as { seat: SeatId; kind: string; prompt?: string };

const negatives = (state: GameState) => state.missionData['negative-tokens']!.tokens;
const give = (value: number | 'yellow'): BombBustersMove => ({ type: 'give-token', value });
const take = (value: number | 'yellow'): BombBustersMove => ({ type: 'take-token', value });
const place = (target: { wire: string } | { stand: number }): BombBustersMove =>
  ({ type: 'place-token', ...target }) as never;
const negs = (...values: (number | 'yellow' | 'red')[]): BombBustersMove =>
  ({ type: 'place-negatives', values }) as never;
const info = (state: GameState, seat: SeatId, position: number, stand = 1) =>
  state.stands[seat]![stand - 1]![position - 1]!.info;

describe('mission 22: the tokens of values the expert does not hold (Q76)', () => {
  // p1 holds 1-10 (missing 11, 12 and yellow); p2 holds 3-12 and a yellow wire (missing 1, 2).
  const hands = {
    p1: [['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']],
    p2: [['3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '2.1']],
  };
  const setup = (h: Parameters<typeof prepared>[1] = hands) =>
    prepared('m22', h, { phase: 'info', turn: 'p1' });

  it('has its own setup step: place-info is refused, place-negatives takes 2 missing values', () => {
    const state = setup();
    expect(why(state, 'p1', { type: 'place-info', wire: 'p1:1:1' })).toBe('other-setup-step');
    expect(why(state, 'p1', negs(11, 12))).toBe('ok');
    expect(why(state, 'p1', negs(11, 'yellow'))).toBe('ok');
    expect(why(state, 'p1', negs(12, 'yellow'))).toBe('ok');
  });

  it('refuses a value held, a repeated value, a red token, too few or too many tokens, the wrong turn', () => {
    const state = setup();
    expect(why(state, 'p1', negs(3, 12))).toBe('value-in-hand');
    expect(why(state, 'p1', negs(11, 11))).toBe('repeated-value');
    expect(why(state, 'p1', negs(11, 'red'))).toBe('cannot-name-red');
    expect(why(state, 'p1', negs(11))).toBe('negative-count');
    expect(why(state, 'p1', negs())).toBe('negative-count');
    expect(why(state, 'p1', negs(11, 12, 'yellow'))).toBe('negative-count');
    expect(why(state, 'p2', negs(1, 2))).toBe('not-your-turn');
    // A move of another phase.
    expect(why(prepared('m22', hands), 'p1', negs(11, 12))).toBe('not-info-phase');
  });

  it('does not offer yellow to an expert who holds a yellow wire, nor red ever', () => {
    const state = setup();
    state.turn = 'p2';
    expect(why(state, 'p2', negs(1, 'yellow'))).toBe('value-in-hand');
    expect(why(state, 'p2', negs(1, 2))).toBe('ok');
    const moves = legalMoves(state, 'p2');
    // Only 2 values are missing from p2's whole hand: one choice.
    expect(moves).toEqual([negs(1, 2)]);
  });

  it('lists every pair of missing values, in one order', () => {
    const moves = legalMoves(setup(), 'p1');
    expect(moves).toEqual([negs(11, 12), negs(11, 'yellow'), negs(12, 'yellow')]);
  });

  it('puts them beside the stand, public, and passes the setup step on', () => {
    const state = play(setup(), 'p1', negs(11, 12));
    expect(negatives(state)).toEqual([
      { seat: 'p1', stand: 1, value: 11, kind: 'missing' },
      { seat: 'p1', stand: 1, value: 12, kind: 'missing' },
    ]);
    expect(state.lastAction).toEqual({ type: 'place-negatives', seat: 'p1', values: [11, 12] });
    expect(state.phase).toBe('info');
    expect(state.turn).toBe('p2');
    expect(standTokens(state)).toHaveLength(2);
    // Every view carries them.
    expect(gameViewFor(state, 'p2').missionData['negative-tokens']!.tokens).toEqual(
      negatives(state),
    );
    // The second expert places theirs, then the first turn begins.
    const done = play(state, 'p2', negs(1, 2));
    expect(done.phase).toBe('playing');
    expect(done.turn).toBe('p1');
    expect(negatives(done)).toHaveLength(4);
  });

  it('with 2 stands puts the first value beside the first stand, the second beside the second', () => {
    const two = setup({
      p1: [
        ['1', '2', '3', '4', '5'],
        ['6', '7', '8', '9', '10'],
      ],
      p2: [['3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '2.1']],
    });
    expect(why(two, 'p1', negs(12, 11))).toBe('ok');
    const state = play(two, 'p1', negs(12, 11));
    expect(negatives(state)).toEqual([
      { seat: 'p1', stand: 1, value: 12, kind: 'missing' },
      { seat: 'p1', stand: 2, value: 11, kind: 'missing' },
    ]);
  });

  it('counts the values missing from the whole hand (both stands) when there are 2 stands', () => {
    const two = setup({
      p1: [
        ['1', '2', '3', '4', '5', '6'],
        ['7', '8', '9', '10', '11'],
      ],
      p2: [['12']],
    });
    // p1 holds 1-11: missing 12 and yellow.
    expect(why(two, 'p1', negs(6, 12))).toBe('value-in-hand');
    expect(why(two, 'p1', negs(12, 'yellow'))).toBe('ok');
  });

  it('places fewer tokens when fewer values are missing, and skips an expert missing none', () => {
    // p1 misses only 12 (it holds 1-11 and a yellow wire): 1 token.
    const one = setup({
      p1: [['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '2.1']],
      p2: [['12']],
    });
    expect(why(one, 'p1', negs(12))).toBe('ok');
    expect(why(one, 'p1', negs(12, 'yellow'))).toBe('negative-count');
    expect(legalMoves(one, 'p1')).toEqual([negs(12)]);
    const placed = play(one, 'p1', negs(12));
    expect(negatives(placed)).toEqual([{ seat: 'p1', stand: 1, value: 12, kind: 'missing' }]);
    // p1 holds every value and yellow: skipped, p2 starts.
    const none = prepared(
      'm22',
      {
        p1: [['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '2.1']],
        p2: [['1', '2']],
      },
      { phase: 'info', turn: 'p1' },
    );
    expect(startInfo(none).turn).toBe('p2');
  });

  it('lets several experts choose the same value (the supply is unlimited)', () => {
    const state = play(setup(), 'p1', negs(11, 12));
    const same = play(
      setup({ p1: hands.p1, p2: [['3', '4', '5', '6', '7', '8', '9', '10']] }),
      'p1',
      negs(11, 12),
    );
    expect(why(same, 'p2', negs(11, 12))).toBe('ok');
    expect(negatives(state)).toHaveLength(2);
  });

  it('plays a real deal through: each expert`s tokens are values missing from their hand', () => {
    for (let seed = 1; seed <= 12; seed++) {
      for (const players of [2, 3, 4, 5]) {
        const state = settle(deal('m22', players, seed));
        expect(state.phase).toBe('playing');
        const tokens = negatives(state);
        for (const seat of state.seats) {
          const held = new Set(state.stands[seat]!.flat().map((slot) => valueOf(slot)));
          const own = tokens.filter((token) => token.seat === seat);
          expect(own.length).toBeLessThanOrEqual(2);
          for (const token of own)
            expect(held.has(token.value), `${seat} ${token.value}`).toBe(false);
          // Experts with a single stand: both tokens beside it.
          if (state.stands[seat]!.length === 1) expect(own.every((t) => t.stand === 1)).toBe(true);
        }
      }
    }
  });
});

describe('mission 22: the exchange after the second yellow cut (Q77, Q86 d)', () => {
  // The 2 yellow wires are cut by p1's Dual Cut on yellow; 2 players, each gives to the other.
  const hands = {
    p1: [['3', '5', '2.1', '4.1', '9']],
    p2: [['3', '6', '2.1', '4.1', '12']],
  };
  /** After p1 cuts both yellow wires: p1 is awaited for a `give-token`. */
  const started = (h: Parameters<typeof prepared>[1] = hands, patch: Partial<GameState> = {}) => {
    const state = prepared('m22', h, patch);
    return play(state, 'p1', cut('p2:1:3', 'yellow', 'p1:1:3'));
  };

  it('does not begin at the first yellow cut, nor with a cut of other wires', () => {
    // 4 yellow wires: one pair of yellow cut is 2 wires, that already is 2; cut only a blue pair.
    const state = prepared('m22', hands);
    const blue = play(state, 'p1', cut('p2:1:1', 3, 'p1:1:1'));
    expect(blue.missionData['token-gift']).toMatchObject({ started: false, choosing: [] });
    expect(blue.turn).toBe('p2');
  });

  it('begins right after the cut that makes the second yellow wire cut, before the turn passes', () => {
    const state = started();
    expect(state.missionData['token-gift']).toMatchObject({
      started: true,
      choosing: ['p1', 'p2'],
      placing: null,
    });
    // The turn stays with the cutter while the exchange goes on.
    expect(state.turn).toBe('p1');
    expect(state.phase).toBe('playing');
    expect(state.lastAction).toMatchObject({ type: 'dual-cut', result: 'cut' });
  });

  it('waits for the Captain first, refusing everything else with `answer-first`', () => {
    const state = started(hands, { equipment: [card('rewinder'), card('walkie-talkies')] });
    state.dial = 3;
    expect(why(state, 'p2', give(3))).toBe('answer-first');
    expect(why(state, 'p1', cut('p2:1:1', 3, 'p1:1:1'))).toBe('answer-first');
    expect(why(state, 'p1', solo(5))).toBe('answer-first');
    expect(why(state, 'p1', { type: 'reveal-red' })).toBe('answer-first');
    expect(why(state, 'p1', use('rewinder'))).toBe('answer-first');
    expect(why(state, 'p2', use('rewinder'))).toBe('answer-first');
    expect(why(state, 'p1', use('walkie-talkies', { give: 'p1:1:1', with: 'p2' }))).toBe(
      'answer-first',
    );
    // The awaited move only: no place-token before a token is given.
    expect(why(state, 'p1', place({ wire: 'p1:1:1' }))).toBe('answer-first');
    expect(why(state, 'p1', take(3))).toBe('answer-first');
    expect(why(state, 'p1', give(3))).toBe('ok');
  });

  it('lists only the awaited seat`s moves in `legalMoves` and as the engine`s actor', () => {
    const state = started();
    expect(legalMoves(state, 'p2')).toEqual([]);
    const moves = legalMoves(state, 'p1');
    expect(moves).toHaveLength(13);
    expect(moves.every((m) => m.type === 'give-token')).toBe(true);
    expect(bombBusters.actors(state)).toEqual([
      { seat: 'p1', kind: 'prompt', prompt: 'give-token' },
    ]);
    // Each answer is the next prompt.
    const given = play(state, 'p1', give(3));
    expect(bombBusters.actors(given)).toEqual([
      { seat: 'p2', kind: 'prompt', prompt: 'place-token' },
    ]);
    expect(legalMoves(given, 'p1')).toEqual([]);
  });

  it('refuses a red token, and a value that is not a value', () => {
    const state = started();
    expect(why(state, 'p1', give('red' as never))).toBe('cannot-name-red');
    expect(why(state, 'p1', give(13 as never))).toBe('bad-value');
    expect(why(state, 'p1', give(1))).toBe('ok');
    expect(why(state, 'p1', give('yellow'))).toBe('ok');
  });

  it('gives the token to the player on the left, who places it in front of a wire of the value', () => {
    const state = started();
    const given = play(state, 'p1', give(3));
    expect(given.missionData['token-gift']).toMatchObject({
      choosing: ['p2'],
      placing: { seat: 'p2', by: 'p1', value: 3 },
    });
    expect(given.lastAction).toEqual({ type: 'give-token', seat: 'p1', to: 'p2', value: 3 });
    expect(given.turn).toBe('p1');
    // Only p2 answers, with a wire of the value.
    expect(why(given, 'p1', place({ wire: 'p2:1:1' }))).toBe('answer-first');
    expect(why(given, 'p2', give(5))).toBe('answer-first');
    const placed = play(given, 'p2', place({ wire: 'p2:1:1' }));
    expect(info(placed, 'p2', 1)).toBe(3);
    expect(placed.lastAction).toEqual({
      type: 'place-token',
      seat: 'p2',
      value: 3,
      wire: 'p2:1:1',
    });
    // Now p2 gives its own token.
    expect(placed.missionData['token-gift']).toMatchObject({ choosing: ['p2'], placing: null });
    expect(bombBusters.actors(placed)).toEqual([
      { seat: 'p2', kind: 'prompt', prompt: 'give-token' },
    ]);
  });

  it('passes the turn only after the last token is placed', () => {
    let state = started();
    state = play(state, 'p1', give(3));
    state = play(state, 'p2', place({ wire: 'p2:1:1' }));
    expect(state.turn).toBe('p1');
    state = play(state, 'p2', give(9));
    expect(state.turn).toBe('p1');
    state = play(state, 'p1', place({ wire: 'p1:1:5' }));
    expect(info(state, 'p1', 5)).toBe(9);
    // The turn passed on to the next player; the exchange is over and does not begin again.
    expect(state.turn).toBe('p2');
    expect(state.missionData['token-gift']).toMatchObject({
      started: true,
      choosing: [],
      placing: null,
    });
    expect(bombBusters.actors(state)).toEqual([{ seat: 'p2', kind: 'turn' }]);
  });

  it('refuses a wire of another value, a teammate`s, a cut one, both a wire and a stand', () => {
    const given = play(started(), 'p1', give(3));
    expect(why(given, 'p2', place({ wire: 'p2:1:2' }))).toBe('wrong-info-value');
    expect(why(given, 'p2', place({ wire: 'p1:1:1' }))).toBe('not-your-wire');
    expect(why(given, 'p2', place({ wire: 'p2:1:3' }))).toBe('already-cut');
    expect(why(given, 'p2', place({ wire: 'p2:1:1', stand: 1 } as never))).toBe('wire-or-stand');
    expect(why(given, 'p2', { type: 'place-token' } as never)).toBe('wire-or-stand');
    expect(why(given, 'p2', place({ wire: 'p2:9:9' }))).toBe('no-such-wire');
    expect(why(given, 'p2', place({ stand: 1 }))).toBe('must-use-wire');
    expect(why(given, 'p2', place({ stand: 2 }))).toBe('no-such-stand');
  });

  it('puts the token beside a stand when no uncut wire of the value is left (their choice)', () => {
    const given = play(started(), 'p1', give(1));
    expect(why(given, 'p2', place({ stand: 1 }))).toBe('ok');
    const placed = play(given, 'p2', place({ stand: 1 }));
    expect(placed.missionData['token-gift']!.beside).toEqual([
      { seat: 'p2', stand: 1, value: 1, kind: 'received' },
    ]);
    expect(standTokens(placed)).toHaveLength(1);
    expect(placed.lastAction).toEqual({ type: 'place-token', seat: 'p2', value: 1, stand: 1 });
    // The stand is the only choice in `legalMoves`.
    expect(legalMoves(given, 'p2')).toEqual([place({ stand: 1 })]);
  });

  it('lets the player choose between the 2 stands when none fits', () => {
    const two = started({
      p1: [['3', '5', '2.1', '4.1', '9']],
      p2: [['3', '6', '2.1', '4.1'], ['12']],
    });
    const given = play(two, 'p1', give(7));
    expect(legalMoves(given, 'p2')).toEqual([place({ stand: 1 }), place({ stand: 2 })]);
    const placed = play(given, 'p2', place({ stand: 2 }));
    expect(placed.missionData['token-gift']!.beside).toEqual([
      { seat: 'p2', stand: 2, value: 7, kind: 'received' },
    ]);
  });

  it('gives a yellow token to a uncut yellow wire, and beside the stand when yellow is all cut', () => {
    // 4 yellow: 2 cut now, 2 uncut with p2 (p2 holds yellow 6.1 and 8.1).
    const state = prepared('m22', {
      p1: [['3', '2.1', '4.1']],
      p2: [['3', '6.1', '8.1', '12']],
    });
    const cutYellow = play(state, 'p1', cut('p2:1:2', 'yellow', 'p1:1:2'));
    const given = play(cutYellow, 'p1', give('yellow'));
    expect(legalMoves(given, 'p2')).toEqual([place({ wire: 'p2:1:3' })]);
    const placed = play(given, 'p2', place({ wire: 'p2:1:3' }));
    expect(info(placed, 'p2', 3)).toBe('yellow');
  });

  it('never gives a second token to a wire: a matching wire with a token takes none (Q86 d)', () => {
    const marked = started();
    marked.stands.p2![0]![0]!.info = 3;
    const given = play(marked, 'p1', give(3));
    // The only 3 of p2 has a token already: it goes beside the stand.
    expect(why(given, 'p2', place({ wire: 'p2:1:1' }))).toBe('has-info');
    expect(why(given, 'p2', place({ stand: 1 }))).toBe('ok');
    expect(legalMoves(given, 'p2')).toEqual([place({ stand: 1 })]);
    // With a second 3 without a token the wire is the only choice (and `stand` is refused).
    const two = started({
      p1: [['3', '5', '2.1', '4.1', '9']],
      p2: [['3', '3', '2.1', '4.1', '12']],
    });
    two.stands.p2![0]![0]!.info = 3;
    const next = play(two, 'p1', give(3));
    expect(legalMoves(next, 'p2')).toEqual([place({ wire: 'p2:1:2' })]);
    expect(why(next, 'p2', place({ stand: 1 }))).toBe('must-use-wire');
  });

  it('lets the receiver choose among several wires of the value', () => {
    const state = started({
      p1: [['3', '5', '2.1', '4.1', '9']],
      p2: [['3', '3', '2.1', '4.1', '12']],
    });
    const given = play(state, 'p1', give(3));
    expect(legalMoves(given, 'p2')).toEqual([place({ wire: 'p2:1:1' }), place({ wire: 'p2:1:2' })]);
    const placed = play(given, 'p2', place({ wire: 'p2:1:2' }));
    expect(info(placed, 'p2', 1)).toBeNull();
    expect(info(placed, 'p2', 2)).toBe(3);
  });

  it('goes clockwise from the Captain, each expert giving to the one on their left, with 3 players', () => {
    const state = prepared(
      'm22',
      {
        p1: [['3', '2.1', '5']],
        p2: [['3', '4.1', '5']],
        p3: [['3', '6.1', '8.1', '5']],
      },
      { captain: 'p2', turn: 'p2' },
    );
    // p2 cuts p1's yellow with its own yellow wire.
    let game = play(state, 'p2', cut('p1:1:2', 'yellow', 'p2:1:2'));
    expect(game.missionData['token-gift']!.choosing).toEqual(['p2', 'p3', 'p1']);
    const order: [SeatId, SeatId][] = [];
    while (bombBusters.actors(game)[0]?.kind === 'prompt') {
      const actor = actorOf(game);
      const move = legalMoves(game, actor.seat)[0]!;
      game = play(game, actor.seat, move);
      if (move.type === 'give-token' && game.lastAction?.type === 'give-token')
        order.push([game.lastAction.seat, game.lastAction.to]);
    }
    expect(order).toEqual([
      ['p2', 'p3'],
      ['p3', 'p1'],
      ['p1', 'p2'],
    ]);
    // Then the turn passes to the next player after the cutter.
    expect(game.turn).toBe('p3');
  });

  it('makes an expert with no wire left take part: their token goes beside a stand', () => {
    const state = prepared('m22', {
      p1: [['3', '2.1', '4.1', '5']],
      p2: [['3x', '2.1', '4.1']],
      p3: [['5x', '6x']],
    });
    const cutDone = play(state, 'p1', cut('p2:1:2', 'yellow', 'p1:1:2'));
    expect(cutDone.missionData['token-gift']!.choosing).toEqual(['p1', 'p2', 'p3']);
    let game = play(cutDone, 'p1', give(5));
    game = play(game, 'p2', place({ stand: 1 }));
    expect(game.missionData['token-gift']!.beside).toHaveLength(1);
    // p2 gives p3, who has no wire: the token goes beside p3's stand.
    game = play(game, 'p2', give(7));
    expect(game.missionData['token-gift']!.placing).toMatchObject({ seat: 'p3', value: 7 });
    game = play(game, 'p3', place({ stand: 1 }));
    expect(game.missionData['token-gift']!.beside).toContainEqual({
      seat: 'p3',
      stand: 1,
      value: 7,
      kind: 'received',
    });
    // And p3 (no wire) still gives one: the exchange goes on to p1.
    expect(game.missionData['token-gift']!.choosing).toEqual(['p3']);
    game = play(game, 'p3', give(1));
    expect(game.missionData['token-gift']!.placing).toMatchObject({ seat: 'p1', value: 1 });
  });

  it('starts after a Solo Cut of the 2 yellow wires', () => {
    const state = prepared('m22', {
      p1: [['3', '2.1', '4.1']],
      p2: [['3', '6']],
    });
    expect(why(state, 'p1', solo('yellow'))).toBe('ok');
    const cutDone = play(state, 'p1', solo('yellow'));
    expect(cutDone.missionData['token-gift']).toMatchObject({
      started: true,
      choosing: ['p1', 'p2'],
    });
    expect(cutDone.turn).toBe('p1');
  });

  it('starts after a detector cut when the teammate answers `choose-cut`', () => {
    const state = prepared('m22', {
      p1: [['3', '2.1', '5']],
      p2: [['3', '4.1', '6.1', '9']],
    });
    const asked = play(
      state,
      'p1',
      cut('p2:1:2', 'yellow', 'p1:1:2', { detector: 'double', second: 'p2:1:3' }),
    );
    expect(asked.pending).toMatchObject({ prompt: 'choose-cut' });
    // The detector's answer is not an exchange: that starts with the cut.
    expect(asked.missionData['token-gift']).toMatchObject({ started: false });
    const done = play(asked, 'p2', { type: 'choose-cut', wire: 'p2:1:2' });
    // Only 1 yellow wire cut on each side: 2 cut wires of yellow (p1's and p2's own).
    expect(done.missionData['token-gift']).toMatchObject({ started: true, choosing: ['p1', 'p2'] });
    expect(done.turn).toBe('p1');
  });

  it('resolves False Bottom first: its cards are on the board when the exchange begins', () => {
    const state = prepared(
      'm22',
      { p1: [['3', '2.1', '4.1', '5']], p2: [['3', '6.1', '8.1', '9']] },
      {
        equipment: [
          { ...card('rewinder'), unlocked: false },
          { ...card('false-bottom' as never), unlocked: false },
        ],
        equipmentDeck: ['post-it', 'stabilizer'],
      },
    );
    state.equipment[1] = { id: 'false-bottom', unlocked: false, used: false, usedBy: null };
    const after = play(state, 'p1', cut('p2:1:2', 'yellow', 'p1:1:2'));
    expect(after.equipment.map((c) => c.id).sort()).toEqual(
      ['false-bottom', 'post-it', 'rewinder', 'stabilizer'].sort(),
    );
    expect(after.equipment.find((c) => c.id === 'false-bottom')!.used).toBe(true);
    expect(after.equipmentLog.at(-1)).toMatchObject({
      card: 'false-bottom',
      added: ['post-it', 'stabilizer'],
    });
    expect(after.missionData['token-gift']!.started).toBe(true);
    expect(bombBusters.actors(after)).toEqual([
      { seat: 'p1', kind: 'prompt', prompt: 'give-token' },
    ]);
  });

  it('does not begin when that cut took the last wires of the mission', () => {
    const state = prepared('m22', {
      p1: [['2.1', '4.1x']],
      p2: [['3x', '2.1']],
    });
    const done = play(state, 'p1', cut('p2:1:2', 'yellow', 'p1:1:1'));
    expect(done.phase).toBe('over');
    expect(done.ended).toEqual({ won: true, reason: 'defused' });
    expect(done.missionData['token-gift']).toMatchObject({ started: false });
  });

  it('happens once: later yellow cuts start nothing', () => {
    // 4 yellow wires: p1 cuts 2, the exchange runs, then p1 cuts the other 2.
    let game = prepared('m22', {
      p1: [['3', '2.1', '4.1', '5', '6.1']],
      p2: [['3', '2.1', '6.1', '9', '8.1']],
    });
    game = play(game, 'p1', cut('p2:1:2', 'yellow', 'p1:1:2'));
    for (let i = 0; i < 2; i++) {
      game = play(game, actorOf(game).seat, legalMoves(game, actorOf(game).seat)[0]!);
      game = play(game, actorOf(game).seat, legalMoves(game, actorOf(game).seat)[0]!);
    }
    expect(game.missionData['token-gift']!.choosing).toEqual([]);
    expect(game.turn).toBe('p2');
    game = play(game, 'p2', cut('p1:1:4', 'yellow', 'p2:1:3'));
    expect(game.missionData['token-gift']).toMatchObject({
      started: true,
      choosing: [],
      placing: null,
    });
    expect(game.turn).toBe('p1');
    expect(bombBusters.actors(game)).toEqual([{ seat: 'p1', kind: 'turn' }]);
  });

  it('keeps the negative tokens as they were after a Walkie-Talkies swap (Q91)', () => {
    const state = prepared(
      'm22',
      { p1: [['3', '5', '9']], p2: [['3', '6', '12']] },
      { equipment: [card('walkie-talkies')] },
    );
    state.missionData['negative-tokens']!.tokens = [
      { seat: 'p1', stand: 1, value: 11, kind: 'missing' },
      { seat: 'p2', stand: 1, value: 1, kind: 'missing' },
    ];
    // The swap gives p1 the 6 and p2 the 9: the "missing" tokens are not corrected.
    const asked = play(state, 'p1', use('walkie-talkies', { give: 'p1:1:3', with: 'p2' }));
    const done = play(asked, 'p2', { type: 'choose-swap', wire: 'p2:1:2' });
    expect(done.stands.p1![0]!.map((slot) => slot.face)).toEqual(['3', '5', '6']);
    expect(done.missionData['negative-tokens']!.tokens).toEqual(
      state.missionData['negative-tokens']!.tokens,
    );
  });

  it('shows the exchange to every seat: the token, who gives, who places, where', () => {
    let game = started();
    game = play(game, 'p1', give(3));
    expect(gameViewFor(game, 'p1').missionData['token-gift']).toMatchObject({
      started: true,
      placing: { seat: 'p2', by: 'p1', value: 3 },
    });
    // The awaited seat's checks work on its own view as on the state.
    expect(checkMove(gameViewFor(game, 'p2'), 'p2', place({ wire: 'p2:1:1' }))).toEqual({
      ok: true,
    });
    expect(checkMove(gameViewFor(game, 'p2'), 'p2', place({ stand: 1 }))).toMatchObject({
      reason: 'must-use-wire',
    });
  });
});

describe('mission 27: no Double Detector, the token line (Q86)', () => {
  const hands = {
    p1: [['3', '5', '2.1', '4.1', '9']],
    p2: [['3', '6', '2.1', '4.1', '12']],
  };
  const started = (h: Parameters<typeof prepared>[1] = hands, patch: Partial<GameState> = {}) =>
    play(prepared('m27', h, patch), 'p1', cut('p2:1:3', 'yellow', 'p1:1:3'));

  describe('the character cards', () => {
    it('turns every card over: no seat has a Double Detector', () => {
      const state = prepared('m27', { ...hands, p3: [['3']] });
      for (const seat of state.seats) expect(state.characters[seat]!.equipment).toBe('none');
      expect(gameViewFor(state, 'p2').characters.p1!.equipment).toBe('none');
    });

    it('refuses the Double Detector with `no-detector` and never lists it', () => {
      const state = prepared('m27', hands);
      expect(
        why(state, 'p1', cut('p2:1:1', 3, 'p1:1:1', { detector: 'double', second: 'p2:1:2' })),
      ).toBe('no-detector');
      const moves = legalMoves(state, 'p1');
      expect(moves.some((m) => m.type === 'dual-cut' && m.detector === 'double')).toBe(false);
      // A plain Dual Cut works.
      expect(why(state, 'p1', cut('p2:1:1', 3, 'p1:1:1'))).toBe('ok');
    });

    it('does not give a Double Detector to the X or Y Ray`s sample either, and Batteries cannot name a card', () => {
      const state = prepared('m27', hands, {
        equipment: [card('x-or-y-ray'), card('emergency-batteries')],
      });
      expect(
        why(
          state,
          'p1',
          cut('p2:1:1', 3, 'p1:1:1', {
            detector: 'double',
            second: 'p2:1:2',
            ray: { value: 5, own: 'p1:1:2' },
          }),
        ),
      ).toBe('no-detector');
      state.characters.p1!.used = true;
      expect(why(state, 'p1', use('emergency-batteries', { characters: ['p1'] }))).toBe(
        'no-detector',
      );
      for (const move of legalMoves(state, 'p1')) {
        if (move.type === 'dual-cut') expect(move.detector).not.toBe('double');
      }
    });

    it('keeps the Triple and Super Detectors (Equipment cards) as in any mission', () => {
      const state = prepared('m27', hands, { equipment: [card('triple-detector')] });
      expect(
        why(
          state,
          'p1',
          cut('p2:1:1', 3, 'p1:1:1', { detector: 'triple', second: 'p2:1:2', third: 'p2:1:5' }),
        ),
      ).toBe('ok');
    });
  });

  describe('the line after the second yellow cut', () => {
    it('lays as many tokens as experts, drawn from the 26 (two of each value and two yellow), public', () => {
      for (const players of [2, 3, 4, 5] as const) {
        const seats = ['p1', 'p2', 'p3', 'p4', 'p5'].slice(0, players);
        const handsN = Object.fromEntries(
          seats.map((seat, i) => [seat, i === 0 ? [['3', '2.1', '4.1', '9']] : [['3', '6', '12']]]),
        );
        handsN.p2 = [['3', '2.1', '4.1', '12']];
        const state = play(prepared('m27', handsN), 'p1', cut('p2:1:2', 'yellow', 'p1:1:2'));
        const data = state.missionData['token-line']!;
        expect(data.line).toHaveLength(players);
        expect(data.started).toBe(true);
        const counts = new Map<string, number>();
        for (const token of data.line)
          counts.set(String(token), (counts.get(String(token)) ?? 0) + 1);
        for (const [, count] of counts) expect(count).toBeLessThanOrEqual(2);
        for (const token of data.line) expect(INFO_TOKEN_SET).toContain(token);
        // The token line is public.
        expect(gameViewFor(state, 'p2').missionData['token-line']!.line).toEqual(data.line);
      }
    });

    it('draws with the seed: the same position gives the same line, others differ', () => {
      const lines = new Set<string>();
      for (let rng = 1; rng <= 25; rng++) {
        const state = prepared('m27', hands, { rngState: rng });
        const done = play(state, 'p1', cut('p2:1:3', 'yellow', 'p1:1:3'));
        lines.add(done.missionData['token-line']!.line.join());
        const again = play(
          prepared('m27', hands, { rngState: rng }),
          'p1',
          cut('p2:1:3', 'yellow', 'p1:1:3'),
        );
        expect(again.missionData['token-line']!.line).toEqual(done.missionData['token-line']!.line);
      }
      expect(lines.size).toBeGreaterThan(5);
    });

    it('can draw a value already on the table, the same value twice, and yellow (Q86 a)', () => {
      const seen = new Set<string>();
      let twice = false;
      for (let rng = 1; rng <= 300; rng++) {
        const done = play(
          prepared(
            'm27',
            { p1: hands.p1, p2: hands.p2, p3: [['3', '8']], p4: [['3', '8']], p5: [['3']] },
            { rngState: rng },
          ),
          'p1',
          cut('p2:1:3', 'yellow', 'p1:1:3'),
        );
        const line = done.missionData['token-line']!.line;
        for (const token of line) seen.add(String(token));
        if (new Set(line).size < line.length) twice = true;
      }
      expect(seen.has('yellow')).toBe(true);
      expect(twice).toBe(true);
      expect(seen.size).toBeGreaterThan(8);
    });

    it('waits for the Captain to take a token: `take-token`, everything else refused', () => {
      const state = started(hands, { equipment: [card('rewinder')] });
      expect(bombBusters.actors(state)).toEqual([
        { seat: 'p1', kind: 'prompt', prompt: 'take-token' },
      ]);
      const line = state.missionData['token-line']!.line;
      expect(why(state, 'p2', take(line[0] as number))).toBe('answer-first');
      expect(why(state, 'p1', give(3))).toBe('answer-first');
      expect(why(state, 'p1', use('rewinder'))).toBe('answer-first');
      expect(why(state, 'p1', cut('p2:1:1', 3, 'p1:1:1'))).toBe('answer-first');
      expect(why(state, 'p1', take(line[0] as number))).toBe('ok');
      // A token not in the line.
      const absent = ([...INFO_TOKEN_SET] as (number | 'yellow')[]).find((t) => !line.includes(t))!;
      expect(why(state, 'p1', take(absent))).toBe('not-in-line');
      expect(legalMoves(state, 'p2')).toEqual([]);
      expect(new Set(legalMoves(state, 'p1').map((m) => (m as { value: unknown }).value))).toEqual(
        new Set(line),
      );
    });

    it('lets an expert take a token they cannot place even when another would fit (Q86 c)', () => {
      const state = started(hands);
      state.missionData['token-line']!.line = [3, 11];
      // p1 holds a 3 but takes the 11, which fits no wire of theirs.
      expect(why(state, 'p1', take(11))).toBe('ok');
      const taken = play(state, 'p1', take(11));
      expect(taken.missionData['token-line']!.line).toEqual([3]);
      expect(taken.missionData['token-line']!.placing).toMatchObject({
        seat: 'p1',
        by: 'p1',
        value: 11,
      });
      expect(taken.lastAction).toEqual({ type: 'take-token', seat: 'p1', value: 11 });
      // It must go beside a stand, since no wire fits; the same expert places it.
      expect(legalMoves(taken, 'p1')).toEqual([place({ stand: 1 })]);
      expect(why(taken, 'p2', place({ stand: 1 }))).toBe('answer-first');
      const placed = play(taken, 'p1', place({ stand: 1 }));
      expect(placed.missionData['token-line']!.beside).toEqual([
        { seat: 'p1', stand: 1, value: 11, kind: 'received' },
      ]);
    });

    it('places a token taken in front of a wire of its value (the expert`s choice), not beside the stand', () => {
      const state = started({
        p1: [['3', '3', '2.1', '4.1', '9']],
        p2: [['3', '6', '2.1', '4.1', '12']],
      });
      state.missionData['token-line']!.line = [3, 9];
      const taken = play(state, 'p1', take(3));
      expect(legalMoves(taken, 'p1')).toEqual([
        place({ wire: 'p1:1:1' }),
        place({ wire: 'p1:1:2' }),
      ]);
      expect(why(taken, 'p1', place({ stand: 1 }))).toBe('must-use-wire');
      const placed = play(taken, 'p1', place({ wire: 'p1:1:2' }));
      expect(info(placed, 'p1', 2)).toBe(3);
    });

    it('goes clockwise from the Captain through every expert, then passes the turn, once', () => {
      let game = started();
      const takers: SeatId[] = [];
      while (bombBusters.actors(game)[0]?.kind === 'prompt') {
        const actor = actorOf(game);
        if (actor.prompt === 'take-token') takers.push(actor.seat);
        const move = legalMoves(game, actor.seat)[0]!;
        game = play(game, actor.seat, move);
      }
      expect(takers).toEqual(['p1', 'p2']);
      expect(game.turn).toBe('p2');
      expect(game.missionData['token-line']!.line).toHaveLength(0);
      expect(game.missionData['token-line']!.started).toBe(true);
    });

    it('never gives a second token to a wire (Q86 d), the token going beside the stand', () => {
      const state = started();
      state.stands.p1![0]![0]!.info = 3;
      state.missionData['token-line']!.line = [3, 3];
      const taken = play(state, 'p1', take(3));
      expect(why(taken, 'p1', place({ wire: 'p1:1:1' }))).toBe('has-info');
      expect(legalMoves(taken, 'p1')).toEqual([place({ stand: 1 })]);
    });

    it('makes an expert with no wires left take part (their token goes beside a stand)', () => {
      const state = prepared('m27', {
        p1: [['3', '2.1', '4.1', '5']],
        p2: [['3x', '2.1', '4.1']],
        p3: [['5x', '6x']],
      });
      let game = play(state, 'p1', cut('p2:1:2', 'yellow', 'p1:1:2'));
      expect(game.missionData['token-line']!.choosing).toEqual(['p1', 'p2', 'p3']);
      game.missionData['token-line']!.line = [5, 7, 9];
      game = play(game, 'p1', take(5));
      game = play(game, 'p1', place({ wire: 'p1:1:4' }));
      game = play(game, 'p2', take(7));
      game = play(game, 'p2', place({ stand: 1 }));
      game = play(game, 'p3', take(9));
      expect(legalMoves(game, 'p3')).toEqual([place({ stand: 1 })]);
      game = play(game, 'p3', place({ stand: 1 }));
      expect(game.turn).toBe('p2');
      expect(game.missionData['token-line']!.beside.map((b) => b.seat)).toEqual(['p2', 'p3']);
    });

    it('does not begin when that cut took the last wires of the mission', () => {
      const state = prepared('m27', {
        p1: [['2.1', '4.1x']],
        p2: [['3x', '2.1']],
      });
      const done = play(state, 'p1', cut('p2:1:2', 'yellow', 'p1:1:1'));
      expect(done.ended).toEqual({ won: true, reason: 'defused' });
      expect(done.missionData['token-line']).toMatchObject({ started: false, line: [] });
    });
  });
});

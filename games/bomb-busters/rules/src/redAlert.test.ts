// Mission 13, "Red Alert!" (Bomb Busters 07; Q44-Q46, Q63, Q64): 3 red wires dealt one per expert
// (an expert with two stands and one red wire chooses its stand, unseen), a drawn setup token, and
// the special action "cut the 3 red wires".
import { describe, expect, it } from 'vitest';
import type { BoardEquipment } from './equipment';
import { legalMoves } from './legal';
import { bombBusters, bombBustersMoveSchema } from './definition';
import type { BombBustersMove } from './moves';
import { createGame, dealWires } from './setup';
import { built, deal, play, seatsFor, settle, why } from './test-utils';
import type { Hands } from './test-utils';
import { SEATS, clockwiseFrom, type GameState, type SeatId } from './types';
import { gameViewFor } from './views';
import { tileOf } from './wires';

const reds = (state: GameState, seat: SeatId) =>
  state.stands[seat]!.map(
    (stand) => stand.filter((slot) => tileOf(slot.face).color === 'red').length,
  );
const redWires = (state: GameState, seat: SeatId) =>
  state.stands[seat]!.flat().filter((slot) => tileOf(slot.face).color === 'red').length;
const cutReds = (...wires: string[]): BombBustersMove => ({ type: 'cut-reds', wires }) as never;
const facesOn = (state: GameState) =>
  state.seats.flatMap((seat) => state.stands[seat]!.flat().map((slot) => slot.face));

describe('mission 13 setup: the 3 red wires', () => {
  it('deals one red wire to each of the first 3 experts from the Captain, 3 to 5 players', () => {
    for (const players of [3, 4, 5]) {
      for (let seed = 1; seed <= 20; seed++) {
        const game = deal('m13', players, seed);
        const order = clockwiseFrom(game.seats, game.captain);
        expect(order.map((seat) => redWires(game, seat))).toEqual(
          order.map((_, i) => (i < 3 ? 1 : 0)),
        );
        expect(game.inPlay).toMatchObject({ red: 3, yellow: 0 });
        expect(game.setAside).toEqual([]);
      }
    }
  });

  it('gives the Captain 2 red wires, one on each stand, and the other player 1, with 2 players', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const game = deal('m13', 2, seed);
      const other = game.seats.find((seat) => seat !== game.captain)!;
      expect(reds(game, game.captain)).toEqual([1, 1]);
      expect(redWires(game, other)).toBe(1);
    }
  });

  it('sorts each stand, the red wires among the others by their decimal value', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const game = deal('m13', 4, seed);
      for (const seat of game.seats) {
        for (const stand of game.stands[seat]!) {
          const keys = stand.map((slot) => tileOf(slot.face).sortKey);
          expect(keys).toEqual([...keys].sort((a, b) => a - b));
        }
      }
    }
  });
});

describe('mission 13 setup: the stand of a single red wire (Q63)', () => {
  /** Mission 13 as `createGame` leaves it: before the choice when there is one. */
  const fresh = (players: number, seed: number) =>
    createGame({ seats: seatsFor(players), mission: 'm13', seed });
  const choose = (stand: number): BombBustersMove => ({ type: 'choose-red-stand', stand });
  const sizes = (state: GameState) =>
    Object.fromEntries(state.seats.map((seat) => [seat, state.stands[seat]!.map((s) => s.length)]));

  it('asks the 3-player Captain, and only them, before the blue wires are dealt', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const game = fresh(3, seed);
      expect(game.phase).toBe('info');
      expect(game.turn).toBeNull();
      expect(game.missionData['red-alert']).toEqual({ tokens: {}, choosing: [game.captain] });
      // No blue wire yet: the others hold their red wire, the Captain nothing.
      expect(facesOn(game)).toHaveLength(2);
      expect(redWires(game, game.captain)).toBe(0);
      expect(game.stands[game.captain]).toEqual([[], []]);
      // Only the Captain may act, with one move per stand; the engine lists them as the actor.
      expect(bombBusters.actors(game)).toEqual([{ seat: game.captain, kind: 'turn' }]);
      expect(legalMoves(gameViewFor(game, game.captain), game.captain)).toEqual([
        choose(1),
        choose(2),
      ]);
      for (const seat of game.seats.filter((other) => other !== game.captain)) {
        expect(legalMoves(gameViewFor(game, seat), seat)).toEqual([]);
        expect(why(game, seat, choose(1))).toBe('no-red-stand-choice');
        expect(why(game, seat, { type: 'place-info', wire: `${seat}:1:1` })).toBe('not-your-turn');
      }
      expect(why(game, game.captain, choose(3))).toBe('no-such-stand');
    }
  });

  it('asks the 2-player expert who is not the Captain; the Captain`s two reds stay one per stand', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const game = fresh(2, seed);
      const other = game.seats.find((seat) => seat !== game.captain)!;
      expect(game.missionData['red-alert']!.choosing).toEqual([other]);
      expect(reds(game, game.captain)).toEqual([1, 1]);
      expect(why(game, game.captain, choose(1))).toBe('no-red-stand-choice');
      expect(bombBusters.actors(game)).toEqual([{ seat: other, kind: 'turn' }]);
    }
  });

  it('never asks with 4 or 5 players (one stand each)', () => {
    for (const players of [4, 5]) {
      for (let seed = 1; seed <= 10; seed++) {
        const game = fresh(players, seed);
        expect(game.missionData['red-alert']!.choosing).toEqual([]);
        expect(game.missionSecret['red-alert']).toBeUndefined();
        expect(game.turn).not.toBeNull();
      }
    }
  });

  it('puts the red wire on the stand chosen, then deals the blue wires and draws the tokens', () => {
    for (const players of [2, 3]) {
      for (let seed = 1; seed <= 15; seed++) {
        const game = fresh(players, seed);
        const seat = game.missionData['red-alert']!.choosing![0]!;
        const results = [1, 2].map((stand) => play(game, seat, choose(stand)));
        results.forEach((state, i) => {
          expect(reds(state, seat)).toEqual(i === 0 ? [1, 0] : [0, 1]);
          expect(facesOn(state).filter((f) => tileOf(f).color === 'blue')).toHaveLength(48);
          expect(state.missionSecret['red-alert']).toBeUndefined();
          expect(state.missionData['red-alert']!.choosing).toEqual([]);
          expect(Object.keys(state.missionData['red-alert']!.tokens).length).toBe(
            players === 2 ? 1 : 3,
          );
          // The choice is never shown.
          expect(state.lastAction).toBeNull();
          // The setup tokens go on, and play begins after them.
          expect(settle(state).phase).toBe('playing');
        });
        // A stand's length never tells where the red wire went.
        expect(sizes(results[0]!)).toEqual(sizes(results[1]!));
        // The same drawn tokens whatever the choice (the red wire matches no token).
        expect(results[0]!.missionData['red-alert']!.tokens).toEqual(
          results[1]!.missionData['red-alert']!.tokens,
        );
      }
    }
  });

  it('shows no other seat the choice, the red wire or the deal, before or after it', () => {
    for (const players of [2, 3]) {
      for (let seed = 1; seed <= 10; seed++) {
        const game = fresh(players, seed);
        const seat = game.missionData['red-alert']!.choosing![0]!;
        const red = Object.values(game.missionSecret['red-alert']!.reds)[0]!;
        const before = SEATS.slice(0, players).map((viewer) => gameViewFor(game, viewer));
        for (const view of before) {
          // The red values are public (the markers), the wire's place is not: no stand holds it.
          expect(JSON.stringify(view)).not.toContain('missionSecret');
          expect(JSON.stringify(view.stands)).not.toContain(`"${red}"`);
          expect(view.stands[seat]!.flat()).toEqual([]);
        }
        const [one, two] = [1, 2].map((stand) => play(game, seat, choose(stand)));
        for (const viewer of game.seats.filter((other) => other !== seat)) {
          const a = gameViewFor(one!, viewer);
          const b = gameViewFor(two!, viewer);
          // The viewer's own wires differ by deal, so compare what they see of the chooser.
          expect(a.stands[seat]).toEqual(b.stands[seat]);
          expect(a.lastAction).toEqual(b.lastAction);
          expect(a.missionData['red-alert']!.choosing).toEqual([]);
        }
      }
    }
  });

  it('is in the move schema with a stand 1 or 2', () => {
    const ok = (stand: unknown) =>
      bombBustersMoveSchema.safeParse({ type: 'choose-red-stand', stand }).success;
    expect(ok(1)).toBe(true);
    expect(ok(2)).toBe(true);
    expect(ok(0)).toBe(false);
    expect(ok(3)).toBe(false);
    expect(ok('1')).toBe(false);
  });

  it('keeps the plain deal when nothing is predealt, and counts predealt wires as dealt', () => {
    const deck = Array.from({ length: 10 }, (_, i) => String(i + 1));
    expect(dealWires(4, [], deck)).toEqual([
      ['1', '5', '9'],
      ['2', '6', '10'],
      ['3', '7'],
      ['4', '8'],
    ]);
    // 13 tiles: stands of 4, 3, 3, 3 whatever the predealt wires.
    expect(dealWires(4, [[], ['r'], [], []], [...deck, '11', '12']).map((s) => s.length)).toEqual([
      4, 3, 3, 3,
    ]);
    expect(dealWires(4, [['r'], [], [], []], [...deck, '11', '12']).map((s) => s.length)).toEqual([
      4, 3, 3, 3,
    ]);
  });
});

describe('mission 13 setup: the drawn tokens (Q46)', () => {
  it('draws a token 1-12 per expert, none for the 2-player Captain', () => {
    for (const players of [2, 3, 4, 5]) {
      for (let seed = 1; seed <= 20; seed++) {
        const game = deal('m13', players, seed);
        const tokens = game.missionData['red-alert']!.tokens;
        const expected = players === 2 ? game.seats.filter((s) => s !== game.captain) : game.seats;
        expect(Object.keys(tokens).sort()).toEqual([...expected].sort());
        for (const token of Object.values(tokens)) {
          expect(Number.isInteger(token.value) && token.value >= 1 && token.value <= 12).toBe(true);
        }
      }
    }
  });

  it('sets aside a token with no matching wire, and asks no move for it', () => {
    let asides = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const game = deal('m13', 5, seed);
      const tokens = game.missionData['red-alert']!.tokens;
      for (const seat of game.seats) {
        const has = game.stands[seat]!.flat().some(
          (slot) => slot.face === String(tokens[seat]!.value),
        );
        expect(tokens[seat]!.setAside, `seed ${seed} ${seat}`).toBe(!has);
        asides += tokens[seat]!.setAside ? 1 : 0;
      }
      // Whoever places a token: only seats whose token matches one of their wires.
      const placing = [];
      let state = game;
      while (state.phase === 'info') {
        placing.push(state.turn);
        state = play(
          state,
          state.turn!,
          legalMoves(gameViewFor(state, state.turn!), state.turn!)[0]!,
        );
      }
      const expected = game.seats.filter((seat) => !tokens[seat]!.setAside);
      expect(placing.sort()).toEqual(expected.sort());
    }
    expect(asides).toBeGreaterThan(0);
  });

  it('lets the expert choose which matching wire, and refuses any other (`wrong-info-value`)', () => {
    let checked = 0;
    for (let seed = 1; seed <= 40 && checked < 5; seed++) {
      const game = deal('m13', 4, seed);
      if (game.phase !== 'info') continue;
      const seat = game.turn!;
      const token = game.missionData['red-alert']!.tokens[seat]!;
      const wires = game.stands[seat]!.flatMap((stand, s) =>
        stand.map((slot, p) => ({ id: `${seat}:${s + 1}:${p + 1}` as never, face: slot.face })),
      );
      const matching = wires.filter((w) => w.face === String(token.value));
      const other = wires.find((w) => w.face !== String(token.value) && !w.face.includes('.'));
      expect(matching.length).toBeGreaterThan(0);
      expect(why(game, seat, { type: 'place-info', wire: other!.id })).toBe('wrong-info-value');
      for (const wire of matching) {
        expect(why(game, seat, { type: 'place-info', wire: wire.id })).toBe('ok');
      }
      const placed = play(game, seat, { type: 'place-info', wire: matching.at(-1)!.id });
      expect(placed.lastAction).toMatchObject({ type: 'place-info', seat, value: token.value });
      checked += 1;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('the token and the set-aside tokens are public: the same in every seat`s view', () => {
    const game = deal('m13', 4, 5);
    const views = game.seats.map((seat) => gameViewFor(game, seat).missionData['red-alert']);
    for (const view of views) expect(view).toEqual(game.missionData['red-alert']);
  });

  it('starts play with the Captain once every token is placed or set aside', () => {
    for (let seed = 1; seed <= 20; seed++) {
      for (const players of [2, 3, 4, 5]) {
        const state = settle(deal('m13', players, seed));
        expect(state.phase).toBe('playing');
        expect(seatsFor(players)).toContain(state.turn);
      }
    }
  });
});

describe('mission 13: "Cut the 3 red wires"', () => {
  // p1 holds a red, p2 a red, p3 a red; p4 none.
  const hands: Hands = {
    p1: [['1', '3.5', '2']],
    p2: [['1', '5.5', '2']],
    p3: [['1', '7.5', '2']],
    p4: [['1', '2']],
  };
  const alert = (patch: Partial<GameState> = {}) =>
    built('m13', hands, { missionData: { 'red-alert': { tokens: {} } }, ...patch });

  it('cuts the 3 red wires, any stands and the actor`s own included, with no dial move', () => {
    const state = play(alert(), 'p1', cutReds('p1:1:2', 'p2:1:2', 'p3:1:2'));
    for (const id of ['p1:1:2', 'p2:1:2', 'p3:1:2']) {
      const [seat] = id.split(':') as [SeatId];
      expect(state.stands[seat]![0]![1]!.status).toBe('cut');
    }
    expect(state.dial).toBe(alert().dial);
    expect(state.phase).toBe('playing');
    expect(state.lastAction).toMatchObject({
      type: 'cut-reds',
      seat: 'p1',
      result: 'cut',
      wires: ['p1:1:2', 'p2:1:2', 'p3:1:2'],
    });
    // The turn ends: it passes to the next seat.
    expect(state.turn).toBe('p2');
  });

  it('is open to an expert holding no red wire (4-5 experts)', () => {
    const state = play(alert({ turn: 'p4' }), 'p4', cutReds('p1:1:2', 'p2:1:2', 'p3:1:2'));
    expect(state.stands.p1![0]![1]!.status).toBe('cut');
    expect(state.turn).toBe('p1');
  });

  it('explodes the bomb when any of the 3 is not red, nothing cut, nothing said of which', () => {
    for (const wires of [
      ['p1:1:1', 'p2:1:2', 'p3:1:2'],
      ['p1:1:2', 'p2:1:2', 'p4:1:1'],
      ['p1:1:1', 'p2:1:1', 'p3:1:1'],
    ]) {
      const state = play(alert(), 'p1', cutReds(...wires));
      expect(state.ended).toEqual({ won: false, reason: 'red-wire' });
      expect(state.lastAction).toMatchObject({ type: 'cut-reds', result: 'red-wire' });
      expect(state.stands.p1!.flat().every((slot) => slot.status === 'uncut')).toBe(true);
      expect(state.stands.p2!.flat().every((slot) => slot.status === 'uncut')).toBe(true);
    }
  });

  it('the Stabilizer does not protect it (Q64)', () => {
    const armed = play(
      alert({
        equipment: [
          { id: 'stabilizer', unlocked: true, used: false, usedBy: null } as BoardEquipment,
        ],
      }),
      'p1',
      { type: 'use-equipment', card: 'stabilizer', params: {} },
    );
    expect(armed.stabilized).toBe(true);
    const state = play(armed, 'p1', cutReds('p1:1:1', 'p2:1:2', 'p3:1:2'));
    expect(state.ended).toEqual({ won: false, reason: 'red-wire' });
  });

  it('refuses Reveal Your Red Wires in this mission, even for a player holding only red wires', () => {
    const onlyRed: Hands = { p1: [['3.5', '5.5']], p2: [['1', '2', '7.5']] };
    const state = built('m13', onlyRed, { missionData: { 'red-alert': { tokens: {} } } });
    expect(why(state, 'p1', { type: 'reveal-red' })).toBe('reveal-red-off');
    // He must make the special action instead, and it is legal.
    const moves = legalMoves(state, 'p1');
    expect(moves.some((m) => m.type === 'cut-reds')).toBe(true);
    expect(moves.some((m) => m.type === 'reveal-red')).toBe(false);
  });

  it('refuses a wrong number of wires, a repeated or missing wire, a cut wire', () => {
    const state = alert();
    expect(why(state, 'p1', cutReds('p1:1:2', 'p2:1:2'))).toBe('three-wires');
    expect(why(state, 'p1', cutReds('p1:1:2', 'p2:1:2', 'p3:1:2', 'p4:1:1'))).toBe('three-wires');
    expect(why(state, 'p1', cutReds('p1:1:2', 'p1:1:2', 'p3:1:2'))).toBe('same-wire');
    expect(why(state, 'p1', cutReds('p1:1:2', 'p2:1:2', 'p9:1:2'))).toBe('no-such-wire');
    expect(why(state, 'p1', cutReds('p1:1:2', 'p2:1:2', 'p3:1:9'))).toBe('no-such-wire');
    const cutSome = built(
      'm13',
      { p1: [['1', '3.5x']], p2: [['5.5', '7.5']], p3: [['9.5', '2']] },
      {
        missionData: { 'red-alert': { tokens: {} } },
      },
    );
    expect(why(cutSome, 'p1', cutReds('p1:1:2', 'p2:1:1', 'p2:1:2'))).toBe('already-cut');
  });

  it('is for the turn`s seat only', () => {
    const state = alert();
    expect(why(state, 'p2', cutReds('p1:1:2', 'p2:1:2', 'p3:1:2'))).toBe('not-your-turn');
    expect(why(state, 'p9' as never, cutReds('p1:1:2', 'p2:1:2', 'p3:1:2'))).toBe('not-seated');
  });

  it('is gone once the 3 red wires are cut', () => {
    const after = built(
      'm13',
      { p1: [['1', '3.5x']], p2: [['1', '5.5x']], p3: [['1', '7.5x', '2']] },
      {
        missionData: { 'red-alert': { tokens: {} } },
      },
    );
    expect(why(after, 'p1', cutReds('p1:1:1', 'p2:1:1', 'p3:1:1'))).toBe('no-red-left');
  });

  it('never skips an expert holding only red wires, and a dual cut at a red wire explodes as usual', () => {
    // p2 plays a failing cut at p3, p1 holds only red: p1 plays.
    const state = built(
      'm13',
      { p1: [['3.5', '5.5']], p2: [['1', '2', '7.5']], p3: [['3', '4']] },
      { missionData: { 'red-alert': { tokens: {} } }, turn: 'p3' },
    );
    const next = play(state, 'p3', { type: 'dual-cut', target: 'p2:1:1', value: 3, own: 'p3:1:1' });
    expect(next.turn).toBe('p1');
    const boom = play(state, 'p3', { type: 'dual-cut', target: 'p1:1:1', value: 3, own: 'p3:1:1' });
    expect(boom.ended).toEqual({ won: false, reason: 'red-wire' });
  });

  it('is in the move schema as a list of exactly 3 wire ids', () => {
    const ok = (wires: string[]) =>
      bombBustersMoveSchema.safeParse({ type: 'cut-reds', wires }).success;
    expect(ok(['p1:1:1', 'p2:1:1', 'p3:1:1'])).toBe(true);
    expect(ok(['p1:1:1', 'p2:1:1'])).toBe(false);
    expect(ok(['p1:1:1', 'p2:1:1', 'p3:1:1', 'p4:1:1'])).toBe(false);
    expect(ok(['p1:1:1', 'p2:1:1', 'x'])).toBe(false);
  });

  it('wins when the last wires leave with the reds (the mission can end on the special action)', () => {
    const last = built(
      'm13',
      { p1: [['3.5']], p2: [['5.5']], p3: [['7.5']] },
      {
        missionData: { 'red-alert': { tokens: {} } },
      },
    );
    const state = play(last, 'p1', cutReds('p1:1:1', 'p2:1:1', 'p3:1:1'));
    expect(state.ended).toEqual({ won: true, reason: 'defused' });
  });
});

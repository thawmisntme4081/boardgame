// Mission 11, "Blue on Red, Looks Like We Are Dead" (Bomb Busters 07; Q37-Q40, Q62): the 4 wires
// of a Number card's value act as red wires.
import { describe, expect, it } from 'vitest';
import type { BoardEquipment, EquipmentId } from './equipment';
import { actsAsRed } from './hand';
import { legalMoves } from './legal';
import type { BombBustersMove } from './moves';
import { redValueOf } from './missions/redValue';
import { built, deal, play, settle, why } from './test-utils';
import type { Hands } from './test-utils';
import { SEATS, slotAt, type GameState } from './types';
import { gameViewFor } from './views';

const card = (id: EquipmentId): BoardEquipment => ({
  id,
  unlocked: true,
  used: false,
  usedBy: null,
});
const cut = (target: string, value: number, own: string, extra: object = {}): BombBustersMove =>
  ({ type: 'dual-cut', target, value, own, ...extra }) as never;

/** Mission 11 with the value 6 treated as red. */
const red6 = (hands: Hands, patch: Partial<GameState> = {}): GameState =>
  built('m11', hands, { missionData: { 'red-value': { value: 6 } }, ...patch });

describe('mission 11: wires acting as red', () => {
  const hands: Hands = { p1: [['2', '6', '6']], p2: [['2', '6', '9']] };

  it('reads the value from the public Number card, in a view too', () => {
    const state = red6(hands);
    expect(redValueOf(state)).toBe(6);
    const view = gameViewFor(state, 'p1');
    expect(redValueOf(view)).toBe(6);
    expect(actsAsRed(view, view.stands.p1![0]![1]!)).toBe(true);
    expect(actsAsRed(view, view.stands.p1![0]![0]!)).toBe(false);
    // A teammate's hidden wire: unknown, so it does not count.
    expect(actsAsRed(view, view.stands.p2![0]![1]!)).toBe(false);
    expect(redValueOf(built('m1', hands))).toBeNull();
  });

  it('explodes the bomb when a Dual Cut points at one, whatever value is named', () => {
    for (const value of [2, 6]) {
      const state = play(red6(hands), 'p1', cut('p2:1:2', value, `p1:1:${value === 2 ? 1 : 2}`));
      expect(state.ended).toEqual({ won: false, reason: 'red-wire' });
      expect(state.lastAction).toMatchObject({ result: 'red-wire' });
    }
  });

  it('lets the value be named: a miss on another wire is an ordinary failed cut', () => {
    const state = play(red6(hands), 'p1', cut('p2:1:1', 6, 'p1:1:2'));
    expect(state.phase).toBe('playing');
    expect(state.dial).toBe(red6(hands).dial + 1);
    expect(state.stands.p2![0]![0]!.info).toBe(2);
    expect(state.lastAction).toMatchObject({ result: 'info', value: 6 });
  });

  it('never matches, even when named and pointed at by a Double Detector with a real match', () => {
    // One of the two pointed wires acts as red, the other matches the name: success, nothing said.
    const state = play(
      red6({ p1: [['2', '6']], p2: [['2', '6']] }),
      'p1',
      cut('p2:1:1', 2, 'p1:1:1', { detector: 'double', second: 'p2:1:2' }),
    );
    expect(state.phase).toBe('playing');
    expect(state.stands.p2![0]![0]!.status).toBe('cut');
    expect(state.stands.p2![0]![1]!.status).toBe('uncut');
  });

  it('with the Double Detector: exactly one such wire and a miss does not explode, no token on it', () => {
    const three: Hands = { p1: [['2', '9']], p2: [['5', '6']] };
    const pointed = play(
      red6(three),
      'p1',
      cut('p2:1:1', 2, 'p1:1:1', { detector: 'double', second: 'p2:1:2' }),
    );
    expect(pointed.phase).toBe('playing');
    expect(pointed.pending).toMatchObject({ seat: 'p2', prompt: 'choose-info' });
    // The wire acting as red is no legal answer, as a red wire is not.
    expect(why(pointed, 'p2', { type: 'choose-info', wire: 'p2:1:2' })).toBe('info-on-red');
    const answered = play(pointed, 'p2', { type: 'choose-info', wire: 'p2:1:1' });
    expect(answered.stands.p2![0]!.map((s) => s.info)).toEqual([5, null]);
    expect(answered.dial).toBe(red6(three).dial + 1);
  });

  it('with the Double Detector: all such wires explode', () => {
    const state = play(
      red6({ p1: [['2', '9']], p2: [['6', '6']] }),
      'p1',
      cut('p2:1:1', 2, 'p1:1:1', { detector: 'double', second: 'p2:1:2' }),
    );
    expect(state.ended).toEqual({ won: false, reason: 'red-wire' });
  });

  it('the Stabilizer protects a pointed such wire as it does a red one', () => {
    const armed = play(red6(hands, { equipment: [card('stabilizer')] }), 'p1', {
      type: 'use-equipment',
      card: 'stabilizer',
      params: {},
    });
    const state = play(armed, 'p1', cut('p2:1:2', 2, 'p1:1:1'));
    expect(state.phase).toBe('playing');
    expect(state.lastAction).toMatchObject({ result: 'red-stabilized' });
    expect(state.stands.p2![0]![1]!.info).toBeNull();
    expect(state.dial).toBe(red6(hands).dial);
  });

  it('accepts a Solo Cut of the value and explodes the bomb (Q62)', () => {
    const solo = red6({ p1: [['6', '6', '2']], p2: [['6x', '6x', '2']] });
    expect(why(solo, 'p1', { type: 'solo-cut', value: 6 })).toBe('ok');
    expect(legalMoves(gameViewFor(solo, 'p1'), 'p1')).toContainEqual({
      type: 'solo-cut',
      value: 6,
    });
    const state = play(solo, 'p1', { type: 'solo-cut', value: 6 });
    expect(state.ended).toEqual({ won: false, reason: 'red-wire' });
    expect(state.lastAction).toEqual({
      type: 'solo-cut',
      seat: 'p1',
      value: 6,
      wires: [],
      result: 'red-wire',
    });
    // Nothing is cut.
    expect(state.stands.p1![0]!.map((s) => s.status)).toEqual(['uncut', 'uncut', 'uncut']);
    // The usual Solo Cut rules still apply: every remaining wire of the value in hand.
    const partial = red6({ p1: [['6', '6', '2']], p2: [['6', '6x', '2']] });
    expect(why(partial, 'p1', { type: 'solo-cut', value: 6 })).toBe('not-all-in-hand');
    // Other values still Solo Cut.
    const other = red6({ p1: [['6', '2', '2']], p2: [['6x', '2x']] });
    expect(why(other, 'p1', { type: 'solo-cut', value: 2 })).toBe('not-all-in-hand');
  });

  it('lets a player holding only such wires reveal them, and never counts them as cut', () => {
    const state = red6(
      { p1: [['6', '6']], p2: [['2', '6x']] },
      { equipment: [{ ...card('rewinder'), unlocked: false }] },
    );
    expect(why(state, 'p1', { type: 'reveal-red' })).toBe('ok');
    const revealed = play(state, 'p1', { type: 'reveal-red' });
    expect(revealed.stands.p1![0]!.map((s) => s.status)).toEqual(['revealed', 'revealed']);
    expect(revealed.lastAction).toMatchObject({ type: 'reveal-red', seat: 'p1' });
    // Revealed wires are not cut: the Equipment card of that value never unlocks.
    expect(revealed.equipment[0]!.unlocked).toBe(false);
    // With another wire in hand the player may not reveal.
    expect(why(red6({ p1: [['6', '2']], p2: [['2']] }), 'p1', { type: 'reveal-red' })).toBe(
      'not-all-red',
    );
  });

  it('never skips a player holding only such wires', () => {
    // p3 fails a cut at p2; p1 holds only wires acting as red: it plays (reveals).
    const state = play(
      red6({ p1: [['6', '6']], p2: [['3', '2']], p3: [['2']] }, { turn: 'p3' }),
      'p3',
      cut('p2:1:1', 2, 'p3:1:1'),
    );
    expect(state.turn).toBe('p1');
    expect(legalMoves(gameViewFor(state, 'p1'), 'p1').map((m) => m.type)).toContain('reveal-red');
  });

  it('refuses General Radar on the value and answers the others', () => {
    const state = red6(hands, { equipment: [card('general-radar')] });
    const radar = (value: number): BombBustersMove =>
      ({ type: 'use-equipment', card: 'general-radar', params: { value } }) as never;
    expect(why(state, 'p2', radar(6))).toBe('radar-red-value');
    expect(why(state, 'p2', radar(9))).toBe('ok');
    // The legal moves never list it.
    const listed = legalMoves(state, 'p1').filter(
      (m) => m.type === 'use-equipment' && m.card === 'general-radar',
    );
    expect(listed.length).toBeGreaterThan(0);
    expect(listed.every((m) => (m as { params: { value: number } }).params.value !== 6)).toBe(true);
  });

  it('counts 2 such wires as identical, as 2 red wires, for Label = and Label ≠', () => {
    const state = red6(
      { p1: [['2', '6', '6', '9']], p2: [['2']] },
      {
        equipment: [card('label-equal'), card('label-not-equal')],
      },
    );
    const label = (cardId: 'label-equal' | 'label-not-equal', a: string, b: string) =>
      ({ type: 'use-equipment', card: cardId, params: { wires: [a, b] } }) as never;
    expect(why(state, 'p1', label('label-equal', 'p1:1:2', 'p1:1:3'))).toBe('ok');
    expect(why(state, 'p1', label('label-not-equal', 'p1:1:2', 'p1:1:3'))).toBe('not-different');
    expect(why(state, 'p1', label('label-equal', 'p1:1:1', 'p1:1:2'))).toBe('not-same');
    // A real red wire next to one that acts as red counts as the same too.
    const mixed = red6({ p1: [['6', '3.5']], p2: [['2']] }, { equipment: [card('label-equal')] });
    expect(why(mixed, 'p1', label('label-equal', 'p1:1:1', 'p1:1:2'))).toBe('ok');
  });
});

describe('mission 11 setup tokens (Q38)', () => {
  it('never puts a setup token on a wire of the value, for 3 to 5 players', () => {
    for (const players of [3, 4, 5]) {
      for (let seed = 1; seed <= 25; seed++) {
        let state = deal('m11', players, seed);
        const value = redValueOf(state)!;
        const placed = new Set<string>();
        while (state.phase === 'info') {
          const seat = state.turn!;
          const moves = legalMoves(gameViewFor(state, seat), seat);
          expect(moves.length).toBeGreaterThan(0);
          for (const move of moves) {
            if (move.type !== 'place-info') continue;
            expect(Number(slotAt(state, move.wire)!.slot.face), `seed ${seed}`).not.toBe(value);
          }
          // A token on such a wire is refused with its own reason.
          const own = state.stands[seat]!.flat();
          const index = own.findIndex((slot) => Number(slot.face) === value);
          if (index >= 0) {
            const stand = state.stands[seat]!.findIndex((s) => s.includes(own[index]!));
            const position = state.stands[seat]![stand]!.indexOf(own[index]!) + 1;
            expect(
              why(state, seat, { type: 'place-info', wire: `${seat}:${stand + 1}:${position}` }),
            ).toBe('info-on-red');
          }
          placed.add(seat);
          state = play(state, seat, moves[0]!);
        }
        expect(placed.size).toBeGreaterThanOrEqual(players - 1);
        expect(state.phase).toBe('playing');
      }
    }
  });

  it('gives the Captain no setup token with 2 players, and the other seat one', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const state = deal('m11', 2, seed);
      expect(state.phase).toBe('info');
      expect(state.turn).not.toBe(state.captain);
      const settled = settle(state);
      expect(settled.phase).toBe('playing');
      const tokens = (seat: (typeof SEATS)[number]) =>
        settled.stands[seat]!.flat().filter((slot) => slot.info !== null).length;
      expect(tokens(state.captain)).toBe(0);
      expect(tokens(SEATS.slice(0, 2).find((s) => s !== state.captain)!)).toBe(1);
    }
  });

  it('gives the Captain a setup token with 3 players', () => {
    const state = deal('m11', 3, 4);
    expect(state.turn).toBe(state.captain);
  });
});

describe('mission 11: Post-It on a wire acting as red', () => {
  // No Info token ever goes in front of such a wire; found by `box1.random.test.ts` (m11, 4
  // players, seed 2801), fixed with `info-on-red` in `postIt.check`.
  it('refuses to put the token on one', () => {
    const state = red6({ p1: [['2', '6']], p2: [['2', '6']] }, { equipment: [card('post-it')] });
    const move: BombBustersMove = {
      type: 'use-equipment',
      card: 'post-it',
      params: { wire: 'p1:1:2' },
    };
    expect(why(state, 'p1', move)).toBe('info-on-red');
    // A wire of another value still takes it.
    expect(why(state, 'p1', { ...move, params: { wire: 'p1:1:1' } } as never)).toBe('ok');
  });
  it('does not offer it as a legal move', () => {
    const state = red6({ p1: [['2', '6']], p2: [['2', '6']] }, { equipment: [card('post-it')] });
    const wires = legalMoves(gameViewFor(state, 'p1'), 'p1')
      .filter((m) => m.type === 'use-equipment' && m.card === 'post-it')
      .map((m) => (m as { params: { wire: string } }).params.wire);
    expect(wires).toEqual(['p1:1:1']);
  });
  it('offers only uncut blue wires without a token, not yellow ones', () => {
    const state = red6(
      { p1: [['2', '3', '4.1', '5x', '6']], p2: [['2', '6']] },
      { equipment: [card('post-it')] },
    );
    state.stands.p1![0]![1]!.info = 3;
    const wires = legalMoves(gameViewFor(state, 'p1'), 'p1')
      .filter((m) => m.type === 'use-equipment' && m.card === 'post-it')
      .map((m) => (m as { params: { wire: string } }).params.wire);
    expect(wires).toEqual(['p1:1:1']);
  });
});

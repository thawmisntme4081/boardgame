import { describe, expect, it } from 'vitest';
import { applyMove, checkMove, type SoloCutMove } from './moves';
import { board } from './test-utils';
import type { GameState } from './types';

const solo = (value: SoloCutMove['value']): SoloCutMove => ({ type: 'solo-cut', value });
const reason = (state: GameState, move: SoloCutMove, seat = state.turn!) => {
  const result = checkMove(state, seat, move);
  return result.ok ? 'ok' : result.reason;
};

describe('Solo Cut', () => {
  it('cuts all 4 wires of a value when the player holds them on one stand', () => {
    const state = board({ p1: [['5', '5', '5', '5', '9']], p2: [['1']] });
    expect(reason(state, solo(5))).toBe('ok');
    const next = applyMove(state, 'p1', solo(5));
    expect(next.stands.p1![0]!.map((s) => s.status)).toEqual(['cut', 'cut', 'cut', 'cut', 'uncut']);
    expect(next.validated).toEqual([5]);
    expect(next.lastAction).toEqual({
      type: 'solo-cut',
      seat: 'p1',
      value: 5,
      wires: ['p1:1:1', 'p1:1:2', 'p1:1:3', 'p1:1:4'],
    });
    expect(next.turn).toBe('p2');
  });

  it('counts both stands as one hand', () => {
    const state = board({
      p1: [
        ['5', '5'],
        ['5', '5'],
      ],
      p2: [['1']],
    });
    const next = applyMove(state, 'p1', solo(5));
    expect(next.stands.p1!.flat().every((s) => s.status === 'cut')).toBe(true);
  });

  it('cuts the remaining 2 when 2 are already cut (the other 2 held)', () => {
    const state = board({ p1: [['5', '5', '8']], p2: [['5x', '5x', '2']] });
    const next = applyMove(state, 'p1', solo(5));
    expect(next.stands.p1![0]!.map((s) => s.status)).toEqual(['cut', 'cut', 'uncut']);
    expect(next.validated).toEqual([5]);
  });

  it('is refused when a teammate holds one, and never cuts 2 of 4', () => {
    const state = board({ p1: [['5', '5']], p2: [['5', '5']] });
    expect(reason(state, solo(5))).toBe('not-all-in-hand');
    const three = board({ p1: [['5', '5', '5']], p2: [['5', '7']] });
    expect(reason(three, solo(5))).toBe('not-all-in-hand');
    // 4 in the deal, 3 held, none cut: a value not dealt in full elsewhere.
    expect(reason(board({ p1: [['5', '5', '5']], p2: [['1']] }), solo(5))).toBe('not-all-in-hand');
  });

  it('is refused for a value not held, red, a bad value, and out of turn', () => {
    const state = board({ p1: [['5', '5', '5', '5']], p2: [['1']] });
    expect(reason(state, solo(6))).toBe('value-not-in-hand');
    expect(reason(state, solo('red'))).toBe('cannot-name-red');
    expect(reason(state, solo(0 as never))).toBe('bad-value');
    expect(reason(state, solo(5), 'p2')).toBe('not-your-turn');
  });

  describe('yellow', () => {
    it.each([1, 2, 3])('is allowed when the player holds all %i remaining yellow wires', (n) => {
      const yellows = ['1.1', '2.1', '3.1'].slice(0, n);
      const state = board({ p1: [[...yellows, '9']], p2: [['4']] });
      expect(state.inPlay.yellow).toBe(n);
      expect(reason(state, solo('yellow'))).toBe('ok');
      const next = applyMove(state, 'p1', solo('yellow'));
      expect(next.stands.p1![0]!.filter((s) => s.status === 'cut')).toHaveLength(n);
      expect(next.stands.p1![0]![n]!.status).toBe('uncut');
    });

    it('is refused when a teammate holds a yellow wire', () => {
      const state = board({ p1: [['1.1', '9']], p2: [['2.1']] });
      expect(reason(state, solo('yellow'))).toBe('not-all-in-hand');
    });

    it('counts the yellow wires already cut', () => {
      const state = board(
        { p1: [['1.1', '9']], p2: [['2.1x', '3.1x']] },
        { inPlay: { blue: [9], red: 0, yellow: 3 } },
      );
      expect(reason(state, solo('yellow'))).toBe('ok');
    });

    it('with 3 split 2 + 1: no Solo Cut first, then a Dual Cut, then the holder cuts alone', () => {
      let state = board({ p1: [['1.1', '2.1', '9']], p2: [['3.1', '4']] });
      expect(state.inPlay.yellow).toBe(3);
      expect(reason(state, solo('yellow'))).toBe('not-all-in-hand');
      state = applyMove(state, 'p1', {
        type: 'dual-cut',
        target: 'p2:1:1',
        value: 'yellow',
        own: 'p1:1:1',
      });
      expect(state.stands.p2![0]![0]!.status).toBe('cut');
      // p2's turn now holds the last yellow? no: p1 holds the last one.
      state = applyMove(state, 'p2', {
        type: 'dual-cut',
        target: 'p1:1:3',
        value: 4,
        own: 'p2:1:2',
      });
      // Mistake: p1's 9 gets a token, and p1 now Solo Cuts its last yellow.
      expect(state.turn).toBe('p1');
      expect(reason(state, solo('yellow'))).toBe('ok');
    });
  });
});

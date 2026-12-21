import { describe, expect, it } from 'vitest';
import { legalMoves } from './legal';
import { applyMove, canActInView, checkMove } from './moves';
import { board } from './test-utils';
import { gameViewFor } from './views';

describe('legalMoves', () => {
  it('lists nothing for a seat that is not on turn or not seated', () => {
    const state = board({ p1: [['3']], p2: [['3']] });
    expect(legalMoves(state, 'p2')).toEqual([]);
    expect(legalMoves(state, 'p4')).toEqual([]);
  });

  it('lists only moves that pass checkMove, one Dual Cut per target and value', () => {
    const state = board({ p1: [['3', '3', '5.1']], p2: [['3', '4.5']], p3: [['7']] });
    const moves = legalMoves(state, 'p1');
    for (const move of moves) expect(checkMove(state, 'p1', move).ok).toBe(true);
    const duals = moves.filter((m) => m.type === 'dual-cut' && !m.detector);
    // Values 3 and yellow, against 3 teammate wires.
    expect(duals).toHaveLength(2 * 3);
    expect(moves.some((m) => m.type === 'reveal-red')).toBe(false);
    expect(moves).not.toContainEqual({ type: 'solo-cut', value: 3 });
    // p1 holds the only yellow wire in play, so that Solo Cut is allowed.
    expect(moves).toContainEqual({ type: 'solo-cut', value: 'yellow' });
  });

  it('lists Reveal Red and Solo Cut when they are allowed', () => {
    const red = board({ p1: [['3.5']], p2: [['3']] });
    expect(legalMoves(red, 'p1')).toEqual([{ type: 'reveal-red' }]);
    const solo = board({ p1: [['3', '3', '3', '3']], p2: [['9']] });
    expect(legalMoves(solo, 'p1')).toContainEqual({ type: 'solo-cut', value: 3 });
  });

  it('lists only blue wires of the seat in the setup Info phase', () => {
    const state = board({ p1: [['3', '4.5', '5.1']], p2: [['3']] }, { phase: 'info' });
    expect(legalMoves(state, 'p1')).toEqual([{ type: 'place-info', wire: 'p1:1:1' }]);
    expect(legalMoves(state, 'p2')).toEqual([]);
  });

  it('lists nothing once over', () => {
    expect(legalMoves(board({ p1: [['3']], p2: [['3']] }, { phase: 'over' }), 'p1')).toEqual([]);
  });

  it('gives the same list on the seat`s own view', () => {
    const state = board({ p1: [['3', '5', '5.5']], p2: [['3', '4.1']], p3: [['7']] });
    expect(legalMoves(gameViewFor(state, 'p1'), 'p1')).toEqual(legalMoves(state, 'p1'));
  });
});

describe('applyMove', () => {
  it('throws on an illegal move and leaves the state untouched', () => {
    const state = board({ p1: [['3']], p2: [['3']] });
    const copy = structuredClone(state);
    expect(() => applyMove(state, 'p2', { type: 'reveal-red' })).toThrow(/not-your-turn/);
    expect(() => applyMove(state, 'p1', { type: 'place-info', wire: 'p1:1:1' })).toThrow();
    expect(state).toEqual(copy);
  });

  it('canActInView from a view cannot see hidden faces, so it refuses a wrong own wire', () => {
    const state = board({ p1: [['3', '5']], p2: [['3']] });
    const view = gameViewFor(state, 'p1');
    expect(
      canActInView(view, 'p1', { type: 'dual-cut', target: 'p2:1:1', value: 3, own: 'p1:1:1' }),
    ).toBe(true);
    expect(
      canActInView(view, 'p1', { type: 'dual-cut', target: 'p2:1:1', value: 3, own: 'p1:1:2' }),
    ).toBe(false);
  });
});

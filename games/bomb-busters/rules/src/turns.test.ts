import { describe, expect, it } from 'vitest';
import { applyMove } from './moves';
import { board } from './test-utils';
import { beginPlay, canAct } from './turns';
import type { DualCutMove } from './moves';
import { outcome } from './definition';

const dual = (target: string, value: DualCutMove['value'], own: string): DualCutMove => ({
  type: 'dual-cut',
  target: target as never,
  value,
  own: own as never,
});

describe('turns', () => {
  it('pass clockwise and wrap around', () => {
    let state = board({ p1: [['1', '2']], p2: [['1', '2']], p3: [['1', '2']] });
    state = applyMove(state, 'p1', dual('p2:1:1', 1, 'p1:1:1'));
    expect(state.turn).toBe('p2');
    state = applyMove(state, 'p2', dual('p3:1:2', 2, 'p2:1:2'));
    expect(state.turn).toBe('p3');
    // A mistake still passes the turn: p3 wrongly says 1 at p1's 2.
    state = applyMove(state, 'p3', dual('p1:1:2', 1, 'p3:1:1'));
    expect(state.turn).toBe('p1');
  });

  it('skip a player whose stands are empty', () => {
    const state = board({ p1: [['5', '8']], p2: [['3x']], p3: [['5', '9']] });
    const next = applyMove(state, 'p1', dual('p3:1:1', 5, 'p1:1:1'));
    expect(next.turn).toBe('p3');
  });

  it('skip several empty players and come back to the same seat when it is the only one left', () => {
    const state = board({ p1: [['5', '7']], p2: [['3x']], p3: [['4x']], p4: [['5', '8']] });
    let next = applyMove(state, 'p1', dual('p4:1:1', 5, 'p1:1:1'));
    expect(next.turn).toBe('p4');
    next = applyMove(next, 'p4', dual('p1:1:2', 8, 'p4:1:2'));
    // A mistake (p1 holds 7): the turn goes round, skipping the empty seats p2 and p3.
    expect(next.turn).toBe('p1');
  });

  it('the Captain starts, or the first seat after it that can play', () => {
    const state = board({ p1: [['3x']], p2: [['4']], p3: [['4']] }, { phase: 'info' });
    expect(beginPlay(state).turn).toBe('p2');
    const other = board({ p1: [['3']], p2: [['4']] }, { captain: 'p2', turn: 'p1', phase: 'info' });
    expect(beginPlay(other).turn).toBe('p2');
  });

  it('can tell who has an allowed action', () => {
    const state = board({ p1: [['3']], p2: [['4']], p3: [['5.5']], p4: [['6x']] });
    expect(canAct(state, 'p1')).toBe(true);
    expect(canAct(state, 'p3')).toBe(true);
    // No teammate has a wire, and the lone 3 is not all of them: nothing to do.
    const alone = board({ p1: [['3']], p2: [['4x']] });
    expect(canAct(alone, 'p1')).toBe(false);
    expect(canAct(board({ p1: [['3', '3', '3', '3']], p2: [['4x']] }), 'p1')).toBe(true);
    expect(canAct(state, 'p4')).toBe(false);
  });

  it('give a Validation token only for a value whose 4th wire is cut, once', () => {
    let state = board({ p1: [['2', '2x', '2x']], p2: [['2', '6']] });
    state = applyMove(state, 'p1', dual('p2:1:1', 2, 'p1:1:1'));
    expect(state.validated).toEqual([2]);
    // Yellow wires and cut wires of other numbers give none.
    const none = board({ p1: [['3', '3x']], p2: [['3', '7']] });
    expect(applyMove(none, 'p1', dual('p2:1:1', 3, 'p1:1:1')).validated).toEqual([]);
  });

  it('end in success when every stand is empty (the win)', () => {
    const state = board({ p1: [['2']], p2: [['2']] });
    const next = applyMove(state, 'p1', dual('p2:1:1', 2, 'p1:1:1'));
    expect(next.phase).toBe('over');
    expect(next.ended).toEqual({ won: true, reason: 'defused' });
    expect(outcome(next)).toEqual({ kind: 'coop', won: true, reasons: [] });
  });

  it('end in failure with a reason for the red wire and the detonator', () => {
    const red = applyMove(board({ p1: [['2']], p2: [['3.5']] }), 'p1', dual('p2:1:1', 2, 'p1:1:1'));
    expect(outcome(red)).toEqual({ kind: 'coop', won: false, reasons: ['red-wire'] });
    let boom = board({ p1: [['2', '4']], p2: [['3', '5']] }, { dial: 4 });
    boom = applyMove(boom, 'p1', dual('p2:1:1', 2, 'p1:1:1'));
    expect(outcome(boom)).toEqual({ kind: 'coop', won: false, reasons: ['detonator'] });
    expect(outcome(board({ p1: [['2']], p2: [['3']] }))).toBeNull();
  });

  it('give nothing more to play after the end', () => {
    const state = board({ p1: [['2']], p2: [['2']] });
    const next = applyMove(state, 'p1', dual('p2:1:1', 2, 'p1:1:1'));
    expect(() => applyMove(next, 'p2', { type: 'reveal-red' })).toThrow();
  });
});

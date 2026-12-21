// The board's picks, turned into moves: every answer comes from the shared `canActInView`.
import {
  viewFor,
  type GameState,
  type StateSlot,
  type TableView,
  type WireId,
} from '@bomb-busters/rules';
import { describe, expect, it } from 'vitest';
import { canName, canPickOwn, canPoint, dualCutOf, parseValue, valuesToName } from './picks';

const slot = (face: string, status: StateSlot['status'] = 'uncut'): StateSlot => ({
  face,
  status,
  info: null,
});

/** Three players mid-mission, p1 to move: blue 1 and 2, one red wire. */
const state: GameState = {
  phase: 'playing',
  mission: 'm1',
  seats: ['p1', 'p2', 'p3'],
  captain: 'p1',
  turn: 'p1',
  stands: {
    p1: [[slot('1'), slot('2'), slot('2.5')]],
    p2: [[slot('1'), slot('1', 'cut'), slot('3.5')]],
    p3: [[slot('1'), slot('2'), slot('2')]],
  },
  markers: [],
  inPlay: { blue: [1, 2], red: 2, yellow: 0 },
  validated: [],
  dial: 2,
  lastAction: null,
  ended: null,
  setAside: [],
  rngState: 1,
};

const view = (seat: 'p1' | 'p2', patch: Partial<GameState> = {}) =>
  viewFor({ ...state, ...patch }, seat) as TableView;

describe('picks', () => {
  it('reads a value back from the store', () => {
    expect(parseValue(undefined)).toBeNull();
    expect(parseValue('7')).toBe(7);
    expect(parseValue('yellow')).toBe('yellow');
  });

  it('lists the values the player may name, lowest first, never red', () => {
    expect(valuesToName(view('p1'), 'p1')).toEqual([1, 2]);
  });

  it('turns three picks into a Dual Cut, and nothing before', () => {
    expect(dualCutOf({})).toBeNull();
    expect(dualCutOf({ target: 'p2:1:1', value: '1' })).toBeNull();
    expect(dualCutOf({ target: 'p2:1:1', value: '1', own: 'p1:1:1' })).toEqual({
      type: 'dual-cut',
      target: 'p2:1:1',
      value: 1,
      own: 'p1:1:1',
    });
  });

  it('allows naming a value held, and pointing only at wires still uncut', () => {
    const v = view('p1');
    expect(canName(v, 'p1', 1, {})).toBe(true);
    expect(canName(v, 'p1', 3, {})).toBe(false);
    expect(canPoint(v, 'p1', 'p2:1:1' as WireId, {})).toBe(true);
    expect(canPoint(v, 'p1', 'p2:1:2' as WireId, {})).toBe(false);
    expect(canPoint(v, 'p1', 'p1:1:1' as WireId, {})).toBe(false);
  });

  it('lets the player cut an own wire only of a blue value, and only on their turn', () => {
    expect(canPickOwn(view('p1'), 'p1', 'p1:1:1', {})).toBe(true);
    expect(canPickOwn(view('p1'), 'p1', 'p1:1:3', {})).toBe(false);
    expect(canPickOwn(view('p2'), 'p2', 'p2:1:1', {})).toBe(false);
  });

  it('narrows the targets to the picked wire (a cut one is no target)', () => {
    expect(canPickOwn(view('p1'), 'p1', 'p1:1:2', { target: 'p2:1:2' })).toBe(false);
    expect(canPickOwn(view('p1'), 'p1', 'p1:1:2', { target: 'p3:1:2' })).toBe(true);
  });
});

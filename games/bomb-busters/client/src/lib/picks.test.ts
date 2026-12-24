// The board's picks, turned into moves: every answer comes from the shared `canActInView`.
import {
  charactersFor,
  viewFor,
  type GameState,
  type StateSlot,
  type TableView,
  type WireId,
} from '@bomb-busters/rules';
import { describe, expect, it } from 'vitest';
import {
  canName,
  canPickOwn,
  canPoint,
  detectorReady,
  dualCutOf,
  parseValue,
  pointAt,
  valuesToName,
} from './picks';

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
  held: [],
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
  characters: charactersFor(['p1', 'p2', 'p3'], 'p1'),
  pending: null,
  stabilized: false,
  equipment: [],
  labels: [],
  equipmentLog: [],
  missionData: {},
  setAside: [],
  equipmentDeck: [],
  missionSecret: {},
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

describe('picks with the Double Detector', () => {
  const on = { detector: '1', value: '1', own: 'p1:1:1' };

  it('turns four picks into a Double Detector cut, and nothing before', () => {
    expect(dualCutOf({ ...on, target: 'p3:1:1' })).toBeNull();
    expect(dualCutOf({ ...on, target: 'p3:1:1', second: 'p3:1:2' })).toEqual({
      type: 'dual-cut',
      target: 'p3:1:1',
      value: 1,
      own: 'p1:1:1',
      detector: 'double',
      second: 'p3:1:2',
    });
    // Toggled off, a stray second wire is ignored.
    expect(
      dualCutOf({ value: '1', own: 'p1:1:1', target: 'p3:1:1', second: 'p3:1:2' }),
    ).not.toHaveProperty('detector');
  });

  it('points at a second wire of the same teammate only', () => {
    const v = view('p1');
    const choices = { ...on, target: 'p3:1:1' };
    expect(canPoint(v, 'p1', 'p3:1:2' as WireId, choices)).toBe(true);
    // Another teammate's wire, the cut one and the same wire are no second wire.
    expect(canPoint(v, 'p1', 'p2:1:1' as WireId, choices)).toBe(false);
    expect(canPoint(v, 'p1', 'p2:1:2' as WireId, choices)).toBe(false);
    // With both pointed at, a third wire is refused.
    expect(canPoint(v, 'p1', 'p3:1:3' as WireId, { ...choices, second: 'p3:1:2' })).toBe(false);
  });

  it('adds, moves and removes the pointed wires with each click', () => {
    expect(pointAt({}, 'p3:1:1')).toEqual({ target: 'p3:1:1' });
    expect(pointAt({ detector: '1', target: 'p3:1:1' }, 'p3:1:2')).toEqual({ second: 'p3:1:2' });
    expect(pointAt({ detector: '1', target: 'p3:1:1', second: 'p3:1:2' }, 'p3:1:2')).toEqual({
      second: null,
    });
    expect(pointAt({ detector: '1', target: 'p3:1:1', second: 'p3:1:2' }, 'p3:1:1')).toEqual({
      target: 'p3:1:2',
      second: null,
    });
    // Without the detector a second click replaces the target.
    expect(pointAt({ target: 'p3:1:1' }, 'p3:1:2')).toEqual({ target: 'p3:1:2' });
  });

  it('allows the toggle only while playing, unused and with no answer pending', () => {
    expect(detectorReady(view('p1'), 'p1')).toBe(true);
    const used = viewFor(
      {
        ...state,
        characters: { ...state.characters, p1: { ...state.characters.p1!, used: true } },
      },
      'p1',
    ) as TableView;
    expect(detectorReady(used, 'p1')).toBe(false);
    expect(detectorReady(view('p1', { phase: 'info' }), 'p1')).toBe(false);
    const pending = view('p1', {
      pending: {
        kind: 'detector',
        seat: 'p3',
        by: 'p1',
        detector: 'double',
        wires: ['p3:1:1', 'p3:1:2'],
        value: 1,
        prompt: 'choose-cut',
        own: 'p1:1:1',
      },
    });
    expect(detectorReady(pending, 'p1')).toBe(false);
  });
});

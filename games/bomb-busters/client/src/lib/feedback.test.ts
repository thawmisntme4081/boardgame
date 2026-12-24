// What a new view changed on the table (the board's short effects): only from a view that
// follows another of the same mission.
import {
  charactersFor,
  viewFor,
  type BombBustersView,
  type GameState,
  type StateSlot,
  type TableView,
} from '@bomb-busters/rules';
import { describe, expect, it } from 'vitest';
import { changeOf } from './feedback';

const slot = (face: string, status: StateSlot['status'] = 'uncut'): StateSlot => ({
  face,
  status,
  info: null,
});

const state: GameState = {
  phase: 'playing',
  mission: 'm1',
  seats: ['p1', 'p2', 'p3'],
  held: [],
  captain: 'p1',
  turn: 'p1',
  stands: {
    p1: [[slot('1'), slot('2')]],
    p2: [[slot('1'), slot('2')]],
    p3: [[slot('1'), slot('2')]],
  },
  markers: [],
  inPlay: { blue: [1, 2], red: 0, yellow: 0 },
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

const view = (patch: Partial<GameState> = {}) => viewFor({ ...state, ...patch }, 'p1') as TableView;

describe('changeOf', () => {
  it('shows nothing when the view is the same', () => {
    expect(changeOf(view(), view())).toBeNull();
  });

  it('shows nothing from or to a mission not dealt yet', () => {
    const waiting: BombBustersView = {
      phase: 'waiting',
      you: null,
      seated: [],
      players: 3,
      mission: 'm1',
    } as BombBustersView;
    expect(changeOf(waiting, view())).toBeNull();
    expect(changeOf(view(), waiting)).toBeNull();
  });

  it('shows the cut pairs of a right Dual Cut', () => {
    const after = view({
      stands: {
        ...state.stands,
        p1: [[slot('1', 'cut'), slot('2')]],
        p2: [[slot('1', 'cut'), slot('2')]],
      },
      lastAction: { type: 'dual-cut', seat: 'p1', target: 'p2:1:1', value: 1, result: 'cut' },
    });
    const change = changeOf(view(), after);
    expect(change?.dial).toBe(false);
    expect([...change!.cut].sort()).toEqual(['p1:1:1', 'p2:1:1']);
    expect(change?.failed).toBeNull();
    expect(change?.end).toBeNull();
  });

  it('shows a failed cut: the needle moved, the target, and the Info token', () => {
    const stands = { ...state.stands, p2: [[{ ...slot('2'), info: 2 }, slot('2')]] };
    const after = view({
      dial: 3,
      stands,
      lastAction: { type: 'dual-cut', seat: 'p1', target: 'p2:1:1', value: 1, result: 'info' },
    });
    const change = changeOf(view(), after);
    expect(change?.dial).toBe(true);
    expect(change?.failed).toBe('p2:1:1');
    expect([...change!.tokens]).toEqual(['p2:1:1']);
    expect(change?.cut.size).toBe(0);
  });

  it('does not call an older failed cut a new one', () => {
    const last = {
      type: 'dual-cut',
      seat: 'p1',
      target: 'p2:1:1',
      value: 1,
      result: 'info',
    } as const;
    const before = view({ dial: 3, lastAction: last });
    const after = view({
      dial: 3,
      lastAction: last,
      stands: { ...state.stands, p3: [[slot('1', 'cut'), slot('2')]] },
    });
    expect(changeOf(before, after)?.failed).toBeNull();
  });

  it('shows the explosion and the success', () => {
    const lost = changeOf(
      view(),
      view({ phase: 'over', ended: { won: false, reason: 'red-wire' } }),
    );
    expect(lost?.end).toBe('boom');
    const won = changeOf(view(), view({ phase: 'over', ended: { won: true, reason: 'defused' } }));
    expect(won?.end).toBe('success');
  });

  it('shows nothing for a mission already over, or a new one', () => {
    const over = view({ phase: 'over', ended: { won: false, reason: 'red-wire' } });
    expect(changeOf(over, over)).toBeNull();
    // A retry: the needle goes back, the Captain moves on.
    expect(changeOf(over, view({ captain: 'p2' }))).toBeNull();
    expect(changeOf(view({ dial: 3 }), view({ dial: 2 }))).toBeNull();
    expect(changeOf(view(), view({ mission: 'm2' }))).toBeNull();
  });

  it('marks the wire given the token after a Double Detector failure, not the first one pointed at', () => {
    const after = view({
      dial: 3,
      stands: { ...state.stands, p2: [[slot('1'), { ...slot('2'), info: 2 }]] },
      lastAction: {
        type: 'dual-cut',
        seat: 'p1',
        target: 'p2:1:1',
        value: 1,
        result: 'info',
        detector: 'double',
        second: 'p2:1:2',
        wire: 'p2:1:2',
      },
    });
    const change = changeOf(view(), after);
    expect(change?.failed).toBe('p2:1:2');
    expect([...change!.tokens]).toEqual(['p2:1:2']);
  });

  it('shows the wire cut by a Double Detector with the player`s own wire', () => {
    const after = view({
      stands: {
        ...state.stands,
        p1: [[slot('1', 'cut'), slot('2')]],
        p2: [[slot('1'), slot('2', 'cut')]],
      },
      lastAction: {
        type: 'dual-cut',
        seat: 'p1',
        target: 'p2:1:1',
        value: 2,
        result: 'cut',
        detector: 'double',
        second: 'p2:1:2',
        wire: 'p2:1:2',
        own: 'p1:1:1',
      },
    });
    const change = changeOf(view(), after);
    expect([...change!.cut].sort()).toEqual(['p1:1:1', 'p2:1:2']);
    expect(change?.failed).toBeNull();
  });
});

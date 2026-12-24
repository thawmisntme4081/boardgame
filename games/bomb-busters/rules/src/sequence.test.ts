// Missions 9 and 16, the Sequence card (Bomb Busters 07; Q26-Q28, Q60): a, b, c in a line, a value
// still locked named by any cut explodes the bomb at once, any cut of a and b counts and moves the
// Sequence card, a player holding only wires they cannot cut explodes it when their turn begins.
import { describe, expect, it } from 'vitest';
import type { BoardEquipment } from './equipment';
import { holdsOnlyLocked, lockedValues } from './missions/sequence';
import type { BombBustersMove } from './moves';
import { built, play, why } from './test-utils';
import type { Hands } from './test-utils';
import type { GameState, SeatId } from './types';
import type { MissionId } from './missions';

const cut = (target: string, value: number | 'yellow', own: string): BombBustersMove => ({
  type: 'dual-cut',
  target: target as never,
  value,
  own: own as never,
});

/** a = 3, b = 5, c = 7, the Sequence card above `done` cards turned. */
function sequence(
  hands: Hands,
  side: 'A' | 'B' = 'A',
  done = 0,
  patch: Partial<GameState> = {},
): GameState {
  const mission: MissionId = side === 'A' ? 'm9' : 'm16';
  return built(mission, hands, {
    missionData: { sequence: { side, cards: [3, 5, 7], done } },
    missionSecret: { sequence: { deck: [] } },
    ...patch,
  });
}

const ray: BoardEquipment = { id: 'x-or-y-ray', unlocked: true, used: false, usedBy: null };

describe('the locked values', () => {
  it('are b and c while a is not done, c while b is not, none after', () => {
    const hands: Hands = { p1: [['1']], p2: [['2']] };
    expect(lockedValues(sequence(hands, 'A', 0))).toEqual([5, 7]);
    expect(lockedValues(sequence(hands, 'A', 1))).toEqual([7]);
    expect(lockedValues(sequence(hands, 'A', 2))).toEqual([]);
    // Without the module there is nothing locked.
    expect(lockedValues(built('m1', hands))).toEqual([]);
  });

  it('are the cards after the one the Sequence card lies on, whatever their values', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const cards = [(seed % 12) + 1, ((seed * 5 + 3) % 12) + 1, ((seed * 7 + 9) % 12) + 1];
      for (let done = 0; done <= 2; done++) {
        const state = built(
          'm9',
          { p1: [['1']], p2: [['2']] },
          {
            missionData: { sequence: { side: 'A', cards, done } },
          },
        );
        expect(lockedValues(state)).toEqual(cards.slice(done + 1));
      }
    }
  });
});

describe.each([
  ['m9', 'A'],
  ['m16', 'B'],
] as const)('mission %s: naming a locked value', (_id, side) => {
  const hands: Hands = {
    p1: [['1', '5', '5', '7']],
    p2: [['1', '2', '5', '7']],
  };

  it('explodes the bomb at once, reason `locked`, whatever the wire pointed at', () => {
    for (const target of ['p2:1:1', 'p2:1:3']) {
      const state = play(sequence(hands, side), 'p1', cut(target, 5, 'p1:1:2'));
      expect(state.phase).toBe('over');
      expect(state.ended).toEqual({ won: false, reason: 'locked' });
      expect(state.lastAction).toMatchObject({ type: 'dual-cut', result: 'locked', value: 5 });
      // The wire is neither cut nor given an Info token, and the dial did not move.
      expect(
        state.stands.p2![0]!.every((slot) => slot.status === 'uncut' && slot.info === null),
      ).toBe(true);
      expect(state.dial).toBe(sequence(hands, side).dial);
    }
  });

  it('explodes too for c (7) while a and b are not done', () => {
    const state = play(sequence(hands, side), 'p1', cut('p2:1:4', 7, 'p1:1:4'));
    expect(state.ended).toEqual({ won: false, reason: 'locked' });
  });

  it('explodes from a Solo Cut of a locked value', () => {
    const solo: Hands = { p1: [['5', '5', '1']], p2: [['5x', '5x', '1']] };
    const state = play(sequence(solo, side), 'p1', { type: 'solo-cut', value: 5 });
    expect(state.ended).toEqual({ won: false, reason: 'locked' });
    expect(state.lastAction).toMatchObject({
      type: 'solo-cut',
      value: 5,
      wires: [],
      result: 'locked',
    });
    expect(state.stands.p1![0]!.every((slot) => slot.status === 'uncut')).toBe(true);
  });

  it('explodes with the Double Detector naming it, and the Stabilizer does not stop it', () => {
    const detector: BombBustersMove = {
      ...cut('p2:1:1', 5, 'p1:1:2'),
      detector: 'double',
      second: 'p2:1:2',
    } as never;
    const state = play(sequence(hands, side), 'p1', detector);
    expect(state.ended).toEqual({ won: false, reason: 'locked' });
    expect(state.characters.p1!.used).toBe(true);
    const stabilizer: BoardEquipment = {
      id: 'stabilizer',
      unlocked: true,
      used: false,
      usedBy: null,
    };
    const armed = play(sequence(hands, side, 0, { equipment: [stabilizer] }), 'p1', {
      type: 'use-equipment',
      card: 'stabilizer',
      params: {},
    });
    expect(armed.stabilized).toBe(true);
    expect(play(armed, 'p1', cut('p2:1:1', 5, 'p1:1:2')).ended).toEqual({
      won: false,
      reason: 'locked',
    });
  });

  it('explodes when the X or Y Ray names a locked value as its second value', () => {
    const withRay = sequence(hands, side, 0, { equipment: [ray] });
    const move: BombBustersMove = {
      ...cut('p2:1:2', 2, 'p1:1:1'),
      ray: { value: 7, own: 'p1:1:4' },
    } as never;
    // Naming 2 (free) is not held by p1: use a held free value, 1, with the ray's locked 7.
    const named: BombBustersMove = {
      ...cut('p2:1:2', 1, 'p1:1:1'),
      ray: { value: 7, own: 'p1:1:4' },
    } as never;
    expect(why(withRay, 'p1', move)).not.toBe('ok');
    const state = play(withRay, 'p1', named);
    expect(state.ended).toEqual({ won: false, reason: 'locked' });
    expect(state.equipment[0]).toMatchObject({ id: 'x-or-y-ray', used: true });
  });

  it('is an ordinary failed cut when a free value is named at a locked wire', () => {
    // p1 names 1 and points at p2's 5 (locked): it simply does not match.
    const state = play(sequence(hands, side), 'p1', cut('p2:1:3', 1, 'p1:1:1'));
    expect(state.phase).toBe('playing');
    expect(state.dial).toBe(sequence(hands, side).dial + 1);
    expect(state.stands.p2![0]![2]!.info).toBe(5);
    expect(state.lastAction).toMatchObject({ result: 'info' });
  });

  it('lets a free value be cut as usual', () => {
    const state = play(sequence(hands, side), 'p1', cut('p2:1:1', 1, 'p1:1:1'));
    expect(state.phase).toBe('playing');
    expect(state.stands.p2![0]![0]!.status).toBe('cut');
  });
});

describe('cuts move the Sequence card', () => {
  /** p1 and p2 hold two of each of 3, 5, 7 and a 1. */
  const hands: Hands = {
    p1: [['1', '3', '3', '5', '5', '7', '7']],
    p2: [['1', '3', '3', '5', '5', '7', '7']],
  };

  it('side A: 2 a wires turn a facedown, then 2 b wires turn b, then nothing is locked', () => {
    let state = sequence(hands);
    expect(state.missionData.sequence!.done).toBe(0);
    state = play(state, 'p1', cut('p2:1:2', 3, 'p1:1:2'));
    expect(state.missionData.sequence).toMatchObject({ done: 1, cards: [3, 5, 7] });
    expect(lockedValues(state)).toEqual([7]);
    // b (5) can be cut now, c (7) still explodes.
    state = play(state, 'p2', cut('p1:1:4', 5, 'p2:1:4'));
    expect(state.missionData.sequence!.done).toBe(2);
    expect(lockedValues(state)).toEqual([]);
    state = play(state, 'p1', cut('p2:1:6', 7, 'p1:1:6'));
    expect(state.phase).toBe('playing');
    expect(state.stands.p2![0]![5]!.status).toBe('cut');
  });

  it('counts any cut, a Solo Cut of all 4 a wires included', () => {
    const solo: Hands = { p1: [['3', '3', '3', '3', '1']], p2: [['5', '7', '1']] };
    const state = play(sequence(solo), 'p1', { type: 'solo-cut', value: 3 });
    expect(state.missionData.sequence!.done).toBe(1);
    expect(state.phase).toBe('playing');
  });

  it('counts a cut made by a detector answer', () => {
    // p2 holds two 3s, p1 points at both with the Double Detector: p2 chooses which to cut.
    const doubles: Hands = { p1: [['3', '1']], p2: [['3', '3', '1']], p3: [['3', '1', '3x']] };
    const pointed = play(sequence(doubles), 'p1', {
      ...cut('p2:1:1', 3, 'p1:1:1'),
      detector: 'double',
      second: 'p2:1:2',
    } as never);
    expect(pointed.pending).not.toBeNull();
    const done = play(pointed, 'p2', { type: 'choose-cut', wire: 'p2:1:1' });
    // 3 cut so far: p3's 3x and p1's own plus p2's: three wires, a needs only 2.
    expect(done.missionData.sequence!.done).toBe(1);
  });

  it('turns a and b together when b is already at its count (the loop in afterCut)', () => {
    const early: Hands = { p1: [['3', '1']], p2: [['3', '1', '5x', '5x']] };
    const state = play(sequence(early), 'p1', cut('p2:1:1', 3, 'p1:1:1'));
    expect(state.missionData.sequence!.done).toBe(2);
  });

  it('side B needs all 4 wires: 2 cut leave a in place and the next values locked', () => {
    let state = sequence(hands, 'B');
    state = play(state, 'p1', cut('p2:1:2', 3, 'p1:1:2'));
    expect(state.missionData.sequence!.done).toBe(0);
    expect(lockedValues(state)).toEqual([5, 7]);
    state = play(state, 'p2', cut('p1:1:3', 3, 'p2:1:3'));
    expect(state.missionData.sequence!.done).toBe(1);
    expect(lockedValues(state)).toEqual([7]);
    // 2 b wires do not unlock c on side B.
    state = play(state, 'p1', cut('p2:1:4', 5, 'p1:1:4'));
    expect(state.missionData.sequence!.done).toBe(1);
    expect(why(state, 'p2', cut('p1:1:6', 7, 'p2:1:6'))).toBe('ok');
    const boom = play(state, 'p2', cut('p1:1:6', 7, 'p2:1:6'));
    expect(boom.ended).toEqual({ won: false, reason: 'locked' });
  });

  it('leaves the other wires free whatever the order', () => {
    const state = sequence({ p1: [['1', '2', '3']], p2: [['1', '2', '3']] });
    for (const value of [1, 2]) {
      const next = play(state, 'p1', cut(`p2:1:${value}`, value, `p1:1:${value}`));
      expect(next.phase).toBe('playing');
      expect(next.missionData.sequence!.done).toBe(0);
    }
  });
});

describe('a player holding only wires they cannot cut (Q60)', () => {
  /** p3 fails a cut at p2's wire, so the turn passes to p1. */
  const passTo1 = (p1: string[], done = 0) =>
    play(
      sequence({ p1: [p1], p2: [['1', '2']], p3: [['1', '2']] }, 'A', done, {
        turn: 'p3' as SeatId,
      }),
      'p3',
      cut('p2:1:2', 1, 'p3:1:1'),
    );

  it('explodes the bomb when their turn begins: only locked wires', () => {
    const state = passTo1(['5', '7']);
    expect(state.ended).toEqual({ won: false, reason: 'locked' });
    expect(state.phase).toBe('over');
  });

  it('counts a red wire as one they cannot cut', () => {
    const state = passTo1(['5', '3.5']);
    expect(state.ended).toEqual({ won: false, reason: 'locked' });
  });

  it('does not explode with one free wire, a red wire alone, or when the value is unlocked', () => {
    expect(passTo1(['5', '2']).phase).toBe('playing');
    const red = passTo1(['3.5']);
    expect(red.phase).toBe('playing');
    expect(red.turn).toBe('p1');
    // b is free once a is done, c is not.
    const free = passTo1(['7', '7'], 1);
    expect(free.ended).toEqual({ won: false, reason: 'locked' });
    expect(passTo1(['5', '7'], 1).phase).toBe('playing');
    expect(passTo1(['5'], 1).phase).toBe('playing');
    expect(passTo1(['5', '7'], 2).phase).toBe('playing');
  });

  it('is checked when the turn begins, not before: a teammate may still change it', () => {
    const hands: Hands = { p1: [['5', '7']], p2: [['1', '2']], p3: [['1', '4']] };
    const state = sequence(hands, 'A', 0, { turn: 'p2' as SeatId });
    expect(holdsOnlyLocked(state, 'p1')).toBe(true);
    // p1 is not on turn: nothing happens while p1 holds only locked wires.
    expect(state.phase).toBe('playing');
    expect(holdsOnlyLocked(sequence({ p1: [['5', '1']] }), 'p1')).toBe(false);
    // No locked wire at all, even with only red wires: not "holding only locked wires".
    expect(holdsOnlyLocked(sequence({ p1: [['3.5']] }), 'p1')).toBe(false);
  });
});

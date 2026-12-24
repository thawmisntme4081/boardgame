import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MISSION,
  MISSIONS,
  MISSION_IDS,
  checkSetup,
  drawnAndDealt,
  isMissionId,
  missionOf,
  poolOf,
  setupFor,
} from './missions';
import { RED_FACES, YELLOW_FACES } from './wires';

describe('missions', () => {
  it('has the development mission, marked as development data', () => {
    expect(MISSION_IDS).toEqual([
      'dev',
      ...['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8'],
      ...['m9', 'm10', 'm11', 'm12', 'm13', 'm14', 'm15', 'm16', 'm17', 'm18', 'm19'],
      ...['m20', 'm21', 'm22', 'm23', 'm24', 'm25', 'm26', 'm27', 'm28', 'm29', 'm30'],
      ...['m31', 'm32', 'm33', 'm34', 'm35', 'm36', 'm37', 'm38', 'm39', 'm40', 'm41', 'm42'],
    ]);
    expect(DEFAULT_MISSION).toBe('dev');
    const dev = missionOf('dev');
    expect(dev.development).toBe(true);
    expect(dev.number).toBeNull();
    expect(dev.card).toBeNull();
    expect(dev.blueValues).toHaveLength(12);
    expect(dev.red).toEqual({ kind: 'exact', count: 1 });
    expect(dev.yellow).toEqual({ kind: 'exact', count: 2 });
    expect(dev.equipment).toEqual({ kind: 'none' });
    expect(isMissionId('dev')).toBe(true);
    expect(isMissionId('m9')).toBe(true);
    expect(isMissionId('m29')).toBe(true);
    expect(isMissionId('m30')).toBe(true);
    expect(isMissionId('m31')).toBe(true);
    expect(isMissionId('m42')).toBe(true);
    expect(isMissionId('m43')).toBe(false);
    expect(isMissionId(1)).toBe(false);
  });

  it('has the training missions 1 to 6 as on their cards', () => {
    const training = (['m1', 'm2', 'm3', 'm4', 'm5', 'm6'] as const).map(missionOf);
    expect(training.map((m) => m.number)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(training.every((m) => !m.development && m.rules.length === 0)).toBe(true);
    expect(training.map((m) => m.card?.title)).toEqual([
      'TRAINING, Day 1',
      'TRAINING, Day 2',
      'TRAINING, Day 3',
      'TRAINING: First Day in the Field',
      'TRAINING: Second Day in the Field',
      'TRAINING: Third Day in the Field',
    ]);
    // Only missions 5 and 6 have setup data that its card does not print.
    expect(training.map((m) => m.inferred)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      ['blueValues', 'equipment'],
      ['blueValues', 'equipment'],
    ]);
    // Missions 1 to 6 print no texts: the generic training pair.
    expect(training.every((m) => m.texts?.success === 'missions.training.success')).toBe(true);
    expect(isMissionId('m1')).toBe(true);
  });

  it('mission 1: blue 1 to 6, nothing else, no Equipment', () => {
    const m1 = setupFor(MISSIONS.m1, 4);
    expect(m1).toEqual({
      blueValues: [1, 2, 3, 4, 5, 6],
      red: null,
      yellow: null,
      equipment: { kind: 'none' },
    });
    expect(setupFor(MISSIONS.m1, 2)).toEqual(m1);
  });

  it('mission 2: blue 1 to 8, 2 yellow from 1.1 to 7.1, no Equipment', () => {
    const m2 = setupFor(MISSIONS.m2, 3);
    expect(m2.blueValues).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(m2.red).toBeNull();
    expect(m2.yellow).toEqual({
      kind: 'exact',
      count: 2,
      pool: { lowest: '1.1', highest: '7.1' },
    });
    expect(m2.equipment).toEqual({ kind: 'none' });
    expect(poolOf(YELLOW_FACES, m2.yellow)).toEqual([
      '1.1',
      '2.1',
      '3.1',
      '4.1',
      '5.1',
      '6.1',
      '7.1',
    ]);
  });

  it('mission 3: blue 1 to 10, 1 red from 1.5 to 9.5, Equipment per player but 2 and 12', () => {
    const m3 = setupFor(MISSIONS.m3, 5);
    expect(m3.blueValues).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(m3.yellow).toBeNull();
    expect(m3.red).toEqual({ kind: 'exact', count: 1, pool: { lowest: '1.5', highest: '9.5' } });
    expect(poolOf(RED_FACES, m3.red)).toHaveLength(9);
    expect(poolOf(RED_FACES, m3.red)).not.toContain('10.5');
    expect(m3.equipment).toEqual({ kind: 'per-player', redraw: [11, 12] });
  });

  it('mission 4: all blue, 1 red, 2 yellow, and 4 yellow with 2 players', () => {
    for (const players of [3, 4, 5]) {
      const m4 = setupFor(MISSIONS.m4, players);
      expect(m4.blueValues).toHaveLength(12);
      expect(m4.red).toEqual({ kind: 'exact', count: 1 });
      expect(m4.yellow).toEqual({ kind: 'exact', count: 2 });
      // Mission 3's replacement of cards 11 and 12 does not carry over.
      expect(m4.equipment).toEqual({ kind: 'per-player', redraw: [] });
    }
    const two = setupFor(MISSIONS.m4, 2);
    expect(two.yellow).toEqual({ kind: 'exact', count: 4 });
    expect(two.red).toEqual({ kind: 'exact', count: 1 });
    expect(two.blueValues).toHaveLength(12);
    expect(two.equipment).toEqual({ kind: 'per-player', redraw: [] });
  });

  it('mission 5: all blue, 1 red, yellow 2 out of 3, and 2 red with 2 players', () => {
    for (const players of [3, 4, 5]) {
      expect(setupFor(MISSIONS.m5, players)).toEqual({
        blueValues: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        red: { kind: 'exact', count: 1 },
        yellow: { kind: 'out-of', keep: 2, of: 3 },
        equipment: { kind: 'per-player', redraw: [] },
      });
    }
    const two = setupFor(MISSIONS.m5, 2);
    expect(two.red).toEqual({ kind: 'exact', count: 2 });
    expect(two.yellow).toEqual({ kind: 'out-of', keep: 2, of: 3 });
    expect(two.blueValues).toHaveLength(12);
  });

  it('mission 6: all blue, 1 red, 4 yellow, and 2 red with 2 players', () => {
    for (const players of [3, 4, 5]) {
      expect(setupFor(MISSIONS.m6, players)).toEqual({
        blueValues: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        red: { kind: 'exact', count: 1 },
        yellow: { kind: 'exact', count: 4 },
        equipment: { kind: 'per-player', redraw: [] },
      });
    }
    const two = setupFor(MISSIONS.m6, 2);
    expect(two.red).toEqual({ kind: 'exact', count: 2 });
    expect(two.yellow).toEqual({ kind: 'exact', count: 4 });
    expect(two.blueValues).toHaveLength(12);
  });

  it('mission 7: all blue, red 1 out of 2 (1 out of 3 with 2 players)', () => {
    const four = setupFor(MISSIONS.m7, 4);
    expect(four.red).toEqual({ kind: 'out-of', keep: 1, of: 2 });
    expect(four.yellow).toBeNull();
    expect(four.blueValues).toHaveLength(12);
    expect(setupFor(MISSIONS.m7, 2).red).toEqual({ kind: 'out-of', keep: 1, of: 3 });
  });

  it('mission 8: red 1 out of 2, yellow 2 out of 3; 2 players: red 1 out of 3, 4 yellow', () => {
    const four = setupFor(MISSIONS.m8, 4);
    expect(four.red).toEqual({ kind: 'out-of', keep: 1, of: 2 });
    expect(four.yellow).toEqual({ kind: 'out-of', keep: 2, of: 3 });
    const two = setupFor(MISSIONS.m8, 2);
    expect(two.red).toEqual({ kind: 'out-of', keep: 1, of: 3 });
    expect(two.yellow).toEqual({ kind: 'exact', count: 4 });
    expect(MISSIONS.m8.texts).toEqual({
      success: 'missions.m8.success',
      failure: 'missions.m8.failure',
    });
  });

  it('applies the "2 players" line only with 2 players', () => {
    const mission = { ...MISSIONS.dev, twoPlayers: { red: null } };
    expect(setupFor(mission, 2).red).toBeNull();
    expect(setupFor(mission, 3).red).toEqual({ kind: 'exact', count: 1 });
    expect(setupFor(MISSIONS.dev, 2).yellow).toEqual({ kind: 'exact', count: 2 });
  });

  it('counts the tiles drawn and dealt for each form', () => {
    expect(drawnAndDealt(null)).toEqual({ drawn: 0, dealt: 0 });
    expect(drawnAndDealt({ kind: 'exact', count: 2 })).toEqual({ drawn: 2, dealt: 2 });
    expect(drawnAndDealt({ kind: 'out-of', keep: 1, of: 2 })).toEqual({ drawn: 2, dealt: 1 });
    expect(drawnAndDealt({ kind: 'out-of', keep: 2, of: 3 })).toEqual({ drawn: 3, dealt: 2 });
  });

  it('draws from every tile of the color without a pool', () => {
    expect(poolOf(RED_FACES, null)).toEqual(RED_FACES);
    expect(poolOf(YELLOW_FACES, { kind: 'exact', count: 2 })).toEqual(YELLOW_FACES);
  });

  it('refuses a setup the box or its pool cannot fill', () => {
    const base = setupFor(MISSIONS.dev, 3);
    expect(() => checkSetup('ok', base)).not.toThrow();
    const pool = { lowest: '1.1', highest: '2.1' };
    expect(() =>
      checkSetup('ok', { ...base, yellow: { kind: 'exact', count: 2, pool } }),
    ).not.toThrow();
    expect(() => checkSetup('x', { ...base, yellow: { kind: 'exact', count: 3, pool } })).toThrow();
    expect(() =>
      checkSetup('x', { ...base, yellow: { kind: 'out-of', keep: 2, of: 3, pool } }),
    ).toThrow();
    // A pool must name tiles of its own color.
    expect(() =>
      checkSetup('x', { ...base, red: { kind: 'exact', count: 1, pool: { ...pool } } }),
    ).toThrow();
    expect(() => checkSetup('x', { ...base, red: { kind: 'exact', count: 12 } })).toThrow();
    expect(() => checkSetup('x', { ...base, blueValues: [1, 1] })).toThrow();
    expect(() => checkSetup('x', { ...base, blueValues: [13] })).toThrow();
  });
});

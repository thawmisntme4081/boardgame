// The Mission record's entry: built from a view once the mission is over, for the player's own seat.
import { describe, expect, it } from 'vitest';
import { isMissionRecord, missionRecord } from './record';
import { agentMove } from './random-play';
import { applyMove, type BombBustersMove } from './moves';
import { createGame } from './setup';
import { SEATS, type GameState, type SeatId } from './types';
import { gameViewFor, viewFor } from './views';
import { nextRandom } from '@platform/engine';

const makeRandom = (seed: number) => {
  let state = seed;
  return () => {
    const next = nextRandom(state);
    state = next.rngState;
    return next.value;
  };
};

function play(players: number, seed: number, mission: 'm1' | 'm2' | 'm3' = 'm1', stop = false) {
  let game = createGame({ seats: SEATS.slice(0, players), mission, seed });
  const random = makeRandom(seed);
  for (let steps = 0; game.phase !== 'over' && steps < 1500; steps++) {
    if (stop && steps === 3) break;
    const { by, move } = agentMove(game, random);
    game = applyMove(game, by as SeatId, move as BombBustersMove);
  }
  return game;
}

/** A finished mission by how it ended, found among the fixed seeds. */
function finished(won: boolean, players = 3): GameState {
  for (let seed = 1; seed < 400; seed++) {
    const game = play(players, seed);
    if (game.phase === 'over' && game.ended!.won === won) return game;
  }
  throw new Error('no such mission among the seeds');
}

const NAMES = { p1: 'Ana', p2: 'Ben', p3: 'Cy', p4: 'Di', p5: 'Eli' };

describe('missionRecord', () => {
  it('is null while the mission goes on', () => {
    const game = play(3, 5, 'm1', true);
    expect(game.phase).not.toBe('over');
    expect(missionRecord(gameViewFor(game, 'p1'), NAMES, 100)).toBeNull();
  });

  it('is null for someone watching (no seat)', () => {
    const game = finished(true);
    const watcher = viewFor(game, 'watcher' as never);
    expect(watcher.phase).toBe('over');
    expect(missionRecord(watcher, NAMES, 100)).toBeNull();
  });

  it('is null for a table still waiting', () => {
    const waiting = viewFor(
      { phase: 'waiting', seated: ['p1'], players: 3, mission: 'm1', seed: 1 },
      'p1',
    );
    expect(missionRecord(waiting, NAMES, 100)).toBeNull();
  });

  it('says won with the reason defused', () => {
    const game = finished(true);
    const record = missionRecord(gameViewFor(game, 'p2'), NAMES, 1234)!;
    expect(record).toMatchObject({
      v: 1,
      mission: 'm1',
      seat: 'p2',
      result: 'won',
      reason: 'defused',
      players: 3,
      at: 1234,
    });
    expect(isMissionRecord(record)).toBe(true);
  });

  it('says lost with the reason that ended it', () => {
    const game = finished(false);
    const record = missionRecord(gameViewFor(game, 'p1'), NAMES, 55)!;
    expect(record.result).toBe('lost');
    expect(['red-wire', 'detonator']).toContain(record.reason);
    expect(record.reason).toBe(game.ended!.reason);
  });

  it('notes a wrong "Cut the 3 red wires" or "Cut the 4 wires" as the detail, with the reason unchanged', () => {
    const view = gameViewFor(finished(false), 'p1');
    for (const type of ['cut-reds', 'cut-four'] as const) {
      const lost = {
        ...view,
        ended: { won: false, reason: 'red-wire' as const },
        lastAction: { type, seat: 'p1', wires: [], result: 'red-wire' },
      } as unknown as typeof view;
      const record = missionRecord(lost, NAMES, 1)!;
      expect(record.reason).toBe('red-wire');
      expect(record.detail).toBe(type);
      expect(isMissionRecord(record)).toBe(true);
    }
    const plain = { ...view, ended: { won: false, reason: 'red-wire' as const } } as typeof view;
    expect('detail' in missionRecord(plain, NAMES, 1)!).toBe(false);
  });
  it("names the other players in seat order, not the player's own name", () => {
    const game = finished(true, 4);
    const record = missionRecord(gameViewFor(game, 'p3'), NAMES, 9)!;
    expect(record.others).toEqual(['Ana', 'Ben', 'Di']);
    expect(record.players).toBe(4);
    // A player who left before the end is not named.
    expect(missionRecord(gameViewFor(game, 'p3'), { p1: 'Ana', p4: 'Di' }, 9)!.others).toEqual([
      'Ana',
      'Di',
    ]);
  });

  it("gives the Captain's name, null for the Captain, '' when nobody was seen there", () => {
    const game = finished(true);
    const captain = game.captain;
    const other = game.seats.find((seat) => seat !== captain)!;
    expect(missionRecord(gameViewFor(game, captain), NAMES, 1)!.captain).toBeNull();
    expect(missionRecord(gameViewFor(game, other), NAMES, 1)!.captain).toBe(NAMES[captain]);
    expect(missionRecord(gameViewFor(game, other), {}, 1)!.captain).toBe('');
  });
});

describe('isMissionRecord', () => {
  const good = {
    v: 1,
    mission: 'm4',
    seat: 'p2',
    result: 'lost',
    reason: 'detonator',
    players: 4,
    others: ['Ana'],
    captain: null,
    at: 10,
  };
  it('accepts a good record, with a Captain name or an empty one', () => {
    expect(isMissionRecord(good)).toBe(true);
    expect(isMissionRecord({ ...good, captain: 'Ana' })).toBe(true);
    expect(isMissionRecord({ ...good, captain: '' })).toBe(true);
  });
  it('accepts the optional detail, and nothing else in its place', () => {
    expect(isMissionRecord({ ...good, reason: 'red-wire', detail: 'cut-four' })).toBe(true);
    expect(isMissionRecord({ ...good, reason: 'red-wire', detail: 'cut-reds' })).toBe(true);
    expect(isMissionRecord({ ...good, detail: 'other' })).toBe(false);
  });
  it('accepts mission 30 and each way it is lost, and no mission after box 3', () => {
    for (const reason of ['yellow-shot', 'time', 'detonator']) {
      expect(isMissionRecord({ ...good, mission: 'm30', reason })).toBe(true);
    }
    expect(isMissionRecord({ ...good, mission: 'm30', result: 'won', reason: 'defused' })).toBe(
      true,
    );
    expect(isMissionRecord({ ...good, mission: 'm43' })).toBe(false);
  });
  it('accepts missions 31 to 42 and the new end reasons', () => {
    expect(isMissionRecord({ ...good, mission: 'm31' })).toBe(true);
    expect(isMissionRecord({ ...good, mission: 'm38', reason: 'flipped' })).toBe(true);
    expect(isMissionRecord({ ...good, mission: 'm41', reason: 'tripwires' })).toBe(true);
    expect(isMissionRecord({ ...good, mission: 'm42', result: 'won', reason: 'defused' })).toBe(
      true,
    );
  });
  it.each([
    ['null', null],
    ['a string', 'x'],
    ['a version 2', { ...good, v: 2 }],
    ['a bad mission', { ...good, mission: 'm43' }],
    ['a bad seat', { ...good, seat: 'p6' }],
    ['a bad result', { ...good, result: 'draw' }],
    ['a bad reason', { ...good, reason: 'boom' }],
    ['no player count', { ...good, players: '4' }],
    ['others not a list', { ...good, others: 'Ana' }],
    ['a numeric captain', { ...good, captain: 3 }],
    ['no end time', { ...good, at: undefined }],
  ])('refuses %s', (_name, record) => {
    expect(isMissionRecord(record)).toBe(false);
  });
});

// Bomb Busters 07 (missions 9-18; mission 19 in its own file) on the server: the lobby and the Mission record's new missions
// and end reasons, the Mission record written when mission 9 is lost to a locked value or mission
// 10 to its timer, the timer's deadline (held seats, a deadline that passes while the server is
// down) and the match restored after a restart.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  legalMoves,
  lockedValues,
  type BombBustersState,
  type DualCutMove,
  type GameState,
  type MissionRecord,
  type SeatId,
} from '@bomb-busters/rules';
import { agentMove } from '@bomb-busters/rules/random-play';
import { afterEach, describe, expect, it } from 'vitest';
import { createRegistry } from './games';
import { RoomManager, restoreMatch, type Room } from './rooms';
import { openDatabase, SqliteMatchStore } from './store';

const GAME = 'bomb-busters';
const NAMES = ['Ana', 'Ben', 'Cy', 'Di', 'Eli'];
const MINUTE = 60_000;

const unwrap = <T>(result: { ok: true; value: T } | { ok: false; error: unknown }): T => {
  if (!result.ok) throw new Error(`refused: ${String(result.error)}`);
  return result.value;
};

const dirs: string[] = [];
const open: RoomManager[] = [];
afterEach(() => {
  for (const rooms of open.splice(0)) rooms.close();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

interface Clock {
  at: number;
  now: () => number;
}
const clock = (at = 1_800_000_000_000): Clock => {
  const c = { at, now: () => c.at };
  return c;
};

function manager(options: ConstructorParameters<typeof RoomManager>[0] = {}): RoomManager {
  const rooms = new RoomManager({ seed: () => 7, ...options });
  open.push(rooms);
  return rooms;
}

/** A room of `players` players at `mission` (Ana first), accounts by name. */
function table(
  rooms: RoomManager,
  mission: string,
  players = 3,
  accountOf: Record<string, string> = {},
) {
  const created = unwrap(
    rooms.create('Ana', 's0', 'ip', {
      game: GAME,
      config: { players, mission },
      ...(accountOf.Ana && { userId: accountOf.Ana }),
    }),
  );
  for (let i = 1; i < players; i++) {
    unwrap(rooms.join(created.room.code, NAMES[i]!, `s${i}`, accountOf[NAMES[i]!]));
  }
  return created.room as Room<BombBustersState>;
}

const game = (room: Room<BombBustersState>): GameState => {
  if (room.game.phase === 'waiting') throw new Error('not dealt yet');
  return room.game;
};

/** Plays the setup tokens (the first legal one each), so the mission is played. */
function settle(rooms: RoomManager, room: Room<BombBustersState>) {
  while (game(room).phase === 'info') {
    const seat = game(room).turn!;
    const [token] = legalMoves(game(room), seat);
    unwrap(rooms.move(room as Room, seat, token!));
  }
}

const random = (start: number) => {
  let x = start;
  return () => (x = (x * 48271) % 2147483647) / 2147483647;
};

describe('the lobby and the registry take the first box', () => {
  const registry = createRegistry();
  const mission = (over: Partial<MissionRecord> = {}): MissionRecord => ({
    v: 1,
    mission: 'm1',
    seat: 'p2',
    result: 'lost',
    reason: 'red-wire',
    players: 3,
    others: ['Ana', 'Cy'],
    captain: 'Ana',
    at: 1_700_000_000_000,
    ...over,
  });

  it('accepts missions 9 to 19 for 2 to 5 players, and still refuses mission 31', () => {
    const rooms = manager();
    let n = 0;
    for (const players of [2, 3, 4, 5]) {
      for (let m = 9; m <= 19; m++) {
        const made = unwrap(
          rooms.create('Ana', `lobby${n++}`, `ip${n}`, {
            game: GAME,
            config: { players, mission: `m${m}` },
          }),
        );
        expect(made.room.config).toMatchObject({ players, mission: `m${m}` });
      }
    }
    const refused = rooms.create('Ana', 'no31', 'ip-31', {
      game: GAME,
      config: { players: 3, mission: 'm31' },
    });
    expect(refused).toMatchObject({ ok: false, error: 'bad-request' });
  });

  it('imports the new missions with each end reason the box added, and no other', () => {
    const entry = registry.get(GAME)!;
    for (const [m, reason] of [
      ['m9', 'locked'],
      ['m16', 'locked'],
      ['m10', 'time'],
      ['m14', 'rookie'],
      ['m18', 'detonator'],
      ['m13', 'red-wire'],
    ] as const) {
      expect(entry.importRecord!(mission({ mission: m, reason, at: 5 }))?.key).toBe(`${m}:p2:5`);
    }
    expect(
      entry.importRecord!(mission({ mission: 'm17', result: 'won', reason: 'defused' })),
    ).toBeTruthy();
    expect(entry.importRecord!(mission({ mission: 'm31' as never }))).toBeUndefined();
    expect(entry.importRecord!(mission({ reason: 'boom' as never }))).toBeUndefined();
  });
});

describe('the Mission record of the box', () => {
  /** A fresh in-memory account store: the game's end writes one row per signed-in player. */
  const accountsOn = (c: Clock) =>
    manager({
      store: new SqliteMatchStore(openDatabase(':memory:')),
      now: c.now,
    });

  it('writes a time-out of mission 10 for each signed-in seat, once, from the scheduler', () => {
    const c = clock();
    const rooms = accountsOn(c);
    const room = table(rooms, 'm10', 3, { Ana: 'u-ana', Ben: 'u-ben' });
    settle(rooms, room);
    const timer = game(room).missionData.timer!;
    expect(timer.running).toBe(true);
    expect(timer.leftMs).toBe(15 * MINUTE);
    c.at += 14 * MINUTE;
    expect(rooms.runDue(room as Room)).toHaveLength(0);
    expect(game(room).phase).toBe('playing');
    c.at += MINUTE;
    expect(rooms.runDue(room as Room)).toHaveLength(1);
    expect(game(room).ended).toEqual({ won: false, reason: 'time' });
    const ana = rooms.flightLog('u-ana', GAME) as MissionRecord[];
    expect(ana).toHaveLength(1);
    expect(ana[0]).toMatchObject({ mission: 'm10', result: 'lost', reason: 'time', seat: 'p1' });
    expect((rooms.flightLog('u-ben', GAME) as MissionRecord[])[0]).toMatchObject({
      reason: 'time',
      seat: 'p2',
    });
    // Nothing more is due, and nothing is written twice.
    expect(rooms.runDue(room as Room)).toHaveLength(0);
    expect(rooms.flightLog('u-ana', GAME)).toHaveLength(1);
  });

  it('writes a mission 9 lost to a locked value with the reason "locked"', () => {
    // A seed where the Captain holds a value the Sequence card still locks.
    for (let seed = 1; seed < 200; seed++) {
      const rooms = manager({
        store: new SqliteMatchStore(openDatabase(':memory:')),
        seed: () => seed,
      });
      const room = table(rooms, 'm9', 3, { Ana: 'u-ana' });
      settle(rooms, room);
      const state = game(room);
      const locked = lockedValues(state);
      const turn = state.turn!;
      const cut = legalMoves(state, turn).find(
        (m): m is DualCutMove => m.type === 'dual-cut' && locked.includes(m.value as number),
      );
      if (!cut) {
        rooms.close();
        continue;
      }
      unwrap(rooms.move(room as Room, turn, cut));
      expect(game(room).ended).toEqual({ won: false, reason: 'locked' });
      const record = (rooms.flightLog('u-ana', GAME) as MissionRecord[])[0]!;
      expect(record).toMatchObject({ mission: 'm9', result: 'lost', reason: 'locked' });
      return;
    }
    throw new Error('no mission 9 deal with a locked value to name');
  });
});

describe('the timer on the server (mission 10)', () => {
  it('pauses while a seat is empty and goes on with the time kept when someone sits', () => {
    const c = clock();
    const rooms = manager({ now: c.now });
    const room = table(rooms, 'm10', 3);
    settle(rooms, room);
    c.at += 2 * MINUTE;
    // Ben closes the room for good: his seat is held, the clock stops.
    rooms.leave('s1');
    expect(game(room).held).toEqual(['p2']);
    expect(game(room).missionData.timer).toMatchObject({ running: false, leftMs: 13 * MINUTE });
    // A long time passes while the seat is empty: nothing is due.
    c.at += 60 * MINUTE;
    expect(rooms.runDue(room as Room)).toHaveLength(0);
    expect(game(room).phase).toBe('playing');
    unwrap(rooms.join(room.code, 'Di', 's9'));
    expect(game(room).held).toEqual([]);
    expect(game(room).missionData.timer).toMatchObject({ running: true });
    c.at += 12 * MINUTE;
    expect(rooms.runDue(room as Room)).toHaveLength(0);
    c.at += MINUTE;
    expect(rooms.runDue(room as Room)).toHaveLength(1);
    expect(game(room).ended).toEqual({ won: false, reason: 'time' });
  });

  it('a move after the deadline finds the mission over', () => {
    const c = clock();
    const rooms = manager({ now: c.now });
    const room = table(rooms, 'm10', 3);
    settle(rooms, room);
    // A move prepared before the deadline, sent after it.
    const next = agentMove(room.game, random(3));
    c.at += 16 * MINUTE;
    // The handler runs what is due before each move: the mission is over, the move is refused.
    expect(rooms.runDue(room as Room)).toHaveLength(1);
    expect(rooms.move(room as Room, next.by as SeatId, next.move).ok).toBe(false);
    expect(game(room).ended).toEqual({ won: false, reason: 'time' });
  });

  it('gives 12 minutes to 2 players', () => {
    const rooms = manager({ now: clock().now });
    const room = table(rooms, 'm10', 2);
    settle(rooms, room);
    expect(game(room).missionData.timer!.lengthMs).toBe(12 * MINUTE);
  });

  it('expires at once on a restart when the deadline passed while the server was down', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'bomb-box1-'));
    dirs.push(dir);
    const file = path.join(dir, 'rooms.sqlite');
    const c = clock();
    const first = manager({ store: new SqliteMatchStore(file), now: c.now });
    const room = table(first, 'm10', 3);
    settle(first, room);
    const matchId = room.match.id;
    const code = room.code;
    first.save(room as Room);
    first.flush();
    first.close();
    open.splice(open.indexOf(first), 1);

    // 20 minutes pass with no server; the match is rebuilt from its log and its deadline is past.
    c.at += 20 * MINUTE;
    const store = new SqliteMatchStore(file);
    const second = manager({ store, now: c.now });
    const again = second.get(code)! as unknown as Room<BombBustersState>;
    expect(again.match.id).toBe(matchId);
    expect(game(again).phase).toBe('playing');
    expect(second.runDue(again as Room)).toHaveLength(1);
    expect(game(again).ended).toEqual({ won: false, reason: 'time' });
  });

  it('keeps the same deadline through a restart: the log rebuilds the clock, not the wall time', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'bomb-box1-'));
    dirs.push(dir);
    const file = path.join(dir, 'rooms.sqlite');
    const c = clock();
    const first = manager({ store: new SqliteMatchStore(file), now: c.now });
    const room = table(first, 'm10', 3);
    settle(first, room);
    const deadline = (game(room) as unknown as { missionSecret: { timer: { deadline: number } } })
      .missionSecret.timer.deadline;
    expect(deadline).toBe(c.at + 15 * MINUTE);
    const matchId = room.match.id;
    first.save(room as Room);
    first.flush();
    first.close();
    open.splice(open.indexOf(first), 1);

    const store = new SqliteMatchStore(file);
    const { definition } = createRegistry().get(GAME)!;
    const restored = restoreMatch(definition, store.loadMatch(matchId)!)!;
    expect((restored.state as unknown as GameState).missionSecret.timer).toEqual({ deadline });
    store.close();
  });
});

describe('every mission of the box survives a restart (state rebuilt from its log)', () => {
  const missions = ['m9', 'm10', 'm11', 'm12', 'm13', 'm14', 'm15', 'm16', 'm17', 'm18', 'm19'];
  it.each(missions)('%s: the rebuilt match equals the live one, at several points', (mission) => {
    for (const players of [2, 4]) {
      const dir = mkdtempSync(path.join(tmpdir(), 'bomb-box1-'));
      dirs.push(dir);
      const file = path.join(dir, 'rooms.sqlite');
      const c = clock();
      const rooms = manager({ store: new SqliteMatchStore(file), now: c.now });
      const room = table(rooms, mission, players);
      const next = random(players * 31);
      const { definition } = createRegistry().get(GAME)!;
      for (let step = 0; step < 60 && room.game.phase !== 'over'; step++) {
        // A turn the agent cannot begin (mission 10, no one snipped): the clock moves on.
        const move = agentMove(room.game, next);
        unwrap(rooms.move(room as Room, move.by as SeatId, move.move));
        if (step % 15 === 0) {
          rooms.save(room as Room);
          rooms.flush();
          const store = new SqliteMatchStore(file);
          const restored = restoreMatch(definition, store.loadMatch(room.match.id)!)!;
          expect(restored.state).toEqual(room.game);
          expect(restored.version).toBe(room.match.version);
          store.close();
        }
      }
      rooms.close();
      open.splice(open.indexOf(rooms), 1);
    }
  });
});

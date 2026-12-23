// Bomb Busters 06: the import key of each game's record, the Mission record the server keeps per
// account (written when a mission ends, imported from a device), and the lobby's bad configs.
import {
  nextCaptain,
  type BombBustersState,
  type GameState,
  type MissionRecord,
  type SeatId,
} from '@bomb-busters/rules';
import { agentMove } from '@bomb-busters/rules/random-play';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { accounts } from './accounts';
import { createRegistry } from './games';
import { mockGoogleSignIn } from './google-test';
import { RoomManager, type Room } from './rooms';
import { openDatabase, SqliteMatchStore } from './store';
import { SkyRooms, startTestServer } from './test-server';

const SECRET = 'test-secret-that-is-long-enough-for-better-auth-0123456789';
const GAME = 'bomb-busters';
afterEach(() => vi.restoreAllMocks());

const unwrap = <T>(result: { ok: true; value: T } | { ok: false; error: unknown }): T => {
  if (!result.ok) throw new Error(`refused: ${String(result.error)}`);
  return result.value;
};

const mission = (over: Partial<MissionRecord> = {}): MissionRecord => ({
  v: 1,
  mission: 'm1',
  seat: 'p2',
  result: 'won',
  reason: 'defused',
  players: 3,
  others: ['Ana', 'Cy'],
  captain: 'Ana',
  at: 1_700_000_000_000,
  ...over,
});

/** A room of `players` created by Ana (account `ana`) with Ben (account `ben`) and guests. */
function table(rooms: RoomManager, players = 3, accountOf: Record<string, string> = {}) {
  const names = ['Ana', 'Ben', 'Cy', 'Di', 'Eli'];
  const created = unwrap(
    rooms.create('Ana', 's0', 'ip', {
      game: GAME,
      config: { players, mission: 'm1' },
      ...(accountOf.Ana && { userId: accountOf.Ana }),
    }),
  );
  for (let i = 1; i < players; i++) {
    unwrap(rooms.join(created.room.code, names[i]!, `s${i}`, accountOf[names[i]!]));
  }
  return created.room as Room<BombBustersState>;
}

function playOut(rooms: RoomManager, room: Room<BombBustersState>, start = 17) {
  let x = start;
  const random = () => (x = (x * 48271) % 2147483647) / 2147483647;
  for (let step = 0; step < 2_000 && room.game.phase !== 'over'; step++) {
    const next = agentMove(room.game, random);
    unwrap(rooms.move(room as Room, next.by as SeatId, next.move));
  }
  expect(room.game.phase).toBe('over');
}

describe('the registry import keys', () => {
  const registry = createRegistry();

  it("Bomb Busters' key is <mission>:<seat>:<at>", () => {
    const entry = registry.get(GAME)!;
    expect(entry.importRecord!(mission())?.key).toBe('m1:p2:1700000000000');
    expect(entry.importRecord!(mission({ mission: 'm8', seat: 'p5', at: 42 }))?.key).toBe(
      'm8:p5:42',
    );
    expect(entry.importRecord!(mission({ mission: 'dev', seat: 'p1', at: 7 }))?.key).toBe(
      'dev:p1:7',
    );
    expect(entry.importRecord!(mission({ at: 99 }))?.at).toBe(99);
  });

  it("Sky Team's key stays scenario:seat:at, so no stored key changes", () => {
    const entry = registry.get('sky-team')!;
    const record = {
      v: 1,
      scenario: 'yul-green',
      seat: 'pilot',
      partner: 'Ben',
      abilities: [],
      result: 'won',
      reasons: [],
      rounds: 7,
      at: 1_700_000_000_000,
    };
    expect(entry.importRecord!(record)?.key).toBe('yul-green:pilot:1700000000000');
    expect(
      entry.importRecord!({ ...record, seat: 'copilot', at: 5, scenario: 'bud-red' })?.key,
    ).toBe('bud-red:copilot:5');
  });

  it('refuses records that are not valid', () => {
    const entry = registry.get(GAME)!;
    for (const bad of [
      null,
      'x',
      {},
      mission({ v: 2 as 1 }),
      mission({ mission: 'm20' as never }),
      mission({ seat: 'p6' as never }),
      mission({ result: 'draw' as never }),
      mission({ reason: 'boom' as never }),
      mission({ players: 6 }),
      mission({ others: ['a', 'b', 'c', 'd', 'e'] }),
      mission({ others: ['x'.repeat(41)] }),
      mission({ at: 0 }),
      mission({ at: 1.5 }),
    ]) {
      expect(entry.importRecord!(bad)).toBeUndefined();
    }
    // A Sky Team record is not a Bomb Busters one, and the other way round.
    expect(registry.get('sky-team')!.importRecord!(mission())).toBeUndefined();
  });
});

describe('the lobby refuses a bad config on room:create', () => {
  const bad = [
    { players: 1 },
    { players: 6 },
    { players: 2.5 },
    { players: '3' },
    { mission: 'm20' },
    { mission: 3 },
    { players: 3, mission: 'nope' },
  ];
  it.each(bad)('%j', (config) => {
    const rooms = new RoomManager({ seed: () => 7 });
    try {
      expect(rooms.create('Ana', 's0', 'ip', { game: GAME, config })).toEqual({
        ok: false,
        error: 'bad-request',
      });
    } finally {
      rooms.close();
    }
  });

  it('accepts every player count and mission, and `dev` as is', () => {
    const rooms = new RoomManager({ seed: () => 7 });
    try {
      let n = 0;
      for (const players of [2, 3, 4, 5]) {
        for (const mission of ['dev', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8']) {
          const made = unwrap(
            rooms.create('Ana', `lobby${n++}`, `ip${n}`, {
              game: GAME,
              config: { players, mission },
            }),
          );
          expect(made.room.config).toMatchObject({ players, mission });
        }
      }
      // The lobby may leave both out: the schema's defaults (2 players, `dev`).
      expect(
        unwrap(rooms.create('Ana', 'last', 'ip-last', { game: GAME })).room.config,
      ).toMatchObject({ players: 2, mission: 'dev' });
    } finally {
      rooms.close();
    }
  });
});

describe('the Mission record per account', () => {
  it('writes one entry per signed-in player, from their own seat, and none for a guest', () => {
    const rooms = new RoomManager({
      store: new SqliteMatchStore(openDatabase(':memory:')),
      seed: () => 7,
    });
    const room = table(rooms, 3, { Ana: 'u-ana', Ben: 'u-ben' });
    playOut(rooms, room);
    const { captain, ended } = room.game as GameState;
    const ana = rooms.flightLog('u-ana', GAME) as MissionRecord[];
    const ben = rooms.flightLog('u-ben', GAME) as MissionRecord[];
    expect(ana).toHaveLength(1);
    expect(ben).toHaveLength(1);
    expect(ana[0]).toMatchObject({
      v: 1,
      mission: 'm1',
      seat: 'p1',
      players: 3,
      result: ended!.won ? 'won' : 'lost',
      reason: ended!.reason,
      others: ['Ben', 'Cy'],
    });
    expect(ben[0]).toMatchObject({ seat: 'p2', others: ['Ana', 'Cy'] });
    // The Captain: null for the Captain's own record, their name for the others'.
    const names: Record<string, string> = { p1: 'Ana', p2: 'Ben', p3: 'Cy' };
    expect(ana[0]!.captain).toBe(captain === 'p1' ? null : names[captain]);
    expect(ben[0]!.captain).toBe(captain === 'p2' ? null : names[captain]);
    // Cy is a guest; nobody else's entries show up; another game has none.
    expect(rooms.flightLog('u-cy', GAME)).toEqual([]);
    expect(rooms.flightLog('u-ana', 'sky-team')).toEqual([]);
    rooms.close();
  });

  it('keeps one entry per mission played, newest first, and the Captain rotates', () => {
    const rooms = new RoomManager({
      store: new SqliteMatchStore(openDatabase(':memory:')),
      seed: () => 7,
      now: (() => {
        let t = 1_000;
        return () => (t += 1_000);
      })(),
    });
    const room = table(rooms, 3, { Ana: 'u-ana' });
    playOut(rooms, room);
    const first = room.match.id;
    const lastCaptain = (room.game as { captain: SeatId }).captain;
    for (const seat of ['p1', 'p2', 'p3']) {
      unwrap(rooms.requestRematch(room as Room, first, seat, { mission: 'm2' }));
    }
    expect(room.game).toMatchObject({ mission: 'm2' });
    expect((room.game as { captain: SeatId }).captain).toBe(
      nextCaptain(['p1', 'p2', 'p3'], lastCaptain),
    );
    playOut(rooms, room, 29);
    const log = rooms.flightLog('u-ana', GAME) as MissionRecord[];
    expect(log.map((r) => r.mission)).toEqual(['m2', 'm1']);
    expect(log[0]!.at).toBeGreaterThan(log[1]!.at);
    rooms.close();
  });

  it("imports a device's missions once, skips invalid ones, adds none twice", () => {
    const rooms = new RoomManager({
      store: new SqliteMatchStore(openDatabase(':memory:')),
    });
    const local = [
      mission({ at: 100 }),
      mission({ at: 200, result: 'lost', reason: 'red-wire', mission: 'm3' }),
      { junk: true },
    ];
    expect(rooms.importFlightLog('u-ana', GAME, local)).toBe(2);
    // A second device with one of the same missions (same mission, seat and end time) and a new one.
    rooms.importFlightLog('u-ana', GAME, [mission({ at: 100 }), mission({ at: 300 })]);
    expect((rooms.flightLog('u-ana', GAME) as MissionRecord[]).map((r) => r.at)).toEqual([
      300, 200, 100,
    ]);
    // The same time on another seat or mission is another mission.
    rooms.importFlightLog('u-ana', GAME, [
      mission({ at: 100, seat: 'p3' }),
      mission({ at: 100, mission: 'm2' }),
    ]);
    expect(rooms.flightLog('u-ana', GAME)).toHaveLength(5);
    expect(rooms.flightLog('u-ben', GAME)).toEqual([]);
    // A Bomb Busters record does not go into Sky Team's log.
    expect(rooms.importFlightLog('u-ana', 'sky-team', [mission()])).toBe(0);
    expect(rooms.flightLog('u-ana', 'sky-team')).toEqual([]);
    rooms.close();
  });

  it('serves it over HTTP to its own account only, and takes an import', async () => {
    const database = openDatabase(':memory:');
    const rooms = new SkyRooms({ store: new SqliteMatchStore(database), seed: () => 7 });
    const signInWithGoogle = mockGoogleSignIn();
    const server = await startTestServer(rooms, {
      sweepIntervalMs: 0,
      accounts: accounts({
        database,
        secret: SECRET,
        baseURL: 'http://localhost',
        google: { clientId: 'id', clientSecret: 'secret' },
      }),
    });
    try {
      const ana = await signInWithGoogle(server.url, 'ana@example.com');
      const ben = await signInWithGoogle(server.url, 'ben@example.com');
      const post = (cookie: string | undefined, body: unknown) =>
        fetch(`${server.url}/api/flight-log/import`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', ...(cookie && { cookie }) },
          body: JSON.stringify(body),
        });
      const get = (cookie?: string) =>
        fetch(`${server.url}/api/flight-log?game=${GAME}`, {
          ...(cookie && { headers: { cookie } }),
        });

      expect((await post(undefined, { game: GAME, records: [mission()] })).status).toBe(401);
      const done = await post(ana, { game: GAME, records: [mission(), { junk: 1 }] });
      expect(done.status).toBe(200);
      expect(await done.json()).toEqual({ imported: 1 });
      // The same device again adds nothing.
      await post(ana, { game: GAME, records: [mission()] });
      expect(await (await get(ana)).json()).toEqual([mission()]);
      expect(await (await get(ben)).json()).toEqual([]);
      expect((await get()).status).toBe(401);
      expect((await post(ana, { game: 'nope', records: [] })).status).toBe(400);
    } finally {
      await server.close();
    }
  });
});

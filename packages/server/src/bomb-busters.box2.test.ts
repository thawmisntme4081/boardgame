// Bomb Busters 08 (missions 20-30) on the server: the lobby and the
// Mission record's new missions and end reasons, the record written when mission 28 is lost to
// Captain Careless and mission 23 to the value of its 4 wires, and every mission rebuilt from its
// log (also while a seat is awaited).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  cutFourValue,
  legalMoves,
  missionWaitsFor,
  slotAt,
  wireId,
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
const NEW_MISSIONS = Array.from({ length: 11 }, (_, i) => `m${20 + i}`);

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

const random = (start: number) => {
  let x = start;
  return () => (x = (x * 48271) % 2147483647) / 2147483647;
};

/** The ids of the uncut wires of `seat`, stand after stand. */
const uncutWires = (state: GameState, seat: SeatId) =>
  state.stands[seat]!.flatMap((stand, s) =>
    stand.flatMap((slot, p) => (slot.status === 'uncut' ? [wireId(seat, s + 1, p + 1)] : [])),
  );

/** The moves of whoever is awaited or has the turn, until the mission is being played. */
function settle(rooms: RoomManager, room: Room<BombBustersState>) {
  const next = random(5);
  while (game(room).phase === 'info') {
    const move = agentMove(room.game, next);
    unwrap(rooms.move(room as Room, move.by as SeatId, move.move));
  }
}

describe('the lobby and the registry take the second box', () => {
  const registry = createRegistry();
  const record = (over: Partial<MissionRecord> = {}): MissionRecord => ({
    v: 1,
    mission: 'm20',
    seat: 'p2',
    result: 'lost',
    reason: 'red-wire',
    players: 3,
    others: ['Ana', 'Cy'],
    captain: 'Ana',
    at: 1_700_000_000_000,
    ...over,
  });

  it('accepts missions 20 to 30 for 2 to 5 players, and still refuses mission 43', () => {
    const rooms = manager();
    let n = 0;
    for (const players of [2, 3, 4, 5]) {
      for (const mission of NEW_MISSIONS) {
        const made = unwrap(
          rooms.create('Ana', `lobby${n++}`, `ip${n}`, {
            game: GAME,
            config: { players, mission },
          }),
        );
        expect(made.room.config).toMatchObject({ players, mission });
      }
    }
    for (const mission of ['m43', 'm0', 'm200']) {
      const refused = rooms.create('Ana', `no-${mission}`, `ip-${mission}`, {
        game: GAME,
        config: { players: 3, mission },
      });
      expect(refused, mission).toMatchObject({ ok: false, error: 'bad-request' });
    }
  });

  it('imports the new missions with each end reason, and no mission 43', () => {
    const entry = registry.get(GAME)!;
    for (const mission of NEW_MISSIONS) {
      for (const reason of [
        'careless',
        'locked',
        'detonator',
        'red-wire',
        'yellow-shot',
        'time',
      ] as const) {
        expect(entry.importRecord!(record({ mission: mission as never, reason, at: 5 }))?.key).toBe(
          `${mission}:p2:5`,
        );
      }
    }
    expect(
      entry.importRecord!(record({ mission: 'm28' as never, result: 'won', reason: 'defused' })),
    ).toBeTruthy();
    expect(entry.importRecord!(record({ mission: 'm43' as never }))).toBeUndefined();
    expect(entry.importRecord!(record({ reason: 'boom' as never }))).toBeUndefined();
  });
});

describe('the Mission record of the box', () => {
  const accountsOn = (seed: number) =>
    manager({ store: new SqliteMatchStore(openDatabase(':memory:')), seed: () => seed });

  it('writes a mission 28 lost to Captain Careless with the reason "careless"', () => {
    for (let seed = 1; seed < 200; seed++) {
      const rooms = accountsOn(seed);
      const room = table(rooms, 'm28', 3, { Ana: 'u-ana' });
      settle(rooms, room);
      const state = game(room);
      const turn = state.turn!;
      // The Captain's own failed Dual Cut (a blue wire of another value pointed at).
      if (state.characters[turn]!.role !== 'careless') {
        rooms.close();
        open.splice(open.indexOf(rooms), 1);
        continue;
      }
      const wrong = legalMoves(state, turn).find(
        (m): m is DualCutMove =>
          m.type === 'dual-cut' &&
          slotAt(state, m.target)!.slot.face !== String(m.value) &&
          !slotAt(state, m.target)!.slot.face.endsWith('.5'),
      );
      if (!wrong) {
        rooms.close();
        open.splice(open.indexOf(rooms), 1);
        continue;
      }
      unwrap(rooms.move(room as Room, turn, wrong));
      expect(game(room).ended).toEqual({ won: false, reason: 'careless' });
      const records = rooms.flightLog('u-ana', GAME) as MissionRecord[];
      expect(records).toHaveLength(1);
      expect(records[0]).toMatchObject({ mission: 'm28', result: 'lost', reason: 'careless' });
      return;
    }
    throw new Error('no mission 28 deal where the Captain may fail a cut');
  });

  it('writes a mission 23 lost to naming the value of the 4 wires with the reason "locked"', () => {
    for (let seed = 1; seed < 300; seed++) {
      const rooms = accountsOn(seed);
      const room = table(rooms, 'm23', 3, { Ana: 'u-ana' });
      settle(rooms, room);
      const state = game(room);
      const turn = state.turn!;
      const value = cutFourValue(state);
      const own = uncutWires(state, turn).find(
        (w) => slotAt(state, w)!.slot.face === String(value),
      );
      const target = state.seats
        .filter((seat) => seat !== turn)
        .flatMap((seat) => uncutWires(state, seat))[0];
      if (value === null || !own || !target) {
        rooms.close();
        open.splice(open.indexOf(rooms), 1);
        continue;
      }
      unwrap(rooms.move(room as Room, turn, { type: 'dual-cut', target, value, own }));
      expect(game(room).ended).toEqual({ won: false, reason: 'locked' });
      const record = (rooms.flightLog('u-ana', GAME) as MissionRecord[])[0]!;
      expect(record).toMatchObject({ mission: 'm23', result: 'lost', reason: 'locked' });
      return;
    }
    throw new Error('no mission 23 deal where the Captain holds the forbidden value');
  });
});

describe('every mission of the box survives a restart (state rebuilt from its log)', () => {
  it.each(NEW_MISSIONS)(
    '%s: the rebuilt match equals the live one, also while a seat is awaited',
    (mission) => {
      let waited = false;
      const waiting = ['m22', 'm27', 'm29'].includes(mission);
      for (const players of [2, 4]) {
        // A waiting mission is tried with other agents until a game reaches its waiting moment.
        let reached = false;
        for (let start = 1; start <= (waiting ? 12 : 1) && !reached; start++) {
          const dir = mkdtempSync(path.join(tmpdir(), 'bomb-box2-'));
          dirs.push(dir);
          const file = path.join(dir, 'rooms.sqlite');
          const rooms = manager({ store: new SqliteMatchStore(file) });
          const room = table(rooms, mission, players);
          const next = random(players * 31 + start);
          const { definition } = createRegistry().get(GAME)!;
          const check = () => {
            rooms.save(room as Room);
            rooms.flush();
            const store = new SqliteMatchStore(file);
            const restored = restoreMatch(definition, store.loadMatch(room.match.id)!)!;
            expect(restored.state).toEqual(room.game);
            expect(restored.version).toBe(room.match.version);
            store.close();
          };
          for (let step = 0; step < 80 && room.game.phase !== 'over'; step++) {
            const move = agentMove(room.game, next);
            unwrap(rooms.move(room as Room, move.by as SeatId, move.move));
            // Every 15 moves, and at each moment a mission module waits for a seat.
            const awaited = room.game.phase !== 'waiting' && missionWaitsFor(room.game) !== null;
            if (awaited) reached = waited = true;
            if (step % 15 === 0 || awaited) check();
          }
          rooms.close();
          open.splice(open.indexOf(rooms), 1);
        }
      }
      if (waiting) expect(waited).toBe(true);
    },
    60_000,
  );

  it('keeps a mission 29 hand and the card put down through a restart', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'bomb-box2-'));
    dirs.push(dir);
    const file = path.join(dir, 'rooms.sqlite');
    const rooms = manager({ store: new SqliteMatchStore(file) });
    const room = table(rooms, 'm29', 3);
    const next = random(9);
    for (let step = 0; step < 200 && game(room).missionSecret.guessing?.down == null; step++) {
      const move = agentMove(room.game, next);
      unwrap(rooms.move(room as Room, move.by as SeatId, move.move));
    }
    const down = game(room).missionSecret.guessing!.down;
    expect(down).not.toBeNull();
    const hands = structuredClone(game(room).missionSecret.guessing!.hands);
    rooms.save(room as Room);
    rooms.flush();
    const store = new SqliteMatchStore(file);
    const { definition } = createRegistry().get(GAME)!;
    const restored = restoreMatch(definition, store.loadMatch(room.match.id)!)!;
    const secret = (restored.state as GameState).missionSecret.guessing!;
    expect(secret.down).toBe(down);
    expect(secret.hands).toEqual(hands);
    store.close();
  });
});

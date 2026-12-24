// Bomb Busters 09 (missions 31-42) on the server: the lobby (mission 34 refused for 2 players with its own
// code, `mission-needs-3`), the Mission record's new missions and end reasons, and every mission rebuilt from
// its log (also while a seat is awaited: the pick steps).
import {
  MISSION_IDS,
  missionWaitsFor,
  type BombBustersState,
  type GameState,
  type MissionRecord,
  type SeatId,
} from '@bomb-busters/rules';
import { agentMove } from '@bomb-busters/rules/random-play';
import { afterEach, describe, expect, it } from 'vitest';
import { createRegistry } from './games';
import { RoomManager, restoreMatch, type Room } from './rooms';
import { SqliteMatchStore, openDatabase } from './store';

const GAME = 'bomb-busters';
const BOX_3_IDS = MISSION_IDS.filter((id) => /^m(3[1-9]|4[0-2])$/.test(id));
const NAMES = ['Ana', 'Ben', 'Cy', 'Di', 'Eli'];

const unwrap = <T>(result: { ok: true; value: T } | { ok: false; error: unknown }): T => {
  if (!result.ok) throw new Error(`refused: ${String(result.error)}`);
  return result.value;
};

const open: RoomManager[] = [];
afterEach(() => {
  for (const rooms of open.splice(0)) rooms.close();
});

function manager(options: ConstructorParameters<typeof RoomManager>[0] = {}): RoomManager {
  const rooms = new RoomManager({ seed: () => 7, ...options });
  open.push(rooms);
  return rooms;
}

function table(rooms: RoomManager, mission: string, players = 3) {
  const created = unwrap(
    rooms.create('Ana', 's0', 'ip', { game: GAME, config: { players, mission } }),
  );
  for (let i = 1; i < players; i++) unwrap(rooms.join(created.room.code, NAMES[i]!, `s${i}`));
  return created.room as Room<BombBustersState>;
}

const game = (room: Room<BombBustersState>): GameState => {
  if (room.game.phase === 'waiting') throw new Error('not dealt yet');
  return room.game;
};

describe('the lobby and the registry take the third box', () => {
  const registry = createRegistry();
  const record = (over: Partial<MissionRecord> = {}): MissionRecord => ({
    v: 1,
    mission: 'm31',
    seat: 'p2',
    result: 'lost',
    reason: 'red-wire',
    players: 3,
    others: ['Ana', 'Cy'],
    captain: 'Ana',
    at: 1_700_000_000_000,
    ...over,
  });

  it('accepts missions 31 to 42 for 2 to 5 players, mission 34 from 3', () => {
    const rooms = manager();
    let n = 0;
    for (const players of [2, 3, 4, 5]) {
      for (const mission of BOX_3_IDS) {
        if (mission === 'm34' && players === 2) continue;
        const made = unwrap(
          rooms.create('Ana', `lobby${n++}`, `ip${n}`, {
            game: GAME,
            config: { players, mission },
          }),
        );
        expect(made.room.config).toMatchObject({ players, mission });
      }
    }
  });

  it('refuses mission 34 for 2 players with its own code (mission-needs-3)', () => {
    const rooms = manager();
    const refused = rooms.create('Ana', 's', 'ip', {
      game: GAME,
      config: { players: 2, mission: 'm34' },
    });
    expect(refused).toMatchObject({ ok: false, error: 'mission-needs-3' });
    expect(
      rooms.create('Ana', 's2', 'ip2', { game: GAME, config: { players: 3, mission: 'm34' } }).ok,
    ).toBe(true);
  });

  it('refuses a mission past the box', () => {
    const refused = manager().create('Ana', 's', 'ip', {
      game: GAME,
      config: { players: 3, mission: 'm43' },
    });
    expect(refused).toMatchObject({ ok: false, error: 'bad-request' });
  });

  it('imports missions 31 to 42 with each end reason, and the new ones (flipped, tripwires)', () => {
    const entry = registry.get(GAME)!;
    for (const mission of BOX_3_IDS) {
      for (const reason of ['red-wire', 'detonator', 'locked', 'flipped', 'tripwires'] as const) {
        expect(entry.importRecord!(record({ mission, reason, at: 5 }))?.key).toBe(
          `${mission}:p2:5`,
        );
      }
    }
    expect(
      entry.importRecord!(record({ mission: 'm42', result: 'won', reason: 'defused' })),
    ).toBeTruthy();
    expect(entry.importRecord!(record({ mission: 'm43' as never }))).toBeUndefined();
  });
});

describe('every mission of the box is rebuilt from its log', () => {
  it.each(BOX_3_IDS)('%s: a restart at the first awaited seat and later', (mission) => {
    const store = new SqliteMatchStore(openDatabase(':memory:'));
    const rooms = manager({ store, seed: () => 11 });
    const room = table(rooms, mission, 4);
    let x = 3;
    const random = () => (x = (x * 48271) % 2147483647) / 2147483647;
    const registryEntry = createRegistry().get(GAME)!;
    for (let step = 0; step < 30 && game(room).phase !== 'over'; step++) {
      const wait = missionWaitsFor(game(room));
      if (wait || step === 29) {
        rooms.flush();
        const restored = restoreMatch(registryEntry.definition, store.loadMatch(room.match.id)!);
        expect(restored!.state).toEqual(room.game);
        expect(missionWaitsFor(restored!.state as GameState)).toEqual(wait);
      }
      const next = agentMove(room.game, random);
      unwrap(rooms.move(room as Room, next.by as SeatId, next.move));
    }
  });
});

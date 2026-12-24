// Bomb Busters 07, mission 19 ("In the Belly of the Beast") on the server: the lobby and the
// registry, the Mission record of a loss by time after the surprise, and the popups across a
// restart (an open popup keeps waiting, the surprise opens on a load after its moment, the final
// deadline loses the mission). Over sockets: `bomb-busters.box1.socket.test.ts`.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  legalMoves,
  type BombBustersState,
  type GameState,
  type MissionRecord,
  type SeatId,
} from '@bomb-busters/rules';
import { afterEach, describe, expect, it } from 'vitest';
import { createRegistry } from './games';
import { RoomManager, restoreMatch, type Room } from './rooms';
import { openDatabase, SqliteMatchStore } from './store';

const GAME = 'bomb-busters';
const NAMES = ['Ana', 'Ben', 'Cy', 'Di', 'Eli'];
const MINUTE = 60_000;
const ACK = { type: 'ack-popup' } as const;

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

const clock = (at = 1_800_000_000_000) => {
  const c = { at, now: () => c.at };
  return c;
};
type Clock = ReturnType<typeof clock>;

function manager(options: ConstructorParameters<typeof RoomManager>[0] = {}): RoomManager {
  const rooms = new RoomManager({ seed: () => 7, ...options });
  open.push(rooms);
  return rooms;
}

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
const timer = (room: Room<BombBustersState>) => game(room).missionData.timer!;

/** Plays the setup tokens (the first legal one each): the opening popup is then open. */
function settle(rooms: RoomManager, room: Room<BombBustersState>) {
  while (game(room).phase === 'info') {
    const seat = game(room).turn!;
    const [token] = legalMoves(game(room), seat);
    unwrap(rooms.move(room as Room, seat, token!));
  }
}
/** Every seat that has not pressed OK presses it, at the clock's time. */
function ackAll(rooms: RoomManager, room: Room<BombBustersState>) {
  for (const seat of game(room).seats) {
    if (timer(room).popup?.acked.includes(seat)) continue;
    unwrap(rooms.move(room as Room, seat, ACK));
  }
}

/** Saves the room and stops the manager, as a server going down. */
function stop(rooms: RoomManager, room: Room<BombBustersState>) {
  rooms.save(room as Room);
  rooms.flush();
  rooms.close();
  open.splice(open.indexOf(rooms), 1);
}

describe('mission 19 on the server', () => {
  it('is in the lobby for 2 to 5 players, and its record is imported with the reason time', () => {
    const rooms = manager();
    for (const players of [2, 3, 4, 5]) {
      const made = unwrap(
        rooms.create('Ana', `l${players}`, `ip${players}`, {
          game: GAME,
          config: { players, mission: 'm19' },
        }),
      );
      expect(made.room.config).toMatchObject({ players, mission: 'm19' });
    }
    const refused = rooms.create('Ana', 'no31', 'ip31', {
      game: GAME,
      config: { players: 3, mission: 'm31' },
    });
    expect(refused).toMatchObject({ ok: false, error: 'bad-request' });
    const record: MissionRecord = {
      v: 1,
      mission: 'm19',
      seat: 'p2',
      result: 'lost',
      reason: 'time',
      players: 3,
      others: ['Ana', 'Cy'],
      captain: 'Ana',
      at: 5,
    };
    expect(createRegistry().get(GAME)!.importRecord!(record)?.key).toBe('m19:p2:5');
    expect(
      createRegistry().get(GAME)!.importRecord!({ ...record, mission: 'm31' as never }),
    ).toBeUndefined();
  });

  it.each([2, 3, 4, 5])('%i players: a popup opens when the setup tokens are placed', (players) => {
    const c = clock();
    const rooms = manager({ now: c.now });
    const room = table(rooms, 'm19', players);
    expect(game(room).phase).toBe('info');
    settle(rooms, room);
    expect(timer(room)).toEqual({
      lengthMs: 15 * MINUTE,
      leftMs: 15 * MINUTE,
      running: false,
      popup: { id: 'opening', acked: [] },
    });
    // Time passes with the popup open: nothing is due.
    c.at += 60 * MINUTE;
    expect(rooms.runDue(room as Room)).toHaveLength(0);
    ackAll(rooms, room);
    expect(timer(room)).toMatchObject({ running: true, popup: null });
  });

  it('refuses a move other than OK while the popup is open, and OK from a stranger', () => {
    const rooms = manager({ now: clock().now });
    const room = table(rooms, 'm19', 3);
    settle(rooms, room);
    const turn = game(room).turn!;
    expect(rooms.move(room as Room, turn, { type: 'reveal-red' } as never).ok).toBe(false);
    expect(rooms.move(room as Room, 'p4' as SeatId, ACK).ok).toBe(false);
    unwrap(rooms.move(room as Room, 'p1', ACK));
    expect(rooms.move(room as Room, 'p1', ACK).ok).toBe(false);
  });

  it('writes a loss by time for each signed-in seat once: the surprise, then the final deadline', () => {
    const c = clock();
    const rooms = manager({
      store: new SqliteMatchStore(openDatabase(':memory:')),
      now: c.now,
    });
    const room = table(rooms, 'm19', 3, { Ana: 'u-ana', Ben: 'u-ben' });
    settle(rooms, room);
    ackAll(rooms, room);
    // 10 minutes left after 5 minutes: the surprise opens, the mission goes on.
    c.at += 5 * MINUTE - 1;
    expect(rooms.runDue(room as Room)).toHaveLength(0);
    c.at += 1;
    expect(rooms.runDue(room as Room)).toHaveLength(1);
    expect(timer(room)).toMatchObject({ leftMs: 5 * MINUTE, popup: { id: 'surprise' } });
    expect(game(room).phase).toBe('playing');
    // The mission cannot be lost while the surprise is shown, however long it stays.
    c.at += 120 * MINUTE;
    expect(rooms.runDue(room as Room)).toHaveLength(0);
    ackAll(rooms, room);
    c.at += 5 * MINUTE - 1;
    expect(rooms.runDue(room as Room)).toHaveLength(0);
    c.at += 1;
    expect(rooms.runDue(room as Room)).toHaveLength(1);
    expect(game(room).ended).toEqual({ won: false, reason: 'time' });
    const ana = rooms.flightLog('u-ana', GAME) as MissionRecord[];
    expect(ana).toHaveLength(1);
    expect(ana[0]).toMatchObject({ mission: 'm19', result: 'lost', reason: 'time', seat: 'p1' });
    expect((rooms.flightLog('u-ben', GAME) as MissionRecord[])[0]).toMatchObject({
      mission: 'm19',
      reason: 'time',
    });
    expect(rooms.runDue(room as Room)).toHaveLength(0);
    expect(rooms.flightLog('u-ana', GAME)).toHaveLength(1);
  });

  it('pauses while a seat is empty and keeps the OK it pressed, whoever takes the seat (Q70)', () => {
    const c = clock();
    const rooms = manager({ now: c.now });
    const room = table(rooms, 'm19', 3);
    settle(rooms, room);
    unwrap(rooms.move(room as Room, 'p2', ACK));
    rooms.leave('s1');
    expect(game(room).held).toEqual(['p2']);
    unwrap(rooms.move(room as Room, 'p1', ACK));
    unwrap(rooms.move(room as Room, 'p3', ACK));
    // Every other OK is in; the held seat's stays, so the popup is closed but the clock is paused.
    expect(timer(room)).toMatchObject({ popup: null, running: false });
    c.at += 30 * MINUTE;
    expect(rooms.runDue(room as Room)).toHaveLength(0);
    unwrap(rooms.join(room.code, 'Di', 's9'));
    expect(game(room).held).toEqual([]);
    expect(timer(room)).toMatchObject({ running: true, popup: null });
    // Someone new at p2 is not asked again.
    expect(rooms.move(room as Room, 'p2', ACK).ok).toBe(false);
  });
});

describe('mission 19 across a restart', () => {
  const file = () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'bomb-m19-'));
    dirs.push(dir);
    return path.join(dir, 'rooms.sqlite');
  };
  /** A room in the opening popup (`acks` seats pressed OK), saved and stopped. */
  function stopped(c: Clock, db: string, players = 3) {
    const first = manager({ store: new SqliteMatchStore(db), now: c.now });
    const room = table(first, 'm19', players);
    settle(first, room);
    return { first, room, code: room.code, matchId: room.match.id };
  }
  const back = (c: Clock, db: string, code: string) => {
    const rooms = manager({ store: new SqliteMatchStore(db), now: c.now });
    return { rooms, room: rooms.get(code)! as unknown as Room<BombBustersState> };
  };

  it('keeps an open popup waiting, with the OKs already pressed, for as long as the room is kept', () => {
    const c = clock();
    const db = file();
    const { first, room, code } = stopped(c, db);
    unwrap(first.move(room as Room, 'p2', ACK));
    stop(first, room);
    // Idle rooms are swept after 30 minutes: stay inside that.
    c.at += 25 * MINUTE;
    const { rooms, room: again } = back(c, db, code);
    expect(timer(again)).toEqual({
      lengthMs: 15 * MINUTE,
      leftMs: 15 * MINUTE,
      running: false,
      popup: { id: 'opening', acked: ['p2'] },
    });
    expect(rooms.runDue(again as Room)).toHaveLength(0);
    expect(game(again).phase).toBe('playing');
    // The two others press, and the clock starts from now.
    unwrap(rooms.move(again as Room, 'p1', ACK));
    unwrap(rooms.move(again as Room, 'p3', ACK));
    expect(timer(again)).toMatchObject({ running: true, popup: null });
    expect(
      (game(again) as unknown as { missionSecret: { timer: { deadline: number } } }).missionSecret
        .timer.deadline,
    ).toBe(c.at + 15 * MINUTE);
  });

  it('opens the surprise on a restart after the 10-minute moment: the mission is not lost', () => {
    const c = clock();
    const db = file();
    const { first, room, code } = stopped(c, db);
    ackAll(first, room);
    stop(first, room);
    // 25 minutes: past the final deadline of the first clock, but the surprise comes first.
    c.at += 25 * MINUTE;
    const { rooms, room: again } = back(c, db, code);
    expect(game(again).phase).toBe('playing');
    expect(rooms.runDue(again as Room)).toHaveLength(1);
    expect(game(again).phase).toBe('playing');
    expect(game(again).ended).toBeNull();
    expect(timer(again)).toMatchObject({ leftMs: 5 * MINUTE, popup: { id: 'surprise' } });
    // No second moment is due: the surprise stays open until everyone presses.
    expect(rooms.runDue(again as Room)).toHaveLength(0);
  });

  it('loses the mission on a restart after the final deadline, once the surprise is done', () => {
    const c = clock();
    const db = file();
    const { first, room, code } = stopped(c, db);
    ackAll(first, room);
    c.at += 5 * MINUTE;
    expect(first.runDue(room as Room)).toHaveLength(1);
    ackAll(first, room);
    c.at += MINUTE;
    stop(first, room);
    c.at += 10 * MINUTE;
    const { rooms, room: again } = back(c, db, code);
    expect(game(again).phase).toBe('playing');
    expect(timer(again).leftMs).toBeGreaterThan(0);
    expect(rooms.runDue(again as Room)).toHaveLength(1);
    expect(game(again).ended).toEqual({ won: false, reason: 'time' });
  });

  it('rebuilds the same state from the move log at every step of the clock', () => {
    const c = clock();
    const db = file();
    const { first, room, matchId } = stopped(c, db);
    const { definition } = createRegistry().get(GAME)!;
    const same = () => {
      first.save(room as Room);
      first.flush();
      const store = new SqliteMatchStore(db);
      const restored = restoreMatch(definition, store.loadMatch(matchId)!)!;
      expect(restored.state).toEqual(room.game);
      expect(restored.version).toBe(room.match.version);
      store.close();
    };
    same();
    unwrap(first.move(room as Room, 'p1', ACK));
    same();
    ackAll(first, room);
    same();
    c.at += 5 * MINUTE;
    first.runDue(room as Room);
    same();
    ackAll(first, room);
    same();
    c.at += 5 * MINUTE;
    first.runDue(room as Room);
    expect(game(room).ended).toEqual({ won: false, reason: 'time' });
    same();
  });
});

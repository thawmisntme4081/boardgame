// Bomb Busters 08, mission 30 ("Speed Mission!") on the server: its steps run from stored deadlines
// by the platform (`rooms.runDue` at the clock's time, never a player), a held seat pauses them, the
// Mission record of each way to lose it (the yellow shot, time, the detonator by reports) and of a
// win, and a restart after several stops, when every step that passed is played in order at once.
// Over sockets: `bomb-busters.mission30.socket.test.ts`.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  SPEED_END_MS,
  SPEED_STAGES,
  legalMoves,
  speedGoAt,
  type BombBustersState,
  type GameState,
  type MissionRecord,
  type SeatId,
  type WireId,
} from '@bomb-busters/rules';
import { afterEach, describe, expect, it } from 'vitest';
import { createRegistry } from './games';
import { RoomManager, restoreMatch, type Room } from './rooms';
import { openDatabase, SqliteMatchStore } from './store';

const GAME = 'bomb-busters';
const NAMES = ['Ana', 'Ben', 'Cy', 'Di', 'Eli'];
const SECOND = 1000;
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
  players = 3,
  accountOf: Record<string, string> = {},
): Room<BombBustersState> {
  const created = unwrap(
    rooms.create('Ana', 's0', 'ip', {
      game: GAME,
      config: { players, mission: 'm30' },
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
const speed = (room: Room<BombBustersState>) => game(room).missionData.speed!;

/** The setup tokens, then every seat's OK: the clock runs from the current time. */
function begin(c: Clock, rooms: RoomManager, room: Room<BombBustersState>): number {
  while (game(room).phase === 'info') {
    const seat = game(room).turn!;
    unwrap(rooms.move(room as Room, seat, legalMoves(game(room), seat)[0]!));
  }
  const at = c.at;
  for (const seat of game(room).seats) unwrap(rooms.move(room as Room, seat, ACK));
  return at;
}

/** Moves the clock to `ms` after the clock's start and plays what is due, in the platform's way. */
function advance(
  c: Clock,
  rooms: RoomManager,
  room: Room<BombBustersState>,
  start: number,
  ms: number,
) {
  c.at = start + ms;
  return rooms.runDue(room as Room);
}

/** The ids of the uncut yellow wires. */
const yellows = (state: GameState): WireId[] =>
  state.seats.flatMap((seat) =>
    state.stands[seat]!.flatMap((stand, s) =>
      stand.flatMap((slot, p) =>
        slot.face.endsWith('.1') && slot.status === 'uncut'
          ? [`${seat}:${s + 1}:${p + 1}` as WireId]
          : [],
      ),
    ),
  );

describe('mission 30 on the server: the platform plays the steps', () => {
  it.each([2, 3, 4, 5])(
    '%i players: the clock starts at the last OK, stops and "Go" come due in order',
    (players) => {
      const c = clock();
      const rooms = manager({ now: c.now });
      const room = table(rooms, players);
      // Nothing is due while the opening popup is open.
      while (game(room).phase === 'info') {
        const seat = game(room).turn!;
        unwrap(rooms.move(room as Room, seat, legalMoves(game(room), seat)[0]!));
      }
      c.at += 60 * 60 * SECOND;
      expect(rooms.runDue(room as Room)).toHaveLength(0);
      const start = c.at;
      for (const seat of game(room).seats) unwrap(rooms.move(room as Room, seat, ACK));
      expect(game(room).missionData.timer).toMatchObject({ running: true, popup: null });
      expect(rooms.runDue(room as Room)).toHaveLength(0);
      // 1:57: the first stop; 2:14: "Go".
      expect(advance(c, rooms, room, start, SPEED_STAGES[0]!.at - 1)).toHaveLength(0);
      const stops = advance(c, rooms, room, start, SPEED_STAGES[0]!.at);
      expect(stops.map(({ move }) => (move as { type: string }).type)).toEqual(['speed-stop']);
      expect(speed(room)).toMatchObject({ step: 1, open: false });
      expect(speed(room).cards).toHaveLength(1);
      expect(advance(c, rooms, room, start, speedGoAt(0) - 1)).toHaveLength(0);
      expect(
        advance(c, rooms, room, start, speedGoAt(0)).map(
          ({ move }) => (move as { type: string }).type,
        ),
      ).toEqual(['speed-go']);
      expect(speed(room).open).toBe(true);
    },
  );

  it('refuses a stop or "Go" sent by a player, at any time', () => {
    const c = clock();
    const rooms = manager({ now: c.now });
    const room = table(rooms, 3);
    const start = begin(c, rooms, room);
    c.at = start + SPEED_STAGES[0]!.at;
    for (const type of ['speed-stop', 'speed-go', 'speech-ready', 'time-up']) {
      expect(rooms.move(room as Room, 'p1', { type } as never).ok, type).toBe(false);
    }
  });

  it('plays every step that passed while the server was away, in order, at their own times', () => {
    const c = clock();
    const rooms = manager({ now: c.now });
    const room = table(rooms, 3);
    const start = begin(c, rooms, room);
    c.at = start + 8 * 60 * SECOND;
    const played = rooms.runDue(room as Room);
    expect(played.map(({ move }) => (move as { type: string }).type)).toEqual(
      SPEED_STAGES.slice(0, 8).flatMap(() => ['speed-stop', 'speed-go']),
    );
    expect(played.map(({ at }) => at)).toEqual(
      SPEED_STAGES.slice(0, 8).flatMap((stage, i) => [start + stage.at, start + speedGoAt(i)]),
    );
    expect(speed(room).step).toBe(8);
    expect(speed(room).cards).toHaveLength(3);
  });

  it('pauses while a seat is empty: no stop comes, and none is lost on the join', () => {
    const c = clock();
    const rooms = manager({ now: c.now });
    const room = table(rooms, 3);
    const start = begin(c, rooms, room);
    c.at = start + 30 * SECOND;
    rooms.leave('s1');
    expect(game(room).held).toEqual(['p2']);
    c.at += 20 * 60 * SECOND;
    expect(rooms.runDue(room as Room)).toHaveLength(0);
    unwrap(rooms.join(room.code, 'Di', 's9'));
    // 20 minutes and 30 s have passed; only 30 s of the clock were used.
    expect(rooms.runDue(room as Room)).toHaveLength(0);
    c.at += SPEED_STAGES[0]!.at - 30 * SECOND;
    expect(rooms.runDue(room as Room).map(({ move }) => (move as { type: string }).type)).toEqual([
      'speed-stop',
    ]);
  });
});

describe('mission 30 and the Mission record', () => {
  const accountsOn = (c: Clock) =>
    manager({ store: new SqliteMatchStore(openDatabase(':memory:')), now: c.now });

  it('writes a wrong yellow shot with the reason "yellow-shot", once per signed-in seat', () => {
    const c = clock();
    const rooms = accountsOn(c);
    const room = table(rooms, 3, { Ana: 'u-ana', Ben: 'u-ben' });
    const start = begin(c, rooms, room);
    advance(c, rooms, room, start, SPEED_STAGES[8]!.at);
    expect(speed(room).shot).toBe(true);
    const turn = game(room).turn!;
    expect(rooms.move(room as Room, turn, { type: 'cut-yellows', wires: [] } as never).ok).toBe(
      false,
    );
    const wrong = { type: 'cut-yellows', wires: yellows(game(room)).slice(0, 2) };
    unwrap(rooms.move(room as Room, turn, wrong as never));
    expect(game(room).ended).toEqual({ won: false, reason: 'yellow-shot' });
    for (const user of ['u-ana', 'u-ben']) {
      const records = rooms.flightLog(user, GAME) as MissionRecord[];
      expect(records).toHaveLength(1);
      expect(records[0]).toMatchObject({ mission: 'm30', result: 'lost', reason: 'yellow-shot' });
    }
    expect(rooms.runDue(room as Room)).toHaveLength(0);
    expect(rooms.flightLog('u-ana', GAME)).toHaveLength(1);
  });

  it('writes a right yellow shot as no end, and a loss by time at 11:42', () => {
    const c = clock();
    const rooms = accountsOn(c);
    const room = table(rooms, 3, { Ana: 'u-ana' });
    const start = begin(c, rooms, room);
    advance(c, rooms, room, start, SPEED_STAGES[8]!.at);
    const turn = game(room).turn!;
    unwrap(
      rooms.move(room as Room, turn, { type: 'cut-yellows', wires: yellows(game(room)) } as never),
    );
    expect(game(room).phase).toBe('playing');
    expect(yellows(game(room))).toEqual([]);
    expect(rooms.flightLog('u-ana', GAME)).toHaveLength(0);
    advance(c, rooms, room, start, SPEED_END_MS - 1);
    expect(game(room).phase).toBe('playing');
    advance(c, rooms, room, start, SPEED_END_MS);
    expect(game(room).ended).toEqual({ won: false, reason: 'time' });
    expect(rooms.flightLog('u-ana', GAME)).toMatchObject([
      { mission: 'm30', result: 'lost', reason: 'time' },
    ]);
  });

  it('writes a mission lost to the detonator by reports of the mute expert', () => {
    const c = clock();
    const rooms = accountsOn(c);
    const room = table(rooms, 3, { Ana: 'u-ana' });
    const start = begin(c, rooms, room);
    // No cut: the 5:13 stop (card 5 not cut) mutes the active expert. Then the others report.
    advance(c, rooms, room, start, SPEED_STAGES[5]!.at);
    const mute = speed(room).mute as SeatId;
    expect(mute).toBeTruthy();
    advance(c, rooms, room, start, speedGoAt(5));
    const reporter = game(room).seats.find((seat) => seat !== mute)!;
    let t = speedGoAt(5);
    for (let n = 0; n < 12 && game(room).phase === 'playing'; n++) {
      unwrap(rooms.move(room as Room, reporter, { type: 'report-speech' }));
      // Closed for 10 seconds: a second report at once is refused.
      if (game(room).phase === 'playing') {
        expect(rooms.move(room as Room, reporter, { type: 'report-speech' }).ok).toBe(false);
        t += 10 * SECOND;
        advance(c, rooms, room, start, t);
        expect(speed(room).reports!.closed).toBe(false);
      }
    }
    expect(game(room).ended).toEqual({ won: false, reason: 'detonator' });
    expect(rooms.flightLog('u-ana', GAME)).toMatchObject([
      { mission: 'm30', result: 'lost', reason: 'detonator' },
    ]);
  });
});

describe('mission 30 across a restart', () => {
  const file = () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'bomb-m30-'));
    dirs.push(dir);
    return path.join(dir, 'rooms.sqlite');
  };
  const stopServer = (rooms: RoomManager, room: Room<BombBustersState>) => {
    rooms.save(room as Room);
    rooms.flush();
    rooms.close();
    open.splice(open.indexOf(rooms), 1);
  };

  it('rebuilds the same state from the move log after every stop and "Go"', () => {
    const c = clock();
    const db = file();
    const rooms = manager({ store: new SqliteMatchStore(db), now: c.now });
    const room = table(rooms, 3);
    const start = begin(c, rooms, room);
    const { definition } = createRegistry().get(GAME)!;
    const same = () => {
      rooms.save(room as Room);
      rooms.flush();
      const store = new SqliteMatchStore(db);
      const restored = restoreMatch(definition, store.loadMatch(room.match.id)!)!;
      expect(restored.state).toEqual(room.game);
      expect(restored.version).toBe(room.match.version);
      store.close();
    };
    same();
    for (const [i, stage] of SPEED_STAGES.entries()) {
      advance(c, rooms, room, start, stage.at);
      same();
      advance(c, rooms, room, start, speedGoAt(i));
      same();
    }
    advance(c, rooms, room, start, SPEED_END_MS);
    expect(game(room).ended).toEqual({ won: false, reason: 'time' });
    same();
  });

  it('loads a saved game after several stops and plays them all, as one run without a restart', () => {
    const c = clock();
    const db = file();
    const first = manager({ store: new SqliteMatchStore(db), now: c.now });
    const room = table(first, 3);
    const start = begin(c, first, room);
    advance(c, first, room, start, 60 * SECOND);
    const code = room.code;
    stopServer(first, room);
    // The server is down for 8 minutes, within the 30 minutes before idle rooms are swept.
    c.at = start + 8 * 60 * SECOND;
    const second = manager({ store: new SqliteMatchStore(db), now: c.now });
    const again = second.get(code)! as unknown as Room<BombBustersState>;
    expect(speed(again).step).toBe(0);
    expect(second.runDue(again as Room).map(({ move }) => (move as { type: string }).type)).toEqual(
      SPEED_STAGES.slice(0, 8).flatMap(() => ['speed-stop', 'speed-go']),
    );
    expect(speed(again)).toMatchObject({ step: 8, open: true });
    expect(speed(again).cards).toHaveLength(3);
    // The mission goes on from there: the yellow shot at 9:16, then time at 11:42.
    advance(c, second, again, start, SPEED_STAGES[8]!.at);
    expect(speed(again).shot).toBe(true);
    advance(c, second, again, start, SPEED_END_MS);
    expect(game(again).ended).toEqual({ won: false, reason: 'time' });
  });

  it('keeps the mute expert and a report`s pause through a restart', () => {
    const c = clock();
    const db = file();
    const first = manager({ store: new SqliteMatchStore(db), now: c.now });
    const room = table(first, 3);
    const start = begin(c, first, room);
    advance(c, first, room, start, speedGoAt(5));
    const mute = speed(room).mute!;
    const reporter = game(room).seats.find((seat) => seat !== mute)!;
    unwrap(first.move(room as Room, reporter, { type: 'report-speech' }));
    const dial = game(room).dial;
    const code = room.code;
    stopServer(first, room);
    c.at += 3 * SECOND;
    const second = manager({ store: new SqliteMatchStore(db), now: c.now });
    const again = second.get(code)! as unknown as Room<BombBustersState>;
    expect(speed(again).mute).toBe(mute);
    expect(speed(again).reports).toEqual({ count: 1, closed: true });
    expect(second.move(again as Room, reporter, { type: 'report-speech' }).ok).toBe(false);
    // The 10 seconds run from the report, not from the restart.
    c.at += 7 * SECOND;
    expect(second.runDue(again as Room).map(({ move }) => (move as { type: string }).type)).toEqual(
      ['speech-ready'],
    );
    unwrap(second.move(again as Room, reporter, { type: 'report-speech' }));
    expect(game(again).dial).toBe(dial + 1);
  });
});

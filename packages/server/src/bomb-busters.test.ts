// Bomb Busters on the platform: a 3-seat room played through RoomManager only, as the handlers
// drive it (hidden stands, a held seat, ended matches kept like the other games').
import {
  nextCaptain,
  type BombBustersState,
  type GameState,
  type SeatId,
} from '@bomb-busters/rules';
import { agentMove } from '@bomb-busters/rules/random-play';
import { afterEach, describe, expect, it } from 'vitest';
import { createRegistry } from './games';
import { RoomManager, type Room } from './rooms';

const GAME = 'bomb-busters';
const NAMES = ['Ana', 'Ben', 'Cy'];

const managers: RoomManager[] = [];
const manager = () => {
  const rooms = new RoomManager({ seed: () => 7 });
  managers.push(rooms);
  return rooms;
};
afterEach(() => {
  for (const rooms of managers.splice(0)) rooms.close();
});

function unwrap<T>(result: { ok: true; value: T } | { ok: false; error: unknown }): T {
  if (!result.ok) throw new Error(`refused: ${String(result.error)}`);
  return result.value;
}

/** A room for three players, created by Ana (socket `s0`); Ben and Cy join in turn. */
function table(rooms: RoomManager) {
  const { room } = unwrap(
    rooms.create(NAMES[0]!, 's0', 'ip', { game: GAME, config: { players: 3 } }),
  );
  for (let i = 1; i < 3; i++) unwrap(rooms.join(room.code, NAMES[i]!, `s${i}`));
  return room as Room<BombBustersState>;
}

describe('Bomb Busters through the room manager', () => {
  it('is in the registry with its lobby schema', () => {
    const entry = createRegistry().get(GAME);
    expect(entry).toBeDefined();
    expect(entry!.lobby.safeParse({ players: 3 }).success).toBe(true);
    expect(entry!.lobby.safeParse({ players: 6 }).success).toBe(false);
    expect(entry!.lobby.safeParse({ mission: 'nope' }).success).toBe(false);
    expect(entry!.idleTtlMs).toBeUndefined();
  });

  it('deals once three players are seated and plays a mission to its end', () => {
    const rooms = manager();
    const room = table(rooms);
    expect(room.game.phase).toBe('info');
    let x = 17;
    const random = () => (x = (x * 48271) % 2147483647) / 2147483647;
    for (let step = 0; step < 2_000 && room.game.phase !== 'over'; step++) {
      const next = agentMove(room.game, random);
      unwrap(rooms.move(room as Room, next.by as SeatId, next.move));
    }
    expect(room.game.phase).toBe('over');
  });

  it('refuses a move from a seat whose turn it is not', () => {
    const rooms = manager();
    const room = table(rooms);
    if (room.game.phase === 'waiting') throw new Error('not dealt yet');
    const turn = room.game.turn;
    const other = (['p1', 'p2', 'p3'] as SeatId[]).find((seat) => seat !== turn)!;
    const result = rooms.move(room as Room, other, { type: 'reveal-red' });
    expect(result.ok).toBe(false);
  });
});

/** The dealt mission of a room (throws while it waits for players). */
const game = (room: Room<BombBustersState>): GameState => {
  if (room.game.phase === 'waiting') throw new Error('not dealt yet');
  return room.game;
};

/** Plays the room's mission to its end with random legal moves. */
function playOut(rooms: RoomManager, room: Room<BombBustersState>, start = 17) {
  let x = start;
  const random = () => (x = (x * 48271) % 2147483647) / 2147483647;
  for (let step = 0; step < 2_000 && room.game.phase !== 'over'; step++) {
    const next = agentMove(room.game, random);
    unwrap(rooms.move(room as Room, next.by as SeatId, next.move));
  }
  expect(room.game.phase).toBe('over');
}

describe('Retry and next mission (Bomb Busters 02)', () => {
  it('starts the next mission once every seated player asked, with the next Captain', () => {
    const rooms = manager();
    const room = table(rooms);
    const any = room as Room;
    expect(rooms.requestRematch(any, room.match.id, 'p1')).toEqual({
      ok: false,
      error: 'game-not-over',
    });
    const captain = game(room).captain;
    playOut(rooms, room);
    const first = room.match.id;

    // Ana offers the next mission; Ben accepts, Cy is not there yet.
    unwrap(rooms.requestRematch(any, first, 'p1', { mission: 'm2' }));
    unwrap(rooms.requestRematch(any, first, 'p2'));
    unwrap(rooms.requestRematch(any, first, 'p2'));
    expect(rooms.rematchOfferOf(any)).toMatchObject({
      by: 'p1',
      config: { players: 3, mission: 'm2' },
      accepted: ['p1', 'p2'],
    });
    expect(room.match.id).toBe(first);
    // Ben takes his answer back, then gives it again with Cy.
    unwrap(rooms.declineRematch(any, first, 'p2'));
    expect(rooms.rematchOfferOf(any)).toMatchObject({ by: 'p1', accepted: ['p1'] });
    unwrap(rooms.requestRematch(any, first, 'p3'));
    unwrap(rooms.requestRematch(any, first, 'p2'));

    expect(room.match).toMatchObject({ number: 2, previousId: first, version: 0 });
    expect(room.config).toEqual({ players: 3, mission: 'm2' });
    expect(game(room)).toMatchObject({ phase: 'info', mission: 'm2', seats: ['p1', 'p2', 'p3'] });
    expect(game(room).captain).toBe(nextCaptain(['p1', 'p2', 'p3'], captain));
    expect(Object.values(room.players).map((p) => [p!.name, p!.seq])).toEqual([
      ['Ana', 0],
      ['Ben', 0],
      ['Cy', 0],
    ]);
    // A late answer for the finished mission changes nothing.
    unwrap(rooms.requestRematch(any, first, 'p3'));
    expect(room.match.number).toBe(2);
  });

  it('retries the same mission, and the offer is dropped when its maker takes it back', () => {
    const rooms = manager();
    const room = table(rooms);
    const any = room as Room;
    playOut(rooms, room);
    const first = room.match.id;
    const { captain, mission } = game(room);
    unwrap(rooms.requestRematch(any, first, 'p2'));
    unwrap(rooms.declineRematch(any, first, 'p2'));
    expect(rooms.rematchOfferOf(any)).toMatchObject({ by: null, accepted: [] });
    for (const seat of ['p2', 'p3', 'p1']) unwrap(rooms.requestRematch(any, first, seat));
    expect(game(room).mission).toBe(mission);
    expect(game(room).captain).toBe(nextCaptain(['p1', 'p2', 'p3'], captain));
  });

  it('rotates the Captain through every seat, mission after mission', () => {
    const rooms = manager();
    const room = table(rooms);
    const captains: SeatId[] = [game(room).captain];
    for (let i = 0; i < 3; i++) {
      playOut(rooms, room, 17 + i);
      const over = room.match.id;
      for (const seat of ['p1', 'p2', 'p3']) unwrap(rooms.requestRematch(room as Room, over, seat));
      captains.push(game(room).captain);
    }
    expect(new Set(captains.slice(0, 3)).size).toBe(3);
    expect(captains[3]).toBe(captains[0]);
  });

  it('plays the next mission with those still seated after one left', () => {
    const rooms = manager();
    const room = table(rooms);
    playOut(rooms, room);
    const first = room.match.id;
    const captain = game(room).captain;
    // Cy offers, Ana accepts, then Ben leaves: everyone still seated has asked.
    unwrap(rooms.requestRematch(room as Room, first, 'p3', { mission: 'm3' }));
    unwrap(rooms.requestRematch(room as Room, first, 'p1'));
    expect(room.match.id).toBe(first);
    rooms.leave('s1');
    expect(room.match.number).toBe(2);
    expect(game(room)).toMatchObject({ phase: 'info', mission: 'm3', seats: ['p1', 'p3'] });
    expect(game(room).captain).toBe(nextCaptain(['p1', 'p3'], captain));
    // Two players: two stands each, and the seat given up is not part of the mission.
    expect(game(room).stands.p1).toHaveLength(2);
    expect(rooms.join(room.code, 'Di', 's9')).toEqual({ ok: false, error: 'room-full' });
  });

  it("drops the offer of a player who left, and keeps the others' answers", () => {
    const rooms = manager();
    const room = table(rooms);
    playOut(rooms, room);
    const first = room.match.id;
    unwrap(rooms.requestRematch(room as Room, first, 'p2', { mission: 'm4' }));
    rooms.leave('s1');
    expect(rooms.rematchOfferOf(room as Room)).toMatchObject({ by: null, accepted: [] });
    unwrap(rooms.requestRematch(room as Room, first, 'p1'));
    unwrap(rooms.requestRematch(room as Room, first, 'p3'));
    expect(game(room)).toMatchObject({ seats: ['p1', 'p3'], mission: 'dev' });
  });

  it('leaves a lone player waiting, then deals after the last Captain', () => {
    const rooms = manager();
    const room = table(rooms);
    playOut(rooms, room);
    const first = room.match.id;
    const captain = game(room).captain;
    rooms.leave('s1');
    rooms.leave('s2');
    unwrap(rooms.requestRematch(room as Room, first, 'p1'));
    expect(room.game).toMatchObject({ phase: 'waiting', seated: ['p1'], players: 3 });
    unwrap(rooms.join(room.code, 'Di', 's8'));
    unwrap(rooms.join(room.code, 'Eli', 's9'));
    expect(game(room).seats).toEqual(['p1', 'p2', 'p3']);
    expect(game(room).captain).toBe(nextCaptain(['p1', 'p2', 'p3'], captain));
  });
});

describe('A held seat (Bomb Busters 02)', () => {
  it('keeps the stands and the turn of a seat left mid-mission until someone takes it over', () => {
    const rooms = manager();
    const room = table(rooms);
    let x = 5;
    const random = () => (x = (x * 48271) % 2147483647) / 2147483647;
    // Play until it is Ben's turn to cut.
    for (let step = 0; step < 500; step++) {
      if (game(room).phase === 'playing' && game(room).turn === 'p2') break;
      const next = agentMove(room.game, random);
      unwrap(rooms.move(room as Room, next.by as SeatId, next.move));
    }
    expect(game(room)).toMatchObject({ phase: 'playing', turn: 'p2' });
    const before = JSON.stringify(game(room));
    const matchId = room.match.id;

    rooms.leave('s1');
    // The match goes on: same mission, same stands, still Ben's turn; the seat is empty.
    expect(room.match.id).toBe(matchId);
    // The seat is held: nothing else changed.
    expect(game(room)).toEqual({ ...JSON.parse(before), held: ['p2'] });
    expect(room.players.p2).toBeUndefined();
    // Nobody else can play Ben's turn.
    for (const seat of ['p1', 'p3'] as SeatId[]) {
      expect(rooms.move(room as Room, seat, { type: 'reveal-red' }).ok).toBe(false);
    }
    expect(game(room).turn).toBe('p2');

    // A new player takes the free seat, with a fresh seq, and plays Ben's turn.
    const joined = unwrap(rooms.join(room.code, 'Di', 's9'));
    expect(joined.player.seat).toBe('p2');
    expect(joined.player.seq).toBe(0);
    expect(JSON.stringify(game(room))).toBe(before);
    const next = agentMove(room.game, random);
    expect(next.by).toBe('p2');
    unwrap(rooms.move(room as Room, 'p2', next.move));
    expect(room.match.id).toBe(matchId);
    expect(rooms.join(room.code, 'Eli', 's10')).toEqual({ ok: false, error: 'room-full' });
  });
});

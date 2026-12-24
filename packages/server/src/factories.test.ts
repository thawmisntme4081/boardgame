// Fantastic Factories on the platform: rooms through RoomManager only, as the handlers drive it
// (the first competitive game: up to 5 seats, a ranking, seats held when their player leaves).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { FactoriesState, GameState, SeatId } from '@factories/rules';
import { fantasticFactories } from '@factories/rules/definition';
import { agentMove } from '@factories/rules/random-play';
import { afterEach, describe, expect, it } from 'vitest';
import { createRegistry } from './games';
import { RoomManager, type Room } from './rooms';
import { MemoryMatchStore, SqliteMatchStore } from './store';

const DAY_MS = 24 * 60 * 60_000;
const GAME = 'fantastic-factories';
const NAMES = ['Ana', 'Ben', 'Cy', 'Di', 'Eli'];

const dirs: string[] = [];
const tempFile = () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'factories-store-'));
  dirs.push(dir);
  return path.join(dir, 'boardgames.sqlite');
};
const managers: RoomManager[] = [];
const manager = (options: ConstructorParameters<typeof RoomManager>[0] = {}) => {
  const rooms = new RoomManager({ seed: () => 7, ...options });
  managers.push(rooms);
  return rooms;
};
afterEach(() => {
  for (const rooms of managers.splice(0)) rooms.close();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function unwrap<T>(result: { ok: true; value: T } | { ok: false; error: unknown }): T {
  if (!result.ok) throw new Error(`refused: ${String(result.error)}`);
  return result.value;
}

/** A room for `players`, created by Ana (socket `s0`); the others join in turn (`s1`…). */
function table(rooms: RoomManager, players: number) {
  const { room } = unwrap(rooms.create(NAMES[0]!, 's0', 'ip', { game: GAME, config: { players } }));
  for (let i = 1; i < players; i++) unwrap(rooms.join(room.code, NAMES[i]!, `s${i}`));
  return room as Room<FactoriesState>;
}

const game = (room: Room<FactoriesState>): GameState => {
  if (room.game.phase === 'waiting') throw new Error('not dealt yet');
  return room.game;
};

const any = (room: Room<FactoriesState>) => room as Room;

/** Every market turn: the seat whose turn it is takes the first blueprint. */
function playMarket(rooms: RoomManager, room: Room<FactoriesState>): void {
  while (game(room).phase === 'market') {
    unwrap(rooms.move(any(room), game(room).market!.seat, { type: 'take-blueprint', position: 0 }));
  }
}

/** Plays with the rules' random player until the game is over. */
function playOut(rooms: RoomManager, room: Room<FactoriesState>): void {
  let x = 17;
  const random = () => (x = (x * 48271) % 2147483647) / 2147483647;
  for (let step = 0; step < 10_000 && game(room).phase !== 'over'; step++) {
    const next = agentMove(room.game, random);
    unwrap(rooms.move(any(room), next.by as SeatId, next.move));
  }
  expect(game(room).phase).toBe('over');
}

/**
 * The last work phase of the extra round, everyone but no one done yet: p1 and p2 are equal on
 * score, metal, energy and hand size, the others behind.
 */
function lastRoundWithATie(rooms: RoomManager, room: Room<FactoriesState>): void {
  playMarket(rooms, room);
  const state = structuredClone(game(room));
  state.round = 3;
  state.endTriggered = 2;
  state.seats.forEach((seat, i) => {
    Object.assign(state.players[seat]!, { goods: i < 2 ? 12 : 3, metal: 1, energy: 2 });
    state.hands[seat] = state.hands[seat]!.slice(0, 4);
  });
  rooms.replaceGame(any(room), state);
}

describe('the registry entry (task 1)', () => {
  it('holds the four games and the Factories settings', () => {
    const registry = createRegistry();
    expect([...registry.keys()].sort()).toEqual(['bomb-busters', GAME, 'pandemic', 'sky-team']);
    const entry = registry.get(GAME)!;
    expect(entry.definition).toBe(fantasticFactories);
    expect(entry.keepEnded).toEqual({ abandoned: DAY_MS, over: 30 * DAY_MS });
    expect(entry.idleTtlMs).toBe(DAY_MS);
    expect(entry.flightRecord).toBeUndefined();
    expect(entry.importRecord).toBeUndefined();
    expect(entry.e2ePatch!({ phase: 'market', round: 1 }, { round: 4 }, 0)).toEqual({
      phase: 'market',
      round: 4,
    });
  });

  it('takes 1 (solo) to 5 players from the lobby and refuses anything else', () => {
    const rooms = manager();
    for (const config of [
      { players: 0 },
      { players: 6 },
      { players: 2.5 },
      { players: '3' },
      { solo: 'nightmare' },
    ]) {
      expect(rooms.create('Ana', 's0', 'ip', { game: GAME, config })).toEqual({
        ok: false,
        error: 'bad-request',
      });
    }
    const { room } = unwrap(rooms.create('Ana', 's0', 'ip', { game: GAME }));
    expect(room.config).toEqual({ players: 2 });
  });

  it('keeps an empty room for a day', () => {
    let now = 0;
    const rooms = manager({ now: () => now });
    table(rooms, 3);
    for (const socket of ['s0', 's1', 's2']) rooms.disconnect(socket);
    now = DAY_MS - 1;
    expect(rooms.sweep()).toEqual([]);
    now = DAY_MS;
    expect(rooms.sweep()).toHaveLength(1);
  });

  it('plays moves in a 3-seat room through rooms.move', () => {
    const rooms = manager();
    const room = table(rooms, 3);
    expect(game(room).seats).toEqual(['p1', 'p2', 'p3']);
    const turn = game(room).market!.seat;
    const other = game(room).seats.find((seat) => seat !== turn)!;
    const version = room.match.version;
    expect(rooms.move(any(room), other, { type: 'take-blueprint', position: 0 })).toEqual({
      ok: false,
      error: 'not-your-turn',
    });
    expect(room.match.version).toBe(version);
    playMarket(rooms, room);
    expect(game(room).phase).toBe('work');
    expect(room.match.version).toBe(version + 3);
    for (const seat of game(room).seats) {
      unwrap(rooms.move(any(room), seat, { type: 'place-hq', die: 0, floor: 'research' }));
    }
    for (const seat of game(room).seats) {
      expect(game(room).phase).toBe('work');
      unwrap(rooms.move(any(room), seat, { type: 'done' }));
    }
    expect(game(room)).toMatchObject({ phase: 'market', round: 2 });
  });
});

describe('five seats (task 2)', () => {
  it('deals on the fifth player, shows five seats and refuses a sixth', () => {
    const rooms = manager();
    const { room } = unwrap(
      rooms.create('Ana', 's0', 'ip', { game: GAME, config: { players: 5 } }),
    );
    for (let i = 1; i < 5; i++) {
      expect((room.game as FactoriesState).phase).toBe('waiting');
      expect(Object.keys(rooms.presence(room))).toHaveLength(5);
      expect(unwrap(rooms.join(room.code, NAMES[i]!, `s${i}`)).player.seat).toBe(`p${i + 1}`);
    }
    expect((room.game as GameState).seats).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
    expect(Object.values(rooms.presence(room)).map((s) => s?.name)).toEqual(NAMES);
    expect(rooms.join(room.code, 'Fay', 's5')).toEqual({ ok: false, error: 'room-full' });
  });

  it('frees a seat left while waiting, and a 3-player game has no 4th seat', () => {
    const rooms = manager();
    const { room } = unwrap(
      rooms.create('Ana', 's0', 'ip', { game: GAME, config: { players: 3 } }),
    );
    unwrap(rooms.join(room.code, 'Ben', 's1'));
    rooms.leave('s0');
    expect(room.game).toMatchObject({ phase: 'waiting', seated: ['p2'] });
    expect(rooms.presence(room)).toEqual({
      p1: null,
      p2: { name: 'Ben', online: true, creator: true },
      p3: null,
    });
    expect(unwrap(rooms.join(room.code, 'Cy', 's2')).player.seat).toBe('p1');
  });

  it('starts a rematch only once all five asked, and lets one take an answer back', () => {
    const rooms = manager();
    const room = table(rooms, 5);
    expect(rooms.requestRematch(any(room), room.match.id, 'p1')).toEqual({
      ok: false,
      error: 'game-not-over',
    });
    playOut(rooms, room);
    const first = room.match.id;
    for (const seat of ['p1', 'p2', 'p3', 'p4']) {
      unwrap(rooms.requestRematch(any(room), first, seat));
      unwrap(rooms.requestRematch(any(room), first, seat));
    }
    expect(rooms.rematchOfferOf(any(room))).toMatchObject({
      by: 'p1',
      accepted: ['p1', 'p2', 'p3', 'p4'],
    });
    unwrap(rooms.declineRematch(any(room), first, 'p3'));
    unwrap(rooms.requestRematch(any(room), first, 'p5'));
    expect(room.match.id).toBe(first);
    unwrap(rooms.requestRematch(any(room), first, 'p3'));
    expect(room.match.number).toBe(2);
    expect(game(room)).toMatchObject({ phase: 'market', round: 1 });
    expect(game(room).seats).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
  });

  it('rematches the players still seated when one left after the game', () => {
    const rooms = manager();
    const room = table(rooms, 3);
    playOut(rooms, room);
    const first = room.match.id;
    unwrap(rooms.requestRematch(any(room), first, 'p1'));
    unwrap(rooms.requestRematch(any(room), first, 'p3'));
    rooms.leave('s1');
    // Everyone left has asked: the offer starts for the two of them.
    expect(room.match.number).toBe(2);
    expect(game(room).seats).toEqual(['p1', 'p3']);
    expect(rooms.join(room.code, 'Di', 's9')).toEqual({ ok: false, error: 'room-full' });
  });
});

describe('a seat given up after the game (Fantastic Factories 06)', () => {
  /** A finished game for three, Ben (p2) gone before anyone asked to play again. */
  function benLeft(seed?: () => number) {
    const rooms = manager(seed && { seed });
    const room = table(rooms, 3);
    playOut(rooms, room);
    rooms.leave('s1');
    return { rooms, room, over: room.match.id };
  }
  const listed = (rooms: RoomManager, room: Room<FactoriesState>) =>
    Object.keys(rooms.presence(any(room)));

  it('is left out of presence, and those still seated can play again', () => {
    const { rooms, room, over } = benLeft();
    expect(listed(rooms, room)).toEqual(['p1', 'p3']);
    expect(game(room).phase).toBe('over');

    unwrap(rooms.requestRematch(any(room), over, 'p1'));
    expect(room.match.id).toBe(over);
    unwrap(rooms.requestRematch(any(room), over, 'p3'));
    expect(room.match.previousId).toBe(over);
    expect(game(room)).toMatchObject({ phase: 'market', round: 1, seats: ['p1', 'p3'] });
    // The lobby's choice is kept, though the new game is for two.
    expect(room.config).toEqual({ players: 3 });
    expect(listed(rooms, room)).toEqual(['p1', 'p3']);
    expect(rooms.join(room.code, 'Di', 's9')).toEqual({ ok: false, error: 'room-full' });
  });

  it('draws the first player of the rematch from the new seed', () => {
    const firsts = new Set<SeatId>();
    for (let start = 1; start <= 8; start++) {
      let seed = start * 100;
      const { rooms, room, over } = benLeft(() => seed++);
      unwrap(rooms.requestRematch(any(room), over, 'p1'));
      unwrap(rooms.requestRematch(any(room), over, 'p3'));
      firsts.add(game(room).firstPlayer);
    }
    expect([...firsts].sort()).toEqual(['p1', 'p3']);
  });

  it('is listed again once someone takes it with the code', () => {
    const { rooms, room, over } = benLeft();
    expect(unwrap(rooms.join(room.code, 'Di', 's9')).player.seat).toBe('p2');
    expect(listed(rooms, room)).toEqual(['p1', 'p2', 'p3']);
    expect(room.match.id).toBe(over);
  });

  it('leaves a lone player waiting for the chosen number on a rematch', () => {
    const { rooms, room, over } = benLeft();
    rooms.leave('s2');
    expect(listed(rooms, room)).toEqual(['p1']);
    unwrap(rooms.requestRematch(any(room), over, 'p1'));
    expect(room.game).toMatchObject({ phase: 'waiting', seated: ['p1'], players: 3 });
    // A table waiting again offers its free seats.
    expect(rooms.presence(any(room))).toMatchObject({ p2: null, p3: null });
    expect(listed(rooms, room)).toEqual(['p1', 'p2', 'p3']);
  });
});

describe('the competitive outcome (task 3)', () => {
  const expected = {
    kind: 'competitive',
    ranking: [['p1', 'p2'], ['p3']],
    scores: { p1: 12, p2: 12, p3: 3 },
  };

  it('with a shared place goes to the match log and survives a restart', () => {
    const file = tempFile();
    const store = new SqliteMatchStore(file);
    const rooms = manager({ store });
    const { room: created } = unwrap(
      rooms.create('Ana', 's0', 'ip', { game: GAME, config: { players: 3 }, userId: 'u-ana' }),
    );
    unwrap(rooms.join(created.code, 'Ben', 's1', 'u-ben'));
    unwrap(rooms.join(created.code, 'Cy', 's2'));
    const room = created as Room<FactoriesState>;
    lastRoundWithATie(rooms, room);
    for (const seat of ['p1', 'p2', 'p3']) unwrap(rooms.move(any(room), seat, { type: 'done' }));
    expect(game(room).phase).toBe('over');
    expect(fantasticFactories.outcome(room.game)).toEqual(expected);
    expect(store.loadMatch(room.match.id)!.match).toMatchObject({
      status: 'over',
      gameId: GAME,
      outcome: expected,
    });
    // No Flight Log for this game.
    expect(rooms.flightLog('u-ana', GAME)).toEqual([]);
    const before = structuredClone(room.game);
    const matchId = room.match.id;
    // The handlers save the room after each change; here by hand.
    rooms.save(any(room));
    rooms.close();

    const reopened = new SqliteMatchStore(file);
    const next = manager({ store: reopened });
    const restored = next.get(created.code)!;
    expect(restored.game).toEqual(before);
    expect(restored.match.id).toBe(matchId);
    expect(reopened.loadMatch(matchId)!.match).toMatchObject({
      status: 'over',
      outcome: expected,
    });
  });
});

describe('a match restored from its log', () => {
  it('is the same mid work phase, and goes on', () => {
    const store = new MemoryMatchStore();
    const rooms = manager({ store });
    const room = table(rooms, 4);
    playMarket(rooms, room);
    unwrap(rooms.move(any(room), 'p3', { type: 'place-hq', die: 2, floor: 'research' }));
    unwrap(rooms.move(any(room), 'p1', { type: 'done' }));
    rooms.save(any(room));
    rooms.flush();
    const next = manager({ store });
    const restored = next.get(room.code) as Room<FactoriesState>;
    expect(restored.game).toEqual(room.game);
    expect(restored.match.version).toBe(room.match.version);
    expect(game(restored).players.p1!.done).toBe(true);
    unwrap(next.move(any(restored), 'p2', { type: 'done' }));
  });
});

describe('a held seat (task 5)', () => {
  it('keeps the work phase waiting until whoever takes the seat presses Done', () => {
    const rooms = manager();
    const room = table(rooms, 3);
    playMarket(rooms, room);
    unwrap(rooms.move(any(room), 'p2', { type: 'place-hq', die: 0, floor: 'research' }));
    const held = structuredClone(game(room).players.p2);
    const matchId = room.match.id;
    rooms.leave('s1');
    for (const seat of ['p1', 'p3']) unwrap(rooms.move(any(room), seat, { type: 'done' }));
    expect(room.match.id).toBe(matchId);
    expect(game(room)).toMatchObject({ phase: 'work', round: 1 });
    expect(game(room).players.p2).toEqual(held);
    expect(fantasticFactories.actors(room.game)).toContainEqual({
      seat: 'p2',
      kind: 'simultaneous',
      committed: false,
    });
    const taken = unwrap(rooms.join(room.code, 'Di', 's9'));
    expect(taken.player).toMatchObject({ seat: 'p2', seq: 0 });
    unwrap(rooms.play(any(room), taken.player, 1, { type: 'done' }));
    expect(game(room)).toMatchObject({ phase: 'market', round: 2 });
  });
});

describe('a one-player room: solo against The Machine (Fantastic Factories 08)', () => {
  const solo = (rooms: RoomManager, difficulty = 'medium') =>
    unwrap(rooms.create('Ana', 's0', 'ip', { game: GAME, config: { solo: difficulty } }))
      .room as Room<FactoriesState>;

  it('starts at once when its creator sits, with The Machine at the chosen difficulty', () => {
    const rooms = manager();
    const room = solo(rooms, 'hard');
    expect(room.config).toEqual({ players: 2, solo: 'hard' });
    expect(game(room)).toMatchObject({ phase: 'market', seats: ['p1'], round: 1 });
    expect(game(room).machine).toMatchObject({ difficulty: 'hard', goods: 0 });
    expect(game(room).machine?.compound).toHaveLength(4);
    // One seat, no empty seat to show or take.
    expect(rooms.presence(any(room))).toEqual({ p1: { name: 'Ana', online: true, creator: true } });
    expect(rooms.join(room.code, 'Ben', 's1')).toEqual({ ok: false, error: 'room-full' });
  });

  it('starts at once with `players: 1` too, and a 2-player room still waits', () => {
    const rooms = manager();
    const { room } = unwrap(
      rooms.create('Ana', 's0', 'ip', { game: GAME, config: { players: 1 } }),
    );
    expect(game(room as Room<FactoriesState>)).toMatchObject({ phase: 'market', seats: ['p1'] });
    expect(game(room as Room<FactoriesState>).machine).toBeUndefined();
    const two = unwrap(rooms.create('Cy', 's9', 'ip2', { game: GAME, config: { players: 2 } }));
    expect((two.room.game as FactoriesState).phase).toBe('waiting');
  });

  it('plays The Machine as a system move once the player is done, logged like any move', () => {
    const store = new MemoryMatchStore();
    let now = 5000;
    const rooms = manager({ store, now: () => now });
    const room = solo(rooms);
    unwrap(rooms.move(any(room), 'p1', { type: 'take-blueprint', position: 0 }));
    expect(game(room).phase).toBe('work');
    expect(rooms.runDue(any(room))).toEqual([]);
    unwrap(rooms.move(any(room), 'p1', { type: 'done' }));
    // The round waits for The Machine; the scheduler makes its move.
    expect(game(room)).toMatchObject({ phase: 'work', round: 1 });
    expect(game(room).machine?.dice).toEqual([]);
    const played = rooms.runDue(any(room));
    expect(played.map(({ move, by }) => [(move as { type: string }).type, by])).toEqual([
      ['machine-turn', 'system'],
    ]);
    expect(game(room)).toMatchObject({ phase: 'market', round: 2 });
    expect(game(room).machine?.dice).toHaveLength(5);
    const moves = store.loadMatch(room.match.id)!.moves;
    expect(moves.at(-1)).toMatchObject({ by: 'system', move: { type: 'machine-turn' } });
    now += 1;
    expect(rooms.runDue(any(room))).toEqual([]);
  });

  it('refuses The Machine’s move from a player, whatever the moment', () => {
    const rooms = manager();
    const room = solo(rooms);
    unwrap(rooms.move(any(room), 'p1', { type: 'take-blueprint', position: 0 }));
    unwrap(rooms.move(any(room), 'p1', { type: 'done' }));
    const version = room.match.version;
    expect(rooms.move(any(room), 'p1', { type: 'machine-turn' })).toEqual({
      ok: false,
      error: 'not-allowed',
    });
    expect(room.match.version).toBe(version);
  });

  it('arms its timer: the scheduler is what plays The Machine', async () => {
    const rooms = manager();
    const room = solo(rooms);
    const played = new Promise<void>((resolve) => {
      rooms.onScheduled = () => resolve();
    });
    unwrap(rooms.move(any(room), 'p1', { type: 'take-blueprint', position: 0 }));
    unwrap(rooms.move(any(room), 'p1', { type: 'done' }));
    rooms.arm(any(room));
    await played;
    expect(game(room)).toMatchObject({ phase: 'market', round: 2 });
  });

  it('plays a whole game to a win or a loss, stored as a ranking with The Machine', () => {
    const store = new MemoryMatchStore();
    const rooms = manager({ store });
    const room = solo(rooms, 'easy');
    let x = 31;
    const random = () => (x = (x * 48271) % 2147483647) / 2147483647;
    for (let step = 0; step < 10_000 && game(room).phase !== 'over'; step++) {
      const next = agentMove(room.game, random);
      if (next.by === 'system') {
        expect(rooms.runDue(any(room))).toHaveLength(1);
      } else {
        unwrap(rooms.move(any(room), next.by as SeatId, next.move));
      }
    }
    expect(game(room).phase).toBe('over');
    const outcome = fantasticFactories.outcome(room.game);
    expect(outcome).toMatchObject({
      kind: 'competitive',
      opponents: [{ id: 'machine', name: 'the-machine' }],
    });
    const stored = store.loadMatch(room.match.id)!.match;
    expect(stored).toMatchObject({ status: 'over', outcome });
    if (outcome?.kind !== 'competitive') throw new Error('competitive outcome expected');
    expect(outcome.ranking.flat().sort()).toEqual(['machine', 'p1']);
    const scores = outcome.scores as Record<string, number>;
    expect(outcome.ranking[0]).toEqual(scores.p1! > scores.machine! ? ['p1'] : ['machine']);
  });

  it('starts a rematch alone at once, with a new Machine of the same difficulty', () => {
    const rooms = manager();
    const room = solo(rooms, 'insane');
    const over = structuredClone(game(room));
    over.phase = 'over';
    over.market = null;
    rooms.replaceGame(any(room), over);
    const first = room.match.id;
    unwrap(rooms.requestRematch(any(room), first, 'p1'));
    expect(room.match.number).toBe(2);
    expect(game(room)).toMatchObject({ phase: 'market', round: 1, seats: ['p1'] });
    expect(game(room).machine).toMatchObject({ difficulty: 'insane', goods: 0 });
    expect(game(room).machine?.compound).toHaveLength(5);
  });

  it('is restored from its log mid-turn and goes on to The Machine’s move', () => {
    const store = new MemoryMatchStore();
    const rooms = manager({ store });
    const room = solo(rooms);
    unwrap(rooms.move(any(room), 'p1', { type: 'take-blueprint', position: 0 }));
    unwrap(rooms.move(any(room), 'p1', { type: 'done' }));
    rooms.save(any(room));
    rooms.flush();
    const next = manager({ store });
    const restored = next.get(room.code) as Room<FactoriesState>;
    expect(restored.game).toEqual(room.game);
    expect(next.runDue(any(restored))).toHaveLength(1);
    expect(game(restored)).toMatchObject({ phase: 'market', round: 2 });
    // The same turn as the one the first manager would make.
    expect(rooms.runDue(any(room))).toHaveLength(1);
    expect(game(restored)).toEqual(game(room));
  });
});

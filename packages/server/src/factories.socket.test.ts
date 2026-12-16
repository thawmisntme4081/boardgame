// Fantastic Factories through the socket gateway with several seats: presence, moves from every
// seat interleaving in one work phase, the rematch, and a seat taken over.
import {
  BLUEPRINT_IDS,
  blueprintOf,
  rankingInView,
  type BlueprintId,
  type FactoriesView,
  type GameState,
  type SeatId,
  type TableView,
} from '@factories/rules';
import type { AckResult, JoinResult, Presence } from '@platform/protocol';
import { afterEach, describe, expect, it } from 'vitest';
import { RoomManager, type Room } from './rooms';
import { MemoryMatchStore } from './store';
import { startTestServer, type Client } from './test-server';

type Server = Awaited<ReturnType<typeof startTestServer>>;
let server: Server | undefined;

afterEach(async () => {
  await server?.close();
  server = undefined;
});

const NAMES = ['Ana', 'Ben', 'Cy', 'Di', 'Eli'];

const send = <T = AckResult>(client: Client, event: string, payload: unknown) =>
  (client as unknown as { emitWithAck(e: string, p: unknown): Promise<T> }).emitWithAck(
    event,
    payload,
  );

interface Seat {
  client: Client;
  seat: SeatId;
  /** Every view and presence this client received, in order. */
  views: { matchId: string; version: number; view: FactoriesView }[];
  presences: Presence[];
  seq: number;
}

type Loose = { on(event: string, listener: (payload: never) => void): void };

async function connect(): Promise<Seat> {
  const client = await server!.connect();
  const seat: Seat = { client, seat: 'p1', views: [], presences: [], seq: 0 };
  const loose = client as unknown as Loose;
  loose.on('match:view', (p: never) => seat.views.push(p));
  loose.on('room:presence', (p: never) => seat.presences.push(p));
  return seat;
}

/** Waits (by content) until something is true of what the clients received. */
const until = (check: () => boolean) =>
  expect.poll(check, { timeout: 4000, interval: 5 }).toBe(true);

const latest = (seat: Seat) => seat.views.at(-1)!.view as TableView;
const version = (seat: Seat) => seat.views.at(-1)?.version ?? -1;

async function table(players: number, store?: MemoryMatchStore) {
  server = await startTestServer(new RoomManager({ seed: () => 5, store }), { e2eHooks: true });
  const seats: Seat[] = [];
  for (let i = 0; i < players; i++) seats.push(await connect());
  const created = await send<JoinResult>(seats[0]!.client, 'room:create', {
    name: NAMES[0],
    game: 'fantastic-factories',
    config: { players },
  });
  if (!created.ok) throw new Error('create failed');
  for (let i = 1; i < players; i++) {
    const joined = await send<JoinResult>(seats[i]!.client, 'room:join', {
      code: created.code,
      name: NAMES[i],
    });
    if (!joined.ok) throw new Error('join failed');
    seats[i]!.seat = joined.seat as SeatId;
  }
  await until(() => seats.every((s) => s.views.length > 0 && latest(s).phase === 'market'));
  const room = server.rooms.get(created.code)! as unknown as Room<GameState>;
  return { seats, room, code: created.code, matchId: created.matchId };
}

const move = (seat: Seat, matchId: string, m: unknown, seq = ++seat.seq) =>
  send(seat.client, 'match:move', { matchId, seq, move: m });

const synced = (seats: Seat[], room: Room<GameState>) =>
  until(() => seats.every((s) => version(s) === room.match.version));

async function playMarket(seats: Seat[], room: Room<GameState>, matchId: string) {
  while (room.game.phase === 'market') {
    const turn = seats.find((s) => s.seat === room.game.market!.seat)!;
    expect(await move(turn, matchId, { type: 'take-blueprint', position: 0 })).toEqual({
      ok: true,
    });
  }
  await synced(seats, room);
}

/** No view may name a card of another hand or a deck, or carry the seed. */
function expectNoLeaks(seats: Seat[]) {
  for (const s of seats) {
    for (const { view } of s.views) {
      const json = JSON.stringify(view);
      expect(json).not.toMatch(/rngState|"seed"|"blueprintDeck"|"contractorDeck"/);
      if (view.phase === 'waiting') continue;
      expect(Object.keys(view.hands)).toEqual([s.seat]);
      expect(view.you).toBe(s.seat);
    }
  }
}

describe('Fantastic Factories over sockets', () => {
  it('seats five, telling everyone who is there', async () => {
    const { seats, code } = await table(5);
    expect(seats.map((s) => s.seat)).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
    await until(() => seats.every((s) => Object.values(s.presences.at(-1)!).every(Boolean)));
    for (const s of seats) {
      const presence = s.presences.at(-1)!;
      expect(presence.you).toBe(s.seat);
      expect(Object.keys(presence).filter((k) => k !== 'you')).toHaveLength(5);
      expect(latest(s).handCounts).toEqual({ p1: 4, p2: 4, p3: 4, p4: 4, p5: 4 });
    }
    const late = await connect();
    expect(await send(late.client, 'room:join', { code, name: 'Fay' })).toEqual({
      ok: false,
      error: 'room-full',
    });
    expectNoLeaks(seats);

    seats[4]!.client.disconnect();
    await until(
      () => (seats[0]!.presences.at(-1)!.p5 as { online: boolean } | null)?.online === false,
    );
  });

  it('takes interleaved work moves from five seats, drawing in the server’s order', async () => {
    const store = new MemoryMatchStore();
    const { seats, room, matchId } = await table(5, store);
    await playMarket(seats, room, matchId);
    const deck = [...room.game.blueprintDeck];
    const start = room.match.version;
    const handsBefore = Object.fromEntries(
      seats.map((s) => [s.seat, [...latest(s).hands[s.seat]!]]),
    );

    // Every seat puts three dice on Research at once, each move also resent with its `seq`.
    const acks: Promise<AckResult>[] = [];
    for (let die = 0; die < 3; die++) {
      for (const s of seats) {
        const seq = ++s.seq;
        const m = { type: 'place-hq', die, floor: 'research' };
        acks.push(move(s, matchId, m, seq), move(s, matchId, m, seq));
      }
    }
    for (const ack of await Promise.all(acks)) expect(ack).toEqual({ ok: true });
    expect(room.match.version).toBe(start + 15);
    await synced(seats, room);

    const moves = store.loadMatch(matchId)!.moves.filter((m) => m.n > start);
    expect(moves.map((m) => m.n)).toEqual(Array.from({ length: 15 }, (_, i) => start + 1 + i));
    // Each version's draws are the next cards of the deck, in the mover's hand.
    let drawn = 0;
    const hands: Record<string, BlueprintId[]> = handsBefore;
    for (const { n, by } of moves) {
      const mover = seats.find((s) => s.seat === by)!;
      const view = mover.views.find((v) => v.version === n)!.view as TableView;
      const offset = deck.length - view.blueprintDeckSize;
      expect(offset).toBeGreaterThan(drawn);
      hands[by] = [...hands[by]!, ...deck.slice(drawn, offset)];
      expect(view.hands[by as SeatId]).toEqual(hands[by]);
      drawn = offset;
    }
    // Every client got every version, never going back.
    for (const s of seats) {
      const seen = s.views.map((v) => v.version);
      expect(seen).toEqual([...seen].sort((a, b) => a - b));
      for (let n = start; n <= room.match.version; n++) expect(seen).toContain(n);
      expect(latest(s).players).toEqual(room.game.players);
    }
    expectNoLeaks(seats);
  });

  it('takes builds and Done from every seat at once, and a resend changes nothing', async () => {
    const { seats, room, matchId } = await table(3);
    await playMarket(seats, room, matchId);
    // Give each seat two free cards of one tool to build with (through the test route).
    const pairs: [BlueprintId, BlueprintId][] = [
      ['fitness-center-1', 'fitness-center-2'],
      ['gymnasium-1', 'gymnasium-2'],
      ['temp-agency-1', 'temp-agency-2'],
    ];
    const used = new Set<BlueprintId>(pairs.flat());
    for (const [card, discard] of pairs) {
      expect(blueprintOf(card).tool).toBe(blueprintOf(discard).tool);
      expect(BLUEPRINT_IDS).toContain(card);
    }
    const hands = Object.fromEntries(seats.map((s, i) => [s.seat, [...pairs[i]!]]));
    const res = await fetch(`${server!.url}/__e2e/rooms/${room.code}/game`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        hands,
        blueprintDeck: room.game.blueprintDeck.filter((card) => !used.has(card)),
      }),
    });
    expect(res.ok).toBe(true);
    await synced(seats, room);
    const start = room.match.version;

    const acks = seats.flatMap((s, i) => {
      const [card, discard] = pairs[i]!;
      const seq = ++s.seq;
      const build = { type: 'build', card, discard };
      return [move(s, matchId, build, seq), move(s, matchId, build, seq)];
    });
    for (const ack of await Promise.all(acks)) expect(ack).toEqual({ ok: true });
    expect(room.match.version).toBe(start + 3);

    const done = seats.flatMap((s) => {
      const seq = ++s.seq;
      return [move(s, matchId, { type: 'done' }, seq), move(s, matchId, { type: 'done' }, seq)];
    });
    for (const ack of await Promise.all(done)) expect(ack).toEqual({ ok: true });
    expect(room.match.version).toBe(start + 6);
    await synced(seats, room);
    for (const [i, s] of seats.entries()) {
      expect(latest(s)).toMatchObject({ phase: 'market', round: 2 });
      expect(latest(s).players[s.seat]!.compound).toEqual([
        { card: pairs[i]![0], activated: false },
      ]);
    }
    expectNoLeaks(seats);
  });

  it('refuses a move out of turn or of the wrong shape, changing nothing', async () => {
    const { seats, room, matchId } = await table(3);
    const start = room.match.version;
    const waiting = seats.find((s) => s.seat !== room.game.market!.seat)!;
    expect(await move(waiting, matchId, { type: 'take-blueprint', position: 0 })).toEqual({
      ok: false,
      error: 'not-your-turn',
    });
    expect(await move(seats[0]!, matchId, { type: 'take-blueprint', position: 9 })).toEqual({
      ok: false,
      error: 'bad-request',
    });
    expect(await move(seats[0]!, matchId, { type: 'table:leave', seat: 'p2' })).toEqual({
      ok: false,
      error: 'bad-request',
    });
    expect(room.match.version).toBe(start);
  });

  it('holds a seat left mid work phase for a newcomer, who sees its hand and finishes it', async () => {
    const { seats, room, matchId, code } = await table(3);
    await playMarket(seats, room, matchId);
    const ben = seats[1]!;
    const hand = latest(ben).hands[ben.seat];
    expect(await send(ben.client, 'room:leave', {})).toEqual({ ok: true });
    for (const s of [seats[0]!, seats[2]!]) await move(s, matchId, { type: 'done' });
    await synced([seats[0]!, seats[2]!], room);
    expect(latest(seats[0]!)).toMatchObject({ phase: 'work', round: 1 });
    expect(latest(seats[0]!).players[ben.seat]!.done).toBe(false);
    await until(() => seats[0]!.presences.at(-1)![ben.seat] === null);

    const di = await connect();
    const joined = await send<JoinResult>(di.client, 'room:join', { code, name: 'Di' });
    if (!joined.ok) throw new Error('join failed');
    expect(joined).toMatchObject({ seat: ben.seat, matchId, seq: 0 });
    di.seat = joined.seat as SeatId;
    await until(() => di.views.length > 0);
    expect(latest(di).hands[di.seat]).toEqual(hand);
    expect(await move(di, matchId, { type: 'done' })).toEqual({ ok: true });
    await synced([seats[0]!, di, seats[2]!], room);
    expect(latest(di)).toMatchObject({ phase: 'market', round: 2 });
  });

  it('after a game, drops a leaver from presence and rematches those who stay', async () => {
    const { seats, room, matchId } = await table(3);
    const res = await fetch(`${server!.url}/__e2e/rooms/${room.code}/game`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ phase: 'over', market: null }),
    });
    expect(res.ok).toBe(true);
    await until(() => seats.every((s) => latest(s).phase === 'over'));

    const [ana, ben, cy] = seats as [Seat, Seat, Seat];
    expect(await send(ben.client, 'room:leave', {})).toEqual({ ok: true });
    await until(() => [ana, cy].every((s) => !('p2' in s.presences.at(-1)!)));

    for (const s of [ana, cy]) {
      expect(await send(s.client, 'room:rematch', { matchId })).toEqual({ ok: true });
    }
    await until(() => [ana, cy].every((s) => s.views.at(-1)!.matchId !== matchId));
    for (const s of [ana, cy]) {
      expect(latest(s)).toMatchObject({ phase: 'market', round: 1, seats: ['p1', 'p3'] });
    }
  });
});

describe('a solo game over a socket (Fantastic Factories 08)', () => {
  async function solo(difficulty = 'medium') {
    server = await startTestServer(new RoomManager({ seed: () => 5 }), { e2eHooks: true });
    const ana = await connect();
    const created = await send<JoinResult>(ana.client, 'room:create', {
      name: 'Ana',
      game: 'fantastic-factories',
      config: { solo: difficulty },
    });
    if (!created.ok) throw new Error('create failed');
    await until(() => ana.views.length > 0);
    const room = server.rooms.get(created.code)! as unknown as Room<GameState>;
    return { ana, room, matchId: created.matchId };
  }

  it('starts at once, with no waiting room, and shows The Machine to its player', async () => {
    const { ana } = await solo('hard');
    expect(latest(ana)).toMatchObject({ phase: 'market', you: 'p1', seats: ['p1'] });
    expect(latest(ana).machine).toMatchObject({ difficulty: 'hard', goods: 0, dice: [] });
    expect(latest(ana).machine?.compound).toHaveLength(4);
    expectNoLeaks([ana]);
  });

  it('plays The Machine itself after the player’s Done, and refuses it from the client', async () => {
    const { ana, room, matchId } = await solo();
    expect(await move(ana, matchId, { type: 'take-blueprint', position: 0 })).toEqual({ ok: true });
    expect(await move(ana, matchId, { type: 'done' })).toEqual({ ok: true });
    // The server's scheduler plays its turn with no client asking.
    await until(() => latest(ana).round === 2 && latest(ana).phase === 'market');
    expect(latest(ana).machine?.dice).toHaveLength(5);
    expect(latest(ana).machine?.last?.round).toBe(1);
    expect(room.game.phase).toBe('market');

    const version = room.match.version;
    for (const m of [{ type: 'machine-turn' }, { type: 'machine-turn', by: 'system' }]) {
      expect(await move(ana, matchId, m)).toEqual({ ok: false, error: 'bad-request' });
    }
    expect(room.match.version).toBe(version);
    expectNoLeaks([ana]);
  });

  it('shows the finished game with The Machine as an opponent in the stored outcome', async () => {
    const { ana, room } = await solo('easy');
    const res = await fetch(`${server!.url}/__e2e/rooms/${room.code}/game`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ phase: 'over', market: null }),
    });
    expect(res.ok).toBe(true);
    await until(() => latest(ana).phase === 'over');
    expect(latest(ana).machine).toBeDefined();
    expect(rankingInView(latest(ana)).flat().sort()).toEqual(['machine', 'p1']);
  });
});

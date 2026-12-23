// Bomb Busters' hidden hands over the wire (Bomb Busters 02): with five seats, every payload a
// client receives holds its own uncut wires only (no teammate's, no tile set aside, no seed),
// before and after cuts, after a failed cut, and after a restart that rebuilds the match from
// its log. Then "Retry" / "Next mission" as a rematch every seated player accepts, with the
// Captain moved to the next seat.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  SEATS,
  dialStart,
  legalMoves,
  nextCaptain,
  slotAt,
  valueOf,
  type BombBustersState,
  type BombBustersView,
  type DualCutMove,
  type GameState,
  type SeatId,
  type TableView,
} from '@bomb-busters/rules';
import type { AckResult, JoinResult } from '@platform/protocol';
import { afterEach, describe, expect, it } from 'vitest';
import { createRegistry } from './games';
import { RoomManager, restoreMatch, type Room } from './rooms';
import { SqliteMatchStore, type MatchStore } from './store';
import { startTestServer, type Client } from './test-server';

type Server = Awaited<ReturnType<typeof startTestServer>>;

/** A seed long enough that its digits never show up by chance in a payload. */
const SEED = 987_654_321;
const NAMES = ['Ana', 'Ben', 'Cy', 'Di', 'Eli'];

const dirs: string[] = [];
const tempFile = () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bomb-store-'));
  dirs.push(dir);
  return path.join(dir, 'rooms.sqlite');
};

let servers: Server[] = [];
const stores: MatchStore[] = [];
afterEach(async () => {
  // Close the stores first: Windows cannot delete an open database file.
  for (const server of servers) {
    server.rooms.close();
    await server.close();
  }
  servers = [];
  for (const store of stores.splice(0)) store.close();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

async function serverOn(file: string): Promise<Server> {
  const server = await startTestServer(
    new RoomManager({ seed: () => SEED, store: new SqliteMatchStore(file) }),
  );
  servers.push(server);
  return server;
}

interface Envelope {
  matchId: string;
  version: number;
  seat: SeatId;
  view: BombBustersView;
}

interface Seat {
  client: Client;
  seat: SeatId;
  token: string;
  seq: number;
  /** Every view this client received, in order. */
  views: Envelope[];
  /** Everything the server sent this client: events and the answers to its requests. */
  payloads: { event: string; payload: unknown }[];
}

type Loose = {
  onAny(listener: (event: string, payload: unknown) => void): void;
  emitWithAck(event: string, payload: unknown): Promise<unknown>;
};

async function connect(server: Server): Promise<Seat> {
  const client = await server.connect();
  const seat: Seat = { client, seat: 'p1', token: '', seq: 0, views: [], payloads: [] };
  (client as unknown as Loose).onAny((event, payload) => {
    seat.payloads.push({ event, payload });
    if (event === 'match:view') seat.views.push(payload as Envelope);
  });
  return seat;
}

async function send<T = AckResult>(seat: Seat, event: string, payload: unknown): Promise<T> {
  const result = (await (seat.client as unknown as Loose).emitWithAck(event, payload)) as T;
  seat.payloads.push({ event: `ack ${event}`, payload: result });
  return result;
}

const joined = (result: JoinResult) => {
  if (!result.ok) throw new Error(`refused: ${result.error}`);
  return result;
};

/** Waits (by content) until something is true of what the clients received. */
const until = (check: () => boolean) =>
  expect.poll(check, { timeout: 4000, interval: 5 }).toBe(true);

const latest = (seat: Seat) => seat.views.at(-1)!.view as TableView;
const version = (seat: Seat) => seat.views.at(-1)?.version ?? -1;

const synced = (seats: Seat[], room: Room<BombBustersState>) =>
  until(() => seats.every((s) => version(s) === room.match.version));

const move = (seat: Seat, matchId: string, m: unknown) =>
  send(seat, 'match:move', { matchId, seq: ++seat.seq, move: m });

const dealt = (state: BombBustersState): GameState => {
  if (state.phase === 'waiting') throw new Error('not dealt yet');
  return state;
};

/**
 * `players` players at `mission`, all dealt; by default five at mission 8 (one red wire "1 out
 * of 2", yellow "2 out of 3").
 */
async function table(server: Server, players = 5, mission = 'm8') {
  const seats: Seat[] = [];
  for (let i = 0; i < players; i++) seats.push(await connect(server));
  const created = joined(
    await send<JoinResult>(seats[0]!, 'room:create', {
      name: NAMES[0],
      game: 'bomb-busters',
      config: { players, mission },
    }),
  );
  seats[0]!.token = created.token;
  for (let i = 1; i < players; i++) {
    const result = joined(
      await send<JoinResult>(seats[i]!, 'room:join', { code: created.code, name: NAMES[i] }),
    );
    seats[i]!.seat = result.seat as SeatId;
    seats[i]!.token = result.token;
  }
  await until(() => seats.every((s) => s.views.length > 0 && latest(s).phase === 'info'));
  return { seats, code: created.code, matchId: created.matchId };
}

const TABLE_KEYS = [
  'captain',
  'characters',
  'dial',
  'ended',
  'equipment',
  'equipmentLog',
  'held',
  'inPlay',
  'labels',
  'lastAction',
  'markers',
  'mission',
  'missionData',
  'pending',
  'phase',
  'seats',
  'stabilized',
  'stands',
  'turn',
  'validated',
  'you',
];
const WAITING_KEYS = ['mission', 'phase', 'players', 'seated', 'you'];

/**
 * Nothing secret reached these clients: no seed, RNG state or set-aside field anywhere, every
 * view only the fields of a view, and every wire's face shown only when the client may see it
 * (its own, or cut or revealed). `game` is the server's state of the same match (faces move only
 * with the Walkie-Talkies, so it checks the older views too; after a swap, pass the latest views).
 */
function expectNoLeaks(seats: Seat[], game: GameState) {
  const numbers = [SEED, game.rngState].map((n) => new RegExp(`[:,[]${n}[,\\]}]`));
  for (const s of seats) {
    for (const { event, payload } of s.payloads) {
      const json = JSON.stringify(payload);
      expect(json, event).not.toMatch(/"(seed|rngState|setAside)"/);
      for (const n of numbers) expect(json, event).not.toMatch(n);
    }
    for (const envelope of s.views) {
      expect(Object.keys(envelope).sort()).toEqual(['matchId', 'seat', 'version', 'view']);
      expect(envelope.seat).toBe(s.seat);
      const { view } = envelope;
      expect(view.you).toBe(s.seat);
      if (view.phase === 'waiting') {
        expect(Object.keys(view).sort()).toEqual(WAITING_KEYS);
        continue;
      }
      expect(Object.keys(view).sort()).toEqual(TABLE_KEYS);
      const last = view.lastAction;
      if (last?.type === 'dual-cut' && last.result !== 'cut')
        expect(last).not.toHaveProperty('own');
      // A pending Double Detector: why there is a choice only for the teammate, never an own wire.
      if (view.pending) {
        expect(view.pending).not.toHaveProperty('own');
        expect(view.pending.prompt !== undefined).toBe(view.pending.seat === s.seat);
        // A Walkie-Talkies offer: who swaps with whom and the offered wire's place, never a face.
        if (view.pending.kind === 'swap') {
          const keys = ['by', 'give', 'kind', 'seat', ...(view.pending.prompt ? ['prompt'] : [])];
          expect(Object.keys(view.pending).sort()).toEqual(keys.sort());
        }
      }
      // A swap is logged by places only.
      for (const entry of view.equipmentLog) {
        if (entry.card === 'walkie-talkies') {
          expect(Object.keys(entry).sort()).toEqual(['card', 'gave', 'got', 'seat', 'with']);
          for (const side of [entry.gave, entry.got]) {
            expect(Object.keys(side).sort()).toEqual(['from', 'to']);
          }
        }
      }
      for (const seat of view.seats) {
        for (const wire of (view.stands[seat] ?? []).flat()) {
          expect(Object.keys(wire).sort()).toEqual(['face', 'id', 'info', 'status']);
          const real = slotAt(game, wire.id)!.slot.face;
          const seen = view.phase === 'over' || seat === s.seat || wire.status !== 'uncut';
          expect(wire.face, `${s.seat} sees ${wire.id}`).toBe(seen ? real : null);
          expect(game.setAside).not.toContain(wire.face);
        }
      }
    }
  }
}

/**
 * A Dual Cut for the turn's seat, chosen from the server's state: right (the target holds the
 * value named), or wrong on a blue or yellow wire (the dial moves, an Info token is placed).
 */
function dualCut(game: GameState, right: boolean): DualCutMove {
  const found = legalMoves(game, game.turn!).find((m): m is DualCutMove => {
    if (m.type !== 'dual-cut') return false;
    const actual = valueOf(slotAt(game, m.target)!.slot);
    return right ? actual === m.value : actual !== m.value && actual !== 'red';
  });
  if (!found) throw new Error(`no ${right ? 'right' : 'wrong'} cut for ${game.turn}`);
  return found;
}

describe('Bomb Busters hidden hands over sockets', () => {
  it('sends each of five seats its own wires only, through cuts and a restart', async () => {
    const file = tempFile();
    const first = await serverOn(file);
    const { seats, code, matchId } = await table(first);
    const room = first.rooms.get(code)! as unknown as Room<BombBustersState>;
    const game = () => dealt(room.game);
    expect(seats.map((s) => s.seat)).toEqual(SEATS);
    expect(game().setAside).toHaveLength(2);
    expectNoLeaks(seats, game());

    // The setup Info tokens, each picked from the seat's own view.
    while (game().phase === 'info') {
      const turn = seats.find((s) => s.seat === game().turn)!;
      const [token] = legalMoves(latest(turn), turn.seat);
      expect(token?.type).toBe('place-info');
      expect(await move(turn, matchId, token)).toEqual({ ok: true });
      await synced(seats, room);
    }
    expect(game().phase).toBe('playing');
    expectNoLeaks(seats, game());

    // A right cut, then a wrong one: two wires faceup, then a moved dial and an Info token.
    for (const right of [true, false]) {
      const turn = seats.find((s) => s.seat === game().turn)!;
      expect(await move(turn, matchId, dualCut(game(), right))).toEqual({ ok: true });
      await synced(seats, room);
      expectNoLeaks(seats, game());
    }
    expect(game().lastAction).toMatchObject({ type: 'dual-cut', result: 'info' });
    expect(game().dial).toBe(dialStart(5) + 1);

    // The server stops without a last snapshot: the next start replays the match log.
    const before = game();
    const last = seats.map((s) => s.views.at(-1)!);
    first.rooms.flush();
    await first.close();

    const store = new SqliteMatchStore(file);
    stores.push(store);
    const { definition } = createRegistry().get('bomb-busters')!;
    const restored = restoreMatch(definition, store.loadMatch(matchId)!)!;
    expect(restored).toEqual({ state: before, version: room.match.version });
    for (const [i, s] of seats.entries()) {
      expect(definition.view(restored.state, s.seat, 0)).toEqual(last[i]!.view);
    }

    const second = await serverOn(file);
    const again = second.rooms.get(code)! as unknown as Room<BombBustersState>;
    expect(again.game).toEqual(before);
    const back: Seat[] = [];
    for (const s of seats) {
      const client = await connect(second);
      const result = joined(
        await send<JoinResult>(client, 'room:rejoin', { code, token: s.token }),
      );
      expect(result.seat).toBe(s.seat);
      Object.assign(client, { seat: s.seat, token: s.token, seq: result.seq });
      back.push(client);
    }
    await until(() => back.every((s) => s.views.length > 0));
    for (const [i, s] of back.entries()) expect(s.views.at(-1)).toEqual(last[i]);
    expectNoLeaks(back, before);

    // And play goes on, still private: another wrong cut after the restart.
    const turn = back.find((s) => s.seat === dealt(again.game).turn)!;
    expect(await move(turn, matchId, dualCut(dealt(again.game), false))).toEqual({ ok: true });
    await synced(back, again);
    expect(dealt(again.game).dial).toBe(dialStart(5) + 2);
    expectNoLeaks(back, dealt(again.game));
  });
});

describe('Bomb Busters retry and next mission over sockets', () => {
  async function hooked(): Promise<Server> {
    const server = await startTestServer(new RoomManager({ seed: () => SEED }), {
      e2eHooks: true,
    });
    servers.push(server);
    return server;
  }

  /** Ends the room's mission on a red wire (the test route's prepared position). */
  async function explode(server: Server, code: string) {
    const res = await fetch(`${server.url}/__e2e/rooms/${code}/game`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ phase: 'over', ended: { won: false, reason: 'red-wire' } }),
    });
    expect(res.ok).toBe(true);
  }

  interface Offer {
    matchId: string;
    by: SeatId | null;
    config: unknown;
    accepted: SeatId[];
  }
  const offer = (seat: Seat) =>
    seat.payloads.findLast((p) => p.event === 'room:rematch-offer')?.payload as Offer | undefined;
  const presence = (seat: Seat) =>
    seat.payloads.findLast((p) => p.event === 'room:presence')?.payload as Record<string, unknown>;

  /** Forgets what the clients received so far (a new match is checked on its own). */
  const forget = (seats: Seat[]) => {
    for (const s of seats) {
      s.views.length = 0;
      s.payloads.length = 0;
      s.seq = 0;
    }
  };
  /** Only what the clients received of match `matchId`. */
  const of = (seats: Seat[], matchId: string) =>
    seats.map((s) => ({ ...s, views: s.views.filter((v) => v.matchId === matchId) }));

  it('starts the next mission once all accept, with the next Captain; then without a leaver', async () => {
    const server = await hooked();
    const { seats, code, matchId } = await table(server, 3, 'm1');
    const [ana, ben, cy] = seats as [Seat, Seat, Seat];
    const room = server.rooms.get(code)! as unknown as Room<BombBustersState>;
    const captain = dealt(room.game).captain;
    expect(await send(ana, 'room:rematch', { matchId })).toEqual({
      ok: false,
      error: 'game-not-over',
    });

    await explode(server, code);
    await until(() => seats.every((s) => latest(s).phase === 'over'));
    forget(seats);

    // Ana offers mission 2; Ben accepts; Ana takes her offer back: nothing starts.
    expect(await send(ana, 'room:rematch', { matchId, config: { mission: 'm2' } })).toEqual({
      ok: true,
    });
    await until(() => seats.every((s) => offer(s)?.by === 'p1'));
    expect(offer(cy)).toEqual({
      matchId,
      by: 'p1',
      config: { players: 3, mission: 'm2' },
      accepted: ['p1'],
    });
    expect(await send(ben, 'room:rematch', { matchId })).toEqual({ ok: true });
    await until(() => seats.every((s) => offer(s)?.accepted.join() === 'p1,p2'));
    expect(await send(ana, 'room:rematch-decline', { matchId })).toEqual({ ok: true });
    await until(() => seats.every((s) => offer(s)?.by === null));
    expect(room.match.id).toBe(matchId);

    // Cy offers it again and both others accept: the next mission starts for all three.
    expect(await send(cy, 'room:rematch', { matchId, config: { mission: 'm2' } })).toEqual({
      ok: true,
    });
    expect(await send(ana, 'room:rematch', { matchId })).toEqual({ ok: true });
    expect(room.match.id).toBe(matchId);
    expect(await send(ben, 'room:rematch', { matchId })).toEqual({ ok: true });
    const second = room.match.id;
    expect(second).not.toBe(matchId);
    await until(() => seats.every((s) => s.views.at(-1)?.matchId === second));
    const next = nextCaptain(['p1', 'p2', 'p3'], captain);
    for (const s of seats) {
      expect(latest(s)).toMatchObject({
        phase: 'info',
        mission: 'm2',
        seats: ['p1', 'p2', 'p3'],
        captain: next,
        turn: next,
      });
      expect(offer(s)).toMatchObject({ matchId: second, by: null, accepted: [] });
    }
    expectNoLeaks(of(seats, second), dealt(room.game));

    // Every seat's `seq` starts again at 0: the Captain places their Info token with seq 1.
    const first = seats.find((s) => s.seat === next)!;
    expect(await move(first, second, legalMoves(latest(first), next)[0])).toEqual({ ok: true });
    await synced(seats, room);

    // That mission ends too, and Cy leaves: Ana and Ben play the next one, two stands each.
    await explode(server, code);
    await until(() => seats.every((s) => latest(s).phase === 'over'));
    forget(seats);
    expect(await send(cy, 'room:leave', {})).toEqual({ ok: true });
    await until(() => [ana, ben].every((s) => presence(s) && !('p3' in presence(s))));
    expect(await send(ben, 'room:rematch', { matchId: second })).toEqual({ ok: true });
    expect(await send(ana, 'room:rematch', { matchId: second })).toEqual({ ok: true });
    const third = room.match.id;
    expect(third).not.toBe(second);
    await until(() => [ana, ben].every((s) => s.views.at(-1)?.matchId === third));
    const after = nextCaptain(['p1', 'p2'], next);
    for (const s of [ana, ben]) {
      expect(latest(s)).toMatchObject({
        phase: 'info',
        mission: 'm2',
        seats: ['p1', 'p2'],
        captain: after,
      });
      expect(latest(s).stands[s.seat]).toHaveLength(2);
    }
    expect(cy.views).toEqual([]);
    expectNoLeaks(of([ana, ben], third), dealt(room.game));
  });
});

describe('Bomb Busters Double Detector over sockets', () => {
  const slot = (face: string) => ({ face, status: 'uncut', info: null });

  it('asks a seat that is not on turn, shows the others no reason, and passes the turn after', async () => {
    const server = await startTestServer(new RoomManager({ seed: () => SEED }), {
      e2eHooks: true,
    });
    servers.push(server);
    const { seats, code, matchId } = await table(server, 4, 'm8');
    const room = server.rooms.get(code)! as unknown as Room<BombBustersState>;
    const [p1, p2, p3, p4] = seats as [Seat, Seat, Seat, Seat];

    // p1 holds a 5; p3 holds two 5s (both wires match); the others hold one wire each.
    const res = await fetch(`${server.url}/__e2e/rooms/${code}/game`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        phase: 'playing',
        turn: 'p1',
        stands: {
          p1: [[slot('5'), slot('9')]],
          p2: [[slot('7')]],
          p3: [[slot('5'), slot('5')]],
          p4: [[slot('8')]],
        },
        markers: [],
        inPlay: { blue: [5, 7, 8, 9], red: 0, yellow: 0 },
        validated: [],
        dial: dialStart(4),
        lastAction: null,
        ended: null,
        setAside: [],
      }),
    });
    expect(res.ok).toBe(true);
    await synced(seats, room);

    const detect = {
      type: 'dual-cut',
      target: 'p3:1:1',
      value: 5,
      own: 'p1:1:1',
      detector: 'double',
      second: 'p3:1:2',
    };
    expect(await move(p1, matchId, detect)).toEqual({ ok: true });
    await synced(seats, room);

    // Only p3 is asked, and only p3 sees why; nobody sees p1's own wire.
    for (const s of seats) {
      const pending = latest(s).pending;
      expect(pending, s.seat).toMatchObject({ seat: 'p3', by: 'p1', value: 5 });
      expect(pending).not.toHaveProperty('own');
      expect(pending?.prompt, s.seat).toBe(s.seat === 'p3' ? 'choose-cut' : undefined);
      expect(JSON.stringify(s.payloads.at(-1))).not.toContain('"own"');
    }
    expect(latest(p2).stands.p3![0]!.map((w) => w.face)).toEqual([null, null]);
    expect(latest(p3).stands.p3![0]!.map((w) => w.face)).toEqual(['5', '5']);

    // Everyone else is refused with answer-first, the turn's seat included.
    const refused = { ok: false, error: 'answer-first' };
    expect(await move(p1, matchId, { type: 'reveal-red' })).toMatchObject(refused);
    expect(await move(p2, matchId, { type: 'choose-cut', wire: 'p3:1:1' })).toMatchObject(refused);
    expect(await move(p4, matchId, { type: 'solo-cut', value: 8 })).toMatchObject(refused);
    // The wrong kind of answer from the right seat.
    expect(await move(p3, matchId, { type: 'choose-info', wire: 'p3:1:1' })).toMatchObject({
      ok: false,
    });
    expect(dealt(room.game).pending).not.toBeNull();

    // p3 answers, though it is p1's turn: the wire is cut, the turn passes to p2.
    expect(await move(p3, matchId, { type: 'choose-cut', wire: 'p3:1:2' })).toEqual({ ok: true });
    await synced(seats, room);
    const game = dealt(room.game);
    expect(game.pending).toBeNull();
    expect(game.turn).toBe('p2');
    expect(game.stands.p3![0]!.map((w) => w.status)).toEqual(['uncut', 'cut']);
    expect(game.stands.p1![0]![0]!.status).toBe('cut');
    for (const s of seats) {
      expect(latest(s).pending).toBeNull();
      expect(latest(s).characters.p1!.used).toBe(true);
    }
    // Views from before the prepared position no longer match it: check the latest only.
    expectNoLeaks(
      seats.map((s) => ({ ...s, views: s.views.slice(-1) })),
      game,
    );

    // A second use by p1 is refused later, and a repeated answer is a harmless no-op.
    expect(
      await send(p3, 'match:move', {
        matchId,
        seq: p3.seq,
        move: { type: 'choose-cut', wire: 'p3:1:1' },
      }),
    ).toEqual({ ok: true });
    expect(dealt(room.game).stands.p3![0]![0]!.status).toBe('uncut');
  });
});

describe('Bomb Busters Equipment over sockets', () => {
  const slot = (face: string) => ({ face, status: 'uncut', info: null });
  const card = (id: string) => ({ id, unlocked: true, used: false, usedBy: null });

  it('plays cards from seats that are not on turn, asks the swap alone, and leaks nothing', async () => {
    const server = await startTestServer(new RoomManager({ seed: () => SEED }), {
      e2eHooks: true,
    });
    servers.push(server);
    const { seats, code, matchId } = await table(server, 3, 'm8');
    const room = server.rooms.get(code)! as unknown as Room<BombBustersState>;
    const [p1, p2, p3] = seats as [Seat, Seat, Seat];

    const res = await fetch(`${server.url}/__e2e/rooms/${code}/game`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        phase: 'playing',
        turn: 'p1',
        stands: {
          p1: [[slot('5'), slot('9')]],
          p2: [[slot('4'), slot('6')]],
          p3: [[slot('7'), slot('8')]],
        },
        markers: [],
        inPlay: { blue: [4, 5, 6, 7, 8, 9], red: 0, yellow: 0 },
        validated: [],
        dial: dialStart(3) + 1,
        lastAction: null,
        ended: null,
        setAside: [],
        pending: null,
        stabilized: false,
        labels: [],
        equipmentLog: [],
        equipment: [card('walkie-talkies'), card('general-radar'), card('rewinder')],
      }),
    });
    expect(res.ok).toBe(true);
    await synced(seats, room);
    const latestOnly = () => seats.map((s) => ({ ...s, views: s.views.slice(-1) }));

    // p3, not on turn, asks the General Radar: everyone sees the answers per seat, no wire.
    const radar = { type: 'use-equipment', card: 'general-radar', params: { value: 6 } };
    expect(await move(p3, matchId, radar)).toEqual({ ok: true });
    await synced(seats, room);
    for (const s of seats) {
      expect(latest(s).equipmentLog).toEqual([
        {
          card: 'general-radar',
          seat: 'p3',
          value: 6,
          answers: { p1: [false], p2: [true], p3: [false] },
        },
      ]);
      expect(latest(s).equipment.find((c) => c.id === 'general-radar')).toMatchObject({
        used: true,
        usedBy: 'p3',
      });
      expect(latest(s).turn).toBe('p1');
    }
    expectNoLeaks(latestOnly(), dealt(room.game));
    // A second use of the same card is refused, with the card's reason.
    expect(await move(p2, matchId, radar)).toMatchObject({ ok: false, error: 'equipment-used' });

    // p2 offers the Walkie-Talkies to p1: only p1 is asked, and everyone else waits.
    const walkie = {
      type: 'use-equipment',
      card: 'walkie-talkies',
      params: { give: 'p2:1:1', with: 'p1' },
    };
    expect(await move(p2, matchId, walkie)).toEqual({ ok: true });
    await synced(seats, room);
    for (const s of seats) {
      const pending = latest(s).pending;
      expect(pending, s.seat).toMatchObject({ kind: 'swap', seat: 'p1', by: 'p2', give: 'p2:1:1' });
      expect(pending?.prompt, s.seat).toBe(s.seat === 'p1' ? 'choose-swap' : undefined);
    }
    expect(latest(p3).stands.p2![0]!.map((w) => w.face)).toEqual([null, null]);
    expectNoLeaks(latestOnly(), dealt(room.game));
    const refused = { ok: false, error: 'answer-first' };
    expect(
      await move(p3, matchId, { type: 'use-equipment', card: 'rewinder', params: {} }),
    ).toMatchObject(refused);
    expect(await move(p2, matchId, { type: 'choose-swap', wire: 'p2:1:2' })).toMatchObject(refused);
    expect(await move(p1, matchId, { type: 'reveal-red' })).toMatchObject(refused);
    expect(await move(p1, matchId, { type: 'choose-swap', wire: 'p2:1:2' })).toMatchObject({
      ok: false,
    });

    // p1 gives back its 5: the 4 goes to p1's stand, sorted, and the 5 to p2's.
    expect(await move(p1, matchId, { type: 'choose-swap', wire: 'p1:1:1' })).toEqual({ ok: true });
    await synced(seats, room);
    const game = dealt(room.game);
    expect(game.pending).toBeNull();
    expect(game.stands.p1![0]!.map((w) => w.face)).toEqual(['4', '9']);
    expect(game.stands.p2![0]!.map((w) => w.face)).toEqual(['5', '6']);
    expect(game.turn).toBe('p1');
    for (const s of seats) {
      expect(latest(s).pending).toBeNull();
      expect(latest(s).equipmentLog.at(-1)).toEqual({
        card: 'walkie-talkies',
        seat: 'p2',
        with: 'p1',
        gave: { from: 'p2:1:1', to: 'p1:1:1' },
        got: { from: 'p1:1:1', to: 'p2:1:1' },
      });
    }
    expect(latest(p1).stands.p1![0]!.map((w) => w.face)).toEqual(['4', '9']);
    expect(latest(p2).stands.p2![0]!.map((w) => w.face)).toEqual(['5', '6']);
    expect(latest(p3).stands.p1![0]!.map((w) => w.face)).toEqual([null, null]);
    expectNoLeaks(latestOnly(), game);

    // The Rewinder, from the seat that is not on turn, once the answer is given.
    expect(
      await move(p3, matchId, { type: 'use-equipment', card: 'rewinder', params: {} }),
    ).toEqual({ ok: true });
    await synced(seats, room);
    expect(dealt(room.game).dial).toBe(dialStart(3));
    // A used card stays used, whoever asks.
    expect(
      await move(p1, matchId, { type: 'use-equipment', card: 'rewinder', params: {} }),
    ).toMatchObject({ ok: false, error: 'equipment-used' });
  });
});

// Bomb Busters 08, mission 30 ("Speed Mission!") over sockets: what each seat receives through the
// steps. Per seat, every payload holds its own uncut wires only and none of the mission's hidden data
// (the Number deck and its order, the card drawn at 5:52, when reports open again, every deadline,
// the seed), through the opening, stops, the three cards, the mute expert's signals, a restart that
// rebuilds the match from its log with several stops passed, and the end. The clock is the test's
// own (`now`), and the stops are played the way the platform does (`runDue`, then the broadcast).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  SPEED_END_MS,
  SPEED_STAGES,
  legalMoves,
  slotAt,
  speedGoAt,
  type BombBustersState,
  type BombBustersView,
  type GameState,
  type SeatId,
  type TableView,
  type WireId,
} from '@bomb-busters/rules';
import type { AckResult, JoinResult } from '@platform/protocol';
import { afterEach, describe, expect, it } from 'vitest';
import { RoomManager, type Room } from './rooms';
import { SqliteMatchStore } from './store';
import { startTestServer, type Client } from './test-server';

type Server = Awaited<ReturnType<typeof startTestServer>>;

/** A seed long enough that its digits never show up by chance in a payload. */
const SEED = 987_654_321;
const NAMES = ['Ana', 'Ben', 'Cy'];
const SECOND = 1000;
const ACK = { type: 'ack-popup' } as const;
const SPEED_KEYS = [
  'cards',
  'leftMs',
  'mute',
  'open',
  'ping',
  'reports',
  'shot',
  'skipped',
  'step',
  'stops',
];

const dirs: string[] = [];
const tempFile = () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bomb-m30-'));
  dirs.push(dir);
  return path.join(dir, 'rooms.sqlite');
};

const clock = (at = 1_800_000_000_000) => {
  const c = { at, now: () => c.at };
  return c;
};
type Clock = ReturnType<typeof clock>;

let servers: Server[] = [];
const stores: SqliteMatchStore[] = [];
afterEach(async () => {
  for (const server of servers) {
    server.rooms.close();
    await server.close();
  }
  servers = [];
  for (const store of stores.splice(0)) store.close();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

async function serverOn(file: string, c: Clock): Promise<Server> {
  const store = new SqliteMatchStore(file);
  stores.push(store);
  const server = await startTestServer(new RoomManager({ seed: () => SEED, store, now: c.now }));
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
  views: Envelope[];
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

const until = (check: () => boolean, timeout = 4000) =>
  expect.poll(check, { timeout, interval: 5 }).toBe(true);

const latest = (seat: Seat) => seat.views.at(-1)!.view as TableView;
const version = (seat: Seat) => seat.views.at(-1)?.version ?? -1;
const synced = (seats: Seat[], room: Room<BombBustersState>) =>
  until(() => seats.every((s) => version(s) === room.match.version));
const move = (seat: Seat, matchId: string, m: unknown) =>
  send<AckResult>(seat, 'match:move', { matchId, seq: ++seat.seq, move: m });

const dealt = (state: BombBustersState): GameState => {
  if (state.phase === 'waiting') throw new Error('not dealt yet');
  return state;
};

async function table(server: Server, players = 3) {
  const seats: Seat[] = [];
  for (let i = 0; i < players; i++) seats.push(await connect(server));
  const created = joined(
    await send<JoinResult>(seats[0]!, 'room:create', {
      name: NAMES[0],
      game: 'bomb-busters',
      config: { players, mission: 'm30' },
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
  await until(() =>
    seats.every((s) => s.views.length > 0 && (latest(s).phase as string) !== 'waiting'),
  );
  return { seats, code: created.code, matchId: created.matchId };
}

/** The pieces of the server's hidden state that no payload may carry, as JSON text. */
function secrets(state: GameState): { name: string; text: string }[] {
  const out = [
    { name: 'seed', text: String(SEED) },
    { name: 'rngState', text: String(state.rngState) },
  ];
  if (state.equipmentDeck.length >= 2) {
    out.push({ name: 'equipmentDeck', text: JSON.stringify(state.equipmentDeck) });
  }
  const hidden = state.missionSecret.speed;
  if (hidden && hidden.deck.length >= 2) {
    out.push({ name: 'speed.deck', text: JSON.stringify(hidden.deck) });
  }
  const deadline = state.missionSecret.timer?.deadline;
  if (typeof deadline === 'number') out.push({ name: 'timer.deadline', text: String(deadline) });
  if (typeof hidden?.reportsAt === 'number') {
    out.push({ name: 'speed.reportsAt', text: String(hidden.reportsAt) });
  }
  return out;
}

/**
 * Nothing secret reached these clients: only the fields of a view, only the open data of the speed
 * rule, no hidden text of the server's state, each wire's face only when its seat may see it, and
 * the drawn card only as has / has not.
 */
function expectPrivate(seats: Seat[], state: GameState) {
  const hidden = secrets(state);
  for (const s of seats) {
    for (const { event, payload } of s.payloads) {
      const json = JSON.stringify(payload);
      for (const secret of hidden) {
        expect(json, `${event} to ${s.seat} leaks ${secret.name}`).not.toContain(secret.text);
      }
      expect(json, event).not.toMatch(
        /"(seed|rngState|missionSecret|equipmentDeck|deadline|drawn|reportsAt)"/,
      );
    }
    for (const { view } of s.views) {
      expect(view.you).toBe(s.seat);
      if (view.phase === 'waiting') continue;
      const data = view.missionData.speed;
      if (data) {
        for (const key of Object.keys(data)) expect(SPEED_KEYS, `speed.${key}`).toContain(key);
        for (const stop of data.stops) {
          if (stop.drew) expect(Object.keys(stop.drew).sort()).toEqual(['has', 'seat']);
        }
      }
      for (const seat of view.seats) {
        for (const wire of (view.stands[seat] ?? []).flat()) {
          const real = slotAt(state, wire.id)!.slot.face;
          const seen = view.phase === 'over' || seat === s.seat || wire.status !== 'uncut';
          expect(wire.face, `${s.seat} sees ${wire.id}`).toBe(seen ? real : null);
        }
      }
    }
  }
}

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

/** Plays the setup tokens through the sockets, then every seat's OK. Returns the clock's start. */
async function begin(seats: Seat[], room: Room<BombBustersState>, matchId: string, c: Clock) {
  while (dealt(room.game).phase === 'info') {
    const seat = dealt(room.game).turn!;
    const by = seats.find((s) => s.seat === seat)!;
    expect(await move(by, matchId, legalMoves(dealt(room.game), seat)[0])).toEqual({ ok: true });
    await synced(seats, room);
  }
  const start = c.at;
  for (const s of seats) {
    expect(await move(s, matchId, ACK)).toEqual({ ok: true });
    await synced(seats, room);
  }
  return start;
}

/** The clock moves to `ms` after the start: the platform plays what is due and broadcasts it. */
async function advance(
  server: Server,
  seats: Seat[],
  room: Room<BombBustersState>,
  c: Clock,
  start: number,
  ms: number,
) {
  c.at = start + ms;
  if (server.rooms.runDue(room as never).length > 0) server.rooms.onScheduled(room as never);
  await synced(seats, room);
}

describe('mission 30 over sockets', () => {
  it('sends each seat its own wires only through the stops, the signals and a restart', async () => {
    const c = clock();
    const file = tempFile();
    const first = await serverOn(file, c);
    const { seats, code, matchId } = await table(first, 3);
    const room = first.rooms.get(code)! as unknown as Room<BombBustersState>;
    expectPrivate(seats, dealt(room.game));
    const start = await begin(seats, room, matchId, c);
    expect(latest(seats[0]!).missionData.timer).toMatchObject({ running: true, popup: null });
    expectPrivate(seats, dealt(room.game));

    // 1:57 (first card), 2:34 (card 1 not cut: the dial), a closed table refuses a cut.
    await advance(first, seats, room, c, start, SPEED_STAGES[0]!.at);
    for (const s of seats) {
      expect(latest(s).missionData.speed).toMatchObject({ step: 1, open: false });
      expect(latest(s).missionData.speed!.cards).toHaveLength(1);
    }
    const turn = seats.find((s) => s.seat === dealt(room.game).turn)!;
    const solo = await move(turn, matchId, { type: 'reveal-red' });
    expect(solo).toMatchObject({ ok: false, error: 'speed-stopped' });
    await advance(first, seats, room, c, start, speedGoAt(0));
    expect(latest(turn).missionData.speed!.open).toBe(true);
    await advance(first, seats, room, c, start, SPEED_STAGES[5]!.at);
    // Nobody cut: the 5:13 stop made the active expert mute, for every seat to see.
    const mute = latest(seats[0]!).missionData.speed!.mute as SeatId;
    expect(mute).toBeTruthy();
    for (const s of seats) expect(latest(s).missionData.speed!.mute).toBe(mute);
    expectPrivate(seats, dealt(room.game));

    // The mute expert's signals and a report, from any seat, even with the table closed.
    await advance(first, seats, room, c, start, speedGoAt(5));
    const mutes = seats.find((s) => s.seat === mute)!;
    const other = seats.find((s) => s.seat !== mute)!;
    const teammate = dealt(room.game).stands[other.seat]![0]!.findIndex(
      (slot) => slot.status === 'uncut',
    );
    expect(
      await move(mutes, matchId, { type: 'ping', wire: `${other.seat}:1:${teammate + 1}` }),
    ).toEqual({ ok: true });
    await synced(seats, room);
    for (const s of seats) {
      expect(latest(s).missionData.speed!.ping).toMatchObject({ n: 1 });
    }
    expect(await move(other, matchId, { type: 'ping', sign: 'up' })).toMatchObject({ ok: false });
    expect(await move(mutes, matchId, { type: 'report-speech' })).toMatchObject({ ok: false });
    expect(await move(other, matchId, { type: 'report-speech' })).toEqual({ ok: true });
    await synced(seats, room);
    expect(latest(mutes).missionData.speed!.reports).toEqual({ count: 1, closed: true });
    expect(await move(other, matchId, { type: 'report-speech' })).toMatchObject({
      ok: false,
      error: 'report-too-soon',
    });
    expectPrivate(seats, dealt(room.game));

    // The server stops: the next start rebuilds the match from its log, with the clock far on.
    const before = dealt(room.game);
    first.rooms.flush();
    await first.close();
    servers = servers.filter((s) => s !== first);
    c.at = start + 8 * 60 * SECOND;
    const second = await serverOn(file, c);
    const again = second.rooms.get(code)! as unknown as Room<BombBustersState>;
    expect(dealt(again.game)).toEqual(before);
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
    // Every step that passed during the downtime is played now, in order.
    if (second.rooms.runDue(again as never).length > 0) second.rooms.onScheduled(again as never);
    await synced(back, again);
    for (const s of back) {
      expect(latest(s).missionData.speed).toMatchObject({ step: 8, open: true });
      expect(latest(s).missionData.speed!.cards).toHaveLength(3);
      expect(latest(s).missionData.speed!.mute).toBe(mute);
    }
    expectPrivate(back, dealt(again.game));

    // The yellow shot at 9:16, answered wrongly over the wire: the bomb explodes, stands open.
    await advance(second, back, again, c, start, SPEED_STAGES[8]!.at);
    const shot = back.find((s) => s.seat === dealt(again.game).turn)!;
    expect(latest(shot).missionData.speed!.shot).toBe(true);
    // Only the active seat is asked; the others are refused.
    const asked = yellows(dealt(again.game));
    const stranger = back.find((s) => s !== shot)!;
    expect(await move(stranger, matchId, { type: 'cut-yellows', wires: asked })).toMatchObject({
      ok: false,
    });
    expect(await move(shot, matchId, { type: 'cut-yellows', wires: asked.slice(0, 2) })).toEqual({
      ok: true,
    });
    await synced(back, again);
    expect(dealt(again.game).ended).toEqual({ won: false, reason: 'yellow-shot' });
    for (const s of back) {
      expect(latest(s).phase).toBe('over');
      expect(latest(s).ended).toEqual({ won: false, reason: 'yellow-shot' });
    }
    expectPrivate(back, dealt(again.game));
    expect(SPEED_END_MS).toBeGreaterThan(SPEED_STAGES[8]!.at);
  }, 60_000);

  it('sends the deck, the drawn card and the deadlines to nobody', async () => {
    const c = clock();
    const file = tempFile();
    const server = await serverOn(file, c);
    const { seats, code, matchId } = await table(server, 3);
    const room = server.rooms.get(code)! as unknown as Room<BombBustersState>;
    const start = await begin(seats, room, matchId, c);
    // A drawn card kept for the replay (a prepared state: the draw needs a cut card 6).
    const prepared = structuredClone(dealt(room.game));
    prepared.missionSecret.speed!.drawn = 11;
    prepared.missionData.speed!.stops.push({
      stop: 7,
      card: 6,
      cut: true,
      drew: { seat: 'p1', has: true },
    });
    server.rooms.replaceGame(room as never, prepared as never);
    server.rooms.onScheduled(room as never);
    await synced(seats, room);
    await advance(server, seats, room, c, start, SPEED_STAGES[0]!.at);
    for (const s of seats) {
      const speed = latest(s).missionData.speed!;
      expect(JSON.stringify(speed)).not.toContain('drawn');
      expect(speed.stops[0]!.drew).toEqual({ seat: 'p1', has: true });
    }
    expectPrivate(seats, dealt(room.game));
  }, 30_000);
});

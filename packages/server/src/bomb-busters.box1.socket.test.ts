// Bomb Busters 07 (missions 9-19): what each seat receives over the wire. Per seat, every payload
// holds its own uncut wires only and none of the mission's hidden data (the Number cards' decks and
// their order, the Equipment deck, mission 10's deadline, mission 15's facedown cards, mission
// 18's earlier radar answers, mission 19's surprise, the seed and RNG state), through setup, moves,
// a restart that rebuilds the match from its log, and a deadline that passes over a socket.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  slotAt,
  type BombBustersState,
  type BombBustersView,
  type GameState,
  type SeatId,
  type TableView,
} from '@bomb-busters/rules';
import { agentMove } from '@bomb-busters/rules/random-play';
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

/** The open mission data a view may carry, by rule: nothing else is ever sent. */
const OPEN_DATA: Record<string, string[]> = {
  sequence: ['cards', 'done', 'side'],
  // `popup` only in mission 19 (null or the open popup: its id and who pressed OK).
  timer: ['leftMs', 'lengthMs', 'running'],
  snip: ['last'],
  'red-value': ['value'],
  'red-alert': ['choosing', 'tokens'],
  'facedown-equipment': ['card', 'deck', 'facedown', 'log'],
  'bat-radar': ['active', 'answers', 'card', 'deck', 'discard', 'indicated', 'removed'],
};

const dirs: string[] = [];
const tempFile = () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bomb-box1-'));
  dirs.push(dir);
  return path.join(dir, 'rooms.sqlite');
};

let servers: Server[] = [];
const stores: MatchStore[] = [];
afterEach(async () => {
  for (const server of servers) {
    server.rooms.close();
    await server.close();
  }
  servers = [];
  for (const store of stores.splice(0)) store.close();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

async function serverOn(file: string, hooks = false): Promise<Server> {
  const server = await startTestServer(
    new RoomManager({ seed: () => SEED, store: new SqliteMatchStore(file) }),
    hooks ? { e2eHooks: true } : undefined,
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
  send(seat, 'match:move', { matchId, seq: ++seat.seq, move: m });

const dealt = (state: BombBustersState): GameState => {
  if (state.phase === 'waiting') throw new Error('not dealt yet');
  return state;
};

async function table(server: Server, players: number, mission: string) {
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
  await until(() =>
    seats.every((s) => s.views.length > 0 && (latest(s).phase as string) !== 'waiting'),
  );
  return { seats, code: created.code, matchId: created.matchId };
}

/** The pieces of the server's hidden state that no payload may carry, as JSON text. */
function secrets(game: GameState): { name: string; text: string }[] {
  const out: { name: string; text: string }[] = [
    { name: 'seed', text: String(SEED) },
    { name: 'rngState', text: String(game.rngState) },
  ];
  const deck = game.equipmentDeck;
  if (deck.length >= 2) out.push({ name: 'equipmentDeck', text: JSON.stringify(deck) });
  for (const [rule, secret] of Object.entries(game.missionSecret)) {
    for (const [field, value] of Object.entries((secret ?? {}) as Record<string, unknown>)) {
      if (Array.isArray(value) && value.length >= 2) {
        out.push({ name: `${rule}.${field}`, text: JSON.stringify(value) });
      } else if (typeof value === 'number' && value > 1_000_000_000) {
        out.push({ name: `${rule}.${field}`, text: String(value) });
      }
    }
  }
  return out;
}

/**
 * Nothing secret reached these clients: only the fields of a view, only the open mission data of
 * each rule, no hidden text of the server's state, each wire's face only when its seat may see it.
 */
function expectPrivate(seats: Seat[], game: GameState) {
  const hidden = secrets(game);
  for (const s of seats) {
    for (const { event, payload } of s.payloads) {
      const json = JSON.stringify(payload);
      for (const secret of hidden) {
        expect(json, `${event} to ${s.seat} leaks ${secret.name}`).not.toContain(secret.text);
      }
      expect(json, event).not.toMatch(/"(seed|rngState|missionSecret|equipmentDeck)"/);
    }
    for (const envelope of s.views) {
      const { view } = envelope;
      expect(view.you).toBe(s.seat);
      if (view.phase === 'waiting') continue;
      expect(Object.keys(view).sort()).toEqual(TABLE_KEYS);
      expect(view).not.toHaveProperty('setAside');
      for (const [rule, data] of Object.entries(view.missionData)) {
        expect(OPEN_DATA[rule], `unknown mission data ${rule}`).toBeDefined();
        // The timer's `popup` (mission 19) is checked with the timer below.
        const keys = Object.keys(data as object).filter(
          (key) => rule !== 'timer' || key !== 'popup',
        );
        expect(keys.sort()).toEqual(OPEN_DATA[rule]);
      }
      // A deck in a view is a count, never the cards.
      const radar = view.missionData['bat-radar'];
      if (radar) expect(typeof radar.deck).toBe('number');
      const deck = view.missionData['facedown-equipment'];
      if (deck) {
        expect(typeof deck.deck).toBe('number');
        expect(typeof deck.facedown).toBe('number');
        // The facedown cards are not in the row at all: only their count says they exist.
        const facedown = (game.missionSecret['facedown-equipment']?.cards ?? []) as string[];
        for (const card of view.equipment) {
          if (card.unlocked) continue;
          expect(facedown, `${card.id} is facedown, not on the row`).not.toContain(card.id);
        }
      }
      if (view.missionData.timer) {
        const { popup, ...rest } = view.missionData.timer;
        expect(Object.keys(rest).sort()).toEqual(OPEN_DATA.timer);
        expect(view.missionData.timer.leftMs).toBeLessThanOrEqual(view.missionData.timer.lengthMs);
        if (popup) {
          expect(Object.keys(popup).sort()).toEqual(['acked', 'id']);
          expect(['opening', 'surprise']).toContain(popup.id);
        }
        // Only mission 19 has a `popup` field in its timer data (mission 10 keeps its old shape).
        expect('popup' in view.missionData.timer).toBe(game.mission === 'm19');
      }
      for (const seat of view.seats) {
        for (const wire of (view.stands[seat] ?? []).flat()) {
          const real = slotAt(game, wire.id)!.slot.face;
          const seen = view.phase === 'over' || seat === s.seat || wire.status !== 'uncut';
          expect(wire.face, `${s.seat} sees ${wire.id}`).toBe(seen ? real : null);
        }
      }
    }
  }
}

/** A view without the time left of a running clock (it depends on when the view is made). */
const noClock = <V extends { missionData: object }>(view: V): V => ({
  ...view,
  missionData: { ...view.missionData, timer: undefined },
});

const MISSIONS = ['m9', 'm10', 'm11', 'm12', 'm13', 'm14', 'm15', 'm16', 'm17', 'm18', 'm19'];

describe('Bomb Busters hidden data of the first box, over sockets', () => {
  it.each(MISSIONS)(
    '%s: five seats get their own wires only, through play and a restart',
    async (mission) => {
      const file = tempFile();
      const first = await serverOn(file);
      const { seats, code, matchId } = await table(first, 5, mission);
      const room = first.rooms.get(code)! as unknown as Room<BombBustersState>;
      const game = () => dealt(room.game);
      expectPrivate(seats, game());
      // The check has something to look for: these missions keep a deck in the server's state.
      if (['m9', 'm12', 'm15', 'm16', 'm18'].includes(mission)) {
        expect(secrets(game()).length).toBeGreaterThanOrEqual(3);
      }

      let x = 11;
      const random = () => (x = (x * 48271) % 2147483647) / 2147483647;
      const play = async (steps: number, among: Seat[]) => {
        for (let n = 0; n < steps && game().phase !== 'over'; n++) {
          const next = agentMove(room.game, random);
          const by = among.find((s) => s.seat === next.by)!;
          expect(
            await move(by, matchId, next.move),
            `${next.by} ${JSON.stringify(next.move)}`,
          ).toEqual({
            ok: true,
          });
          await synced(among, room);
          expectPrivate(among, game());
        }
      };
      await play(25, seats);

      // The server stops: the next start rebuilds the match from its log.
      const before = game();
      const last = seats.map((s) => s.views.at(-1)!);
      first.rooms.flush();
      await first.close();
      const store = new SqliteMatchStore(file);
      stores.push(store);
      const { definition } = createRegistry().get('bomb-busters')!;
      const restored = restoreMatch(definition, store.loadMatch(matchId)!)!;
      expect(restored.state).toEqual(before);
      for (const [i, s] of seats.entries()) {
        // The time left of a running clock is read at the view's own moment.
        expect(noClock(definition.view(restored.state, s.seat, 0) as TableView)).toEqual(
          noClock(last[i]!.view as TableView),
        );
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
      for (const [i, s] of back.entries()) {
        // The view after the restart is the one before it, except a clock that runs (mission 10).
        const was = last[i]!;
        const now = s.views.at(-1)!;
        expect(now.version).toBe(was.version);
        expect(noClock(now.view as TableView)).toEqual(noClock(was.view as TableView));
      }
      expectPrivate(back, before);

      // Play goes on after the restart, still private.
      const roomAgain = again;
      const playAgain = async (steps: number) => {
        for (let n = 0; n < steps && dealt(roomAgain.game).phase !== 'over'; n++) {
          const next = agentMove(roomAgain.game, random);
          const by = back.find((s) => s.seat === next.by)!;
          expect(await move(by, matchId, next.move)).toEqual({ ok: true });
          await synced(back, roomAgain);
          expectPrivate(back, dealt(roomAgain.game));
        }
      };
      await playAgain(12);
    },
    60_000,
  );

  it('mission 10: the time left in a view is a duration, and the deadline is never sent', async () => {
    const first = await serverOn(tempFile());
    const { seats, code, matchId } = await table(first, 3, 'm10');
    const room = first.rooms.get(code)! as unknown as Room<BombBustersState>;
    while (dealt(room.game).phase === 'info') {
      const turn = seats.find((s) => s.seat === dealt(room.game).turn)!;
      const next = agentMove(room.game, () => 0.1);
      expect(await move(turn, matchId, next.move)).toEqual({ ok: true });
      await synced(seats, room);
    }
    const timer = latest(seats[0]!).missionData.timer!;
    expect(timer.running).toBe(true);
    expect(timer.lengthMs).toBe(15 * 60_000);
    expect(timer.leftMs).toBeLessThanOrEqual(timer.lengthMs);
    expect(timer.leftMs).toBeGreaterThan(14 * 60_000);
    const deadline = (dealt(room.game).missionSecret as { timer: { deadline: number } }).timer
      .deadline;
    expect(deadline).toBeGreaterThan(Date.now());
    expectPrivate(seats, dealt(room.game));
    for (const s of seats) expect(JSON.stringify(s.payloads)).not.toContain(String(deadline));
  });
});

describe('mission 13: the stand of a single red wire over sockets (Q63)', () => {
  it('lets only the 3-player Captain choose, and sends nobody the deal or the choice', async () => {
    const server = await serverOn(tempFile());
    const { seats, code, matchId } = await table(server, 3, 'm13');
    const room = server.rooms.get(code)! as unknown as Room<BombBustersState>;
    const game = dealt(room.game);
    const captain = seats.find((s) => s.seat === game.captain)!;
    const others = seats.filter((s) => s !== captain);
    expect(game.turn).toBeNull();
    const held = game.missionSecret['red-alert']!;
    const deck = JSON.stringify(held.deal.deck);
    // Everyone sees who chooses, nobody sees the Captain's red wire on a stand.
    for (const s of seats) {
      const view = latest(s);
      expect(view.missionData['red-alert']!.choosing).toEqual([game.captain]);
      expect(view.stands[game.captain]!.flat()).toEqual([]);
    }
    // Only the Captain may choose.
    const refused = await move(others[0]!, matchId, { type: 'choose-red-stand', stand: 1 });
    expect(refused).toMatchObject({ ok: false });
    const before = seats.map((s) => s.views.length);
    expect(await move(captain, matchId, { type: 'choose-red-stand', stand: 2 })).toEqual({
      ok: true,
    });
    await synced(seats, room);
    const after = dealt(room.game);
    expect(after.missionSecret['red-alert']).toBeUndefined();
    expect(after.stands[game.captain]![1]!.filter((slot) => slot.face.endsWith('.5'))).toHaveLength(
      1,
    );
    expect(after.lastAction).toBeNull();
    for (const s of seats) {
      expect(JSON.stringify(s.payloads), `the deck reached ${s.seat}`).not.toContain(deck);
      expect(latest(s).missionData['red-alert']!.choosing).toEqual([]);
    }
    // The wires' places change with the deal: the views after it are checked against the deal.
    expectPrivate(
      seats.map((s, i) => ({ ...s, views: s.views.slice(before[i]) })),
      after,
    );
    for (const s of others) {
      // Both of the Captain's stands are hidden, as any teammate's wires.
      for (const wire of latest(s).stands[game.captain]!.flat()) expect(wire.face).toBeNull();
    }
  });
});

describe('the timer of mission 10 over sockets', () => {
  async function hooked(file: string) {
    return serverOn(file, true);
  }
  const patch = (server: Server, code: string, body: unknown) =>
    fetch(`${server.url}/__e2e/rooms/${code}/game`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

  async function playing(server: Server) {
    const t = await table(server, 3, 'm10');
    const room = server.rooms.get(t.code)! as unknown as Room<BombBustersState>;
    while (dealt(room.game).phase === 'info') {
      const turn = t.seats.find((s) => s.seat === dealt(room.game).turn)!;
      const next = agentMove(room.game, () => 0.1);
      expect(await move(turn, t.matchId, next.move)).toEqual({ ok: true });
      await synced(t.seats, room);
    }
    return { ...t, room };
  }

  it('ends the mission for everyone when the time runs out, then refuses moves', async () => {
    const server = await hooked(tempFile());
    const { seats, code, matchId } = await playing(server);
    const timer = latest(seats[0]!).missionData.timer!;
    const res = await patch(server, code, {
      missionData: { timer: { ...timer, leftMs: 300, running: true } },
    });
    expect(res.ok).toBe(true);
    await until(() => seats.every((s) => latest(s).phase === 'over'));
    for (const s of seats) expect(latest(s).ended).toEqual({ won: false, reason: 'time' });
    expect(latest(seats[0]!).missionData.timer).toMatchObject({ running: false, leftMs: 0 });
    // The mission is over: a move is refused, no second ending.
    const result = await move(seats[0]!, matchId, { type: 'snip' });
    expect(result.ok).toBe(false);
  });

  it('expires at once when the server starts again after the deadline passed', async () => {
    const file = tempFile();
    const first = await hooked(file);
    const { seats, code } = await playing(first);
    const timer = latest(seats[0]!).missionData.timer!;
    expect(
      (
        await patch(first, code, {
          missionData: { timer: { ...timer, leftMs: 250, running: true } },
        })
      ).ok,
    ).toBe(true);
    await synced(seats, first.rooms.get(code)! as unknown as Room<BombBustersState>);
    // Stop before it expires; the deadline passes while no server runs.
    first.rooms.flush();
    await first.close();
    await new Promise((resolve) => setTimeout(resolve, 400));

    const second = await hooked(file);
    const again = second.rooms.get(code)! as unknown as Room<BombBustersState>;
    await until(() => again.game.phase === 'over');
    expect(dealt(again.game).ended).toEqual({ won: false, reason: 'time' });
    // A player coming back sees it over.
    const client = await connect(second);
    joined(await send<JoinResult>(client, 'room:rejoin', { code, token: seats[0]!.token }));
    await until(() => client.views.length > 0);
    expect(latest(client).phase).toBe('over');
    expect(latest(client).ended).toEqual({ won: false, reason: 'time' });
  });

  it('freezes the clock while a seat is held, and shows it frozen to the others', async () => {
    const server = await hooked(tempFile());
    const { seats, room } = await playing(server);
    await send(seats[1]!, 'room:leave', {});
    await until(() => latest(seats[0]!).held.length === 1);
    const frozen = latest(seats[0]!).missionData.timer!;
    expect(frozen.running).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(dealt(room.game).missionData.timer!.leftMs).toBe(frozen.leftMs);
    expectPrivate([seats[0]!, seats[2]!], dealt(room.game));
  });
});

describe('mission 19 over sockets: the popups', () => {
  const patch = (server: Server, code: string, body: unknown) =>
    fetch(`${server.url}/__e2e/rooms/${code}/game`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  const ack = { type: 'ack-popup' };
  const popupOf = (seat: Seat) => latest(seat).missionData.timer!.popup;

  async function opening(server: Server) {
    const t = await table(server, 3, 'm19');
    const room = server.rooms.get(t.code)! as unknown as Room<BombBustersState>;
    while (dealt(room.game).phase === 'info') {
      const turn = t.seats.find((s) => s.seat === dealt(room.game).turn)!;
      const next = agentMove(room.game, () => 0.1);
      expect(await move(turn, t.matchId, next.move)).toEqual({ ok: true });
      await synced(t.seats, room);
    }
    return { ...t, room };
  }

  it('opens with the clock stopped at 15:00, and every seat sees who pressed OK', async () => {
    const server = await serverOn(tempFile());
    const { seats, room, matchId } = await opening(server);
    for (const s of seats) {
      expect(latest(s).missionData.timer).toEqual({
        lengthMs: 15 * 60_000,
        leftMs: 15 * 60_000,
        running: false,
        popup: { id: 'opening', acked: [] },
      });
    }
    // Another move is refused while it is open; OK from p2 shows to everyone.
    const turn = seats.find((s) => s.seat === dealt(room.game).turn)!;
    const refused = await move(turn, matchId, { type: 'reveal-red' });
    expect(refused).toMatchObject({ ok: false });
    expect(await move(seats[1]!, matchId, ack)).toEqual({ ok: true });
    await synced(seats, room);
    for (const s of seats) expect(popupOf(s)).toEqual({ id: 'opening', acked: ['p2'] });
    // The same request again (same seq) is a no-op; a new one is a second OK, refused.
    expect(await send(seats[1]!, 'match:move', { matchId, seq: seats[1]!.seq, move: ack })).toEqual(
      { ok: true },
    );
    expect(await move(seats[1]!, matchId, ack)).toEqual({ ok: false, error: 'already-acked' });
    expect(await move(seats[0]!, matchId, ack)).toEqual({ ok: true });
    expect(await move(seats[2]!, matchId, ack)).toEqual({ ok: true });
    await synced(seats, room);
    for (const s of seats) {
      expect(popupOf(s)).toBeNull();
      expect(latest(s).missionData.timer!.running).toBe(true);
    }
    expectPrivate(seats, dealt(room.game));
  });

  it('sends no sign of the surprise before it happens, then the popup and 5 minutes', async () => {
    const server = await serverOn(tempFile(), true);
    const { seats, room, code, matchId } = await opening(server);
    for (const s of seats) expect(await move(s, matchId, ack)).toEqual({ ok: true });
    await synced(seats, room);
    const before = seats.map((s) => JSON.stringify(s.payloads));
    for (const json of before) {
      expect(json).not.toMatch(/surprise|atMs|toMs|deadline|"opening":/);
    }
    // The clock is patched to just above 10 minutes: the surprise comes by itself.
    const timer = latest(seats[0]!).missionData.timer!;
    const res = await patch(server, code, {
      missionData: { timer: { ...timer, leftMs: 10 * 60_000 + 300, running: true } },
    });
    expect(res.ok).toBe(true);
    await until(() => seats.every((s) => popupOf(s)?.id === 'surprise'));
    for (const s of seats) {
      expect(latest(s).missionData.timer).toEqual({
        lengthMs: 15 * 60_000,
        leftMs: 5 * 60_000,
        running: false,
        popup: { id: 'surprise', acked: [] },
      });
    }
    expect(dealt(room.game).phase).toBe('playing');
    expectPrivate(seats, dealt(room.game));
    // Everyone presses OK: 5 minutes run, the deadline is still never sent.
    for (const s of seats) expect(await move(s, matchId, ack)).toEqual({ ok: true });
    await synced(seats, room);
    for (const s of seats) {
      expect(popupOf(s)).toBeNull();
      expect(latest(s).missionData.timer).toMatchObject({ running: true });
      expect(latest(s).missionData.timer!.leftMs).toBeLessThanOrEqual(5 * 60_000);
      expect(latest(s).missionData.timer!.leftMs).toBeGreaterThan(5 * 60_000 - 5000);
    }
    const deadline = (dealt(room.game).missionSecret as { timer: { deadline: number } }).timer
      .deadline;
    for (const s of seats) expect(JSON.stringify(s.payloads)).not.toContain(String(deadline));
  });

  it('ends the mission for everyone when the 5 minutes run out', async () => {
    const server = await serverOn(tempFile(), true);
    const { seats, room, code, matchId } = await opening(server);
    for (const s of seats) await move(s, matchId, ack);
    await synced(seats, room);
    const timer = latest(seats[0]!).missionData.timer!;
    // A position in the last 5 minutes (past the surprise): 400 ms left.
    await patch(server, code, { missionData: { timer: { ...timer, leftMs: 400, running: true } } });
    await until(() => seats.every((s) => latest(s).phase === 'over'));
    for (const s of seats) expect(latest(s).ended).toEqual({ won: false, reason: 'time' });
    expect(latest(seats[0]!).missionData.timer).toMatchObject({ running: false, leftMs: 0 });
  });

  it('keeps an open popup, and who pressed, through a restart', async () => {
    const file = tempFile();
    const first = await serverOn(file);
    const { seats, room, code, matchId } = await opening(first);
    expect(await move(seats[2]!, matchId, ack)).toEqual({ ok: true });
    await synced(seats, room);
    first.rooms.flush();
    await first.close();
    const second = await serverOn(file);
    const again = second.rooms.get(code)! as unknown as Room<BombBustersState>;
    expect(dealt(again.game).missionData.timer!.popup).toEqual({ id: 'opening', acked: ['p3'] });
    const back: Seat[] = [];
    for (const s of seats) {
      const client = await connect(second);
      const result = joined(
        await send<JoinResult>(client, 'room:rejoin', { code, token: s.token }),
      );
      Object.assign(client, { seat: s.seat, token: s.token, seq: result.seq });
      back.push(client);
    }
    await until(() => back.every((s) => s.views.length > 0));
    for (const s of back) {
      expect(popupOf(s)).toEqual({ id: 'opening', acked: ['p3'] });
      expect(latest(s).missionData.timer).toMatchObject({ running: false, leftMs: 15 * 60_000 });
    }
    expectPrivate(back, dealt(again.game));
  });
});

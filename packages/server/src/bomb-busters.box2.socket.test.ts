// Bomb Busters 08 (missions 20-29): what each seat receives over the wire. Per seat, every payload
// holds its own uncut wires only and none of the mission's hidden data (mission 29's hands, deck and
// the card put down, mission 23's deck and its order, the number behind a clue of mission 25, the
// Equipment deck, the seed and RNG state), through setup, moves, and a restart that rebuilds the
// match from its log, also while a seat is awaited (missions 22, 27 and 29).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  missionWaitsFor,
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
  'x-wires': ['wires'],
  'negative-tokens': ['tokens'],
  'token-gift': ['beside', 'choosing', 'placing', 'started'],
  'cut-four': ['deck', 'discarded', 'done', 'value'],
  clues: ['offered'],
  'flip-numbers': ['facedown', 'faceup', 'opening', 'removed'],
  'token-line': ['beside', 'choosing', 'line', 'placing', 'started'],
  // `hands` (the viewer's own), `card` (the guesser's) and `reveal` come and go.
  guessing: ['card', 'counts', 'deck', 'discarded', 'down', 'guesser', 'hands', 'reveal'],
};

const dirs: string[] = [];
const tempFile = () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bomb-box2-'));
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
      // Decks only: a hand is checked seat by seat (it is public to its owner).
      if (Array.isArray(value) && value.length >= 2) {
        out.push({ name: `${rule}.${field}`, text: JSON.stringify(value) });
      } else if (typeof value === 'number' && value > 1_000_000_000) {
        out.push({ name: `${rule}.${field}`, text: String(value) });
      }
    }
  }
  return out;
}

/** Every path of an object (a parsed payload) that holds all of `keys`. */
function holding(json: unknown, keys: string[], at = '$'): string[] {
  if (Array.isArray(json)) return json.flatMap((item, i) => holding(item, keys, `${at}[${i}]`));
  if (json === null || typeof json !== 'object') return [];
  const record = json as Record<string, unknown>;
  const here = keys.every((key) => record[key] !== undefined) ? [at] : [];
  return [
    ...here,
    ...Object.entries(record).flatMap(([key, value]) => holding(value, keys, `${at}.${key}`)),
  ];
}

/**
 * Nothing secret reached these clients: only the fields of a view, only the open mission data of
 * each rule, no hidden text of the server's state, each wire's face only when its seat may see it,
 * mission 29's cards only to their owner and the card put down only to its guesser, and no number
 * next to a clue.
 */
function expectPrivate(seats: Seat[], game: GameState) {
  const hidden = secrets(game);
  const hands = game.missionSecret.guessing?.hands;
  for (const s of seats) {
    for (const { event, payload } of s.payloads) {
      const json = JSON.stringify(payload);
      for (const secret of hidden) {
        expect(json, `${event} to ${s.seat} leaks ${secret.name}`).not.toContain(secret.text);
      }
      expect(json, event).not.toMatch(/"(seed|rngState|missionSecret|equipmentDeck)"/);
      expect(
        holding(payload, ['clue', 'value']),
        `${event} to ${s.seat}: number behind a clue`,
      ).toEqual([]);
      expect(holding(payload, ['clue', 'ray']), `${event} to ${s.seat}: Ray behind a clue`).toEqual(
        [],
      );
    }
    for (const envelope of s.views) {
      const { view } = envelope;
      expect(view.you).toBe(s.seat);
      if (view.phase === 'waiting') continue;
      expect(Object.keys(view).sort()).toEqual(TABLE_KEYS);
      expect(view).not.toHaveProperty('setAside');
      for (const [rule, data] of Object.entries(view.missionData)) {
        expect(OPEN_DATA[rule], `unknown mission data ${rule}`).toBeDefined();
        const keys = Object.keys(data as object);
        for (const key of keys) expect(OPEN_DATA[rule], `${rule}.${key}`).toContain(key);
      }
      // Decks in a view are counts, never the cards.
      const four = view.missionData['cut-four'];
      if (four) expect(typeof four.deck).toBe('number');
      const guessing = view.missionData.guessing;
      if (guessing) {
        expect(typeof guessing.deck).toBe('number');
        expect(Object.keys(guessing.hands ?? {}).filter((seat) => seat !== s.seat)).toEqual([]);
        if (guessing.card !== undefined) expect(guessing.guesser).toBe(s.seat);
      }
      for (const seat of view.seats) {
        for (const wire of (view.stands[seat] ?? []).flat()) {
          const real = slotAt(game, wire.id)!.slot.face;
          const seen = view.phase === 'over' || seat === s.seat || wire.status !== 'uncut';
          expect(wire.face, `${s.seat} sees ${wire.id}`).toBe(seen ? real : null);
        }
      }
    }
    // Mission 29: the latest view has its own cards exactly (when it is playing), and not the card
    // put down unless it is the guesser's.
    const last = s.views.at(-1)?.view;
    const own = hands?.[s.seat];
    if (own && last?.phase === 'playing') {
      expect(last.missionData.guessing?.hands?.[s.seat], `${s.seat}'s cards`).toEqual(
        [...own].sort((a, b) => a - b),
      );
      const down = game.missionSecret.guessing?.down;
      if (down != null && last.missionData.guessing?.guesser !== s.seat) {
        expect(last.missionData.guessing?.card).toBeUndefined();
      }
    }
  }
}

const MISSIONS = ['m20', 'm21', 'm22', 'm23', 'm24', 'm25', 'm26', 'm27', 'm28', 'm29'];
/** The missions that wait for a seat at times (the exchange, the token line, the guess). */
const WAITING = ['m22', 'm27', 'm29'];
/** Seats at the table, five unless a mission needs fewer to reach its waiting moment. */
const PLAYERS: Record<string, number> = { m27: 3 };
/** The agent's random start: missions 22 and 27 need a game that reaches their 2nd yellow wire. */
const START: Record<string, number> = { m27: 3, m22: 5 };

describe('Bomb Busters hidden data of the second box, over sockets', () => {
  it.each(MISSIONS)(
    '%s: five seats get their own wires only, through play and a restart',
    async (mission) => {
      const file = tempFile();
      const first = await serverOn(file);
      const { seats, code, matchId } = await table(first, PLAYERS[mission] ?? 5, mission);
      const room = first.rooms.get(code)! as unknown as Room<BombBustersState>;
      const game = () => dealt(room.game);
      expectPrivate(seats, game());
      // The check has something to look for: these missions keep a deck in the server's state.
      if (['m23', 'm29'].includes(mission)) {
        expect(secrets(game()).length).toBeGreaterThanOrEqual(3);
      }

      let x = START[mission] ?? 11;
      const random = () => (x = (x * 48271) % 2147483647) / 2147483647;
      /** Plays until `stop` says so (or `steps` moves, or the end). */
      const play = async (among: Seat[], steps: number, stop: () => boolean = () => false) => {
        for (let n = 0; n < steps && game().phase !== 'over' && !stop(); n++) {
          const next = agentMove(room.game, random);
          const by = among.find((s) => s.seat === next.by)!;
          expect(
            await move(by, matchId, next.move),
            `${next.by} ${JSON.stringify(next.move)}`,
          ).toEqual({ ok: true });
          await synced(among, room);
          expectPrivate(among, game());
        }
      };
      // The waiting missions stop at the first moment a seat is awaited.
      const awaited = () => WAITING.includes(mission) && missionWaitsFor(game()) !== null;
      await play(seats, WAITING.includes(mission) ? 600 : 25, awaited);
      if (WAITING.includes(mission)) {
        expect(missionWaitsFor(game()), `${mission} waits for a seat`).not.toBeNull();
      }

      // The server stops: the next start rebuilds the match from its log.
      const before = game();
      const waits = missionWaitsFor(before);
      const last = seats.map((s) => s.views.at(-1)!);
      first.rooms.flush();
      await first.close();
      const store = new SqliteMatchStore(file);
      stores.push(store);
      const { definition } = createRegistry().get('bomb-busters')!;
      const restored = restoreMatch(definition, store.loadMatch(matchId)!)!;
      expect(restored.state).toEqual(before);
      for (const [i, s] of seats.entries()) {
        expect(definition.view(restored.state, s.seat, 0) as TableView).toEqual(
          last[i]!.view as TableView,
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
        const was = last[i]!;
        const now = s.views.at(-1)!;
        expect(now.version).toBe(was.version);
        expect(now.view).toEqual(was.view);
      }
      expectPrivate(back, before);
      // The same seat is still awaited after the restart.
      if (waits) expect(missionWaitsFor(dealt(again.game))).toEqual(waits);

      // Play goes on after the restart, still private.
      for (let n = 0; n < 12 && dealt(again.game).phase !== 'over'; n++) {
        const next = agentMove(again.game, random);
        const by = back.find((s) => s.seat === next.by)!;
        expect(await move(by, matchId, next.move)).toEqual({ ok: true });
        await synced(back, again);
        expectPrivate(back, dealt(again.game));
      }
    },
    60_000,
  );
});

describe('mission 29 over sockets: the card put down', () => {
  it('shows it to its guesser only, before and after a restart', async () => {
    const file = tempFile();
    const first = await serverOn(file);
    const { seats, code, matchId } = await table(first, 4, 'm29');
    const room = first.rooms.get(code)! as unknown as Room<BombBustersState>;
    let x = 5;
    const random = () => (x = (x * 48271) % 2147483647) / 2147483647;
    // Play until the guesser has put a number down and the active expert has yet to cut.
    for (let n = 0; n < 200; n++) {
      if (dealt(room.game).phase === 'over') break;
      if (dealt(room.game).missionSecret.guessing?.down != null) break;
      const next = agentMove(room.game, random);
      const by = seats.find((s) => s.seat === next.by)!;
      expect(await move(by, matchId, next.move)).toEqual({ ok: true });
      await synced(seats, room);
    }
    const state = dealt(room.game);
    const down = state.missionSecret.guessing!.down;
    expect(down, 'a card lies facedown').not.toBeNull();
    const guesser = state.missionData.guessing!.guesser!;
    expect(guesser).toBeTruthy();
    for (const s of seats) {
      const data = latest(s).missionData.guessing!;
      expect(data.down).toBe(true);
      if (s.seat === guesser) expect(data.card).toBe(down);
      else expect(data.card, `${s.seat} must not see the card`).toBeUndefined();
    }
    expectPrivate(seats, state);

    // A restart: the card is still put down, and still only for its guesser.
    first.rooms.flush();
    await first.close();
    const second = await serverOn(file);
    const again = second.rooms.get(code)! as unknown as Room<BombBustersState>;
    expect(dealt(again.game).missionSecret.guessing!.down).toBe(down);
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
      const data = latest(s).missionData.guessing!;
      if (s.seat === guesser) expect(data.card).toBe(down);
      else expect(data.card).toBeUndefined();
    }
    expectPrivate(back, dealt(again.game));
  }, 60_000);
});

// Bomb Busters 09 (missions 31-42): what each seat receives over the wire. Per seat, every payload holds
// its own uncut wires only and none of the mission's hidden data (mission 34's pairs, the Captain's flipped
// wire of mission 38, mission 39's Number cards in hand, the facedown decks of 32, 37 and 39, mission 42's
// clock and Magician's pair, the Equipment deck, the seed and RNG state), through setup, the pick steps,
// moves, and a restart that rebuilds the match from its log while a seat is awaited.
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
  'character-pick': ['order', 'picks'],
  'constraint-choice': ['cards', 'flipped', 'order'],
  'constraint-shared': ['card', 'deck', 'replaced', 'skipped', 'swapped'],
  'constraint-joker': ['card', 'deck', 'replaced', 'skipped'],
  // `hands` is the viewer's own pair, while the cards are facedown.
  'weakest-link': ['accusations', 'accused', 'found', 'hands'],
  'x-single': ['wires'],
  'moving-sequence': ['end', 'line', 'placing', 'removed'],
  'flipped-wire': ['skipped', 'wire'],
  'random-info': ['tokens'],
  // `hands` is the viewer's own Number cards.
  'noble-wires': ['counts', 'deck', 'discarded', 'done', 'hands', 'placing', 'skipped', 'value'],
  circus: ['clowns', 'latestTada', 'on', 'popup', 'results', 'step', 'tada'],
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
      for (const rule of ['constraint-shared', 'constraint-joker', 'noble-wires'] as const) {
        const data = view.missionData[rule] as { deck?: unknown } | undefined;
        if (data) expect(typeof data.deck, `${rule} deck`).toBe('number');
      }
      // Mission 34: this seat's own pair only; mission 39: this seat's own cards only.
      const link = view.missionData['weakest-link'];
      expect(Object.keys(link?.hands ?? {}).filter((seat) => seat !== s.seat)).toEqual([]);
      const noble = view.missionData['noble-wires'];
      expect(Object.keys(noble?.hands ?? {}).filter((seat) => seat !== s.seat)).toEqual([]);
      // Mission 42: the Magician's pair and the clock are nowhere.
      const circus = view.missionData.circus;
      if (circus) expect(JSON.stringify(circus.results)).not.toMatch(/p\d:\d:\d/);
      // Faces are compared with the state as it is now: an earlier view may show wires a swap moved since.
      if (envelope !== s.views.at(-1)) continue;
      for (const seat of view.seats) {
        for (const wire of (view.stands[seat] ?? []).flat()) {
          const real = slotAt(game, wire.id)!.slot.face;
          // Mission 38: the teammates see the Captain's flipped wire, the Captain does not.
          const flippedWire = game.missionData['flipped-wire']?.wire === wire.id;
          const seen =
            view.phase === 'over' ||
            wire.status !== 'uncut' ||
            (flippedWire ? s.seat !== game.captain : seat === s.seat);
          expect(wire.face, `${s.seat} sees ${wire.id}`).toBe(seen ? real : null);
        }
      }
    }
  }
}

const MISSIONS = [
  'm31',
  'm32',
  'm33',
  'm34',
  'm35',
  'm36',
  'm37',
  'm38',
  'm39',
  'm40',
  'm41',
  'm42',
];

describe('Bomb Busters hidden data of the third box, over sockets', () => {
  it.each(MISSIONS)(
    '%s: five seats get their own wires only, through the picks, play and a restart',
    async (mission) => {
      const file = tempFile();
      const first = await serverOn(file);
      const { seats, code, matchId } = await table(first, 5, mission);
      const room = first.rooms.get(code)! as unknown as Room<BombBustersState>;
      const game = () => dealt(room.game);
      expectPrivate(seats, game());
      // The check has something to look for: these missions keep a hidden deck or pairs.
      if (['m32', 'm37', 'm39'].includes(mission)) {
        expect(secrets(game()).length).toBeGreaterThanOrEqual(3);
      }

      let x = 11;
      const random = () => (x = (x * 48271) % 2147483647) / 2147483647;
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
      // Mission 34 has no pick: play a little. Every other mission starts awaiting a pick: stop there.
      await play(seats, mission === 'm34' ? 6 : 1, () => missionWaitsFor(game()) !== null);
      if (mission !== 'm34') {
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

      // Play goes on after the restart (the picks, the setup, the first turns), still private.
      for (let n = 0; n < 40 && dealt(again.game).phase !== 'over'; n++) {
        const next = agentMove(again.game, random);
        const by = back.find((s) => s.seat === next.by)!;
        expect(await move(by, matchId, next.move), JSON.stringify(next.move)).toEqual({ ok: true });
        await synced(back, again);
        expectPrivate(back, dealt(again.game));
      }
    },
    60_000,
  );
});

describe('mission 34 over sockets: the weakest link', () => {
  it('shows each seat its own pair only, and the pairs to all once the link is found', async () => {
    const first = await serverOn(tempFile());
    const { seats, code } = await table(first, 4, 'm34');
    const room = first.rooms.get(code)! as unknown as Room<BombBustersState>;
    const pairs = dealt(room.game).missionSecret['weakest-link']!.hands;
    for (const s of seats) {
      const mine = latest(s).missionData['weakest-link']!.hands;
      expect(mine).toEqual({ [s.seat]: pairs[s.seat] });
      // The leftover constraint cards are in no payload: only 4 of the 5 cards are dealt.
      const dealtCards = new Set(Object.values(pairs).map((pair) => pair!.constraint));
      expect(dealtCards.size).toBe(4);
    }
    expectPrivate(seats, dealt(room.game));
  }, 30_000);
});

// Helpers for integration tests: a real server on a random port and typed clients.
import type { AddressInfo } from 'node:net';
import type {
  AckResult,
  ClientToServer,
  GameSetup,
  GameState as SkyTeamState,
  PlayerMove,
  PlayerView,
  ServerToClient,
} from '@sky/rules';
import type { SkyTeamConfig } from '@sky/rules/definition';
import { io as connectClient, type Socket } from 'socket.io-client';
import { createGameServer, type ServerOptions } from './app';
import { RoomManager, type Room } from './rooms';

export type Client = Socket<ServerToClient, ClientToServer>;

/** A Sky Team room with its game's types (the platform sees them as unknown). */
export type SkyRoom = Room<SkyTeamState, SkyTeamConfig>;

/** Rooms for tests that play Sky Team: the same manager, with Sky Team's state and config. */
export class SkyRooms extends RoomManager<SkyTeamState, SkyTeamConfig> {}

/** The match each client last saw a view of: its moves and rematches name it. */
const seenMatch = new WeakMap<Client, string>();

/**
 * One counter for every client in the test process, so a new connection for a seat (a
 * rejoin, a restarted server) always sends a `seq` above the ones the seat already used.
 */
let lastSeq = 0;

function track(socket: Client): void {
  socket.on('match:view', ({ matchId }) => seenMatch.set(socket, matchId));
  const orig = socket.emitWithAck.bind(socket);
  socket.emitWithAck = (async (event: never, ...args: never[]) => {
    const res = await (orig as (...a: unknown[]) => Promise<unknown>)(event, ...args);
    if (res && typeof res === 'object' && 'matchId' in res && typeof res.matchId === 'string') {
      seenMatch.set(socket, res.matchId);
    }
    return res;
  }) as typeof socket.emitWithAck;
}

/** A move on the match this client is looking at, with a new `seq`. */
export function move(client: Client, move: PlayerMove): Promise<AckResult> {
  return moveWithSeq(client, ++lastSeq, move);
}

/** A move with a chosen `seq`: the same one twice is a resend. */
export function moveWithSeq(client: Client, seq: number, move: PlayerMove): Promise<AckResult> {
  const matchId = seenMatch.get(client) ?? 'none';
  return client.emitWithAck('match:move', { matchId, seq, move });
}

/** "Fly again" from the match this client is looking at, optionally with a new setup. */
export function rematch(client: Client, config?: GameSetup): Promise<AckResult> {
  const matchId = seenMatch.get(client) ?? 'none';
  return client.emitWithAck('room:rematch', { matchId, ...(config && { config }) });
}

/** "Not now" to a rematch offer (or taking one's own back), for the match this client sees. */
export function declineRematch(client: Client): Promise<AckResult> {
  const matchId = seenMatch.get(client) ?? 'none';
  return client.emitWithAck('room:rematch-decline', { matchId });
}

/**
 * Resolves with the next view this client receives. Call before triggering it.
 *
 * The server answers a request before it broadcasts the change (the web client counts on the
 * ack of `room:create` / `room:join` coming first), so when an ack resolves, the views that
 * request caused may still be on their way. Right after one of this client's own requests,
 * the "next" view can be that earlier broadcast: wait with `viewWhere` for the view you mean.
 */
export function nextView(client: Client): Promise<PlayerView> {
  return new Promise((resolve) => client.once('match:view', ({ view }) => resolve(view)));
}

/** Resolves with the first view this client receives that `matches`. Call before triggering it. */
export function viewWhere(
  client: Client,
  matches: (view: PlayerView) => boolean,
): Promise<PlayerView> {
  return nextWhere(client, 'match:view', ({ view }) => matches(view)).then(({ view }) => view);
}

export async function startTestServer(rooms = new SkyRooms(), options: ServerOptions = {}) {
  const server = createGameServer(rooms, options);
  await new Promise<void>((resolve) => server.httpServer.listen(0, resolve));
  const { port } = server.httpServer.address() as AddressInfo;
  const url = `http://localhost:${port}`;
  const clients: Client[] = [];

  return {
    ...server,
    rooms,
    url,
    /** A new connection; `cookie` is sent with the handshake (a signed-in device). */
    async connect(cookie?: string): Promise<Client> {
      const socket: Client = connectClient(url, {
        transports: ['websocket'],
        forceNew: true,
        ...(cookie && { extraHeaders: { cookie } }),
      });
      clients.push(socket);
      track(socket);
      await new Promise<void>((resolve, reject) => {
        socket.once('connect', resolve);
        socket.once('connect_error', reject);
      });
      return socket;
    },
    async close(): Promise<void> {
      for (const socket of clients) socket.disconnect();
      await new Promise<void>((resolve) => server.io.close(() => resolve()));
    },
  };
}

type Payload<E extends keyof ServerToClient> = Parameters<ServerToClient[E]>[0];

/**
 * Resolves with the next payload of `event`. Call before triggering it. Right after one of
 * this client's own requests, prefer `nextWhere` (see `nextView`).
 */
export function next<E extends keyof ServerToClient>(
  socket: Client,
  event: E,
): Promise<Payload<E>> {
  return nextWhere(socket, event, () => true);
}

/** Resolves with the first payload of `event` that `matches`. Call before triggering it. */
export function nextWhere<E extends keyof ServerToClient>(
  socket: Client,
  event: E,
  matches: (payload: Payload<E>) => boolean,
): Promise<Payload<E>> {
  return waitWhere(socket, event, matches).promise;
}

/** `nextWhere` that can be canceled (the request it waits for was refused). */
function waitWhere<E extends keyof ServerToClient>(
  socket: Client,
  event: E,
  matches: (payload: Payload<E>) => boolean,
) {
  let listener: ((payload: Payload<E>) => void) | undefined;
  const promise = new Promise<Payload<E>>((resolve) => {
    listener = (payload) => {
      if (!matches(payload)) return;
      socket.off(event, listener as never);
      resolve(payload);
    };
    socket.on(event, listener as never);
  });
  return { promise, cancel: () => socket.off(event, listener as never) };
}

/**
 * Seats and both confirms; resolves once both clients see each accepted confirm (a no-op
 * later in the game). Waits for those views by content, not for "the next view": an earlier
 * broadcast (the seat choice) may still be arriving when an ack resolves.
 */
export async function takeOff(pilot: Client, copilot: Client): Promise<void> {
  await pilot.emitWithAck('room:choose-seat', { seat: 'pilot' });
  for (const [client, seat] of [
    [pilot, 'pilot'],
    [copilot, 'copilot'],
  ] as const) {
    // Round 1 starts with the second confirm, which clears the confirms again.
    const confirmed = ({ view }: Payload<'match:view'>) =>
      view.phase !== 'setup' || view.crew.confirmed[seat];
    const seen = [
      waitWhere(pilot, 'match:view', confirmed),
      waitWhere(copilot, 'match:view', confirmed),
    ];
    const result = await move(client, { type: 'confirm' });
    if (result.ok) await Promise.all(seen.map((s) => s.promise));
    else for (const s of seen) s.cancel();
  }
}

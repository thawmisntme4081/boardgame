// Bomb Busters behind the engine contract: the platform sees only this definition. It wraps the
// rule functions as they are; the server calls nothing else to change a game.
import type {
  Actor,
  GameDefinition,
  MoveContext,
  Outcome,
  Result,
  TableMove,
  Viewer,
} from '@platform/engine';
import { z } from 'zod';
import type { EquipmentId } from './equipment';
import { DEFAULT_MISSION, MISSION_IDS } from './missions';
import { applyMove, checkMove, type BombBustersMove } from './moves';
import { checkJoin, openTable, seatJoined, seatLeft } from './table';
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  SEATS,
  type BombBustersState,
  type GameState,
  type SeatId,
} from './types';
import { viewFor, type BombBustersView } from './views';

/** A wire by its place (`p2:1:4`: seat, stand, position), never by its tile. */
const wire = z.string().regex(/^p[1-5]:[1-9]:[1-9][0-9]?$/);
/** A value as a player may name it; "red" passes the shape and is refused by the rules. */
const value = z.union([z.number().int().min(1).max(12), z.enum(['yellow', 'red'])]);

/**
 * Each Equipment card's choices (`params`, see `EquipmentParams` in `equipmentUse.ts`); the Dual
 * Cut cards take none (they are named in a `dual-cut`).
 */
const seatId = z.enum(SEATS as [SeatId, ...SeatId[]]);
const labelParams = z.object({ wires: z.tuple([wire, wire]) });
const equipmentParams: Record<EquipmentId, z.ZodObject> = {
  'label-not-equal': labelParams,
  'walkie-talkies': z.object({ give: wire, with: seatId }),
  'triple-detector': z.object({}),
  'post-it': z.object({ wire }),
  'super-detector': z.object({}),
  rewinder: z.object({}),
  'emergency-batteries': z.object({ characters: z.array(seatId).min(1).max(2) }),
  'general-radar': z.object({ value: z.number().int().min(1).max(12) }),
  stabilizer: z.object({}),
  'x-or-y-ray': z.object({}),
  'coffee-mug': z.object({ next: seatId }),
  'label-equal': labelParams,
};

/** Using an Equipment card: `card` and that card's `params`. */
const useEquipment = <K extends EquipmentId>(card: K) =>
  z.object({
    type: z.literal('use-equipment'),
    card: z.literal(card),
    params: equipmentParams[card],
  });
const useEquipmentSchema = z.discriminatedUnion('card', [
  useEquipment('label-not-equal'),
  useEquipment('walkie-talkies'),
  useEquipment('triple-detector'),
  useEquipment('post-it'),
  useEquipment('super-detector'),
  useEquipment('rewinder'),
  useEquipment('emergency-batteries'),
  useEquipment('general-radar'),
  useEquipment('stabilizer'),
  useEquipment('x-or-y-ray'),
  useEquipment('coffee-mug'),
  useEquipment('label-equal'),
]);

/** Every move a player may send. */
export const bombBustersMoveSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('place-info'), wire }),
  z
    .object({
      type: z.literal('dual-cut'),
      target: wire,
      value,
      own: wire,
      // A detector and its other wires: the Double Detector `second`, the Triple Detector
      // `second` and `third`, the Super Detector none (it points at `target`'s whole stand).
      detector: z.enum(['double', 'triple', 'super']).optional(),
      second: wire.optional(),
      third: wire.optional(),
      // The X or Y Ray: the second value named and the player's own wire of it.
      ray: z.object({ value, own: wire }).optional(),
    })
    .refine((move) => {
      const wires = { double: 1, triple: 2, super: 0 }[move.detector ?? 'super'];
      return (move.second !== undefined) === wires > 0 && (move.third !== undefined) === wires > 1;
    }),
  z.object({ type: z.literal('solo-cut'), value }),
  z.object({ type: z.literal('reveal-red') }),
  // The teammate's answer to a detector.
  z.object({ type: z.literal('choose-cut'), wire }),
  z.object({ type: z.literal('choose-info'), wire }),
  // The teammate's answer to the Walkie-Talkies: the wire they give back.
  z.object({ type: z.literal('choose-swap'), wire }),
  // Equipment, from any seat at the moments the card allows (never listed in `actors`).
  useEquipmentSchema,
]) as unknown as z.ZodType<BombBustersMove>;

const mission = z.enum(MISSION_IDS);

export const bombBustersConfigSchema = z.object({
  /** Players at the table (2 to 5); the wires are dealt once that many are seated. */
  players: z.number().int().min(MIN_PLAYERS).max(MAX_PLAYERS).default(MIN_PLAYERS),
  mission: mission.default(DEFAULT_MISSION),
});
export type BombBustersConfig = z.infer<typeof bombBustersConfigSchema>;

/** What a player may choose in the lobby: the number of players and the mission. */
export const bombBustersLobbySchema = z
  .object({ players: z.number().int().min(MIN_PLAYERS).max(MAX_PLAYERS), mission })
  .partial();
export type BombBustersLobby = z.infer<typeof bombBustersLobbySchema>;
export type { BombBustersMove };

type AnyMove = BombBustersMove | TableMove;

const fail = (reason: string): Result => ({ ok: false, reason });
const isSeat = (value: string): value is SeatId => SEATS.includes(value as SeatId);

function check(state: BombBustersState, move: AnyMove, { by }: MoveContext): Result {
  if (move.type === 'table:join') {
    return by === 'system' && isSeat(move.seat) ? checkJoin(state, move.seat) : fail('not-allowed');
  }
  if (move.type === 'table:leave') return by === 'system' ? { ok: true } : fail('not-allowed');
  // "Clockwise" is the order players joined in, so nobody chooses a seat.
  if (move.type === 'table:choose-seat') return fail('not-allowed');
  if (by === 'system') return fail('not-allowed');
  if (state.phase === 'waiting') return fail('not-started');
  if (!isSeat(by) || !state.seats.includes(by)) return fail('not-seated');
  return checkMove(state, by, move);
}

/**
 * Who must act now: the seat placing its setup Info token, then the turn's seat; while a detector
 * or the Walkie-Talkies wait for a teammate's answer, only that teammate (`choose-cut`,
 * `choose-info` or `choose-swap`; the teammate may be the turn's seat for the Walkie-Talkies).
 * Equipment is optional and may come from any seat, so `validate` allows it and nobody is listed
 * for it (as Pandemic's event cards).
 */
function actors(state: BombBustersState): Actor[] {
  if (state.phase === 'playing' && state.pending) {
    return [{ seat: state.pending.seat, kind: 'prompt', prompt: state.pending.prompt }];
  }
  if (state.phase === 'info' || state.phase === 'playing') {
    return [{ seat: state.turn, kind: 'turn' }];
  }
  return [];
}

/** How the mission ended: defused (won), or lost to a red wire or to the detonator. */
export function outcome(state: GameState): Outcome | null {
  if (!state.ended) return null;
  return state.ended.won
    ? { kind: 'coop', won: true, reasons: [] }
    : { kind: 'coop', won: false, reasons: [state.ended.reason] };
}

export const bombBusters: GameDefinition<
  BombBustersState,
  AnyMove,
  BombBustersView,
  BombBustersConfig
> = {
  id: 'bomb-busters',
  // 2: the character cards and the Double Detector's pending answer (Bomb Busters 04), and the
  // Equipment cards (Bomb Busters 05: new state fields, `equipment`, `labels`, `equipmentLog` and
  // `stabilized`, a new move and new optional `dual-cut` fields, the answer `choose-swap`, and
  // `pending.kind`, read as a detector when missing; no stored move changed meaning). Older matches are not migrated (Bomb Busters was never deployed), so they are
  // dropped on load; a version-2 match saved before phase 05 has no `equipment` and is not
  // supported either (development data only).
  version: 2,
  // A player who leaves frees the seat, not the wires: the mission waits for whoever joins next.
  meta: {
    seats: SEATS,
    minPlayers: MIN_PLAYERS,
    maxPlayers: MAX_PLAYERS,
    mode: 'coop',
    leave: 'hold',
  },
  configSchema: bombBustersConfigSchema,
  moveSchema: bombBustersMoveSchema,

  // The mission waits until the number of players chosen in the lobby is seated, then is dealt,
  // with a Captain drawn from the seed. A new mission after one was played (a retry, or another
  // mission from the rematch's config): whoever is still seated (2 or more) plays it, and the
  // Captain is the next seat after the last Captain, among those seated (the last Captain may
  // have left). Nobody seated is ever left out of the deal.
  setup({ config, seats, seed, previous }) {
    const again = previous !== undefined && previous.phase !== 'waiting';
    const players =
      again && seats.length >= MIN_PLAYERS ? seats.length : Math.max(config.players, seats.length);
    // A table that waits again after a mission (and changed its setup meanwhile) keeps the turn.
    const lastCaptain =
      previous === undefined
        ? undefined
        : previous.phase === 'waiting'
          ? previous.lastCaptain
          : previous.captain;
    return openTable({
      seats: seats as SeatId[],
      players,
      mission: config.mission,
      seed,
      ...(lastCaptain && { lastCaptain }),
    });
  },
  actors,
  validate: check,
  apply(state, move, ctx) {
    const result = check(state, move, ctx);
    if (!result.ok) throw new Error(result.reason);
    if (move.type === 'table:join') return seatJoined(state, move.seat as SeatId);
    if (move.type === 'table:leave') return seatLeft(state, move.seat as SeatId);
    if (move.type === 'table:choose-seat' || state.phase === 'waiting') {
      throw new Error('not-started');
    }
    return applyMove(state, ctx.by as SeatId, move);
  },
  view: (state, viewer: Viewer) => viewFor(state, viewer),
  // True once the wires are dealt.
  started: (state) => state.phase !== 'waiting',
  outcome: (state): Outcome | null => (state.phase === 'waiting' ? null : outcome(state)),
};

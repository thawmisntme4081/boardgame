// Fantastic Factories behind the engine contract: the platform sees only this definition. It
// wraps the rule functions as they are; the server calls nothing else to change a game.
import type {
  Actor,
  GameDefinition,
  MoveContext,
  Outcome,
  Result,
  ScheduledMove,
  TableMove,
  Viewer,
} from '@platform/engine';
import { z } from 'zod';
import { BLUEPRINT_IDS } from './cards';
import { checkMachineTurn, machineTurnDue, playMachineTurn, type MachineMove } from './machine';
import { applyMove, checkMove, type FactoriesMove } from './moves';
import { outcome } from './outcome';
import { checkJoin, openTable, seatJoined, seatLeft } from './table';
import {
  DIFFICULTIES,
  FLOORS,
  MARKET_SPACES,
  MAX_PLAYERS,
  MIN_PLAYERS,
  SEATS,
  SOLO_PLAYERS,
  type FactoriesState,
  type GameState,
  type PlayerState,
  type SeatId,
} from './types';
import { viewFor, type FactoriesView } from './views';

const blueprint = z.enum(BLUEPRINT_IDS as unknown as [string, ...string[]]);
const seat = z.enum(SEATS as unknown as [string, ...string[]]);
const position = z
  .number()
  .int()
  .min(0)
  .max(MARKET_SPACES - 1);
/** A die by its index in the player's dice, extra dice after the player's own. */
const die = z.number().int().min(0).max(19);
const dieValue = z.number().int().min(1).max(6);
const amount = z.number().int().min(0).max(999);

/** Every move a player may send. */
export const factoriesMoveSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('take-blueprint'), position }),
  z.object({
    type: z.literal('refresh-row'),
    row: z.enum(['blueprints', 'contractors']),
    pay: z.enum(['metal', 'energy']),
  }),
  z.object({
    type: z.literal('hire'),
    position,
    discard: blueprint,
    opponent: seat.optional(),
  }),
  z.object({ type: z.literal('pass') }),
  z.object({ type: z.literal('place-hq'), die, floor: z.enum(FLOORS) }),
  z.object({ type: z.literal('build'), card: blueprint, discard: blueprint }),
  z.object({
    type: z.literal('activate'),
    card: blueprint,
    dice: z.array(die).max(20),
    discard: z.array(blueprint).max(6).optional(),
    option: z.number().int().min(0).max(9).optional(),
    value: dieValue.optional(),
    split: z.object({ metal: amount, energy: amount }).optional(),
    copy: position.optional(),
  }),
  z.object({ type: z.literal('choose-dice'), values: z.array(dieValue.nullable()).max(20) }),
  z.object({ type: z.literal('take-extra-die'), value: dieValue }),
  z.object({
    type: z.literal('done'),
    discard: z
      .object({
        metal: amount.optional(),
        energy: amount.optional(),
        cards: z.array(blueprint).max(BLUEPRINT_IDS.length).optional(),
      })
      .optional(),
  }),
]) as unknown as z.ZodType<FactoriesMove>;

export const factoriesConfigSchema = z.object({
  /**
   * Players at the table (1 to 5); the game is dealt once that many are seated. One player is
   * alone at the table and the game starts at once.
   */
  players: z.number().int().min(SOLO_PLAYERS).max(MAX_PLAYERS).default(MIN_PLAYERS),
  /** A game against The Machine at this difficulty; it means one player (`players` is ignored). */
  solo: z.enum(DIFFICULTIES).optional(),
});
export type FactoriesConfig = z.infer<typeof factoriesConfigSchema>;

/** What a player may choose in the lobby: the number of players. */
export const factoriesLobbySchema = z
  .object({
    players: z.number().int().min(SOLO_PLAYERS).max(MAX_PLAYERS),
    solo: z.enum(DIFFICULTIES),
  })
  .partial();
export type FactoriesLobby = z.infer<typeof factoriesLobbySchema>;
export type { FactoriesMove };

/** Moves only the platform makes, when `schedule` says so. */
export type FactoriesSystemMove = MachineMove;

type AnyMove = FactoriesMove | FactoriesSystemMove | TableMove;

const fail = (reason: string): Result => ({ ok: false, reason });
const isSeat = (value: string): value is SeatId => SEATS.includes(value as SeatId);

function check(state: FactoriesState, move: AnyMove, { by }: MoveContext): Result {
  if (move.type === 'table:join') {
    return by === 'system' && isSeat(move.seat) ? checkJoin(state, move.seat) : fail('not-allowed');
  }
  if (move.type === 'table:leave') return by === 'system' ? { ok: true } : fail('not-allowed');
  // "Clockwise" is the order players joined in, so nobody chooses a seat.
  if (move.type === 'table:choose-seat') return fail('not-allowed');
  if (move.type === 'machine-turn') {
    if (by !== 'system') return fail('not-allowed');
    return state.phase === 'waiting' ? fail('not-started') : checkMachineTurn(state);
  }
  if (by === 'system') return fail('not-allowed');
  if (state.phase === 'waiting') return fail('not-started');
  if (!isSeat(by) || !state.seats.includes(by)) return fail('not-seated');
  return checkMove(state, by, move);
}

/**
 * Who must act now: the market turn's seat; in the work phase every seat at once, done once it
 * pressed "Done" (its discard down to the limits is part of that move, so no prompt is needed).
 */
function actors(state: FactoriesState): Actor[] {
  if (state.phase === 'market' && state.market) {
    return [{ seat: state.market.seat, kind: 'turn' }];
  }
  if (state.phase === 'work') {
    return state.seats.map((seat) => ({
      seat,
      kind: 'simultaneous',
      committed: (state.players[seat] as PlayerState).done,
    }));
  }
  return [];
}

/** Solo: The Machine plays as soon as the player has pressed "Done" in the work phase. */
function schedule(state: FactoriesState): ScheduledMove<AnyMove>[] {
  if (state.phase === 'waiting' || !machineTurnDue(state)) return [];
  return [{ at: state.machineDue ?? 0, move: { type: 'machine-turn' } }];
}

/** The move played on the game (it must be legal: see `check`). */
function play(state: GameState, move: FactoriesMove | FactoriesSystemMove, by: string): GameState {
  if (move.type === 'machine-turn') return playMachineTurn(state);
  return applyMove(state, by as SeatId, move);
}

export const fantasticFactories: GameDefinition<
  FactoriesState,
  AnyMove,
  FactoriesView,
  FactoriesConfig
> = {
  id: 'fantastic-factories',
  version: 1,
  // A player who leaves frees the seat, not the factory: the game waits for whoever joins next.
  meta: {
    seats: SEATS,
    minPlayers: SOLO_PLAYERS,
    maxPlayers: MAX_PLAYERS,
    mode: 'competitive',
    leave: 'hold',
  },
  configSchema: factoriesConfigSchema,
  moveSchema: factoriesMoveSchema,

  // The game waits until the number of players chosen in the lobby is seated, then is dealt.
  // A new game after one was played: whoever is still seated (2 or more) plays it, with the
  // first player drawn anew from the new seed. Nobody seated is ever left out of the deal. A
  // table for one (solo) is dealt as soon as its creator sits, and again on a rematch.
  setup({ config, seats, seed, previous }) {
    const again = previous !== undefined && previous.phase !== 'waiting';
    const solo = config.solo;
    const players = solo
      ? SOLO_PLAYERS
      : again && seats.length >= MIN_PLAYERS
        ? seats.length
        : Math.max(config.players, seats.length);
    return openTable({ seats: seats as SeatId[], players, seed, solo });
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
    const next = play(state, move, ctx.by);
    // Solo: The Machine's turn is timed from the "Done" that made it due.
    if (machineTurnDue(next) && next.machineDue === undefined) next.machineDue = ctx.at;
    return next;
  },
  view: (state, viewer: Viewer) => viewFor(state, viewer),
  schedule,
  started: (state) => state.phase !== 'waiting',
  outcome: (state): Outcome | null => (state.phase === 'waiting' ? null : outcome(state)),
};

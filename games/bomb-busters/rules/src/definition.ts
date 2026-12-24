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
import { DEFAULT_MISSION, MISSION_IDS, minPlayersOf, type MissionId } from './missions';
import { CHARACTER_CHOICES } from './missions/characterPick';
import { CONSTRAINT_CHOICES } from './missions/constraintChoice';
import {
  hasMissionClock,
  missionCheckSystem,
  missionClock,
  missionPlaySystem,
  missionPopup,
  missionMoves,
  missionRebase,
  missionSchedule,
  missionWaitsFor,
} from './missions/modules';
import { LINE_ENDS } from './missions/movingSequence';
import {
  applyMove,
  checkMove,
  isSystemMove,
  type BombBustersMove,
  type BombBustersSystemMove,
} from './moves';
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
/** The clue a value is named with (mission 25), by its id. */
const clue = z
  .string()
  .regex(/^c[0-9]{2,3}$/)
  .optional();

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
  'general-radar': z.object({ value: z.number().int().min(1).max(12), clue }),
  stabilizer: z.object({}),
  'x-or-y-ray': z.object({}),
  'coffee-mug': z.object({ next: seatId }),
  'label-equal': labelParams,
};

/** The player's own character card is used instead of the Equipment card. */
const personal = z.literal(true).optional();
/** The cut is announced with "Ta-da!" (mission 42). */
const tada = z.literal(true).optional();

/** Using an Equipment card: `card` and that card's `params`. */
const useEquipment = <K extends EquipmentId>(card: K) =>
  z.object({
    type: z.literal('use-equipment'),
    card: z.literal(card),
    params: equipmentParams[card],
  });
const useEquipmentSchema = z.discriminatedUnion('card', [
  useEquipment('label-not-equal'),
  // The two cards that may also be the player's own character card (missions 31 on).
  useEquipment('walkie-talkies').extend({ personal }),
  useEquipment('triple-detector'),
  useEquipment('post-it'),
  useEquipment('super-detector'),
  useEquipment('rewinder'),
  useEquipment('emergency-batteries'),
  useEquipment('general-radar').extend({ personal }),
  useEquipment('stabilizer'),
  useEquipment('x-or-y-ray'),
  useEquipment('coffee-mug'),
  useEquipment('label-equal'),
  // False Bottom: accepted by the schema so the rules refuse it with their own code
  // (`instant-effect`).
  z.object({
    type: z.literal('use-equipment'),
    card: z.literal('false-bottom'),
    params: z.object({}),
  }),
]);

/** Every move a player may send. */
export const bombBustersMoveSchema = z.discriminatedUnion('type', [
  // A setup Info token; `value` only for a fake token (mission 17's Rhett: 1-12, not the wire's).
  z.object({
    type: z.literal('place-info'),
    wire,
    value: z.number().int().min(1).max(12).optional(),
  }),
  z
    .object({
      type: z.literal('dual-cut'),
      target: wire,
      value,
      clue,
      own: wire,
      // A detector and its other wires: the Double Detector `second`, the Triple Detector
      // `second` and `third`, the Super Detector none (it points at `target`'s whole stand).
      detector: z.enum(['double', 'triple', 'super']).optional(),
      // The player's own character card (missions 31 on) is the Triple Detector.
      personal,
      second: wire.optional(),
      third: wire.optional(),
      // The X or Y Ray: the second value named and the player's own wire of it.
      // `personal`: their own character card.
      ray: z.object({ value, own: wire, clue, personal }).optional(),
      tada,
    })
    .refine((move) => {
      const wires = { double: 1, triple: 2, super: 0 }[move.detector ?? 'super'];
      return (move.second !== undefined) === wires > 0 && (move.third !== undefined) === wires > 1;
    }),
  // `blind`: the Captain adds the flipped wire they do not see (mission 38).
  z.object({ type: z.literal('solo-cut'), value, clue, blind: z.literal(true).optional(), tada }),
  z.object({ type: z.literal('reveal-red') }),
  // Mission 10: claim the next turn while nobody is active.
  z.object({ type: z.literal('snip') }),
  // Mission 18: the active expert names the seat who cuts the revealed Number card's value.
  z.object({ type: z.literal('indicate'), seat: seatId }),
  // Mission 13: the 3 wires named as the red ones, any stands (the rules refuse a repeated wire).
  z.object({ type: z.literal('cut-reds'), wires: z.array(wire).length(3) }),
  // Mission 13, before the blue deal: the stand (1 or 2) for the expert's one red wire (Q63).
  z.object({ type: z.literal('choose-red-stand'), stand: z.number().int().min(1).max(2) }),
  // Missions 19, 30 and 42: OK on the open popup, from every seat.
  z.object({ type: z.literal('ack-popup') }),
  // Mission 22's setup: 1 or 2 values the expert does not hold, a token beside each stand.
  z.object({ type: z.literal('place-negatives'), values: z.array(value).min(1).max(2) }),
  // Mission 22, after the second yellow cut: a token for the player on the left.
  z.object({ type: z.literal('give-token'), value }),
  // Mission 27, after the second yellow cut: a token of the line drawn.
  z.object({ type: z.literal('take-token'), value }),
  // The token received or taken goes in front of a wire, or beside a stand when no wire fits.
  z
    .object({
      type: z.literal('place-token'),
      wire: wire.optional(),
      stand: z.number().int().min(1).max(2).optional(),
    })
    .refine((move) => (move.wire === undefined) !== (move.stand === undefined)),
  // Missions 23 and 39: the 4 wires of the Number card's value, any stands (a repeated wire is refused).
  z.object({ type: z.literal('cut-four'), wires: z.array(wire).length(4) }),
  // Mission 30: every yellow wire still uncut, any stands (a repeated wire is refused).
  z.object({ type: z.literal('cut-yellows'), wires: z.array(wire).min(1).max(4) }),
  // Mission 30, the mute expert's signal: a teammate's wire, or a thumb.
  z
    .object({
      type: z.literal('ping'),
      wire: wire.optional(),
      sign: z.enum(['up', 'down']).optional(),
    })
    .refine((move) => (move.wire === undefined) !== (move.sign === undefined)),
  // Mission 30, from any other seat: the mute expert spoke.
  z.object({ type: z.literal('report-speech') }),
  // Missions 31 on, before the setup tokens: keep the Double Detector or take a new character.
  z.object({ type: z.literal('pick-character'), card: z.enum(CHARACTER_CHOICES) }),
  // Mission 31, after it: a Constraint card A to E.
  z.object({ type: z.literal('pick-constraint'), card: z.enum(CONSTRAINT_CHOICES) }),
  // Mission 32, from the Captain before their action: the next card replaces the visible constraint.
  z.object({ type: z.literal('swap-constraint') }),
  // Mission 34, before the player's action: who the weakest link is, and under which Constraint card.
  z.object({
    type: z.literal('accuse'),
    target: seatId,
    constraint: z.enum(CONSTRAINT_CHOICES),
  }),
  // Mission 36, at setup and after a cut that takes a card off the line: the Sequence card's end.
  z.object({ type: z.literal('place-sequence'), end: z.enum(LINE_ENDS) }),
  // Mission 39, after the special action: an Info token of one of the player's own Number cards' values.
  z.object({ type: z.literal('put-info'), value: z.number().int().min(1).max(12), wire }),
  // Mission 41's special action: a teammate's wire said to be their tripwire.
  z.object({ type: z.literal('point-tripwire'), wire }),
  // Mission 42, during its events: the 2 cut wires the Magician brings back.
  z.object({ type: z.literal('magic'), wires: z.tuple([wire, wire]) }),
  // ... the 2 of the expert's own the Juggler swaps, and one of their own for the Knife Thrower.
  z.object({ type: z.literal('juggle'), a: wire, b: wire }),
  z.object({ type: z.literal('throw'), wire }),
  // Mission 29: the guess, one of the player's own Number cards put facedown.
  z.object({ type: z.literal('put-number'), card: z.number().int().min(1).max(12) }),
  // The teammate's answer to a detector.
  z.object({ type: z.literal('choose-cut'), wire }),
  // `value`: the token's value when the owner chooses it (mission 17's Rhett after the X or Y Ray).
  z.object({
    type: z.literal('choose-info'),
    wire,
    value: z.union([z.number().int().min(1).max(12), z.literal('yellow')]).optional(),
  }),
  // The teammate's answer to the Walkie-Talkies: the wire they give back.
  z.object({ type: z.literal('choose-swap'), wire }),
  // Equipment, from any seat at the moments the card allows (never listed in `actors`).
  useEquipmentSchema,
]) as unknown as z.ZodType<BombBustersMove>;

const mission = z.enum(MISSION_IDS);

/**
 * Refuses a mission its card does not allow with so few players (mission 34 with 2, Q129), when both are
 * given; the message is the code the server answers with (`mission-needs-3`).
 */
function checkPlayers(
  { players, mission: id }: { players?: number | undefined; mission?: MissionId | undefined },
  ctx: z.core.$RefinementCtx,
): void {
  if (players === undefined || id === undefined || players >= minPlayersOf(id)) return;
  ctx.addIssue({ code: 'custom', path: ['mission'], message: `mission-needs-${minPlayersOf(id)}` });
}

export const bombBustersConfigSchema = z
  .object({
    /** Players at the table (2 to 5); the wires are dealt once that many are seated. */
    players: z.number().int().min(MIN_PLAYERS).max(MAX_PLAYERS).default(MIN_PLAYERS),
    mission: mission.default(DEFAULT_MISSION),
  })
  .superRefine(checkPlayers);
export type BombBustersConfig = z.infer<typeof bombBustersConfigSchema>;

/** What a player may choose in the lobby: the number of players and the mission. */
export const bombBustersLobbySchema = z
  .object({ players: z.number().int().min(MIN_PLAYERS).max(MAX_PLAYERS), mission })
  .partial()
  .superRefine(checkPlayers);
export type BombBustersLobby = z.infer<typeof bombBustersLobbySchema>;
export type { BombBustersMove, BombBustersSystemMove };

type AnyMove = BombBustersMove | BombBustersSystemMove | TableMove;

const fail = (reason: string): Result => ({ ok: false, reason });
const isSeat = (value: string): value is SeatId => SEATS.includes(value as SeatId);

function check(state: BombBustersState, move: AnyMove, { by, at }: MoveContext): Result {
  // A mission module's scheduled move (the timer's `time-up` and `timer-popup`, mission 30's
  // `speed-stop`, `speed-go` and `speech-ready`, mission 42's `circus-event` and `circus-go`): only the platform
  // makes it, when its module says it is due.
  if (isSystemMove(move)) {
    if (by !== 'system' || state.phase === 'waiting') return fail('not-allowed');
    return missionCheckSystem(state, move, at);
  }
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
 * Who must act now: the seat placing its setup Info token, then the turn's seat (in mission 18, the
 * active expert until they indicate a seat, then the indicated seat, which holds the turn for its
 * cut); while a detector or the Walkie-Talkies wait for a teammate's answer, only that teammate
 * (`choose-cut`, `choose-info` or `choose-swap`; the teammate may be the turn's seat for the
 * Walkie-Talkies). While a popup is open, before any of these, every seat that has not pressed OK,
 * a held one included (`ack-popup`, mission 19); then, while a mission module waits for a seat
 * (`waitsFor`, or `setupStep` before the setup tokens: `pick-character`, `pick-constraint`), only that seat, the prompt being the move awaited (`give-token` or `take-token`, then
 * `place-token`: missions 22 and 27; `place-sequence`, at setup or after a cut: mission 36; `put-info`: mission 39; `put-number`, the guess before the turn's action: mission 29; `cut-yellows`: mission 30; `magic`, `juggle` or `throw`: mission 42's events).
 * While nobody is active, every seat that may make a mission move: claim the turn (mission 10's
 * Snip!), or choose the stand of their red wire before the deal (mission 13, Q63). Equipment is optional and may come from any seat, so `validate` allows it and nobody is
 * listed for it (as Pandemic's event cards); nor for mission 30's `ping` and `report-speech`.
 */
function actors(state: BombBustersState): Actor[] {
  const popup = state.phase === 'waiting' ? null : missionPopup(state);
  if (popup) return popup.map((seat) => ({ seat, kind: 'prompt', prompt: 'ack-popup' }));
  const awaited = state.phase === 'waiting' ? null : missionWaitsFor(state);
  if (awaited) return [{ seat: awaited.seat, kind: 'prompt', prompt: awaited.prompt }];
  if (state.phase === 'playing' && state.pending) {
    return [{ seat: state.pending.seat, kind: 'prompt', prompt: state.pending.prompt }];
  }
  if (state.phase !== 'info' && state.phase !== 'playing') return [];
  if (state.turn !== null) return [{ seat: state.turn, kind: 'turn' }];
  return state.seats
    .filter((seat) => missionMoves(state, seat).some((move) => checkMove(state, seat, move).ok))
    .map((seat) => ({ seat, kind: 'turn' }));
}

/**
 * A state saved by an older rules version, brought up to this one. Version 2 had no mission
 * modules: a dealt mission gets their fields with their defaults (no module data, as every
 * version-2 mission is a training mission; no seat held, as version 2 kept no record of it); a
 * table still waiting is unchanged. No stored move
 * changed meaning. Version 1 matches (before Bomb Busters 05) are not supported.
 */
export function migrateState(state: unknown, fromVersion: number): BombBustersState {
  if (fromVersion !== 2)
    throw new Error(`bomb-busters: cannot migrate from version ${fromVersion}`);
  const old = state as BombBustersState;
  if (old.phase === 'waiting') return old;
  return {
    ...old,
    held: old.held ?? [],
    missionData: old.missionData ?? {},
    equipmentDeck: old.equipmentDeck ?? [],
    missionSecret: old.missionSecret ?? {},
  };
}

/**
 * The modules' clocks after a move made at `at` (a mission timer starts, pauses, resumes or
 * freezes): on a copy, and only for a mission whose modules keep one.
 */
function withClock(state: BombBustersState, at: number): BombBustersState {
  if (state.phase === 'waiting' || !hasMissionClock(state)) return state;
  const draft = structuredClone(state);
  missionClock(draft, at);
  return draft;
}

/** Plays a move (it must be valid), before the modules' clocks follow it. */
function play(state: BombBustersState, move: AnyMove, by: MoveContext['by'], at: number) {
  if (move.type === 'table:join') return seatJoined(state, move.seat as SeatId);
  if (move.type === 'table:leave') return seatLeft(state, move.seat as SeatId);
  if (move.type === 'table:choose-seat' || state.phase === 'waiting') {
    throw new Error('not-started');
  }
  if (isSystemMove(move)) {
    const draft = structuredClone(state);
    missionPlaySystem(draft, move, at);
    return draft;
  }
  return applyMove(state, by as SeatId, move);
}

/**
 * A prepared position (the E2E test route only): `patch`'s fields replace the game's, and a
 * mission timer starts again from `now` with the time left the result says (the time left of the
 * game before the patch, unless the patch sets it), so the platform arms it afresh.
 */
export function e2ePatch(
  game: BombBustersState,
  patch: Partial<BombBustersState>,
  now: number,
): BombBustersState {
  const patched = { ...withClock(game, now), ...patch } as BombBustersState;
  if (patched.phase === 'waiting') return patched;
  const draft = structuredClone(patched);
  missionRebase(draft, now);
  return draft;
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
  // `pending.kind`, read as a detector when missing; no stored move changed meaning).
  // 3: the mission modules and False Bottom (Bomb Busters 07: new state fields `missionData`,
  // `missionSecret`, `equipmentDeck` and `held`, False Bottom in `use-equipment`, refused, the
  // system moves `time-up` and `timer-popup`, the mission moves, a character card's optional `role`
  // and the optional `place-info.value` of a fake token);
  // a version-2 match is brought up by `migrate`. Version-1 matches are not migrated (Bomb Busters
  // was never deployed then).
  version: 3,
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
  // have left). Nobody seated is ever left out of the deal. A mission for more players than are left
  // (mission 34 with 2) makes the table wait for the missing ones.
  setup({ config, seats, seed, previous }) {
    const again = previous !== undefined && previous.phase !== 'waiting';
    const players =
      again && seats.length >= MIN_PLAYERS
        ? Math.max(seats.length, minPlayersOf(config.mission))
        : Math.max(config.players, seats.length);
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
    // Every move carries its time to the modules' clocks (table moves too: a seat held or taken
    // over pauses or resumes a mission timer).
    return withClock(play(state, move, ctx.by, ctx.at), ctx.at);
  },
  view: (state, viewer: Viewer, now) => viewFor(state, viewer, now),
  // The mission modules' timers (`time-up` at the stored deadline, mission 19's `timer-popup` before
  // it, mission 30's next `speed-stop` or `speed-go`, and its `speech-ready`, mission 42's next `circus-event` or `circus-go`; none for a mission without modules).
  schedule: (state) => (state.phase === 'waiting' ? [] : missionSchedule(state)),
  // True once the wires are dealt.
  started: (state) => state.phase !== 'waiting',
  outcome: (state): Outcome | null => (state.phase === 'waiting' ? null : outcome(state)),
  migrate: migrateState,
};

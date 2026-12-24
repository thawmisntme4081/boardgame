// Helpers for the tests: hand-built missions from lists of faces.
import { charactersFor, createGame } from './setup';
import {
  SEATS,
  clockwiseFrom,
  dialStart,
  type GameState,
  type SeatId,
  type StateSlot,
} from './types';
import { tileOf } from './wires';
import { legalMoves } from './legal';
import type { MissionId } from './missions';
import { applyMove, checkMove, type BombBustersMove } from './moves';
import { gameViewFor } from './views';

/** Faces per seat and stand; a trailing `x` marks a wire already cut ("5x"). */
export type Hands = Partial<Record<SeatId, string[][]>>;

/** A mission in the `playing` phase built from faces (the first seat is Captain and has the turn). */
export function board(hands: Hands, patch: Partial<GameState> = {}): GameState {
  const seats = (Object.keys(hands) as SeatId[]).sort();
  const stands: GameState['stands'] = {};
  const blue = new Set<number>();
  let red = 0;
  let yellow = 0;
  for (const seat of seats) {
    stands[seat] = hands[seat]!.map((stand) =>
      stand.map((raw): StateSlot => {
        const cut = raw.endsWith('x');
        const face = cut ? raw.slice(0, -1) : raw;
        const value = tileOf(face).value;
        if (typeof value === 'number') blue.add(value);
        else if (value === 'red') red += 1;
        else yellow += 1;
        return { face, status: cut ? 'cut' : 'uncut', info: null };
      }),
    );
  }
  return {
    phase: 'playing',
    mission: 'dev',
    seats,
    held: [],
    captain: seats[0]!,
    turn: seats[0]!,
    stands,
    markers: [],
    inPlay: { blue: [...blue].sort((a, b) => a - b), red, yellow },
    validated: [],
    dial: dialStart(seats.length),
    lastAction: null,
    ended: null,
    characters: charactersFor(seats, seats[0]!),
    pending: null,
    stabilized: false,
    equipment: [],
    labels: [],
    equipmentLog: [],
    missionData: {},
    setAside: [],
    equipmentDeck: [],
    missionSecret: {},
    rngState: 1,
    ...patch,
  };
}

/** Every face in the stands, as a sorted list. */
export const facesOf = (state: GameState): string[] =>
  state.seats
    .flatMap((seat) => state.stands[seat]!.flat())
    .map((slot) => slot.face)
    .sort();

/** The seats from the Captain on. */
export const fromCaptain = (state: GameState): SeatId[] =>
  clockwiseFrom(state.seats, state.captain);

// --- Helpers of the first Surprise box's tests (missions 9 to 18, Bomb Busters 07) ---------------

export const seatsFor = (players: number): SeatId[] => SEATS.slice(0, players);

/**
 * A mission dealt for `players` players, still in its setup tokens: a setup step that holds the
 * deal back is done first, each choice the first one offered (mission 13: the red wire on the
 * first stand, Q63). `createGame` alone stops before it.
 */
export function deal(mission: MissionId, players: number, seed: number): GameState {
  let state = createGame({ seats: seatsFor(players), mission, seed });
  while (state.phase === 'info' && state.turn === null) {
    const seat = state.seats.find((other) => legalMoves(state, other).length > 0);
    if (!seat) throw new Error('nobody may act in the setup');
    state = applyMove(state, seat, legalMoves(state, seat)[0]!);
  }
  return state;
}

/**
 * The setup step of a mission that holds the deal back done (mission 13: each choosing expert's red
 * wire on its first stand), then the setup tokens placed (each seat's first legal token), play
 * begun.
 */
export function settle(game: GameState): GameState {
  let state = game;
  while (state.phase === 'info') {
    const seat =
      state.turn ??
      state.seats.find((other) => legalMoves(gameViewFor(state, other), other).length);
    if (!seat) throw new Error('nobody may act in the setup');
    const [token] = legalMoves(gameViewFor(state, seat), seat);
    if (!token) throw new Error(`no setup token for ${seat}`);
    state = applyMove(state, seat, token);
  }
  return state;
}

/** A mission dealt and past its setup tokens. */
export const start = (mission: MissionId, players: number, seed: number): GameState =>
  settle(deal(mission, players, seed));

/** `ok`, or the reason `seat` may not make `move` now. */
export const why = (state: GameState, seat: SeatId, move: BombBustersMove): string => {
  const result = checkMove(state, seat, move);
  return result.ok ? 'ok' : result.reason;
};

/** Plays a move that must be legal. */
export const play = (state: GameState, seat: SeatId, move: BombBustersMove): GameState => {
  const reason = why(state, seat, move);
  if (reason !== 'ok') throw new Error(`${seat} ${JSON.stringify(move)} refused: ${reason}`);
  return applyMove(state, seat, move);
};

/** A hand-built mission in play: `board` with a mission id and the mission's data. */
export const built = (
  mission: MissionId,
  hands: Hands,
  patch: Partial<GameState> = {},
): GameState => board(hands, { mission, ...patch });

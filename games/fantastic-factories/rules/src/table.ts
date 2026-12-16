// The table before the game: players take seats, and once the number the creator chose in the
// lobby is seated (never earlier with fewer) the game is dealt.
import { createGame } from './setup';
import {
  SEATS,
  fail,
  ok,
  type Check,
  type Difficulty,
  type FactoriesState,
  type SeatId,
} from './types';

/** A table for `players` players: the game is dealt if they are all seated. */
export function openTable(options: {
  seats: readonly SeatId[];
  players: number;
  seed: number;
  /** Solo: the Machine's difficulty (the table is then for one player). */
  solo?: Difficulty;
}): FactoriesState {
  const { seats, seed, solo } = options;
  const players = solo ? 1 : options.players;
  if (seats.length >= players) {
    return createGame({ seats: [...seats].sort().slice(0, players), seed, solo });
  }
  return { phase: 'waiting', seated: [...seats], players, seed, ...(solo && { solo }) };
}

/**
 * Whether `seat` may be taken: a free seat while waiting, or (once the game is on) a seat of
 * the game that its player gave up.
 */
export function checkJoin(state: FactoriesState, seat: SeatId): Check {
  if (!SEATS.includes(seat)) return fail('bad-seat');
  // A table for 3 has seats p1 to p3 only.
  const open =
    state.phase === 'waiting'
      ? SEATS.indexOf(seat) < state.players &&
        !state.seated.includes(seat) &&
        state.seated.length < state.players
      : state.seats.includes(seat);
  return open ? ok : fail('room-full');
}

/** A seat is given up: while waiting it is free again; in a game it stays the game's. */
export function seatLeft(state: FactoriesState, seat: SeatId): FactoriesState {
  if (state.phase !== 'waiting') return state;
  return { ...state, seated: state.seated.filter((taken) => taken !== seat) };
}

/** A seat is taken; the last one deals the game. A seat taken over mid-game changes nothing. */
export function seatJoined(state: FactoriesState, seat: SeatId): FactoriesState {
  if (state.phase !== 'waiting') return state;
  const seated = [...state.seated, seat];
  return openTable({ seats: seated, players: state.players, seed: state.seed, solo: state.solo });
}

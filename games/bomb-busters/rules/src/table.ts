// The table before the mission: players take seats, and once the number the creator chose in the
// lobby is seated (never earlier with fewer) the wires are dealt.
import type { MissionId } from './missions';
import { createGame, nextCaptain } from './setup';
import { SEATS, fail, ok, type BombBustersState, type Check, type SeatId } from './types';

/**
 * A table for `players` players: the mission is dealt if they are all seated. After a mission
 * (`lastCaptain`, its Captain) the next seat after that Captain's is the Captain; a new table
 * draws one at random.
 */
export function openTable(options: {
  seats: readonly SeatId[];
  players: number;
  mission: MissionId;
  seed: number;
  lastCaptain?: SeatId;
}): BombBustersState {
  const { seats, players, mission, seed, lastCaptain } = options;
  if (seats.length >= players) {
    const dealt = [...seats].sort().slice(0, players);
    return createGame({
      seats: dealt,
      mission,
      seed,
      ...(lastCaptain && { captain: nextCaptain(dealt, lastCaptain) }),
    });
  }
  return {
    phase: 'waiting',
    seated: [...seats],
    players,
    mission,
    seed,
    ...(lastCaptain && { lastCaptain }),
  };
}

/**
 * Whether `seat` may be taken: a free seat while waiting, or (once the mission is on) a seat of
 * the mission that its player gave up.
 */
export function checkJoin(state: BombBustersState, seat: SeatId): Check {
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

/**
 * A seat is given up: while waiting it is free again; in a mission it stays the mission's and is
 * held (`held`) until someone takes it over. The mission modules' clocks follow (`definition.ts`:
 * a mission timer pauses while a seat is held).
 */
export function seatLeft(state: BombBustersState, seat: SeatId): BombBustersState {
  if (state.phase !== 'waiting') {
    return state.held.includes(seat) ? state : { ...state, held: [...state.held, seat] };
  }
  return { ...state, seated: state.seated.filter((taken) => taken !== seat) };
}

/**
 * A seat is taken; the last one deals the mission. A seat taken over mid-mission is no longer
 * held (a mission timer resumes once no seat is held).
 */
export function seatJoined(state: BombBustersState, seat: SeatId): BombBustersState {
  if (state.phase !== 'waiting') {
    return { ...state, held: state.held.filter((taken) => taken !== seat) };
  }
  const seated = [...state.seated, seat];
  return openTable({
    seats: seated,
    players: state.players,
    mission: state.mission,
    seed: state.seed,
    ...(state.lastCaptain && { lastCaptain: state.lastCaptain }),
  });
}

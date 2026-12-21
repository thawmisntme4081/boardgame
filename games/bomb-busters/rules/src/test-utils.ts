// Helpers for the tests: hand-built missions from lists of faces.
import { charactersFor } from './setup';
import { clockwiseFrom, dialStart, type GameState, type SeatId, type StateSlot } from './types';
import { tileOf } from './wires';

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
    setAside: [],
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

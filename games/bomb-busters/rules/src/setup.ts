// A new mission (rulebook pages 2-4): the Captain, the stands, the red and yellow wires drawn
// with their markers, the deal and the sorting of each stand, the Equipment cards on the board. All randomness comes from the
// seeded RNG kept in the state.
import { nextRandom } from '@platform/engine';
import {
  DEFAULT_MISSION,
  missionOf,
  poolOf,
  setupFor,
  type MissionId,
  type WireCount,
} from './missions';
import { EQUIPMENT_IDS, equipmentOnBoard, type BoardEquipment } from './equipment';
import { startInfo } from './info';
import {
  SEATS,
  clockwiseFrom,
  dialStart,
  type Character,
  type GameState,
  type Marker,
  type PerSeat,
  type SeatId,
  type StateSlot,
} from './types';
import { BLUE_COPIES, RED_FACES, YELLOW_FACES, blueFace, sortFaces, type Face } from './wires';

/** Fisher-Yates with the seeded RNG; returns the shuffled copy and the next RNG state. */
export function shuffle<T>(
  items: readonly T[],
  rngState: number,
): { items: T[]; rngState: number } {
  const out = [...items];
  let state = rngState;
  for (let i = out.length - 1; i > 0; i--) {
    const next = nextRandom(state);
    state = next.rngState;
    const j = Math.floor(next.value * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return { items: out, rngState: state };
}

/** How many stands each seat gets (page 2): 2 players, two each; 3, two for the Captain. */
export function standsPerSeat(players: number, seat: SeatId, captain: SeatId): number {
  if (players === 2) return 2;
  if (players === 3) return seat === captain ? 2 : 1;
  return 1;
}

/**
 * Draws a mission's red or yellow wires (page 3, step B and "x out of y"): `count.of` (or
 * `count.count`) faces at random from the color's tiles (only those of the count's pool when it
 * has one, as mission 2's yellow "from 1.1 to 7.1"), a marker for each ("?" side up for "x out
 * of y"), and which of them are dealt and which are set aside.
 */
function drawColor(
  faces: readonly Face[],
  color: Marker['color'],
  count: WireCount | null,
  rngState: number,
): { dealt: Face[]; setAside: Face[]; markers: Marker[]; rngState: number } {
  if (!count) return { dealt: [], setAside: [], markers: [], rngState };
  const drawn = shuffle(poolOf(faces, count), rngState);
  const size = count.kind === 'exact' ? count.count : count.of;
  const chosen = drawn.items.slice(0, size);
  const side = count.kind === 'exact' ? 'blank' : '?';
  const markers = sortFaces(chosen).map((face): Marker => ({ face, color, side }));
  if (count.kind === 'exact') {
    return { dealt: chosen, setAside: [], markers, rngState: drawn.rngState };
  }
  // The revealed tiles are shuffled facedown again: which ones are dealt stays unknown.
  const mixed = shuffle(chosen, drawn.rngState);
  return {
    dealt: mixed.items.slice(0, count.keep),
    setAside: mixed.items.slice(count.keep),
    markers,
    rngState: mixed.rngState,
  };
}

/**
 * The Captain of a later mission (page 2: the role passes to the left, Q14): the first of `seats`
 * after `last` in table order, going round. `last` may have left the table since.
 */
export function nextCaptain(seats: readonly SeatId[], last: SeatId): SeatId {
  const from = SEATS.indexOf(last);
  for (let i = 1; i <= SEATS.length; i++) {
    const seat = SEATS[(from + i) % SEATS.length] as SeatId;
    if (seats.includes(seat)) return seat;
  }
  throw new Error('no seat for the Captain');
}

/**
 * The character cards (page 2; product decision 11): the Captain card to the Captain, one of the
 * others to every other seat. Every base card carries the Double Detector (Q4), so nobody picks.
 */
export function charactersFor(seats: readonly SeatId[], captain: SeatId): PerSeat<Character> {
  const characters: PerSeat<Character> = {};
  for (const seat of seats) {
    characters[seat] = { captain: seat === captain, equipment: 'double-detector', used: false };
  }
  return characters;
}

export interface CreateGameOptions {
  /** The seats taken, in table order (2 to 5). */
  seats: readonly SeatId[];
  mission?: MissionId;
  seed: number;
  /** The Captain; drawn at random (seeded) when not given. */
  captain?: SeatId;
}

/**
 * A dealt mission: the setup Info tokens come next (`info.ts`). The tiles are dealt one at a
 * time to every player's first stand, from the Captain clockwise, then to every second stand,
 * from the Captain again, round after round (Q6, Q22), so the Captain's stands get the extra
 * tiles first, then clockwise; each stand is then sorted on its own (page 3).
 */
export function createGame(options: CreateGameOptions): GameState {
  const seats = SEATS.filter((seat) => options.seats.includes(seat));
  const players = seats.length;
  if (players < 2 || players > 5)
    throw new Error(`bomb busters needs 2 to 5 seats, not ${players}`);
  const missionId = options.mission ?? DEFAULT_MISSION;
  const setup = setupFor(missionOf(missionId), players);
  let rngState = options.seed | 0;

  let captain = options.captain;
  if (!captain || !seats.includes(captain)) {
    const next = nextRandom(rngState);
    rngState = next.rngState;
    captain = seats[Math.floor(next.value * players)] as SeatId;
  }

  const red = drawColor(RED_FACES, 'red', setup.red, rngState);
  const yellow = drawColor(YELLOW_FACES, 'yellow', setup.yellow, red.rngState);
  rngState = yellow.rngState;
  const blues = setup.blueValues.flatMap((value) =>
    Array.from({ length: BLUE_COPIES }, () => blueFace(value)),
  );
  const deck = shuffle([...blues, ...red.dealt, ...yellow.dealt], rngState);
  rngState = deck.rngState;

  // The stands in deal order: every first stand from the Captain clockwise, then every second.
  const clockwise = clockwiseFrom(seats, captain);
  const order = [0, 1].flatMap((stand) =>
    clockwise
      .filter((seat) => standsPerSeat(players, seat, captain) > stand)
      .map((seat) => ({ seat, stand })),
  );
  const dealt: Face[][] = order.map(() => []);
  deck.items.forEach((face, i) => dealt[i % order.length]!.push(face));

  // The Equipment cards come last, so the deal of a seed stays the same with or without them.
  let equipment: BoardEquipment[] = [];
  if (setup.equipment.kind !== 'none') {
    const cards = shuffle(EQUIPMENT_IDS, rngState);
    rngState = cards.rngState;
    equipment = equipmentOnBoard(setup.equipment, players, cards.items);
  }

  const stands: PerSeat<StateSlot[][]> = {};
  order.forEach(({ seat, stand }, i) => {
    const own = (stands[seat] ??= []);
    own[stand] = sortFaces(dealt[i]!).map((face) => ({ face, status: 'uncut', info: null }));
  });

  return startInfo({
    phase: 'info',
    mission: missionId,
    seats,
    captain,
    turn: captain,
    stands,
    markers: [...red.markers, ...yellow.markers],
    inPlay: {
      blue: [...setup.blueValues],
      red: red.dealt.length,
      yellow: yellow.dealt.length,
    },
    validated: [],
    dial: dialStart(players),
    lastAction: null,
    ended: null,
    characters: charactersFor(seats, captain),
    pending: null,
    stabilized: false,
    equipment,
    labels: [],
    equipmentLog: [],
    setAside: [...red.setAside, ...yellow.setAside],
    rngState,
  });
}

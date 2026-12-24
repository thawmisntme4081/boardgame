// A new mission (rulebook pages 2-4): the Captain, the stands, the red and yellow wires drawn
// with their markers, the deal and the sorting of each stand, the Equipment cards on the board. All randomness comes from the
// seeded RNG kept in the state.
import { nextRandom } from '@platform/engine';
import {
  DEFAULT_MISSION,
  dialStartOf,
  missionOf,
  poolOf,
  setupFor,
  type MissionId,
  type WireCount,
} from './missions';
import {
  dealEquipment,
  equipmentDeckFor,
  type BoardEquipment,
  type EquipmentId,
} from './equipment';
import { startInfo } from './info';
import {
  missionLayStand,
  missionPredeal,
  modulesOf,
  type Deal,
  type DealStand,
} from './missions/modules';
import { shuffle } from './shuffle';
import {
  SEATS,
  clockwiseFrom,
  type Character,
  type GameState,
  type Marker,
  type PerSeat,
  type SeatId,
  type StateSlot,
} from './types';
import { BLUE_COPIES, RED_FACES, YELLOW_FACES, blueFace, sortFaces, type Face } from './wires';

export { shuffle };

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
 * others to every other seat. Every base card carries the Double Detector (Q4); from mission 31 on the
 * others may then take a new character (`missions/characterPick.ts`).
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
 * tiles first, then clockwise; each stand is then sorted on its own (page 3; mission 20 leaves the last
 * tile dealt at the far right, `layStand`). A mission module
 * may hold the deal back for a setup step of its own (`holdDeal`, mission 13): the shuffle is
 * made here all the same, so a seed's deal does not depend on it.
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

  // The stands in deal order: every first stand from the Captain clockwise, then every second.
  const clockwise = clockwiseFrom(seats, captain);
  const order = [0, 1].flatMap((stand) =>
    clockwise
      .filter((seat) => standsPerSeat(players, seat, captain) > stand)
      .map((seat) => ({ seat, stand })),
  );
  // A mission may deal some wires itself first (mission 13's red wires, `predeal`): they are left
  // out of the shuffled deal, which goes on as usual from the Captain's first stand (`dealWires`).
  // One that draws at random moves the RNG on (mission 35's blue wires).
  const rng = { state: rngState };
  const preset = missionPredeal(missionId, {
    order,
    blue: blues,
    red: red.dealt,
    yellow: yellow.dealt,
    rng,
  });
  const rest = [...blues, ...red.dealt, ...yellow.dealt];
  for (const face of preset.flat()) {
    const at = rest.indexOf(face);
    if (at < 0) throw new Error(`predeal: ${face} is not drawn`);
    rest.splice(at, 1);
  }
  const deck = shuffle(rest, rng.state);
  rngState = deck.rngState;

  // The Equipment cards come last, so the deal of a seed stays the same with or without them.
  // From mission 9 on the draw may include False Bottom (`equipmentDeckFor`); the cards left stay
  // in their order, hidden, for its draw.
  let equipment: BoardEquipment[] = [];
  let equipmentDeck: EquipmentId[] = [];
  if (setup.equipment.kind !== 'none') {
    const cards = shuffle(equipmentDeckFor(setup.equipment, yellow.dealt.length), rngState);
    rngState = cards.rngState;
    const dealtCards = dealEquipment(setup.equipment, players, cards.items);
    equipment = dealtCards.board;
    equipmentDeck = dealtCards.deck;
  }

  const state: GameState = {
    phase: 'info',
    mission: missionId,
    seats,
    held: [],
    captain,
    turn: captain,
    stands: {},
    markers: [...red.markers, ...yellow.markers],
    inPlay: {
      blue: [...setup.blueValues],
      red: red.dealt.length,
      yellow: yellow.dealt.length,
    },
    validated: [],
    dial: dialStartOf(missionOf(missionId), players),
    lastAction: null,
    ended: null,
    characters: charactersFor(seats, captain),
    pending: null,
    stabilized: false,
    equipment,
    labels: [],
    equipmentLog: [],
    missionData: {},
    setAside: [...red.setAside, ...yellow.setAside],
    equipmentDeck,
    missionSecret: {},
    rngState,
  };
  const deal: Deal = { order, preset, deck: deck.items };
  // A module may hold the deal back for a setup step of its own (mission 13: an expert with two
  // stands chooses the stand of their red wire before the blue wires are dealt): the stands show
  // only the wires already placed and nobody is active until the module finishes the deal.
  if (modulesOf(state).some((module) => module.holdDeal?.(state, deal) ?? false)) {
    state.stands = standsOf(missionId, order, deal.preset);
    state.turn = null;
    return state;
  }
  return finishDeal(state, deal);
}

/**
 * The deal on the stands of `order`: the predealt wires (`preset`, a list per stand) count as
 * dealt, so each stand ends with its usual share of all the tiles (one at a time round the
 * stands, from the first: the first ones get the extra tiles) and the shuffled `deck` fills the
 * places left, round the stands again. Without predealt wires it is the plain deal, tile `i` to
 * stand `i % order.length`. Where a predealt wire went never shows in a stand's length (mission
 * 13's chosen stand, Q63). Each stand's tiles are in the order dealt, the predealt ones first.
 */
export function dealWires(
  stands: number,
  preset: readonly Face[][],
  deck: readonly Face[],
): Face[][] {
  const total = preset.flat().length + deck.length;
  const sizes = Array.from(
    { length: stands },
    (_, i) => Math.floor(total / stands) + (i < total % stands ? 1 : 0),
  );
  const dealt = Array.from({ length: stands }, (_, i) => [...(preset[i] ?? [])]);
  if (dealt.some((stand, i) => stand.length > sizes[i]!))
    throw new Error('predeal: stand too full');
  let next = 0;
  for (const face of deck) {
    while (dealt[next % stands]!.length >= sizes[next % stands]!) next++;
    dealt[next % stands]!.push(face);
    next++;
  }
  return dealt;
}

/**
 * The stands of `order` from a list of faces per stand in deal order, each sorted unless the mission
 * lays them otherwise (`layStand`: mission 20's last tile at the far right), every wire uncut.
 */
function standsOf(
  mission: MissionId,
  order: readonly DealStand[],
  faces: readonly Face[][],
): PerSeat<StateSlot[][]> {
  const stands: PerSeat<StateSlot[][]> = {};
  order.forEach(({ seat, stand }, i) => {
    const own = (stands[seat] ??= []);
    own[stand] = missionLayStand(mission, faces[i] ?? []).map((face) => ({
      face,
      status: 'uncut',
      info: null,
    }));
  });
  return stands;
}

/**
 * The deal finished (on a draft, from `createGame` or from the module that held it back): the
 * wires go on the stands, each sorted (or laid by the mission, `layStand`), then the mission's own pieces (after the deal and the
 * Equipment draw, so the same seed deals the same wires and cards with or without them) and the
 * setup Info tokens.
 */
export function finishDeal(state: GameState, deal: Deal): GameState {
  state.stands = standsOf(
    state.mission,
    deal.order,
    dealWires(deal.order.length, deal.preset, deal.deck),
  );
  state.turn = state.captain;
  const setup = setupFor(missionOf(state.mission), state.seats.length);
  for (const module of modulesOf(state)) module.setup?.(state, setup);
  return startInfo(state);
}

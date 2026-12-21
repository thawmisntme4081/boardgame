// The missions: each one's setup (rulebook page 3: the blue wires used, the red and yellow
// counts, "x out of y", the tiles the red and yellow wires are drawn from), its line of changes
// for 2 players, the Equipment cards on the board, its special rules and the keys of its success
// and failure texts.
//
// Every mission's data comes from the user's Mission cards, one mission at a time (Q18): only
// the missions listed in `docs/reference/bomb-busters-rules.md` ("Missions added") are here.
// The development mission is development data, not a rule of the game.
import { BLUE_VALUES, RED_FACES, YELLOW_FACES, tileOf, type Face } from './wires';

/**
 * The tiles of one color a mission draws from, by their printed values, both ends included
 * (mission 2: yellow "from value 1.1 to 7.1"). Without a pool, every tile of the color.
 */
export interface WirePool {
  lowest: Face;
  highest: Face;
}

/**
 * How many red or yellow wires a mission uses: an exact count (each drawn tile's marker blank
 * side up), or "x out of y" (y tiles drawn and their markers "?" side up; x of them, unrevealed,
 * go into the deal and the others are set aside, out of play). `pool` restricts the tiles drawn.
 */
export type WireCount = (
  { kind: 'exact'; count: number } | { kind: 'out-of'; keep: number; of: number }
) & { pool?: WirePool };

/**
 * Equipment cards on the board: none, or one per player drawn at random (from mission 3 on), a
 * drawn card whose number is in `redraw` being discarded and replaced by a new card. `redraw` is
 * per mission: only mission 3's card names cards to replace (2 and 12); later missions have none
 * unless their card says so. The board is data only for now: phase 05 (`equipment.ts`, its
 * task 1) deals the cards from this field.
 */
export type EquipmentSetup = { kind: 'none' } | { kind: 'per-player'; redraw: readonly number[] };

/** What a mission's setup puts in play. */
export interface MissionSetup {
  /** The blue numbers used, 4 tiles each (all 12 but in training missions 1 to 3). */
  blueValues: readonly number[];
  red: WireCount | null;
  yellow: WireCount | null;
  equipment: EquipmentSetup;
}

/**
 * A mission's special rules beyond the rulebook, one id per rule; each is written as a rule
 * hook when the first mission that needs it arrives (none yet: the backs of missions 1 to 6
 * only repeat the rulebook; mission 5's "2 out of 3" yellow is the rulebook's form).
 */
export const MISSION_RULES = [] as const;
export type MissionRule = (typeof MISSION_RULES)[number];

export const MISSION_IDS = ['dev', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8'] as const;
export type MissionId = (typeof MISSION_IDS)[number];

export interface Mission extends MissionSetup {
  id: MissionId;
  /** The number printed on the card; `null` for the development mission. */
  number: number | null;
  /** Development data, not a mission of the game. */
  development: boolean;
  /**
   * The card's title and subtitle as printed (US edition), for reference; the client shows its
   * own translated names (phase 06).
   */
  card: { title: string; subtitle: string } | null;
  /** The card's "2 players:" line: what changes in the setup with 2 players. */
  twoPlayers?: Partial<MissionSetup>;
  /**
   * Setup fields the card does not print, inferred from an earlier card (mission 5's blue wires
   * and Equipment, from mission 4's "from this mission forward"); to confirm if a card says
   * otherwise.
   */
  inferred?: readonly (keyof MissionSetup)[];
  rules: readonly MissionRule[];
  /**
   * Keys of the card's success and failure texts, in the client's locales (game namespace);
   * `null` until the user gives them (Q18).
   */
  texts: { success: string; failure: string } | null;
}

const exact = (count: number, pool?: WirePool): WireCount =>
  pool ? { kind: 'exact', count, pool } : { kind: 'exact', count };
const outOf = (keep: number, of: number): WireCount => ({ kind: 'out-of', keep, of });
const blueUpTo = (highest: number) => BLUE_VALUES.filter((value) => value <= highest);
/**
 * Missions 1 to 7 print no success or failure text (only a line sending the team on), so they
 * share one generic pair (decided with the user); mission 8 prints its own.
 */
const TRAINING_TEXTS = {
  success: 'missions.training.success',
  failure: 'missions.training.failure',
};
const NO_EQUIPMENT: EquipmentSetup = { kind: 'none' };
/** One Equipment card per player, drawn at random, none replaced (missions 4 and 5). */
const EQUIPMENT_PER_PLAYER: EquipmentSetup = { kind: 'per-player', redraw: [] };

export const MISSIONS: Record<MissionId, Mission> = {
  // DEVELOPMENT DATA, not a mission of the game: all 48 blue wires, 1 red and 2 yellow, no
  // Equipment, no special rule.
  dev: {
    id: 'dev',
    number: null,
    development: true,
    card: null,
    blueValues: BLUE_VALUES,
    red: exact(1),
    yellow: exact(2),
    equipment: NO_EQUIPMENT,
    rules: [],
    texts: { success: 'missions.dev.success', failure: 'missions.dev.failure' },
  },
  // 24 blue wires (1 to 6), no red, no yellow, no Equipment ("none are available").
  m1: {
    id: 'm1',
    number: 1,
    development: false,
    card: { title: 'TRAINING, Day 1', subtitle: 'Lesson 1: How to cut a wire' },
    blueValues: blueUpTo(6),
    red: null,
    yellow: null,
    equipment: NO_EQUIPMENT,
    rules: [],
    texts: TRAINING_TEXTS,
  },
  // 32 blue wires (1 to 8), 2 yellow drawn from 1.1 to 7.1, no Equipment.
  m2: {
    id: 'm2',
    number: 2,
    development: false,
    card: { title: 'TRAINING, Day 2', subtitle: 'Lesson 2: How to cut a YELLOW wire' },
    blueValues: blueUpTo(8),
    red: null,
    yellow: exact(2, { lowest: '1.1', highest: '7.1' }),
    equipment: NO_EQUIPMENT,
    rules: [],
    texts: TRAINING_TEXTS,
  },
  // 40 blue wires (1 to 10), 1 red drawn from 1.5 to 9.5; Equipment from this mission on.
  m3: {
    id: 'm3',
    number: 3,
    development: false,
    card: { title: 'TRAINING, Day 3', subtitle: 'Lesson 3: How (NOT!) to cut a RED wire' },
    blueValues: blueUpTo(10),
    red: exact(1, { lowest: '1.5', highest: '9.5' }),
    yellow: null,
    // "From this mission forward: randomly deal a number of Equipment cards on the board equal
    // to the number of players. If Equipment 11 (Coffee Mug) or 12 (Label =) is drawn,
    // discard it and replace it with a new card." The replacement is this mission's only.
    equipment: { kind: 'per-player', redraw: [11, 12] },
    rules: [],
    texts: TRAINING_TEXTS,
  },
  // All 48 blue wires, 1 red, 2 yellow; with 2 players, 4 yellow. Its back only repeats the
  // rulebook (Equipment unlocking, yellow wires cut together, the red wire revealed last).
  m4: {
    id: 'm4',
    number: 4,
    development: false,
    card: {
      title: 'TRAINING: First Day in the Field',
      subtitle: 'Time to put theory into practice!',
    },
    blueValues: BLUE_VALUES,
    red: exact(1),
    yellow: exact(2),
    equipment: EQUIPMENT_PER_PLAYER,
    twoPlayers: { yellow: exact(4) },
    rules: [],
    texts: TRAINING_TEXTS,
  },
  // 1 red, yellow "2 out of 3" (3 drawn, "?" markers, 2 dealt, 1 set aside unrevealed); with 2
  // players, 2 red. The card prints no blue line and nothing about Equipment: all 48 blue wires
  // (mission 4: "from this mission forward, you will play with ALL of the blue wires") and one
  // card per player, none replaced, both inferred, not printed.
  m5: {
    id: 'm5',
    number: 5,
    development: false,
    card: {
      title: 'TRAINING: Second Day in the Field',
      subtitle: 'This is a minefield, not the yellow brick road....',
    },
    blueValues: BLUE_VALUES,
    red: exact(1),
    yellow: outOf(2, 3),
    equipment: EQUIPMENT_PER_PLAYER,
    twoPlayers: { red: exact(2) },
    inferred: ['blueValues', 'equipment'],
    rules: [],
    texts: TRAINING_TEXTS,
  },
  // 1 red, 4 yellow; with 2 players, 2 red (4 yellow too). Its back: the 4 yellow wires are one
  // value, cut 2 at a time or by a Solo Cut when a player holds every remaining yellow wire
  // (rulebook). Like mission 5 the card prints no blue line and nothing about Equipment: all 48
  // blue wires and one card per player, none replaced, both inferred.
  m6: {
    id: 'm6',
    number: 6,
    development: false,
    card: {
      title: 'TRAINING: Third Day in the Field',
      subtitle:
        'What is bold, yellow, and ready for a new action? 4 YELLOW wires that must be cut!',
    },
    blueValues: BLUE_VALUES,
    red: exact(1),
    yellow: exact(4),
    equipment: EQUIPMENT_PER_PLAYER,
    twoPlayers: { red: exact(2) },
    inferred: ['blueValues', 'equipment'],
    rules: [],
    texts: TRAINING_TEXTS,
  },
  // 1 red "1 out of 2" (2 drawn at random, their board markers "?" side up, one shuffled facedown
  // into the blue pile, the other out of play); with 2 players "1 out of 3". Back: that one red
  // wire could have 2 possible values (3 with 2 players). Like missions 5 and 6 the card prints
  // no blue line and nothing about Equipment: both inferred.
  m7: {
    id: 'm7',
    number: 7,
    development: false,
    card: {
      title: 'TRAINING: Last Day of Class',
      subtitle: "Looks like you're seeing double! Are you RED-y?",
    },
    blueValues: BLUE_VALUES,
    red: outOf(1, 2),
    yellow: null,
    equipment: EQUIPMENT_PER_PLAYER,
    twoPlayers: { red: outOf(1, 3) },
    inferred: ['blueValues', 'equipment'],
    rules: [],
    texts: TRAINING_TEXTS,
  },
  // The final exam: red "1 out of 2", yellow "2 out of 3"; with 2 players red "1 out of 3" and
  // 4 yellow. Back: no special rules; prints its own success and failure texts. Blue wires and
  // Equipment inferred as in missions 5 to 7.
  m8: {
    id: 'm8',
    number: 8,
    development: false,
    card: {
      title: 'FINAL EXAM',
      subtitle:
        'Today is the big day! Your extensive bomb disposal training missions have led you here. Are you ready to face the fuse and pass the Final Exam?',
    },
    blueValues: BLUE_VALUES,
    red: outOf(1, 2),
    yellow: outOf(2, 3),
    equipment: EQUIPMENT_PER_PLAYER,
    twoPlayers: { red: outOf(1, 3), yellow: exact(4) },
    inferred: ['blueValues', 'equipment'],
    rules: [],
    texts: { success: 'missions.m8.success', failure: 'missions.m8.failure' },
  },
};

/** The mission played when none is chosen (the lobby's mission choice comes in phase 06). */
export const DEFAULT_MISSION: MissionId = 'dev';

export const isMissionId = (id: unknown): id is MissionId =>
  typeof id === 'string' && (MISSION_IDS as readonly string[]).includes(id);

export const missionOf = (id: MissionId): Mission => MISSIONS[id];

/** The setup of `mission` for `players` players: its "2 players:" line applied with 2. */
export function setupFor(mission: Mission, players: number): MissionSetup {
  const base: MissionSetup = {
    blueValues: mission.blueValues,
    red: mission.red,
    yellow: mission.yellow,
    equipment: mission.equipment,
  };
  return players === 2 && mission.twoPlayers ? { ...base, ...mission.twoPlayers } : base;
}

/** How many tiles a count draws from the box, and how many of them are dealt. */
export function drawnAndDealt(count: WireCount | null): { drawn: number; dealt: number } {
  if (!count) return { drawn: 0, dealt: 0 };
  return count.kind === 'exact'
    ? { drawn: count.count, dealt: count.count }
    : { drawn: count.of, dealt: count.keep };
}

/** The faces a count draws from: `faces` (one color, sorted), cut to its pool if it has one. */
export function poolOf(faces: readonly Face[], count: WireCount | null): Face[] {
  const pool = count?.pool;
  if (!pool) return [...faces];
  const lowest = tileOf(pool.lowest).sortKey;
  const highest = tileOf(pool.highest).sortKey;
  return faces.filter((face) => {
    const key = tileOf(face).sortKey;
    return key >= lowest && key <= highest;
  });
}

/** Throws when a setup asks for tiles the box (or its pool) does not have. */
export function checkSetup(id: string, setup: MissionSetup) {
  const fits = (count: WireCount | null, faces: readonly Face[]) => {
    const pool = count?.pool;
    if (pool && !(faces.includes(pool.lowest) && faces.includes(pool.highest))) return false;
    const { drawn, dealt } = drawnAndDealt(count);
    return drawn <= poolOf(faces, count).length && dealt <= drawn && dealt >= 0;
  };
  const bluesOk =
    setup.blueValues.every((value) => BLUE_VALUES.includes(value)) &&
    new Set(setup.blueValues).size === setup.blueValues.length;
  if (!bluesOk || !fits(setup.red, RED_FACES) || !fits(setup.yellow, YELLOW_FACES)) {
    throw new Error(`mission ${id}: setup does not fit the box`);
  }
}

for (const mission of Object.values(MISSIONS)) {
  checkSetup(mission.id, setupFor(mission, 3));
  checkSetup(mission.id, setupFor(mission, 2));
}

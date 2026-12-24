// The setup types every mission file uses: the blue wires used, the red and yellow counts ("x out
// of y", the tiles the red and yellow wires are drawn from), the Equipment cards on the board,
// its special rules and the keys of its success and failure texts.
import type { Face } from '../wires';
import type { MissionId } from './index';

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

/** An exact count, from `pool` when given. */
export const exact = (count: number, pool?: WirePool): WireCount =>
  pool ? { kind: 'exact', count, pool } : { kind: 'exact', count };
/** "`keep` out of `of`". */
export const outOf = (keep: number, of: number): WireCount => ({ kind: 'out-of', keep, of });

/**
 * Equipment cards on the board: none, or one per player drawn at random (from mission 3 on), a
 * drawn card whose number is in `redraw` being discarded and replaced by a new card. `redraw` is
 * per mission: only mission 3's card names cards to replace (11 and 12); later missions have none
 * unless their card says so. `falseBottom`: the draw is from 13 cards, False Bottom included (from
 * mission 9 on, Q19 (A)), unless the mission deals fewer than 2 yellow wires (Q35). `createGame`
 * deals the cards from this field (`dealEquipment` in `equipment.ts`).
 */
export type EquipmentSetup =
  { kind: 'none' } | { kind: 'per-player'; redraw: readonly number[]; falseBottom?: boolean };

/**
 * The standing Equipment line from mission 9 on (every box, unless a card says otherwise): one
 * card per player drawn from 13 cards, False Bottom included, none replaced.
 */
export const SURPRISE_EQUIPMENT: EquipmentSetup = {
  kind: 'per-player',
  redraw: [],
  falseBottom: true,
};

/**
 * The side of the Sequence card (missions 9 and 16, module `sequence`): `A` = 2 wires of each
 * Number card cut before the next, `B` = all 4 (Q26).
 */
export type SequenceSide = 'A' | 'B';

/**
 * The messages that stop the mission timer until every player has pressed OK (mission 19's
 * recording, shown as text; mission 30's opening): `opening` before the clock starts, and
 * `surprise`, if the mission has one, when `atMs` are left, which sets the time left to `toMs`.
 */
export interface TimerPopups {
  opening: true;
  surprise?: { atMs: number; toMs: number };
}

/** What a mission's setup puts in play. */
export interface MissionSetup {
  /** The blue numbers used, 4 tiles each (all 12 but in training missions 1 to 3). */
  blueValues: readonly number[];
  red: WireCount | null;
  yellow: WireCount | null;
  equipment: EquipmentSetup;
  /** The Sequence card's side, for a mission with the `sequence` module. */
  sequence?: SequenceSide;
  /** The mission timer's length in ms, for a mission with the `timer` module (missions 10, 19, 30). */
  timerMs?: number;
  /** The timer's popups, for a mission with the `timer` module that has some (missions 19, 30). */
  timerPopups?: TimerPopups;
}

/**
 * A mission's special rules beyond the rulebook, one id per rule, each a mission module
 * (`modules.ts`) written by the task that builds it. The training missions use none (the backs of
 * missions 1 to 8 only repeat the rulebook; mission 5's "2 out of 3" yellow is the rulebook's
 * form). The first Surprise box brings:
 * - `sequence`: the Sequence card on the Number cards a, b, c (missions 9 and 16);
 * - `red-value`: the wires of a Number card's value act as red wires (mission 11);
 * - `red-tape`: a Number card on each Equipment card, needed to unlock it (mission 12);
 * - `facedown-equipment`: facedown Equipment cards flipped by the Number cards (mission 15);
 * - `timer`: the mission timer (missions 10, 19 and 30), with the popups of missions 19 and 30;
 * - `snip`: turns in any order, claimed with "Snip!" (mission 10);
 * - `bat-radar`: General Radar on the revealed Number card, then indicate a player (mission 18);
 * - `red-alert`: dealt red wires, drawn setup tokens and "cut the 3 red wires" (mission 13);
 * - `rookie`: the Captain card's holder is the rookie (mission 14);
 * - `rhett`: the Captain card's holder is Rhett, whose Info tokens are fake (mission 17).
 * The second box (missions 20 to 30): `x-wires`, `parity-tokens`, `negative-tokens`, `token-gift`,
 * `cut-four`, `count-tokens`, `clues`, `flip-numbers`, `no-detectors`, `token-line`, `careless`,
 * `guessing`, and `speed` (mission 30's timed steps, on the `timer`).
 */
export const MISSION_RULES = [
  'sequence',
  'red-value',
  'red-tape',
  'facedown-equipment',
  'timer',
  'snip',
  'bat-radar',
  'red-alert',
  'rookie',
  'rhett',
  'x-wires',
  'parity-tokens',
  'negative-tokens',
  'token-gift',
  'cut-four',
  'count-tokens',
  'clues',
  'flip-numbers',
  'no-detectors',
  'token-line',
  'careless',
  'guessing',
  'speed',
] as const;
export type MissionRule = (typeof MISSION_RULES)[number];

/** The box a mission comes in, for the mission picker: the training missions, then each box. */
export const MISSION_BOXES = ['training', 'box-1', 'box-2'] as const;
export type MissionBox = (typeof MISSION_BOXES)[number];

export interface Mission extends MissionSetup {
  id: MissionId;
  /** The number printed on the card; `null` for the development mission. */
  number: number | null;
  /** The box the card comes in (the development mission is listed with the training). */
  box: MissionBox;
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
   * `null` until the user gives them (Q18). `timeUp`: a line shown with the failure text when the
   * mission is lost to the timer (mission 19's villain).
   */
  texts: { success: string; failure: string; timeUp?: string } | null;
}

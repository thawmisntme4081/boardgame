// The setup types every mission file uses: the blue wires used, the red and yellow counts ("x out
// of y", the tiles the red and yellow wires are drawn from), the Equipment cards on the board,
// its special rules and the keys of its success and failure texts.
import type { DialSection } from '../types';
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

/**
 * A count as a mission's data writes it: a `WireCount`, or one wire per player, at most `max`
 * (mission 41's yellow wires), which `setupFor` turns into the exact count for the table.
 */
export type MissionCount = WireCount | { kind: 'per-player'; max: number };

/** An exact count, from `pool` when given. */
export const exact = (count: number, pool?: WirePool): WireCount =>
  pool ? { kind: 'exact', count, pool } : { kind: 'exact', count };
/** "`keep` out of `of`". */
export const outOf = (keep: number, of: number): WireCount => ({ kind: 'out-of', keep, of });
/** One wire per player, at most `max`. */
export const onePerPlayer = (max: number): MissionCount => ({ kind: 'per-player', max });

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
  /** The dial's section at the start, when the card prints one (mission 41); else the player count's. */
  dialStart?: DialSection;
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
 * The third box (missions 31 to 42):
 * - `character-pick`: the experts but the Captain may take a new character (every mission but 34);
 * - `constraint-choice`: each expert chooses a Constraint card A-E (mission 31);
 * - `constraint-shared`: one visible Constraint card, replaced by the Captain (mission 32);
 * - `weakest-link`: character and Constraint cards dealt facedown (mission 34);
 * - `x-single`: an X wire per stand, cut after the 4 yellow wires (mission 35);
 * - `moving-sequence`: the Sequence card at either end of a line of Number cards (mission 36);
 * - `constraint-joker`: one visible Constraint card, replaced as values are cut (mission 37);
 * - `flipped-wire`: a wire the Captain does not see (mission 38);
 * - `random-info`: the setup Info tokens drawn at random (missions 39 and 41);
 * - `noble-wires`: 4 wires cut together, then Number cards dealt (mission 39);
 * - `captain-skips-two`: no setup token for the 2-player Captain (mission 40);
 * - `tripwires`: a yellow wire each, found by pointing (mission 41);
 * - `circus`: the events of the show (mission 42).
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
  'character-pick',
  'constraint-choice',
  'constraint-shared',
  'weakest-link',
  'x-single',
  'moving-sequence',
  'constraint-joker',
  'flipped-wire',
  'random-info',
  'noble-wires',
  'captain-skips-two',
  'tripwires',
  'circus',
] as const;
export type MissionRule = (typeof MISSION_RULES)[number];

/** The box a mission comes in, for the mission picker: the training missions, then each box. */
export const MISSION_BOXES = ['training', 'box-1', 'box-2', 'box-3'] as const;
export type MissionBox = (typeof MISSION_BOXES)[number];

export interface Mission extends Omit<MissionSetup, 'red' | 'yellow'> {
  id: MissionId;
  red: MissionCount | null;
  yellow: MissionCount | null;
  /** The fewest players the card allows, when more than 2 (mission 34: 3, Q129). */
  minPlayers?: number;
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

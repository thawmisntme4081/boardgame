// The game's state and constants. State is plain JSON (it is saved and replayed), and the rules
// in the other files are pure functions over it.
import type { BoardEquipment, EquipmentId, EquipmentLogEntry, LabelToken } from './equipment';
import type { ConstraintId } from './constraints';
import type { MissionId } from './missions';
import type { CharacterChoice } from './missions/characterPick';
import type { ConstraintChoice } from './missions/constraintChoice';
import type { LineEnd } from './missions/sequence';
import type { MissionData, MissionSecret } from './missions/modules';
import type { Face, NamedValue } from './wires';

export type SeatId = 'p1' | 'p2' | 'p3' | 'p4' | 'p5';

/** Every seat, in table order ("clockwise" is this order, the order players joined in: Q14). */
export const SEATS: readonly SeatId[] = ['p1', 'p2', 'p3', 'p4', 'p5'];

/** The seats from `first` on, clockwise (table order), each once. */
export function clockwiseFrom(seats: readonly SeatId[], first: SeatId): SeatId[] {
  const start = Math.max(0, seats.indexOf(first));
  return seats.map((_, i) => seats[(start + i) % seats.length] as SeatId);
}

/** A value per seated player (a game has 2 to 5 seats, so not every seat has one). */
export type PerSeat<T> = Partial<Record<SeatId, T>>;

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 5;

/**
 * The detonator dial's sections, clockwise (settled with the user, Q1): the needle starts on
 * the player count's section and moves one section per failed cut; the skull ends the mission.
 */
export const DIAL_SECTIONS = ['5', '4', '3', '2', 'empty', 'skull'] as const;
export type DialSection = (typeof DIAL_SECTIONS)[number];
/** The skull's index on the dial. */
export const SKULL = DIAL_SECTIONS.indexOf('skull');
/** Where the needle starts with `players` players. */
export const dialStart = (players: number): number =>
  DIAL_SECTIONS.indexOf(String(players) as DialSection);

/**
 * What an Info token shows: a blue number, or yellow (the two yellow tokens); in mission 21, `even`
 * or `odd` instead of the number; in mission 24, how many wires of the wire's value its stand holds.
 */
export type InfoValue = NamedValue | 'even' | 'odd' | 'x1' | 'x2' | 'x3';

/** A wire still in a hand, cut (faceup at its place), or a red wire revealed (page 6). */
export type WireStatus = 'uncut' | 'cut' | 'revealed';

/** One place on a stand: the tile, whether it is still in play, and its Info token. */
export interface Slot {
  /** The tile's face; `null` in a view when the viewer may not see it. */
  face: Face | null;
  status: WireStatus;
  /** The Info token in front of the wire, if any (it stays once the wire is cut). */
  info: InfoValue | null;
  /**
   * The wire, cut, was thrown off its stand (mission 42's Knife Thrower): it still counts as cut
   * everywhere, and its place stays as an empty gap.
   */
  thrown?: true;
}

/** A slot on the server: its face is always known. */
export interface StateSlot extends Slot {
  face: Face;
}

/**
 * A wire named by its place, never by its tile: `p2:1:4` is seat p2, stand 1, position 4
 * (stand and position count from 1, positions left to right on the stand).
 */
export type WireId = `${SeatId}:${number}:${number}`;

/** A red or yellow marker on the board's space of a value: blank side up, or "?" side up. */
export interface Marker {
  /** The face of the tile it stands for (`'3.5'`, `'4.1'`), which is its space on the board. */
  face: Face;
  color: 'red' | 'yellow';
  side: 'blank' | '?';
}

/** How many wires of each kind the mission put into the deal (public: the setup is open). */
export interface InPlay {
  /** The blue numbers in play, 4 tiles each. */
  blue: number[];
  red: number;
  yellow: number;
}

/**
 * The 4 new characters (missions 31 on, Q102): each one's personal equipment works like the Equipment
 * card of the same name (`characters.ts`).
 */
export const NEW_CHARACTERS = [
  'triple-detector',
  'xy-ray',
  'general-radar',
  'walkie-talkies',
] as const;
export type NewCharacter = (typeof NEW_CHARACTERS)[number];

/**
 * The personal equipment on a character card (rulebook page 7). Every base card's is the Double
 * Detector (settled with the user, Q4); a new character's takes its place (Q103); `none` is a card with no equipment (mission 27: every card
 * is turned over; mission 28: Captain Careless returned theirs to the box; mission 34: while the cards
 * are facedown).
 */
export type PersonalEquipment = 'double-detector' | NewCharacter | 'none';

/**
 * A role a mission gives the holder of a character card (public, set by the mission's module at
 * setup): `rookie`, whose failed Dual Cut explodes the bomb (mission 14); `rhett`, whose Info
 * tokens are all fake (mission 17); `careless`, whose failed Dual Cut explodes the bomb and who
 * uses no Equipment (mission 28).
 */
export type CharacterRole = 'rookie' | 'rhett' | 'careless';

/**
 * A seat's character card: assigned with the deal (the Captain card to the Captain, the others
 * by seat; from mission 31 on the others may then pick a new character), used once per mission.
 */
export interface Character {
  /** The Captain's card. */
  captain: boolean;
  equipment: PersonalEquipment;
  /** The equipment was used this mission: the card lies facedown. */
  used: boolean;
  /**
   * The card lies facedown, not looked at by the others (mission 34): `equipment` is `none` and
   * `captain` is `false` for every seat, whatever the card is, so nothing tells them apart.
   */
  facedown?: true;
  /** The mission's role for this card's holder, if it gives one (missions 14 and 17). */
  role?: CharacterRole;
}

/**
 * The detectors that point at several wires of one teammate in a Dual Cut: the Double Detector
 * (character card, 2 wires), the Triple Detector (Equipment 3 or a new character's card, 3 wires) and the Super Detector
 * (Equipment 5, every uncut wire of one stand).
 */
export type DetectorKind = 'double' | 'triple' | 'super';

/**
 * What the teammate is asked after a detector: `choose-cut` when 2 or more of the wires pointed at
 * match (they choose the one to cut, among the matching ones), `choose-info` when none does and
 * not all are red (they choose the one that gets the Info token, never a red one; the teammate is
 * asked even when a single wire is not red, so the prompt says nothing about a red wire). With the
 * X or Y Ray on Rhett's wires (mission 17, Q66), `choose-info` also asks Rhett which of the two
 * values named the token shows, even with a single wire pointed at.
 */
export type DetectorPrompt = 'choose-cut' | 'choose-info';

/**
 * What a teammate is asked: a detector's `choose-cut` / `choose-info`, or `choose-swap` (the
 * Walkie-Talkies: the uncut wire they give back).
 */
export type AnswerPrompt = DetectorPrompt | 'choose-swap';

/**
 * A number was said aloud where the mission forbids it (mission 25, Q84), and the dial advanced for
 * it before the move resolved: `advanced`, the move went on; `skull`, the dial reached the skull, so
 * the bomb exploded and nothing was cut or answered.
 */
export type Aloud = 'advanced' | 'skull';

/** A detector waiting for the teammate's answer, as a view shows it. */
export interface PendingDetector {
  kind: 'detector';
  /** The teammate who answers: the owner of every wire pointed at. */
  seat: SeatId;
  /** The active player, who used the detector. */
  by: SeatId;
  /**
   * The detector; missing for the X or Y Ray alone, whose failure on Rhett's wire asks Rhett which
   * value the token shows (mission 17, Q66).
   */
  detector?: DetectorKind;
  /** The Triple Detector is the active player's own character card, not the Equipment card. */
  personal?: true;
  /**
   * The wires pointed at (2 or more, in stand order for the Super Detector; 1 for the X or Y Ray
   * alone).
   */
  wires: WireId[];
  /** The value named; missing in a view when it was named with a clue (read by `namedValues`). */
  value?: NamedValue;
  /** The clue the value was named with (mission 25). */
  clue?: string;
  /** The second value named with the X or Y Ray, if it was used; missing in a view with a clue. */
  ray?: NamedValue;
  /** The clue the second value was named with. */
  rayClue?: string;
  /** The X or Y Ray is the active player's own character card. */
  rayPersonal?: true;
  /** A number was said aloud. */
  aloud?: Aloud;
  /** The cut was announced with "Ta-da!" (mission 42). */
  tada?: true;
  /** Why there is a choice: only in the answering teammate's view (and the state). */
  prompt?: DetectorPrompt;
}

/**
 * The Walkie-Talkies waiting for the teammate's wire, as a view shows it (public, but for
 * `prompt`): who offered, from where, and who is asked; never the offered wire's value.
 */
export interface PendingSwap {
  kind: 'swap';
  /** The teammate asked to give one of their uncut wires back. */
  seat: SeatId;
  /** The player who used the card. */
  by: SeatId;
  /** The place of the wire `by` put facedown in front of `seat` (still on `by`'s stand). */
  give: WireId;
  /** The Walkie-Talkies are `by`'s own character card, not the Equipment card. */
  personal?: true;
  /** Only in the asked teammate's view (and the state). */
  prompt?: 'choose-swap';
}

/**
 * A teammate's answer that blocks everything else (Q12): a detector's, or the Walkie-Talkies'.
 * `seat` answers, `by` caused it.
 */
export type PendingAnswer = PendingDetector | PendingSwap;

/** A pending detector on the server. */
export interface StatePendingDetector extends PendingDetector {
  value: NamedValue;
  prompt: DetectorPrompt;
  /** The active player's own wire of `value`, cut if the answer cuts a wire of it (never in a view). */
  own: WireId;
  /** With the X or Y Ray: the active player's own wire of `ray` (never in a view). */
  rayOwn?: WireId;
  /** Used to write the last action once answered: the move's other wires pointed at. */
  second?: WireId;
  third?: WireId;
}

/** A pending Walkie-Talkies swap on the server. */
export interface StatePendingSwap extends PendingSwap {
  prompt: 'choose-swap';
}

/** A pending answer on the server. */
export type StatePendingAnswer = StatePendingDetector | StatePendingSwap;

/** The last action, as every player saw it at the table. */
export type LastAction =
  /** The setup of missions 31 on: `seat` kept their Double Detector or took a new character. */
  | { type: 'pick-character'; seat: SeatId; card: CharacterChoice }
  /** Mission 31's setup: `seat` chose their Constraint card. */
  | { type: 'pick-constraint'; seat: SeatId; card: ConstraintChoice }
  /** Mission 32: the Captain replaced the visible Constraint card. */
  | { type: 'swap-constraint'; seat: SeatId; from: ConstraintId; to: ConstraintId }
  /**
   * Mission 34: `seat` guessed that `target` is the weakest link, bound by `constraint`. `wrong`: the
   * dial advanced 1; `skull`: it reached the skull, the bomb exploded; `right`: the character cards are
   * faceup and the Constraint cards discarded.
   */
  | {
      type: 'accuse';
      seat: SeatId;
      target: SeatId;
      constraint: ConstraintChoice;
      result: 'wrong' | 'right' | 'skull';
    }
  /**
   * Mission 36: `seat` put the Sequence card at `end` of the line, next to the card `next`; `removed`: the
   * card their cut had just taken off the line (none at setup).
   */
  | { type: 'place-sequence'; seat: SeatId; end: LineEnd; next: number; removed?: number }
  | { type: 'place-info'; seat: SeatId; wire: WireId; value: InfoValue }
  | {
      type: 'dual-cut';
      seat: SeatId;
      target: WireId;
      /** Missing in a view when it was named with a clue (read by `namedValues`). */
      value?: NamedValue;
      /** The clue the value was named with (mission 25). */
      clue?: string;
      /** A number was said aloud; `skull`: no wire was looked at (the result is `detonator`). */
      aloud?: Aloud;
      /** Announced with "Ta-da!" (mission 42). */
      tada?: true;
      /**
       * `cut`: right, both wires cut; `info`: wrong, the dial moved (not with the Stabilizer) and
       * an Info token was placed; `red-wire`: a red wire, the bomb exploded; `detonator`: wrong and
       * the dial reached the skull (no token); `red-stabilized`: wrong on red wires only with the
       * Stabilizer on, so no explosion, no dial move and no token (red has no Info token); a
       * `MissionExplosion`: a mission rule exploded the bomb, `locked` as soon as the values were
       * named, before any wire was looked at, `rookie` when the rookie's cut failed (no token).
       */
      result: 'cut' | 'info' | 'red-wire' | 'detonator' | 'red-stabilized' | MissionExplosion;
      /** The active player's own wire that was cut: only on success (Q16). */
      own?: WireId;
      /**
       * With a detector: `target` and `second` (and `third` for the Triple Detector) are the wires
       * the move named; `pointed` lists every wire pointed at (for the Super Detector, every
       * uncut wire of the stand, `target` being the first).
       */
      detector?: DetectorKind;
      /** The Triple Detector was the player's own character card. */
      personal?: true;
      second?: WireId;
      third?: WireId;
      pointed?: WireId[];
      /**
       * With the X or Y Ray: the second value named (`value` is the first); missing in a view when
       * it was named with a clue.
       */
      ray?: NamedValue;
      /** The clue the second value was named with. */
      rayClue?: string;
      /** The X or Y Ray was the player's own character card. */
      rayPersonal?: true;
      /** The Stabilizer was on for this Dual Cut. */
      stabilized?: true;
      /**
       * With the result `info`: no token could be placed on the wire, only the dial moved (mission
       * 24: its value has 4 wires on that stand; missions 31 on: Constraint card H, then `wire` is
       * missing too, since nobody chose one).
       */
      noToken?: true;
      /** The Constraint card (H) because of which no token was placed; `noToken` is set too. */
      tokenCard?: ConstraintId;
      /** The Constraint card (L) that made the dial advance 2 for this failure. */
      dialCard?: ConstraintId;
      /**
       * With a detector, the wire cut (`cut`) or given the Info token (`info`); nothing is said
       * about the others.
       */
      wire?: WireId;
    }
  | {
      type: 'solo-cut';
      seat: SeatId;
      /** Missing in a view when it was named with a clue (read by `namedValues`). */
      value?: NamedValue;
      /** The clue the value was named with (mission 25). */
      clue?: string;
      /** The number was said aloud. */
      aloud?: Aloud;
      /** Announced with "Ta-da!" (mission 42). */
      tada?: true;
      /** The wires cut (none when a mission rule exploded the bomb instead). */
      wires: WireId[];
      /**
       * A mission rule exploded the bomb as soon as the value was named (nothing cut): `red-wire`
       * when the value's wires act as red (mission 11, Q62), `detonator` when saying it aloud took
       * the dial to the skull (mission 25).
       */
      result?: 'red-wire' | 'detonator' | MissionExplosion;
    }
  /**
   * `result`: a wire the player does not see was not red (mission 38), so the bomb exploded and `wires` is
   * empty.
   */
  | { type: 'reveal-red'; seat: SeatId; wires: WireId[]; result?: MissionExplosion }
  /**
   * Mission 13's special action: `wires` named as the 3 red wires; `cut` when all 3 were red (they
   * are cut), `red-wire` when one was not (the bomb exploded, nothing cut, nothing said about
   * which were red).
   */
  | { type: 'cut-reds'; seat: SeatId; wires: WireId[]; result: 'cut' | 'red-wire' }
  /**
   * The special action of missions 23 and 39: `wires` named as the 4 wires of the Number card's value;
   * `cut` when they all were (`added`, mission 23: the Equipment cards left in the deck, put on the board
   * usable; `dealt`, mission 39: how many Number cards were left in the deck and dealt to the experts),
   * `red-wire` when one was not (the bomb exploded, nothing cut, nothing said about which).
   */
  | {
      type: 'cut-four';
      seat: SeatId;
      wires: WireId[];
      result: 'cut';
      added?: EquipmentId[];
      dealt?: number;
    }
  | { type: 'cut-four'; seat: SeatId; wires: WireId[]; result: 'red-wire' }
  /**
   * Mission 30's yellow shot: `wires` named as all the yellow wires still uncut; `cut` when they were
   * exactly those, `yellow-shot` otherwise (the bomb exploded, nothing cut, nothing said about which
   * were wrong).
   */
  | { type: 'cut-yellows'; seat: SeatId; wires: WireId[]; result: 'cut' | 'yellow-shot' }
  /**
   * Mission 30: `seat` said that `mute`, the mute expert, spoke (the report number `count`): the dial
   * advanced 1, and the bomb exploded at the skull.
   */
  | {
      type: 'report-speech';
      seat: SeatId;
      mute: SeatId;
      count: number;
      result: 'advanced' | 'skull';
    }
  /** Mission 22's setup: the values `seat` does not hold, beside the first stand, then the second. */
  | { type: 'place-negatives'; seat: SeatId; values: NamedValue[] }
  /** Mission 22, after the second yellow cut: `seat` gave a token to `to`, the player on their left. */
  | { type: 'give-token'; seat: SeatId; to: SeatId; value: NamedValue }
  /** Mission 27, after the second yellow cut: `seat` took a token of the line. */
  | { type: 'take-token'; seat: SeatId; value: NamedValue }
  /**
   * `seat` placed the token they got: in front of `wire`, or beside their stand `stand` (from 1) when
   * no wire could take it.
   */
  | { type: 'place-token'; seat: SeatId; value: NamedValue; wire?: WireId; stand?: number }
  /** Mission 39, after the special action: `seat` put an Info token of one of their Number cards' values. */
  | { type: 'put-info'; seat: SeatId; wire: WireId; value: number }
  /**
   * Mission 41's special action: `seat` said that `wire` is a teammate's tripwire. `cut`: it is, it was cut
   * and the dial moved back 1; `info`: it is not, the dial advanced 1 and the wire has its Info token;
   * `detonator`: the same, but the dial reached the skull (no token); `red-wire`: it is red, the bomb exploded.
   */
  | {
      type: 'point-tripwire';
      seat: SeatId;
      wire: WireId;
      result: 'cut' | 'info' | 'red-wire' | 'detonator';
    }
  /** Mission 42's Magician: `seat` brought a pair of cut wires back (never said which). */
  | { type: 'magic'; seat: SeatId }
  /** Mission 42's Juggler: `seat` swapped 2 of their cut wires, now at these places. */
  | { type: 'juggle'; seat: SeatId; wires: [WireId, WireId] }
  /** Mission 42's Knife Thrower: `seat` threw one of their cut wires. */
  | { type: 'throw'; seat: SeatId; wire: WireId };

/**
 * A mission rule that explodes the bomb at once (a mission module's `onNamed`, `startTurn` or
 * `onFailedCut`): `locked`, a value the Sequence card still locks was named, or a player holds
 * only wires they cannot cut (missions 9, 16 and 36), or the value of the 4 wires to cut together was
 * named (missions 23 and 39); `rookie`, the rookie's Dual Cut failed (mission 14); `careless`, Captain
 * Careless's Dual Cut failed (mission 28); `flipped`, the Captain's cut with the flipped wire was wrong
 * (mission 38, `blindWire`).
 */
export type MissionExplosion = 'locked' | 'rookie' | 'careless' | 'flipped';

/**
 * How a mission ended: defused, or lost to a red wire, to the detonator, to a mission rule, to a
 * wrong yellow shot (`yellow-shot`, mission 30), because only tripwires nobody can point at any more, and red
 * wires, are left (`tripwires`, mission 41), or to the mission timer (`time`, missions 10, 19
 * and 30).
 */
export type EndReason =
  'defused' | 'red-wire' | 'detonator' | MissionExplosion | 'yellow-shot' | 'tripwires' | 'time';

/** Every end reason (the Mission record's check and the server's schema read it). */
export const END_REASONS = [
  'defused',
  'red-wire',
  'detonator',
  'locked',
  'rookie',
  'careless',
  'flipped',
  'yellow-shot',
  'tripwires',
  'time',
] as const satisfies readonly EndReason[];

/**
 * What both the server's state and a player's view hold, so the move checks run on either (the
 * client highlights moves with them: `canActInView`). In a view, a face the viewer may not see
 * is `null`.
 */
export interface Board {
  /** `info`: the setup Info tokens; `playing`: the turns; `over`: the mission ended. */
  phase: 'info' | 'playing' | 'over';
  mission: MissionId;
  /** Players in table order. */
  seats: SeatId[];
  /**
   * The seats whose player gave them up during the mission (`table:leave`): the seat, its wires
   * and its turn stay the mission's until someone joins and takes it over (`table:join`). Open
   * to everyone; a mission timer is paused while any seat is held.
   */
  held: SeatId[];
  captain: SeatId;
  /**
   * Whose turn it is (the seat placing its setup Info token, in the `info` phase). `null` while
   * nobody is active: in a mission whose turns are claimed (mission 10's "Snip!", module `snip`),
   * after the setup tokens and after each turn, until someone claims the next one; in the `info`
   * phase while a module holds the deal back (mission 13: an expert chooses the stand of their red
   * wire, the stands are not dealt yet) or awaits a setup step (the character pick, missions 31 on).
   */
  turn: SeatId | null;
  /** Each seat's stands (1 or 2), each a list of slots, sorted left to right (but the X wires of missions 20 and 35, mission 38's flipped wire and the wires mission 42's Juggler moved). */
  stands: PerSeat<Slot[][]>;
  markers: Marker[];
  inPlay: InPlay;
  /** The blue numbers whose 4 wires are all cut (a Validation token on each), in cut order. */
  validated: number[];
  /** The needle's section, an index into `DIAL_SECTIONS`. */
  dial: number;
  lastAction: LastAction | null;
  /** How the mission ended; `null` while it goes on. */
  ended: { won: boolean; reason: EndReason } | null;
  /** Each seat's character card. */
  characters: PerSeat<Character>;
  /**
   * A detector or the Walkie-Talkies waiting for a teammate's answer: nothing else may happen
   * (Q12).
   */
  pending: PendingAnswer | null;
  /**
   * The Stabilizer was flipped this turn (by the turn's seat, before its action): a failed Dual
   * Cut moves no dial and a red wire does not explode. It ends with the turn.
   */
  stabilized: boolean;
  /** The Equipment cards on the board, by value; none on missions 1 and 2 (`equipment.ts`). */
  equipment: BoardEquipment[];
  /** The ≠ and = tokens on the stands (Label cards), in the order put. */
  labels: LabelToken[];
  /** What the Equipment cards did, in order (the log only grows). */
  equipmentLog: EquipmentLogEntry[];
  /**
   * The open data of the mission's modules (`missions/modules.ts`), an entry per module that
   * keeps some; `{}` for a mission without modules. A view gets it through `missionDataFor`.
   */
  missionData: MissionData;
}

/** The whole game (only the server holds it). */
export interface GameState extends Board {
  stands: PerSeat<StateSlot[][]>;
  pending: StatePendingAnswer | null;
  /** The tiles set aside unrevealed by an "x out of y" setup (out of play, seen by nobody). */
  setAside: Face[];
  /**
   * The Equipment cards left after the draw, in their shuffled order, for False Bottom's draw
   * (numbered cards only; hidden, never in a view).
   */
  equipmentDeck: EquipmentId[];
  /**
   * The hidden data of the mission's modules (decks and their order): never in a view, but a player's
   * own part through the module's `view` (missions 29 and 39: the Number cards in hand; mission 34: the two
   * facedown cards).
   */
  missionSecret: MissionSecret;
  rngState: number;
}

/** Before the mission: players take their seats until the chosen number is seated. */
export interface WaitingState {
  phase: 'waiting';
  seated: SeatId[];
  players: number;
  mission: MissionId;
  seed: number;
  /**
   * The Captain of the mission played before, when the table waits again after one (too few
   * players stayed): the deal makes the next seat after theirs the Captain.
   */
  lastCaptain?: SeatId;
}

export type BombBustersState = WaitingState | GameState;

/** Whether a move is allowed, and if not, a code saying why. */
export type Check = { ok: true } | { ok: false; reason: string };

export const ok: Check = { ok: true };
export const fail = (reason: string): Check => ({ ok: false, reason });

export const isSeatId = (value: unknown): value is SeatId => SEATS.includes(value as SeatId);

/** The id of the wire at `position` of `seat`'s `stand` (both counted from 1). */
export const wireId = (seat: SeatId, stand: number, position: number): WireId =>
  `${seat}:${stand}:${position}`;

/** A wire id taken apart, or `null` when it is not one. */
export function parseWireId(id: string): { seat: SeatId; stand: number; position: number } | null {
  const match = /^(p[1-5]):([1-9]):([1-9][0-9]?)$/.exec(id);
  if (!match) return null;
  return { seat: match[1] as SeatId, stand: Number(match[2]), position: Number(match[3]) };
}

/** The slot a wire id points to on a board, or `null` when there is none. */
export function slotAt<S extends Slot>(
  board: { stands: PerSeat<S[][]> },
  id: string,
): { seat: SeatId; slot: S } | null {
  const place = parseWireId(id);
  if (!place) return null;
  const slot = board.stands[place.seat]?.[place.stand - 1]?.[place.position - 1];
  return slot ? { seat: place.seat, slot } : null;
}

/** Every wire of `seat` with its id, both stands, left to right. */
export function wiresOf<S extends Slot>(
  board: { stands: PerSeat<S[][]> },
  seat: SeatId,
): { id: WireId; slot: S }[] {
  return (board.stands[seat] ?? []).flatMap((stand, s) =>
    stand.map((slot, p) => ({ id: wireId(seat, s + 1, p + 1), slot })),
  );
}

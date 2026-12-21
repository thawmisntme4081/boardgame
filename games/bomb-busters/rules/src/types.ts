// The game's state and constants. State is plain JSON (it is saved and replayed), and the rules
// in the other files are pure functions over it.
import type { BoardEquipment, EquipmentLogEntry, LabelToken } from './equipment';
import type { MissionId } from './missions';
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

/** What an Info token shows: a blue number, or yellow (the two yellow tokens). */
export type InfoValue = NamedValue;

/** A wire still in a hand, cut (faceup at its place), or a red wire revealed (page 6). */
export type WireStatus = 'uncut' | 'cut' | 'revealed';

/** One place on a stand: the tile, whether it is still in play, and its Info token. */
export interface Slot {
  /** The tile's face; `null` in a view when the viewer may not see it. */
  face: Face | null;
  status: WireStatus;
  /** The Info token in front of the wire, if any (it stays once the wire is cut). */
  info: InfoValue | null;
}

/** A slot on the server: its face is always known. */
export interface StateSlot extends Slot {
  face: Face;
}

/**
 * A wire named by its place, never by its tile: `p2:1:4` is seat p2, stand 1, position 4
 * (stand and position count from 1, positions left to right on the sorted stand).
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
 * The personal equipment on a character card (rulebook page 7). Every base card's is the Double
 * Detector (settled with the user, Q4); other characters come with later boxes (phase 09+).
 */
export type PersonalEquipment = 'double-detector';

/**
 * A seat's character card: assigned with the deal (the Captain card to the Captain, the others
 * by seat; no pick step, since every base card is the same), used once per mission.
 */
export interface Character {
  /** The Captain's card. */
  captain: boolean;
  equipment: PersonalEquipment;
  /** The equipment was used this mission: the card lies facedown. */
  used: boolean;
}

/**
 * The detectors that point at several wires of one teammate in a Dual Cut: the Double Detector
 * (character card, 2 wires), the Triple Detector (Equipment 3, 3 wires) and the Super Detector
 * (Equipment 5, every uncut wire of one stand).
 */
export type DetectorKind = 'double' | 'triple' | 'super';

/**
 * What the teammate is asked after a detector: `choose-cut` when 2 or more of the wires pointed at
 * match (they choose the one to cut, among the matching ones), `choose-info` when none does and
 * not all are red (they choose the one that gets the Info token, never a red one; the teammate is
 * asked even when a single wire is not red, so the prompt says nothing about a red wire).
 */
export type DetectorPrompt = 'choose-cut' | 'choose-info';

/**
 * What a teammate is asked: a detector's `choose-cut` / `choose-info`, or `choose-swap` (the
 * Walkie-Talkies: the uncut wire they give back).
 */
export type AnswerPrompt = DetectorPrompt | 'choose-swap';

/** A detector waiting for the teammate's answer, as a view shows it. */
export interface PendingDetector {
  kind: 'detector';
  /** The teammate who answers: the owner of every wire pointed at. */
  seat: SeatId;
  /** The active player, who used the detector. */
  by: SeatId;
  detector: DetectorKind;
  /** The wires pointed at (2 or more), in stand order for the Super Detector. */
  wires: WireId[];
  value: NamedValue;
  /** The second value named with the X or Y Ray, if it was used. */
  ray?: NamedValue;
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
  | { type: 'place-info'; seat: SeatId; wire: WireId; value: InfoValue }
  | {
      type: 'dual-cut';
      seat: SeatId;
      target: WireId;
      value: NamedValue;
      /**
       * `cut`: right, both wires cut; `info`: wrong, the dial moved (not with the Stabilizer) and
       * an Info token was placed; `red-wire`: a red wire, the bomb exploded; `detonator`: wrong and
       * the dial reached the skull (no token); `red-stabilized`: wrong on red wires only with the
       * Stabilizer on, so no explosion, no dial move and no token (red has no Info token).
       */
      result: 'cut' | 'info' | 'red-wire' | 'detonator' | 'red-stabilized';
      /** The active player's own wire that was cut: only on success (Q16). */
      own?: WireId;
      /**
       * With a detector: `target` and `second` (and `third` for the Triple Detector) are the wires
       * the move named; `pointed` lists every wire pointed at (for the Super Detector, every
       * uncut wire of the stand, `target` being the first).
       */
      detector?: DetectorKind;
      second?: WireId;
      third?: WireId;
      pointed?: WireId[];
      /** With the X or Y Ray: the second value named (`value` is the first). */
      ray?: NamedValue;
      /** The Stabilizer was on for this Dual Cut. */
      stabilized?: true;
      /**
       * With a detector, the wire cut (`cut`) or given the Info token (`info`); nothing is said
       * about the others.
       */
      wire?: WireId;
    }
  | { type: 'solo-cut'; seat: SeatId; value: NamedValue; wires: WireId[] }
  | { type: 'reveal-red'; seat: SeatId; wires: WireId[] };

/** How a mission ended: defused, or lost to a red wire or to the detonator. */
export type EndReason = 'defused' | 'red-wire' | 'detonator';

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
  captain: SeatId;
  /** Whose turn it is (the seat placing its setup Info token, in the `info` phase). */
  turn: SeatId;
  /** Each seat's stands (1 or 2), each a list of slots, sorted left to right. */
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
}

/** The whole game (only the server holds it). */
export interface GameState extends Board {
  stands: PerSeat<StateSlot[][]>;
  pending: StatePendingAnswer | null;
  /** The tiles set aside unrevealed by an "x out of y" setup (out of play, seen by nobody). */
  setAside: Face[];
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

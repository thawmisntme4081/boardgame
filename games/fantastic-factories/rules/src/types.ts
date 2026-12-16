// The game's state and constants. State is plain JSON (it is saved and replayed), and the rules
// in the other files are pure functions over it.
import type { BlueprintId, Tool } from './cards';
import type { ContractorId, ContractorKind } from './contractors';

export type SeatId = 'p1' | 'p2' | 'p3' | 'p4' | 'p5';

/** Every seat, in table order ("clockwise" is this order). */
export const SEATS: readonly SeatId[] = ['p1', 'p2', 'p3', 'p4', 'p5'];

/** A value per seated player (a game has 1 to 5 seats, so not every seat has one). */
export type PerSeat<T> = Partial<Record<SeatId, T>>;

// Constants from the rulebook.
/** Fewest players in a game against other players; one player alone plays against The Machine. */
export const MIN_PLAYERS = 2;
/** A game with one player alone (solo mode). */
export const SOLO_PLAYERS = 1;
export const MAX_PLAYERS = 5;
export const START_HAND = 4;
export const START_METAL = 1;
export const START_ENERGY = 2;
export const DICE_PER_PLAYER = 4;
export const MARKET_SPACES = 4;
/** Metal and energy together kept at the end of a work phase. */
export const RESOURCE_LIMIT = 12;
/** Cards kept in hand at the end of a work phase. */
export const HAND_LIMIT = 10;
/** Goods that trigger the end of the game. */
export const END_GOODS = 12;
/** Cards in a compound that trigger the end of the game. */
export const END_COMPOUND = 10;
/** Workers per Headquarters floor. */
export const FLOOR_SLOTS = 3;
/** Dice whose values Foreman lets the player choose. */
export const FOREMAN_DICE = 4;
/** Extra dice Hired Hands rolls. */
export const HIRED_HANDS_DICE = 2;
/** The lowest and highest die values. */
export const DIE_MIN = 1;
export const DIE_MAX = 6;

/** The Machine's difficulty, and the non-Monument blueprints it starts with. */
export const DIFFICULTIES = ['easy', 'medium', 'hard', 'insane'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export const MACHINE_START_CARDS: Readonly<Record<Difficulty, number>> = {
  easy: 2,
  medium: 3,
  hard: 4,
  insane: 5,
};
/** The Machine's id wherever it sits beside the seats (state, views, the outcome). */
export const MACHINE_ID = 'machine';
/** The Machine's dice, one per color; the green die picks its market action. */
export const MACHINE_COLORS = ['red', 'blue', 'purple', 'yellow', 'green'] as const;
export type MachineColor = (typeof MACHINE_COLORS)[number];

/** The Headquarters floors. */
export const FLOORS = ['research', 'generate', 'mine'] as const;
export type Floor = (typeof FLOORS)[number];

/** Where a die was placed this work phase. */
export type DiePlace = { kind: 'hq'; floor: Floor } | { kind: 'card'; card: BlueprintId };

/** One die of a player: its value this round and where it went (`null` while unplaced). */
export interface Die {
  value: number;
  place: DiePlace | null;
  /** A white die from a card or contractor, not one of the player's own; gone at round end. */
  extra?: true;
}

/**
 * A hired contractor whose effect waits for the work phase: Hired Hands until the dice are
 * rolled, Foreman until the player chose their dice (`choose-dice`), Specialist until its die is
 * taken (`take-extra-die`) or the round ends.
 */
export type WaitingEffect = Extract<ContractorKind, 'foreman' | 'hired-hands' | 'specialist'>;

/** A card in a compound, in build order. */
export interface BuiltCard {
  card: BlueprintId;
  /**
   * Activated this round (each card at most once per round); for a card that triggers on its own
   * (Laboratory, Scrap Yard, Solar Array), triggered this round.
   */
  activated: boolean;
  /**
   * What its activation or trigger this round gave (X resolved), shown on the card; cleared each
   * round.
   */
  made?: Made;
  /** Replicator: the marketplace blueprint it copied this round; cleared each round. */
  copied?: BlueprintId;
}

/** What an activation gave: goods, metal, energy and blueprints drawn (only those above 0). */
export type Made = Partial<Record<'goods' | 'metal' | 'energy' | 'draw', number>>;

/** Everything about a player that the whole table sees (the hand is apart: `hands`). */
export interface PlayerState {
  metal: number;
  energy: number;
  goods: number;
  /** The built cards, in the order they were built. */
  compound: BuiltCard[];
  /** This round's dice (empty in the market phase: they are rolled when the work phase starts). */
  dice: Die[];
  /** Pressed "Done" in this work phase. */
  done: boolean;
  /** What the player did on this round's market turn; absent until that turn was played. */
  drafted?: MarketAction;
  /** A hired contractor's effect not used yet (absent when there is none). */
  waiting?: WaitingEffect;
}

/** What a card that triggered on its own gave (`triggers.ts`). */
export interface Triggered {
  card: BlueprintId;
  made: Made;
}

/**
 * Engineer's hire this round, open to every player: the blueprints revealed in order (the
 * last one is the one built, unless none could be), and what the build triggered.
 */
export interface EngineerReveal {
  seat: SeatId;
  revealed: BlueprintId[];
  /** The card built for free; `null` when the deck and the discard pile ran out first. */
  built: BlueprintId | null;
  /** What Scrap Yard and Solar Array gave after that build. */
  triggers: Triggered[];
}

/** How a market turn ended. */
export type MarketAction = 'took' | 'hired' | 'passed';

/** The two marketplace rows: a space is `null` when its deck and discard pile ran out. */
export interface Marketplace {
  blueprints: (BlueprintId | null)[];
  contractors: (ContractorId | null)[];
}

/**
 * The automated opponent of a solo game (not a seat). All of it is public: its dice are shown as
 * they are rolled. It has no metal, energy or hand.
 */
export interface MachineState {
  difficulty: Difficulty;
  /** Its blueprints, grouped by type (types in `CARD_TYPES` order, build order within a type). */
  compound: BlueprintId[];
  goods: number;
  /**
   * The five dice of its last turn, in `MACHINE_COLORS` order (empty before its first turn);
   * `value` 1 to 6. Kept through the next round, until its next turn rolls them again.
   */
  dice: { color: MachineColor; value: number }[];
  /** What its last turn did (absent before its first turn); kept as long as `dice`. */
  last?: MachineTurn;
}

/** What one turn of The Machine did, for the board to show. */
export interface MachineTurn {
  /** The round it was played in. */
  round: number;
  /**
   * The blueprint the green die put into its compound: the marketplace's at the die's position
   * (1 to 4), or the top of the deck (5, 6). `null` when that space or the deck was empty.
   */
  took: BlueprintId | null;
  /** The marketplace row the green die discarded after the take (5: blueprints, 6: contractors). */
  discarded: 'blueprints' | 'contractors' | null;
  /** The colors whose die manufactured a good, in `MACHINE_COLORS` order. */
  made: MachineColor[];
}

/** The current market turn. */
export interface MarketTurn {
  /** Whose turn it is. */
  seat: SeatId;
  /** Turns already played in this market phase (0 for the first player's). */
  played: number;
  /** The row was already refreshed this turn (once per turn, before the choice). */
  refreshed: boolean;
}

/**
 * What every player sees and what the rule checks read: the same fields in the state and in a
 * view (`hands` holds every hand in the state, only the viewer's in a view). Checks that need
 * only this can run on the client (`canActInView`).
 */
export interface Board {
  phase: 'market' | 'work' | 'over';
  /** Players in table order. */
  seats: SeatId[];
  round: number;
  firstPlayer: SeatId;
  /** The market turn (only in the market phase). */
  market: MarketTurn | null;
  marketplace: Marketplace;
  /** The tool above each contractor space; the same for the whole game. */
  tools: Tool[];
  players: PerSeat<PlayerState>;
  hands: PerSeat<BlueprintId[]>;
  blueprintDiscard: BlueprintId[];
  contractorDiscard: ContractorId[];
  /**
   * The round in which a player first reached 12 goods or 10 cards; the game ends after the
   * round that follows it. `null` until then.
   */
  endTriggered: number | null;
  /** The Machine, in a solo game only (absent otherwise). */
  machine?: MachineState;
  /** Engineer's reveals, when it was hired this round (cleared at the end of the round). */
  engineer?: EngineerReveal;
}

/** The whole game (only the server holds it). */
export interface GameState extends Board {
  blueprintDeck: BlueprintId[];
  contractorDeck: ContractorId[];
  rngState: number;
  /**
   * The blueprint each player's Laboratory drew this round, hidden from the others (a view gives
   * only the viewer's); cleared at the end of the round.
   */
  laboratoryDraws?: PerSeat<BlueprintId>;
  /**
   * Solo: when The Machine's turn falls due (the time of the player's last "Done" of the work
   * phase); set while that turn waits, so `schedule` makes it at once. Never in a view.
   */
  machineDue?: number;
}

/** Before the game: players take their seats until the chosen number is seated. */
export interface WaitingState {
  phase: 'waiting';
  seated: SeatId[];
  players: number;
  seed: number;
  /** Solo: the Machine's difficulty. */
  solo?: Difficulty;
}

export type FactoriesState = WaitingState | GameState;

/** Whether a move is allowed, and if not, a code saying why. */
export type Check = { ok: true } | { ok: false; reason: string };

export const ok: Check = { ok: true };
export const fail = (reason: string): Check => ({ ok: false, reason });

/** Whether `value` is a die value (1 to 6). */
export const isDieValue = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= DIE_MIN && (value as number) <= DIE_MAX;

/** The seat after `seat` in table order ("clockwise"). */
export function nextSeat(seats: readonly SeatId[], seat: SeatId): SeatId {
  const index = seats.indexOf(seat);
  return seats[(index + 1) % seats.length] as SeatId;
}

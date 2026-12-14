// Setting up a game from a seed: the same seed always gives the same game.
//
// The rule functions are pure from the outside: each `apply…` copies the state once
// (`structuredClone`) and changes the copy in place with small helpers like the draws below,
// which say so in their comment ("on a draft").
import { nextRandom } from '@platform/engine';
import { BLUEPRINT_IDS, TOOLS, type BlueprintId } from './cards';
import { contractorDeck, type ContractorId } from './contractors';
import {
  MARKET_SPACES,
  MAX_PLAYERS,
  MIN_PLAYERS,
  START_ENERGY,
  START_HAND,
  START_METAL,
  type GameState,
  type PerSeat,
  type PlayerState,
  type SeatId,
} from './types';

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

/** A die roll (1 to 6) with the game's RNG, on a draft. */
export function rollDie(state: GameState): number {
  const next = nextRandom(state.rngState);
  state.rngState = next.rngState;
  return 1 + Math.floor(next.value * 6);
}

/**
 * The top blueprint of the deck, on a draft; an empty deck is first made again from its
 * shuffled discard pile. `null` when both are empty (the draw gives nothing).
 */
export function drawBlueprint(state: GameState): BlueprintId | null {
  if (state.blueprintDeck.length === 0 && state.blueprintDiscard.length > 0) {
    const shuffled = shuffle(state.blueprintDiscard, state.rngState);
    state.blueprintDeck = shuffled.items;
    state.blueprintDiscard = [];
    state.rngState = shuffled.rngState;
  }
  return state.blueprintDeck.shift() ?? null;
}

/** The top contractor of the deck, as `drawBlueprint` does for blueprints (on a draft). */
export function drawContractor(state: GameState): ContractorId | null {
  if (state.contractorDeck.length === 0 && state.contractorDiscard.length > 0) {
    const shuffled = shuffle(state.contractorDiscard, state.rngState);
    state.contractorDeck = shuffled.items;
    state.contractorDiscard = [];
    state.rngState = shuffled.rngState;
  }
  return state.contractorDeck.shift() ?? null;
}

/** `count` blueprints drawn into `seat`'s hand, fewer when the deck runs out (on a draft). */
export function drawInto(state: GameState, seat: SeatId, count: number): void {
  const hand = state.hands[seat] as BlueprintId[];
  for (let i = 0; i < count; i++) {
    const card = drawBlueprint(state);
    if (card) hand.push(card);
  }
}

export interface CreateGameOptions {
  /** The seated players (2 to 5), in table order. */
  seats: readonly SeatId[];
  seed: number;
  /** Who starts; drawn at random when absent (the players' choice comes in phase 06). */
  firstPlayer?: SeatId;
}

const freshPlayer = (): PlayerState => ({
  metal: START_METAL,
  energy: START_ENERGY,
  goods: 0,
  compound: [],
  dice: [],
  done: false,
});

/**
 * A new game, at the first player's first market turn: both decks shuffled, 4 blueprints in
 * each hand, 1 metal and 2 energy each, 4 blueprints and 4 contractors in the marketplace, and
 * the tool order above the contractors drawn at random.
 */
export function createGame({ seats, seed, firstPlayer }: CreateGameOptions): GameState {
  if (seats.length < MIN_PLAYERS || seats.length > MAX_PLAYERS) {
    throw new Error(`a game needs ${MIN_PLAYERS} to ${MAX_PLAYERS} players`);
  }
  if (firstPlayer !== undefined && !seats.includes(firstPlayer)) {
    throw new Error(`${firstPlayer} is not seated`);
  }
  let rngState = seed;
  const blueprints = shuffle(BLUEPRINT_IDS, rngState);
  const contractors = shuffle(contractorDeck(), blueprints.rngState);
  const tools = shuffle(TOOLS, contractors.rngState);
  rngState = tools.rngState;
  let first = firstPlayer;
  if (first === undefined) {
    const next = nextRandom(rngState);
    rngState = next.rngState;
    first = seats[Math.floor(next.value * seats.length)] as SeatId;
  }

  const players: PerSeat<PlayerState> = {};
  const hands: PerSeat<BlueprintId[]> = {};
  for (const seat of seats) {
    players[seat] = freshPlayer();
    hands[seat] = [];
  }
  const state: GameState = {
    phase: 'market',
    seats: [...seats],
    round: 1,
    firstPlayer: first,
    market: { seat: first, played: 0, refreshed: false },
    marketplace: { blueprints: [], contractors: [] },
    tools: tools.items,
    players,
    hands,
    blueprintDiscard: [],
    contractorDiscard: [],
    endTriggered: null,
    blueprintDeck: blueprints.items,
    contractorDeck: contractors.items,
    rngState,
  };
  for (const seat of seats) drawInto(state, seat, START_HAND);
  for (let i = 0; i < MARKET_SPACES; i++) {
    state.marketplace.blueprints.push(drawBlueprint(state));
    state.marketplace.contractors.push(drawContractor(state));
  }
  return state;
}

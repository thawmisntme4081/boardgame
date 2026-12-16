// The Machine's turn in a solo game (rulebook pages 8-9). Once the player has finished the market
// phase and pressed "Done" in the work phase, The Machine rolls one red, blue, purple, yellow and
// green die with the game's RNG. The green die is its market action: 1-4 take the marketplace
// blueprint at that position (1 = left-most) into its compound; 5 put the top blueprint of the
// deck into its compound, then discard the marketplace blueprints; 6 the same, then discard the
// marketplace contractors; then the marketplace is refilled. Each other die manufactures 1 good
// when its value is at most the number of cards of its type in the compound (after the market
// action). Then the round ends as usual.
//
// It is a `'system'` move the platform makes as soon as it falls due (`schedule` in
// `definition.ts`), never a seat's move.
import type { BlueprintId, CardType } from './cards';
import { blueprintOf } from './cards';
import { endWorkPhase } from './endRound';
import { noteEndTrigger } from './outcome';
import { drawBlueprint, drawContractor, groupByType, rollDie } from './setup';
import {
  MACHINE_COLORS,
  MARKET_SPACES,
  fail,
  ok,
  type Board,
  type Check,
  type GameState,
  type MachineColor,
  type MachineState,
  type MachineTurn,
  type PlayerState,
} from './types';

/** The Machine's turn: only the platform makes it, as `'system'`. */
export type MachineMove = { type: 'machine-turn' };

/** The card type each of The Machine's work dice counts (the green die is its market action). */
export const MACHINE_DIE_TYPES: Readonly<Record<Exclude<MachineColor, 'green'>, CardType>> = {
  red: 'training',
  blue: 'production',
  purple: 'special',
  yellow: 'utility',
};

/**
 * Whether The Machine's turn is due: a solo game's work phase in which the player pressed
 * "Done". Reads only the `Board`, so a view can show that The Machine is playing.
 */
export const machineTurnDue = (board: Board): boolean =>
  board.machine !== undefined &&
  board.phase === 'work' &&
  board.seats.every((seat) => (board.players[seat] as PlayerState).done);

export const checkMachineTurn = (board: Board): Check =>
  machineTurnDue(board) ? ok : fail('not-machine-turn');

/** The marketplace's empty spaces filled from the decks, left to right (on a draft). */
function refillMarketplace(state: GameState): void {
  const { blueprints, contractors } = state.marketplace;
  for (let i = 0; i < MARKET_SPACES; i++) blueprints[i] ??= drawBlueprint(state);
  for (let i = 0; i < MARKET_SPACES; i++) contractors[i] ??= drawContractor(state);
}

/** A marketplace row discarded whole (on a draft); `refillMarketplace` deals it again. */
function discardRow(state: GameState, row: 'blueprints' | 'contractors'): void {
  if (row === 'blueprints') {
    const cards = state.marketplace.blueprints;
    state.blueprintDiscard.push(...cards.filter((card) => card !== null));
    state.marketplace.blueprints = cards.map(() => null);
  } else {
    const cards = state.marketplace.contractors;
    state.contractorDiscard.push(...cards.filter((card) => card !== null));
    state.marketplace.contractors = cards.map(() => null);
  }
}

/** The green die's market action, then the refill (on a draft); returns what it did. */
function marketAction(
  state: GameState,
  machine: MachineState,
  green: number,
): Pick<MachineTurn, 'took' | 'discarded'> {
  let took: BlueprintId | null;
  let discarded: MachineTurn['discarded'] = null;
  if (green <= MARKET_SPACES) {
    // A space left empty (both the deck and the discard pile ran out) gives nothing.
    took = state.marketplace.blueprints[green - 1] ?? null;
    state.marketplace.blueprints[green - 1] = null;
  } else {
    took = drawBlueprint(state);
    discarded = green === 5 ? 'blueprints' : 'contractors';
  }
  // The compound stays grouped by type after each card it gains.
  if (took) machine.compound = groupByType([...machine.compound, took]);
  if (discarded) discardRow(state, discarded);
  refillMarketplace(state);
  return { took, discarded };
}

/** The work dice: one good per die whose value is at most its type's cards (on a draft). */
function manufacture(machine: MachineState): MachineColor[] {
  const made: MachineColor[] = [];
  for (const { color, value } of machine.dice) {
    if (color === 'green') continue;
    const type = MACHINE_DIE_TYPES[color];
    const cards = machine.compound.filter((card) => blueprintOf(card).type === type).length;
    if (value <= cards) made.push(color);
  }
  machine.goods += made.length;
  return made;
}

/** The Machine's turn (it must be due: see `checkMachineTurn`); returns the new state. */
export function playMachineTurn(game: GameState): GameState {
  const check = checkMachineTurn(game);
  if (!check.ok) throw new Error(`Illegal machine-turn: ${check.reason}`);
  const state = structuredClone(game);
  const machine = state.machine as MachineState;
  machine.dice = MACHINE_COLORS.map((color) => ({ color, value: rollDie(state) }));
  const green = machine.dice.find((die) => die.color === 'green')?.value as number;
  const { took, discarded } = marketAction(state, machine, green);
  const made = manufacture(machine);
  machine.last = { round: state.round, took, discarded, made };
  delete state.machineDue;
  noteEndTrigger(state);
  endWorkPhase(state);
  return state;
}

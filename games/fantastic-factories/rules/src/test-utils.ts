// Test helpers: deal a game from a fixed seed, then arrange cards and dice by hand. Cards are
// always moved (never copied), so the 74 blueprints and 9 contractors stay exactly those.
import { BLUEPRINT_IDS, type BlueprintId } from './cards';
import { contractorDeck, type ContractorId } from './contractors';
import { applyMove, checkMove, type FactoriesMove } from './moves';
import { createGame } from './setup';
import { SEATS, type GameState, type PlayerState, type SeatId } from './types';

/** A dealt game at the first market turn, `p1` first. */
export const newGame = (players = 2, seed = 1): GameState =>
  createGame({ seats: SEATS.slice(0, players), seed, firstPlayer: 'p1' });

export const player = (state: GameState, seat: SeatId = 'p1'): PlayerState =>
  state.players[seat] as PlayerState;

export const hand = (state: GameState, seat: SeatId = 'p1'): BlueprintId[] =>
  state.hands[seat] as BlueprintId[];

/** Takes `cards` out of wherever they are (on a test state). */
function pull(state: GameState, cards: readonly BlueprintId[]): void {
  const keep = (card: BlueprintId) => !cards.includes(card);
  state.blueprintDeck = state.blueprintDeck.filter(keep);
  state.blueprintDiscard = state.blueprintDiscard.filter(keep);
  state.marketplace.blueprints = state.marketplace.blueprints.map((card) =>
    card && keep(card) ? card : null,
  );
  for (const seat of state.seats) {
    state.hands[seat] = hand(state, seat).filter(keep);
    player(state, seat).compound = player(state, seat).compound.filter((b) => keep(b.card));
  }
}

/** Makes `cards` the whole hand of `seat`; the old hand goes to the bottom of the deck. */
export function setHand(state: GameState, seat: SeatId, cards: BlueprintId[]): void {
  const old = hand(state, seat);
  state.hands[seat] = [];
  state.blueprintDeck.push(...old.filter((card) => !cards.includes(card)));
  pull(state, cards);
  state.hands[seat] = [...cards];
}

/** Puts `cards` into the compound of `seat`, in this build order. */
export function setCompound(state: GameState, seat: SeatId, cards: BlueprintId[]): void {
  pull(state, cards);
  player(state, seat).compound = cards.map((card) => ({ card, activated: false }));
}

export function setMarketBlueprint(state: GameState, position: number, card: BlueprintId): void {
  const old = state.marketplace.blueprints[position];
  pull(state, [card]);
  if (old && old !== card) state.blueprintDeck.push(old);
  state.marketplace.blueprints[position] = card;
}

export function setContractor(state: GameState, position: number, card: ContractorId): void {
  const old = state.marketplace.contractors[position];
  state.contractorDeck = state.contractorDeck.filter((id) => id !== card);
  state.contractorDiscard = state.contractorDiscard.filter((id) => id !== card);
  state.marketplace.contractors = state.marketplace.contractors.map((id) =>
    id === card ? null : id,
  );
  if (old && old !== card) state.contractorDeck.push(old);
  state.marketplace.contractors[position] = card;
}

/** Jumps to a work phase with the given dice for each seat (unplaced; others get 1, 2, 3, 4). */
export function toWork(state: GameState, dice: Partial<Record<SeatId, number[]>> = {}): GameState {
  state.phase = 'work';
  state.market = null;
  for (const seat of state.seats) {
    const values = dice[seat] ?? [1, 2, 3, 4];
    player(state, seat).dice = values.map((value) => ({ value, place: null }));
  }
  return state;
}

/** Why a move is refused, or `'ok'`. */
export function why(state: GameState, seat: SeatId, move: FactoriesMove): string {
  const check = checkMove(state, seat, move);
  return check.ok ? 'ok' : check.reason;
}

export const play = (state: GameState, seat: SeatId, move: FactoriesMove): GameState =>
  applyMove(state, seat, move);

/** Every blueprint in the game, wherever it is (to check none is lost or doubled). */
export function allBlueprints(state: GameState): BlueprintId[] {
  return [
    ...state.blueprintDeck,
    ...state.blueprintDiscard,
    ...state.marketplace.blueprints.filter((card) => card !== null),
    ...state.seats.flatMap((seat) => [
      ...hand(state, seat),
      ...player(state, seat).compound.map((built) => built.card),
    ]),
  ].sort();
}

export const allContractors = (state: GameState): ContractorId[] =>
  [
    ...state.contractorDeck,
    ...state.contractorDiscard,
    ...state.marketplace.contractors.filter((card) => card !== null),
  ].sort();

export const EVERY_BLUEPRINT = [...BLUEPRINT_IDS].sort();
export const EVERY_CONTRACTOR = [...contractorDeck()].sort();

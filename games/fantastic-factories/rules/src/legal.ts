// The moves a seat could make now (for random play, tests and the client's highlights). Every
// move listed passes `checkMove`; equivalent ways of paying (which blueprints to discard) are
// listed in full only where the hand is small enough to matter.
import { blueprintOf, type BlueprintId } from './cards';
import { contractorOf } from './contractors';
import { discardOwed } from './endRound';
import type { MarketMove } from './market';
import { checkMove, type FactoriesMove } from './moves';
import { diceNeeded } from './recipes';
import { FLOORS, MARKET_SPACES, type Board, type PlayerState, type SeatId } from './types';

/** Every way to choose `size` items of `items`, in order. */
export function combinations<T>(items: readonly T[], size: number): T[][] {
  if (size === 0) return [[]];
  const out: T[][] = [];
  items.forEach((item, i) => {
    for (const rest of combinations(items.slice(i + 1), size - 1)) out.push([item, ...rest]);
  });
  return out;
}

function marketCandidates(board: Board, seat: SeatId): MarketMove[] {
  const moves: MarketMove[] = [{ type: 'pass' }];
  const hand = board.hands[seat] ?? [];
  const others = board.seats.filter((other) => other !== seat);
  for (let position = 0; position < MARKET_SPACES; position++) {
    moves.push({ type: 'take-blueprint', position });
    const contractor = board.marketplace.contractors[position];
    if (!contractor) continue;
    const opponents = contractorOf(contractor).opponent && others.length > 1 ? others : [undefined];
    for (const discard of hand) {
      for (const opponent of opponents) {
        moves.push({ type: 'hire', position, discard, ...(opponent && { opponent }) });
      }
    }
  }
  for (const row of ['blueprints', 'contractors'] as const) {
    for (const pay of ['metal', 'energy'] as const) moves.push({ type: 'refresh-row', row, pay });
  }
  return moves;
}

/** The discard a player owes at "Done": the larger resource first, the last cards drawn. */
export function defaultDiscard(player: PlayerState, hand: readonly BlueprintId[]) {
  const owed = discardOwed(player, hand);
  let { metal, energy } = player;
  for (let i = 0; i < owed.resources; i++) {
    if (energy >= metal) energy -= 1;
    else metal -= 1;
  }
  return {
    metal: player.metal - metal,
    energy: player.energy - energy,
    cards: hand.slice(hand.length - owed.cards),
  };
}

function workCandidates(board: Board, seat: SeatId): FactoriesMove[] {
  const player = board.players[seat] as PlayerState;
  const hand = board.hands[seat] ?? [];
  const moves: FactoriesMove[] = [];
  const free = player.dice.flatMap((die, i) => (die.place ? [] : [i]));
  for (const die of free) for (const floor of FLOORS) moves.push({ type: 'place-hq', die, floor });
  for (const card of hand) {
    for (const discard of hand) {
      if (card !== discard && blueprintOf(card).tool === blueprintOf(discard).tool) {
        moves.push({ type: 'build', card, discard });
      }
    }
  }
  for (const built of player.compound) {
    const recipe = blueprintOf(built.card).recipe;
    if (built.activated || !recipe) continue;
    recipe.forEach(({ dice, cost }, option) => {
      const discards = combinations(hand, cost.discard ?? 0);
      for (const chosen of combinations(free, diceNeeded(dice))) {
        for (const discard of discards) {
          moves.push({
            type: 'activate',
            card: built.card,
            dice: chosen,
            ...(discard.length > 0 && { discard }),
            ...(recipe.length > 1 && { option }),
          });
        }
      }
    });
  }
  const discard = defaultDiscard(player, hand);
  const owes = discard.metal + discard.energy + discard.cards.length > 0;
  moves.push({ type: 'done', ...(owes && { discard }) });
  return moves;
}

/** The legal moves of `seat` now (on the state or on the seat's own view). */
export function legalMoves(board: Board, seat: SeatId): FactoriesMove[] {
  const candidates =
    board.phase === 'market'
      ? marketCandidates(board, seat)
      : board.phase === 'work'
        ? workCandidates(board, seat)
        : [];
  return candidates.filter((move) => checkMove(board, seat, move).ok);
}

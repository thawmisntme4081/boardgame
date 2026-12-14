// The moves a seat could make now (for random play, tests and the client's highlights). Every
// move listed passes `checkMove`; equivalent ways of paying (which blueprints to discard) are
// listed in full only where the hand is small enough to matter.
import { blueprintOf, type BlueprintId, type CardPower } from './cards';
import { contractorOf } from './contractors';
import { discardOwed } from './endRound';
import type { MarketMove } from './market';
import { checkMove, type FactoriesMove } from './moves';
import { MEGA_FACTORY_DICE, blackMarketSplits } from './powers';
import { canBeCopied, diceNeeded, type ActivateMove } from './recipes';
import { FOREMAN_ROLL } from './waiting';
import {
  FLOORS,
  FOREMAN_DICE,
  MARKET_SPACES,
  type Board,
  type PlayerState,
  type SeatId,
} from './types';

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

const DIE_VALUES = [1, 2, 3, 4, 5, 6] as const;

/** Foreman's choices listed: roll every die, or choose them all of one value. */
function foremanCandidates(): FactoriesMove[] {
  const rolled = Array.from({ length: FOREMAN_ROLL }, () => null);
  return [
    { type: 'choose-dice', values: rolled },
    ...DIE_VALUES.map((value): FactoriesMove => ({
      type: 'choose-dice',
      values: rolled.map((_, i) => (i < FOREMAN_DICE ? value : null)),
    })),
  ];
}

/**
 * The activations of a card with a power. Temp Agency lists each die alone and all of them
 * together (any other set is legal too); Mega Factory only triples of one value; Black Market
 * every die with every hand card, and every split when the card costs more than 4.
 */
function powerCandidates(
  card: BlueprintId,
  power: CardPower,
  player: PlayerState,
  hand: readonly BlueprintId[],
  free: readonly number[],
): ActivateMove[] {
  const activate = (dice: number[], value?: number): ActivateMove => ({
    type: 'activate',
    card,
    dice,
    ...(value !== undefined && { value }),
  });
  switch (power) {
    case 'flip':
    case 'down':
    case 'up':
      return free.map((die) => activate([die]));
    case 'reroll':
      return [
        ...free.map((die) => activate([die])),
        ...(free.length > 1 ? [activate([...free])] : []),
      ];
    case 'golem':
      return DIE_VALUES.map((value) => activate([], value));
    case 'robot':
      return [activate([])];
    case 'mega-factory': {
      const triples = combinations(free, MEGA_FACTORY_DICE).filter((dice) =>
        dice.every((die) => player.dice[die]?.value === player.dice[dice[0] as number]?.value),
      );
      return triples.flatMap((dice) => DIE_VALUES.map((value) => activate(dice, value)));
    }
    case 'black-market':
      return free.flatMap((die) =>
        hand.flatMap((discard) => {
          const move = { ...activate([die]), discard: [discard] };
          const splits = blackMarketSplits(discard);
          return splits.length === 0 ? [move] : splits.map((split) => ({ ...move, split }));
        }),
      );
  }
}

/**
 * The activations of `card` using `source`'s activation: the card's own, or the marketplace
 * blueprint Replicator copies (then `copy` is added by the caller).
 */
function effectCandidates(
  card: BlueprintId,
  source: BlueprintId,
  player: PlayerState,
  hand: readonly BlueprintId[],
  free: readonly number[],
): ActivateMove[] {
  const { recipe, power } = blueprintOf(source);
  if (power) return powerCandidates(card, power, player, hand, free);
  if (!recipe) return [];
  const moves: ActivateMove[] = [];
  recipe.forEach(({ dice, cost }, option) => {
    const discards = combinations(hand, cost.discard ?? 0);
    for (const chosen of combinations(free, diceNeeded(dice))) {
      for (const discard of discards) {
        moves.push({
          type: 'activate',
          card,
          dice: chosen,
          ...(discard.length > 0 && { discard }),
          ...(recipe.length > 1 && { option }),
        });
      }
    }
  });
  return moves;
}

function workCandidates(board: Board, seat: SeatId): FactoriesMove[] {
  const player = board.players[seat] as PlayerState;
  if (player.waiting === 'foreman') return foremanCandidates();
  const hand = board.hands[seat] ?? [];
  const moves: FactoriesMove[] = [];
  const free = player.dice.flatMap((die, i) => (die.place ? [] : [i]));
  if (player.waiting === 'specialist') {
    for (const value of DIE_VALUES) moves.push({ type: 'take-extra-die', value });
  }
  for (const die of free) for (const floor of FLOORS) moves.push({ type: 'place-hq', die, floor });
  for (const card of hand) {
    for (const discard of hand) {
      if (card !== discard && blueprintOf(card).tool === blueprintOf(discard).tool) {
        moves.push({ type: 'build', card, discard });
      }
    }
  }
  for (const built of player.compound) {
    if (built.activated) continue;
    if (!blueprintOf(built.card).copier) {
      moves.push(...effectCandidates(built.card, built.card, player, hand, free));
      continue;
    }
    // Replicator: each copyable marketplace blueprint, with that card's own activations.
    board.marketplace.blueprints.forEach((source, copy) => {
      if (!source || !canBeCopied(source)) return;
      for (const move of effectCandidates(built.card, source, player, hand, free)) {
        moves.push({ ...move, copy });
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

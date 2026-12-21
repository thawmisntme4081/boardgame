// The end of a work phase (rulebook page 7): each player presses "Done" (dice left unplaced are
// simply not used), discarding down to 12 resources (metal and energy together) and 10 cards in
// hand as part of it. Once everyone is done, the first player token passes to the next seat and
// a new round starts with its market phase, unless the game is over (`outcome.ts`).
import type { BlueprintId } from './cards';
import { isLastRound } from './outcome';
import {
  HAND_LIMIT,
  RESOURCE_LIMIT,
  fail,
  nextSeat,
  ok,
  type Board,
  type Check,
  type GameState,
  type PlayerState,
  type SeatId,
} from './types';
import { checkWorking } from './work';

/** What a player gives up when pressing "Done" over the limits. */
export interface DoneDiscard {
  metal?: number;
  energy?: number;
  cards?: BlueprintId[];
}

export type DoneMove = { type: 'done'; discard?: DoneDiscard };

/** Metal and energy together, what `RESOURCE_LIMIT` applies to. */
export const resourcesOf = (player: PlayerState): number => player.metal + player.energy;

/** How much a player must give up at the end of the work phase. */
export function discardOwed(
  player: PlayerState,
  hand: readonly BlueprintId[],
): { resources: number; cards: number } {
  return {
    resources: Math.max(0, resourcesOf(player) - RESOURCE_LIMIT),
    cards: Math.max(0, hand.length - HAND_LIMIT),
  };
}

const count = (value: number | undefined) => value ?? 0;
const isCount = (value: number | undefined) =>
  value === undefined || (Number.isInteger(value) && value >= 0);

/** "Done": the discard must bring the player down to the limits exactly (no more, no less). */
export function checkDone(board: Board, seat: SeatId, move: DoneMove): Check {
  const working = checkWorking(board, seat);
  if (!working.ok) return working;
  const player = board.players[seat] as PlayerState;
  const hand = board.hands[seat] ?? [];
  const owed = discardOwed(player, hand);
  const discard = move.discard ?? {};
  if (!isCount(discard.metal) || !isCount(discard.energy)) return fail('bad-discard');
  if (count(discard.metal) > player.metal || count(discard.energy) > player.energy) {
    return fail('bad-discard');
  }
  const cards = discard.cards ?? [];
  if (new Set(cards).size !== cards.length) return fail('bad-discard');
  if (!cards.every((card) => hand.includes(card))) return fail('not-in-hand');
  const resources = count(discard.metal) + count(discard.energy);
  if (resources < owed.resources || cards.length < owed.cards) return fail('must-discard');
  if (resources > owed.resources || cards.length > owed.cards) return fail('bad-discard');
  return ok;
}

/**
 * The work phase is over for everyone (on a draft): the next round, or the end of the game. In
 * a solo game, The Machine's turn (`machine.ts`) comes first and calls this.
 */
export function endWorkPhase(state: GameState): void {
  // A Specialist's die never taken is lost; extra dice go with the rest below.
  for (const seat of state.seats) delete (state.players[seat] as PlayerState).waiting;
  if (isLastRound(state)) {
    state.phase = 'over';
    return;
  }
  for (const seat of state.seats) {
    const player = state.players[seat] as PlayerState;
    player.dice = [];
    player.done = false;
    delete player.drafted;
    for (const built of player.compound) {
      built.activated = false;
      delete built.made;
      delete built.copied;
    }
  }
  delete state.engineer;
  delete state.laboratoryDraws;
  state.round += 1;
  state.firstPlayer = nextSeat(state.seats, state.firstPlayer);
  state.phase = 'market';
  state.market = { seat: state.firstPlayer, played: 0, refreshed: false };
}

/** "Done" (it must be legal: see `checkDone`) on a draft. */
export function done(state: GameState, seat: SeatId, move: DoneMove): void {
  const player = state.players[seat] as PlayerState;
  const hand = state.hands[seat] as BlueprintId[];
  const discard = move.discard ?? {};
  player.metal -= count(discard.metal);
  player.energy -= count(discard.energy);
  for (const card of discard.cards ?? []) {
    hand.splice(hand.indexOf(card), 1);
    state.blueprintDiscard.push(card);
  }
  player.done = true;
  // Solo: the round stays open for The Machine's turn, a system move (`machine.ts`).
  if (state.machine) return;
  if (state.seats.every((other) => (state.players[other] as PlayerState).done)) {
    endWorkPhase(state);
  }
}

// The market phase (rulebook page 4): in table order from the first player, each player may
// refresh one marketplace row (1 metal or 1 energy, once per turn, before the choice), then
// takes a blueprint or hires a contractor. A player who can do neither passes. After the last
// market turn the work phase starts.
import { engineerBuild } from './build';
import { blueprintOf, type BlueprintId } from './cards';
import {
  CONTRACTORS_IN_PLAY,
  contractorKindOf,
  contractorOf,
  type ContractorId,
  type ContractorKind,
} from './contractors';
import { drawBlueprint, drawContractor, drawInto } from './setup';
import { startWork } from './work';
import {
  MARKET_SPACES,
  fail,
  nextSeat,
  ok,
  type Board,
  type Check,
  type GameState,
  type PlayerState,
  type SeatId,
  type WaitingEffect,
} from './types';

export type MarketMove =
  /** Take the marketplace blueprint at `position` (0 to 3) into the hand, for free. */
  | { type: 'take-blueprint'; position: number }
  /** Pay 1 metal or 1 energy to discard a whole marketplace row and deal 4 new cards. */
  | { type: 'refresh-row'; row: 'blueprints' | 'contractors'; pay: 'metal' | 'energy' }
  /**
   * Hire the contractor at `position`: discard `discard` (of the tool above that space), pay the
   * contractor's additional cost, carry out its effect. `opponent` is who gets the share of an
   * Architect, Electrician or Miner (needed with three or more players).
   */
  | { type: 'hire'; position: number; discard: BlueprintId; opponent?: SeatId }
  /** No blueprint to take and no contractor to hire. */
  | { type: 'pass' };

export const isMarketMove = (move: { type: string }): move is MarketMove =>
  move.type === 'take-blueprint' ||
  move.type === 'refresh-row' ||
  move.type === 'hire' ||
  move.type === 'pass';

/** The contractors whose effect is written (only these may be hired). */
const HIREABLE: ReadonlySet<ContractorKind> = new Set(CONTRACTORS_IN_PLAY);

const validSpace = (position: number) =>
  Number.isInteger(position) && position >= 0 && position < MARKET_SPACES;

/** Whether `seat` may take the blueprint at `position`. */
function checkTake(board: Board, position: number): Check {
  if (!validSpace(position)) return fail('bad-position');
  return board.marketplace.blueprints[position] ? ok : fail('empty-space');
}

function checkRefresh(
  board: Board,
  seat: SeatId,
  move: Extract<MarketMove, { type: 'refresh-row' }>,
): Check {
  if (board.market?.refreshed) return fail('already-refreshed');
  const player = board.players[seat] as PlayerState;
  const paid = move.pay === 'metal' ? player.metal : player.energy;
  return paid >= 1 ? ok : fail('cannot-pay');
}

/** Whether `seat` may hire the contractor at `position` with `discard`, naming `opponent`. */
export function checkHire(
  board: Board,
  seat: SeatId,
  move: Extract<MarketMove, { type: 'hire' }>,
): Check {
  if (!validSpace(move.position)) return fail('bad-position');
  const contractor = board.marketplace.contractors[move.position];
  if (!contractor) return fail('empty-space');
  const data = contractorOf(contractor);
  if (!HIREABLE.has(data.id)) return fail('not-available-yet');
  const hand = board.hands[seat] ?? [];
  if (!hand.includes(move.discard)) return fail('not-in-hand');
  if (blueprintOf(move.discard).tool !== board.tools[move.position]) return fail('wrong-tool');
  const player = board.players[seat] as PlayerState;
  if (player.energy < data.energy) return fail('cannot-pay');
  if (data.opponent) {
    const others = board.seats.filter((other) => other !== seat);
    if (move.opponent === undefined) {
      if (others.length > 1) return fail('opponent-needed');
    } else if (!others.includes(move.opponent)) {
      return fail('bad-opponent');
    }
  } else if (move.opponent !== undefined) {
    return fail('no-opponent');
  }
  return ok;
}

/** Whether `seat` can take a blueprint or hire someone now (with any blueprint of its hand). */
export function hasMarketChoice(board: Board, seat: SeatId): boolean {
  if (board.marketplace.blueprints.some((card) => card !== null)) return true;
  const hand = board.hands[seat] ?? [];
  const opponent = board.seats.find((other) => other !== seat);
  return board.marketplace.contractors.some((contractor, position) => {
    if (!contractor) return false;
    // Name an opponent only for a contractor that gives one something (else `no-opponent`).
    const named = contractorOf(contractor).opponent ? { opponent } : {};
    return hand.some(
      (discard) => checkHire(board, seat, { type: 'hire', position, discard, ...named }).ok,
    );
  });
}

export function checkMarketMove(board: Board, seat: SeatId, move: MarketMove): Check {
  if (board.phase !== 'market' || !board.market) return fail('wrong-phase');
  if (board.market.seat !== seat) return fail('not-your-turn');
  switch (move.type) {
    case 'take-blueprint':
      return checkTake(board, move.position);
    case 'refresh-row':
      return checkRefresh(board, seat, move);
    case 'hire':
      return checkHire(board, seat, move);
    case 'pass':
      return hasMarketChoice(board, seat) ? fail('must-choose') : ok;
  }
}

/** The next market turn, or the work phase after the last one (on a draft). */
function endMarketTurn(state: GameState): void {
  const market = state.market as NonNullable<GameState['market']>;
  const played = market.played + 1;
  if (played >= state.seats.length) {
    startWork(state);
    return;
  }
  state.market = { seat: nextSeat(state.seats, market.seat), played, refreshed: false };
}

/**
 * The other player when there are only two, or the one named in the move; nobody in a solo
 * game, where what a contractor gives to an opponent is ignored.
 */
function opponentOf(state: GameState, seat: SeatId, named: SeatId | undefined): SeatId | undefined {
  return named ?? state.seats.find((other) => other !== seat);
}

/** A contractor's effect for `seat` (on a draft). */
function hireEffect(
  state: GameState,
  seat: SeatId,
  contractor: ContractorId,
  named: SeatId | undefined,
): void {
  const player = state.players[seat] as PlayerState;
  switch (contractorKindOf(contractor)) {
    case 'architect': {
      drawInto(state, seat, 3);
      const opponent = opponentOf(state, seat, named);
      if (opponent) drawInto(state, opponent, 1);
      return;
    }
    case 'electrician': {
      player.energy += 5;
      const opponent = opponentOf(state, seat, named);
      if (opponent) (state.players[opponent] as PlayerState).energy += 2;
      return;
    }
    case 'miner': {
      player.metal += 3;
      const opponent = opponentOf(state, seat, named);
      if (opponent) (state.players[opponent] as PlayerState).metal += 1;
      return;
    }
    case 'investor': {
      // Revealed, its full build cost gained (Megalith's discount ignored), then discarded.
      const card = drawBlueprint(state);
      if (!card) return;
      const data = blueprintOf(card);
      player.metal += data.metal;
      player.energy += data.energy;
      state.blueprintDiscard.push(card);
      return;
    }
    case 'engineer':
      // Built at once, in the market phase; the reveals are shown to every player.
      state.engineer = engineerBuild(state, seat);
      return;
    // Their effect waits for this round's work phase (`startWork`, `waiting.ts`).
    case 'foreman':
    case 'hired-hands':
    case 'specialist':
      player.waiting = contractorKindOf(contractor) as WaitingEffect;
      return;
  }
}

/** Plays a market move (it must be legal: see `checkMarketMove`) on a draft. */
export function playMarketMove(state: GameState, seat: SeatId, move: MarketMove): void {
  const player = state.players[seat] as PlayerState;
  const market = state.market as NonNullable<GameState['market']>;
  switch (move.type) {
    case 'take-blueprint': {
      const card = state.marketplace.blueprints[move.position] as BlueprintId;
      (state.hands[seat] as BlueprintId[]).push(card);
      state.marketplace.blueprints[move.position] = drawBlueprint(state);
      player.drafted = 'took';
      endMarketTurn(state);
      return;
    }
    case 'refresh-row': {
      if (move.pay === 'metal') player.metal -= 1;
      else player.energy -= 1;
      market.refreshed = true;
      if (move.row === 'blueprints') {
        const row = state.marketplace.blueprints;
        state.blueprintDiscard.push(...row.filter((card) => card !== null));
        state.marketplace.blueprints = row.map(() => drawBlueprint(state));
      } else {
        const row = state.marketplace.contractors;
        state.contractorDiscard.push(...row.filter((card) => card !== null));
        state.marketplace.contractors = row.map(() => drawContractor(state));
      }
      return;
    }
    case 'hire': {
      const contractor = state.marketplace.contractors[move.position] as ContractorId;
      const hand = state.hands[seat] as BlueprintId[];
      hand.splice(hand.indexOf(move.discard), 1);
      state.blueprintDiscard.push(move.discard);
      player.energy -= contractorOf(contractor).energy;
      state.marketplace.contractors[move.position] = null;
      hireEffect(state, seat, contractor, move.opponent);
      state.contractorDiscard.push(contractor);
      state.marketplace.contractors[move.position] = drawContractor(state);
      player.drafted = 'hired';
      endMarketTurn(state);
      return;
    }
    case 'pass':
      player.drafted = 'passed';
      endMarketTurn(state);
      return;
  }
}

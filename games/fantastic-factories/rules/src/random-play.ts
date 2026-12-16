// A random player for tests and the random-play script. It plays legal moves with a taste for
// the useful ones (manufacture goods, build, then put the dice to work), so that games reach
// the end trigger instead of drifting forever.
import type { NextMove } from '@platform/engine/testing';
import { blueprintOf } from './cards';
import { legalMoves } from './legal';
import { machineTurnDue, type MachineMove } from './machine';
import type { FactoriesMove } from './moves';
import { sourceOf } from './recipes';
import type { FactoriesState, GameState, PlayerState, SeatId } from './types';

const pick = <T>(items: readonly T[], random: () => number): T =>
  items[Math.floor(random() * items.length)] as T;

const ofType = (moves: readonly FactoriesMove[], type: FactoriesMove['type']) =>
  moves.filter((move) => move.type === type);

/** A market move: now and then a refresh or a hire, mostly a blueprint. */
function marketMove(state: GameState, seat: SeatId, random: () => number): FactoriesMove {
  const moves = legalMoves(state, seat);
  const refreshes = ofType(moves, 'refresh-row');
  if (refreshes.length > 0 && random() < 0.08) return pick(refreshes, random);
  const hires = ofType(moves, 'hire');
  if (hires.length > 0 && random() < 0.3) return pick(hires, random);
  const takes = ofType(moves, 'take-blueprint');
  if (takes.length > 0) return pick(takes, random);
  return pick(moves, random);
}

/** Whether an activation manufactures goods (a Production card, or Replicator copying one). */
const makesGoods = (state: GameState, move: FactoriesMove) =>
  move.type === 'activate' && blueprintOf(sourceOf(state, move)).type === 'production';

/** A work-phase move for `seat`: goods first, then building, then workers, then "Done". */
function workMove(state: GameState, seat: SeatId, random: () => number): FactoriesMove {
  const moves = legalMoves(state, seat);
  const goods = moves.filter((move) => makesGoods(state, move));
  if (goods.length > 0 && random() < 0.9) return pick(goods, random);
  const builds = ofType(moves, 'build');
  if (builds.length > 0 && random() < 0.85) return pick(builds, random);
  const activations = ofType(moves, 'activate');
  if (activations.length > 0 && random() < 0.7) return pick(activations, random);
  const workers = ofType(moves, 'place-hq');
  if (workers.length > 0 && random() < 0.95) return pick(workers, random);
  const done = ofType(moves, 'done');
  return done.length > 0 && random() < 0.9 ? pick(done, random) : pick(moves, random);
}

/**
 * The next move of a random game: the market turn's seat, or any seat still working; in a solo
 * game, The Machine's turn (the system's) once the player is done.
 */
export function agentMove(
  table: FactoriesState,
  random: () => number,
): NextMove<FactoriesMove | MachineMove> {
  if (table.phase === 'waiting') throw new Error('random play needs every seat taken');
  if (table.phase === 'over') throw new Error('the game is over');
  const state: GameState = table;
  if (state.phase === 'market' && state.market) {
    const by = state.market.seat;
    return { by, move: marketMove(state, by, random) };
  }
  if (machineTurnDue(state)) return { by: 'system', move: { type: 'machine-turn' } };
  const working = state.seats.filter((seat) => !(state.players[seat] as PlayerState).done);
  const by = pick(working, random);
  return { by, move: workMove(state, by, random) };
}

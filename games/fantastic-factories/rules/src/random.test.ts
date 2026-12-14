// 1000 random games of 2 to 5 players (fixed seeds): each reaches the end trigger, plays the
// extra round and gives a ranking, with the rules' invariants holding after every move.
import { describe, expect, it } from 'vitest';
import { applyMove, type FactoriesMove } from './moves';
import { meetsEndTrigger, outcome } from './outcome';
import { agentMove } from './random-play';
import {
  allBlueprints,
  allContractors,
  EVERY_BLUEPRINT,
  EVERY_CONTRACTOR,
  newGame,
} from './test-utils';
import { FLOORS, type GameState, type SeatId } from './types';
import { floorDice } from './work';

function broken(before: GameState, after: GameState): string | null {
  if (allBlueprints(after).join() !== EVERY_BLUEPRINT.join()) return 'blueprints lost or doubled';
  if (allContractors(after).join() !== EVERY_CONTRACTOR.join()) return 'contractors lost';
  const workEnded = before.phase === 'work' && after.phase !== 'work';
  for (const seat of after.seats) {
    const player = after.players[seat]!;
    if (player.metal < 0 || player.energy < 0 || player.goods < 0) return 'negative resources';
    if (FLOORS.some((floor) => floorDice(player, floor).length > 3)) return 'floor over 3';
    if (workEnded && player.metal + player.energy > 12) return 'over 12 resources';
    if (workEnded && after.hands[seat]!.length > 10) return 'over 10 cards';
  }
  if (before.endTriggered !== null && after.endTriggered !== before.endTriggered) {
    return 'end trigger moved';
  }
  if (after.endTriggered === null && after.seats.some((s) => meetsEndTrigger(after.players[s]!))) {
    return 'end trigger missed';
  }
  return null;
}

describe('random games', () => {
  it.each([2, 3, 4, 5])(
    '250 games of %i players end after the extra round',
    (players) => {
      for (let seed = 1; seed <= 250; seed++) {
        let state = newGame(players, seed);
        let x = seed;
        const random = () => (x = (x * 48271) % 2147483647) / 2147483647;
        let steps = 0;
        for (; state.phase !== 'over' && steps < 2000; steps++) {
          const { by, move } = agentMove(state, random);
          const after = applyMove(state, by as SeatId, move as FactoriesMove);
          const problem = broken(state, after);
          if (problem) throw new Error(`seed ${seed}, move ${steps}: ${problem}`);
          state = after;
        }
        expect([seed, state.phase]).toEqual([seed, 'over']);
        expect(state.round).toBe(state.endTriggered! + 1);
        const result = outcome(state);
        expect(result?.kind === 'competitive' && result.ranking.flat().length).toBe(players);
      }
    },
    300_000,
  );
});

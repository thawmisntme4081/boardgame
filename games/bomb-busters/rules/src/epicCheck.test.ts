// Bomb Busters 06, the epic's check: 2-5 players finish every training mission (m1-m8), with the
// Double Detector and the Equipment cards (the random agent uses both), over fixed seeds.
import { nextRandom } from '@platform/engine';
import { describe, expect, it } from 'vitest';
import { applyMove, type BombBustersMove } from './moves';
import { agentMove } from './random-play';
import { createGame } from './setup';
import { SEATS, type GameState, type SeatId } from './types';
import { MISSION_IDS, type MissionId } from './missions';

const TRAINING = MISSION_IDS.filter((id): id is MissionId => id !== 'dev');
const SEEDS = [11, 23, 37];

const makeRandom = (seed: number) => {
  let state = seed;
  return () => {
    const next = nextRandom(state);
    state = next.rngState;
    return next.value;
  };
};

describe("the epic's check: every training mission, 2 to 5 players", () => {
  const endings = new Set<string>();
  let detectors = 0;
  let cards = 0;

  it.each(TRAINING)(
    'mission %s ends won or lost for 2, 3, 4 and 5 players, without an error',
    (mission) => {
      for (const players of [2, 3, 4, 5]) {
        for (const seed of SEEDS) {
          const label = `${mission}, ${players} players, seed ${seed}`;
          let game: GameState = createGame({
            seats: SEATS.slice(0, players),
            mission,
            seed: seed * 100 + players,
          });
          expect(game.mission, label).toBe(mission);
          const random = makeRandom(seed + players);
          let steps = 0;
          while (game.phase !== 'over') {
            if (++steps > 1500) throw new Error(`${label} does not end`);
            const { by, move } = agentMove(game, random);
            const m = move as BombBustersMove;
            if (m.type === 'use-equipment') cards++;
            game = applyMove(game, by as SeatId, m);
          }
          expect(game.ended, label).not.toBeNull();
          expect(typeof game.ended!.won, label).toBe('boolean');
          expect(game.ended!.won, label).toBe(game.ended!.reason === 'defused');
          endings.add(game.ended!.reason);
          detectors += Object.values(game.characters).filter((c) => c?.used).length;
          if (game.ended!.won) {
            // Won: every wire of every stand is cut.
            for (const seat of game.seats) {
              for (const slot of game.stands[seat]!.flat()) {
                expect(slot.status === 'uncut', label).toBe(false);
              }
            }
          }
        }
      }
    },
    180_000,
  );

  it('reached the Double Detector, the Equipment cards and more than one ending', () => {
    expect(detectors).toBeGreaterThan(0);
    expect(cards).toBeGreaterThan(0);
    expect(endings.size).toBeGreaterThanOrEqual(2);
  });
});

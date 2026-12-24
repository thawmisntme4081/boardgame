// A server restart while a seat is awaited (Bomb Busters 08): the state is saved as JSON and loaded
// again at every moment a mission module waits for a seat (mission 22's token exchange, mission 27's
// token line, mission 29's guess), and the mission carries on exactly as without the restart: the
// same actors, the same view for every seat, the same final state.
import { nextRandom } from '@platform/engine';
import { describe, expect, it } from 'vitest';
import { bombBusters } from './definition';
import { missionWaitsFor } from './missions/modules';
import { applyMove, type BombBustersMove } from './moves';
import { agentMove } from './random-play';
import { deal } from './test-utils';
import type { GameState, SeatId } from './types';

const makeRandom = (seed: number) => {
  let state = seed;
  return () => {
    const next = nextRandom(state);
    state = next.rngState;
    return next.value;
  };
};

/** The state as the server loads it again: through JSON and nothing else. */
const reload = (state: GameState): GameState => JSON.parse(JSON.stringify(state)) as GameState;

/** Plays a mission to its end, restarting at each awaited seat; returns what was awaited. */
function play(mission: 'm22' | 'm27' | 'm29', players: number, seed: number) {
  const random = makeRandom(seed);
  let game = deal(mission, players, seed);
  let straight = game;
  const awaited: string[] = [];
  let steps = 0;
  while (game.phase !== 'over') {
    if (++steps > 1500) throw new Error(`${mission} seed ${seed} does not end`);
    const wait = missionWaitsFor(game);
    if (wait) {
      awaited.push(`${wait.seat}:${wait.prompt}`);
      const loaded = reload(game);
      // Nothing is lost: the same actors and the same view for every seat.
      expect(bombBusters.actors(loaded)).toEqual(bombBusters.actors(game));
      for (const seat of [...game.seats, 'spectator' as const]) {
        const was = bombBusters.view(game, seat as SeatId, 0);
        expect(bombBusters.view(loaded, seat as SeatId, 0)).toEqual(was);
      }
      game = loaded;
    }
    const { by, move } = agentMove(game, random);
    game = applyMove(game, by as SeatId, move as BombBustersMove);
    // The same game without a single restart, from the same moves.
    straight = applyMove(straight, by as SeatId, move as BombBustersMove);
  }
  return { game, straight, awaited };
}

describe.each<['m22' | 'm27' | 'm29', string]>([
  ['m22', 'the token exchange after the 2nd yellow cut'],
  ['m27', 'the token line'],
  ['m29', 'the guess of the Number card'],
])('a restart while %s waits (%s)', (mission) => {
  it.each([2, 3, 4, 5])('%i players: the same game after every restart', (players) => {
    let waits = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const { game, straight, awaited } = play(mission, players, 40 * players + seed);
      expect(JSON.stringify(game)).toBe(JSON.stringify(straight));
      expect(game.phase).toBe('over');
      waits += awaited.length;
    }
    // Some of the games did wait for a seat (mission 22: only after the 2nd yellow wire).
    expect(waits).toBeGreaterThan(0);
  });
});

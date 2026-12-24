// A server restart while a seat is awaited (Bomb Busters 09): the state is saved as JSON and loaded again
// at every moment a mission module waits for a seat (the character and Constraint picks, `place-sequence`,
// `put-info`, and mission 42's `magic`, `juggle` and `throw`), and the mission carries on exactly as
// without the restart: the same actors, the same view for every seat, the same final state.
import { nextRandom } from '@platform/engine';
import { describe, expect, it } from 'vitest';
import { bombBusters } from './definition';
import { missionWaitsFor } from './missions/modules';
import { applyMove, type BombBustersMove } from './moves';
import { agentMove, timedAgent } from './random-play';
import { createGame } from './setup';
import { seatsFor } from './test-utils';
import type { GameState, SeatId } from './types';
import type { MissionId } from './missions';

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

/** Nothing is lost by a restart: the same actors and the same view for every seat. */
function sameAfterReload(game: GameState, loaded: GameState): void {
  expect(bombBusters.actors(loaded)).toEqual(bombBusters.actors(game));
  expect(bombBusters.schedule?.(loaded)).toEqual(bombBusters.schedule?.(game));
  for (const seat of [...game.seats, 'spectator' as const]) {
    expect(bombBusters.view(loaded, seat as SeatId, 0)).toEqual(
      bombBusters.view(game, seat as SeatId, 0),
    );
  }
}

/** Plays a mission to its end, restarting at each awaited seat; returns what was awaited. */
function play(mission: MissionId, players: number, seed: number) {
  const random = makeRandom(seed);
  let game = createGame({ seats: seatsFor(players), mission, seed });
  let straight = game;
  const awaited: string[] = [];
  let steps = 0;
  while (game.phase !== 'over') {
    if (++steps > 3000) throw new Error(`${mission} seed ${seed} does not end`);
    const wait = missionWaitsFor(game);
    if (wait) {
      awaited.push(wait.prompt);
      const loaded = reload(game);
      sameAfterReload(game, loaded);
      game = loaded;
    }
    const { by, move } = agentMove(game, random);
    game = applyMove(game, by as SeatId, move as BombBustersMove);
    straight = applyMove(straight, by as SeatId, move as BombBustersMove);
  }
  return { game, straight, awaited };
}

const PROMPTS: [MissionId, string][] = [
  ['m31', 'pick-character'],
  ['m31', 'pick-constraint'],
  ['m36', 'place-sequence'],
  ['m39', 'put-info'],
  ['m35', 'pick-character'],
  ['m32', 'pick-character'],
  ['m38', 'pick-character'],
  ['m41', 'pick-character'],
];

describe.each(PROMPTS)('a restart while %s waits (%s)', (mission, prompt) => {
  it.each([2, 3, 4, 5])('%i players: the same game after every restart', (players) => {
    let seen = 0;
    for (let seed = 1; seed <= 3; seed++) {
      const { game, straight, awaited } = play(mission, players, 40 * players + seed);
      expect(JSON.stringify(game)).toBe(JSON.stringify(straight));
      expect(game.phase).toBe('over');
      seen += awaited.filter((p) => p === prompt).length;
    }
    // `put-info` only follows mission 39's special action, so not every game waits for it.
    if (prompt !== 'put-info') expect(seen).toBeGreaterThan(0);
  });
});

describe('a restart in mission 34 (the pairs are kept in the hidden data)', () => {
  it.each([3, 4, 5])('%i players: loading again changes no view', (players) => {
    const game = createGame({ seats: seatsFor(players), mission: 'm34', seed: 3 });
    const loaded = reload(game);
    sameAfterReload(game, loaded);
    expect(loaded.missionSecret['weakest-link']).toEqual(game.missionSecret['weakest-link']);
  });
});

describe('a restart while mission 42 awaits a move (magic, juggle, throw)', () => {
  it.each([2, 3, 4])('%i players: the same game after every restart', (players) => {
    const awaited = new Set<string>();
    for (let seed = 1; seed <= 4; seed++) {
      const random = makeRandom(seed);
      const next = timedAgent();
      let game = createGame({ seats: seatsFor(players), mission: 'm42', seed });
      let straight = game;
      for (let steps = 0; game.phase !== 'over'; steps++) {
        if (steps > 4000) throw new Error('mission 42 does not end');
        const wait = missionWaitsFor(game);
        if (wait && game.phase === 'playing') {
          awaited.add(wait.prompt);
          const loaded = reload(game);
          sameAfterReload(game, loaded);
          game = loaded;
        }
        const chosen = next(game, random) as { by: SeatId | 'system'; move: unknown; at?: number };
        const ctx = { by: chosen.by, at: chosen.at ?? 0 };
        game = bombBusters.apply(game, chosen.move as never, ctx) as GameState;
        straight = bombBusters.apply(straight, chosen.move as never, ctx) as GameState;
      }
      expect(JSON.stringify(game)).toBe(JSON.stringify(straight));
    }
    expect([...awaited].some((prompt) => ['magic', 'juggle', 'throw'].includes(prompt))).toBe(true);
  });
});

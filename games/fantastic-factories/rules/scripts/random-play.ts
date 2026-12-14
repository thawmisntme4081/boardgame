// Plays N random games (default 1000) and prints how they ended.
// Usage: pnpm --filter @factories/rules random-play [games] [firstSeed] [players]
import { playRandomGame } from '@platform/engine/testing';
import { fantasticFactories } from '../src/definition';
import { agentMove } from '../src/random-play';
import { SEATS, type GameState } from '../src/types';

const games = Number(process.argv[2] ?? 1000);
const firstSeed = Number(process.argv[3] ?? 1);
const players = Number(process.argv[4] ?? 0);

const places = new Map<string, number>();
let moves = 0;
let rounds = 0;
let best = 0;
for (let seed = firstSeed; seed < firstSeed + games; seed++) {
  // Without a player count, the games cycle through 2 to 5 players.
  const count = players || 2 + (seed % 4);
  const played = playRandomGame({
    definition: fantasticFactories,
    config: { players: count },
    seats: SEATS.slice(0, count),
    seed,
    nextMove: (state, random) => agentMove(state, random),
    maxSteps: 10000,
  });
  const { outcome } = played;
  if (outcome.kind !== 'competitive') throw new Error(`seed ${seed}: not a competitive outcome`);
  const winners = outcome.ranking[0]?.length ?? 0;
  const key = winners > 1 ? `${winners} share first place` : 'one winner';
  places.set(key, (places.get(key) ?? 0) + 1);
  moves += played.moves.length;
  rounds += (played.final as GameState).round;
  best += Math.max(...Object.values(outcome.scores ?? {}));
}
console.log(
  `${games} games (${players || '2-5'} players), average ${(moves / games).toFixed(0)} moves, ` +
    `${(rounds / games).toFixed(1)} rounds, best score ${(best / games).toFixed(1)}`,
);
for (const [key, count] of [...places].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${key.padEnd(24)} ${count}`);
}

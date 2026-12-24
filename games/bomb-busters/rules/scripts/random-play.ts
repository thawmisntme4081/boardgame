// Plays N random missions (default 1000) and prints how they ended.
// Usage: pnpm --filter @bomb-busters/rules random-play [games] [firstSeed] [players] [mission id | all]
// `all` plays every mission (dev, 1-42) in turn; `players` 0 cycles through 2 to 5
// (mission 34: 3 to 5; with 2 players it is skipped). A mission with a
// clock (10, 19, 30, 42) moves it, so its scheduled steps are reached and time may run out (mission 42 has
// no time limit: its circus acts come one after the other).
import { playRandomGame } from '@platform/engine/testing';
import { bombBusters } from '../src/definition';
import { DEFAULT_MISSION, MISSION_IDS, isMissionId, minPlayersOf } from '../src/missions';
import { timedAgent } from '../src/random-play';
import { MAX_PLAYERS, SEATS } from '../src/types';

const games = Number(process.argv[2] ?? 1000);
const firstSeed = Number(process.argv[3] ?? 1);
const players = Number(process.argv[4] ?? 0);
const missionArg = process.argv[5] ?? DEFAULT_MISSION;
if (missionArg !== 'all' && !isMissionId(missionArg))
  throw new Error(`unknown mission ${missionArg}`);
const missions = missionArg === 'all' ? [...MISSION_IDS] : [missionArg];

for (const mission of missions) {
  const fewest = minPlayersOf(mission);
  if (players && players < fewest) {
    console.log(`mission "${mission}" needs ${fewest} players: skipped`);
    continue;
  }
  const endings = new Map<string, number>();
  let moves = 0;
  for (let seed = firstSeed; seed < firstSeed + games; seed++) {
    // Without a player count, the games cycle through 2 to 5 players.
    const count = players || fewest + (seed % (MAX_PLAYERS - fewest + 1));
    const played = playRandomGame({
      definition: bombBusters,
      config: { players: count, mission },
      seats: SEATS.slice(0, count),
      seed,
      nextMove: timedAgent(),
      maxSteps: 1000,
    });
    const { outcome } = played;
    if (outcome.kind !== 'coop') throw new Error(`seed ${seed}: not a coop outcome`);
    const key = outcome.won ? 'defused' : (outcome.reasons[0] ?? 'lost');
    endings.set(key, (endings.get(key) ?? 0) + 1);
    moves += played.moves.length;
  }
  console.log(
    `${games} missions "${mission}" (${players || `${fewest}-${MAX_PLAYERS}`} players), ` +
      `average ${(moves / games).toFixed(0)} moves`,
  );
  for (const [key, count] of [...endings].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${key}: ${count} (${((100 * count) / games).toFixed(1)}%)`);
  }
}

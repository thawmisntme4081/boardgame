// The seeded shuffle every random setup step uses (the deal, the Equipment draw, the missions'
// Number cards). Kept apart from `setup.ts` so the mission modules can shuffle without importing
// the whole setup.
import { nextRandom } from '@platform/engine';

/** Fisher-Yates with the seeded RNG; returns the shuffled copy and the next RNG state. */
export function shuffle<T>(
  items: readonly T[],
  rngState: number,
): { items: T[]; rngState: number } {
  const out = [...items];
  let state = rngState;
  for (let i = out.length - 1; i > 0; i--) {
    const next = nextRandom(state);
    state = next.rngState;
    const j = Math.floor(next.value * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return { items: out, rngState: state };
}

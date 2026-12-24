// Samples of the special actions that name a set of wires among every stand (missions 23 and 30), for
// `legalMoves`: every choice would be thousands. They read only the places and what the table knows,
// so the state and the seat's own view give the same ones.
import type { WireId } from '../types';

/**
 * Sets of `size` wires: `known` completed with wires of `unknown`: every choice for 1 or 2 missing
 * wires, only wires next to each other in the list for more; none when `known` is already too many.
 */
export function sampleWireSets(
  known: readonly WireId[],
  unknown: readonly WireId[],
  size: number,
): WireId[][] {
  const missing = size - known.length;
  if (missing < 0) return [];
  if (missing === 0) return [[...known]];
  if (missing === 1) return unknown.map((id) => [...known, id]);
  if (missing === 2) {
    return unknown.flatMap((a, i) => unknown.slice(i + 1).map((b) => [...known, a, b]));
  }
  return unknown.slice(missing - 1).map((_, i) => [...known, ...unknown.slice(i, i + missing)]);
}

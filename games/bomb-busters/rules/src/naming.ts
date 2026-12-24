// The values a player names: in a move (a Dual Cut's, the X or Y Ray's second one, a Solo Cut's,
// General Radar's) and, afterwards, in what the table saw of it (the last action, a pending detector,
// the radar's log entry). A mission may let a player name a value with a clue instead (mission 25,
// `checkClue`): the state then keeps the value and the clue, and a view only the clue. The rules read
// the values through `namedValues`, which gives the same answer on both.
import type { DualCutMove } from './dualCut';
import type { UseEquipmentMoveOf } from './equipmentUse';
import { clueById } from './missions/clueList';
import { missionClueOf } from './missions/modules';
import type { SoloCutMove } from './soloCut';
import type { Board } from './types';
import type { NamedValue, PlayValue } from './wires';

/** The moves that name a value. */
export type NamingMove = DualCutMove | SoloCutMove | UseEquipmentMoveOf<'general-radar'>;

/** Every value `move` names, each with the clue it is named with, if any. */
export function statedIn(move: NamingMove): { value: PlayValue; clue?: string }[] {
  if (move.type === 'use-equipment') return [move.params];
  return move.type === 'dual-cut' && move.ray ? [move, move.ray] : [move];
}

/** What the table saw of the values named, as the state or a view holds it. */
export interface NamedShown {
  /** The value; missing in a view when it was named with a clue. */
  value?: NamedValue;
  /** The clue it was named with. */
  clue?: string;
  /** The X or Y Ray's second value, if it was used; missing in a view when named with a clue. */
  ray?: NamedValue;
  /** The clue the second value was named with. */
  rayClue?: string;
}

/** The values named, the X or Y Ray's last; a clue is resolved, so a view gives the state's answer. */
export function namedValues(named: NamedShown): NamedValue[] {
  return [
    named.value ?? clueById(named.clue ?? '')?.value,
    named.ray ?? clueById(named.rayClue ?? '')?.value,
  ].filter((value) => value !== undefined);
}

/** `named` as every player sees it: a value named with a clue is left out, the clue stays. */
export function withoutClued<T extends NamedShown>(named: T): T {
  const seen: T & NamedShown = { ...named };
  if (seen.clue !== undefined) delete (seen as NamedShown).value;
  if (seen.rayClue !== undefined) delete (seen as NamedShown).ray;
  return seen;
}

/**
 * `move` with every value it names said with the clue offered for it now, or `null` when the mission
 * offers none.
 */
export function withClues<M extends NamingMove>(board: Board, move: M): M | null {
  const clued = structuredClone(move);
  for (const stated of statedIn(clued)) {
    const clue = missionClueOf(board, stated.value);
    if (clue === null) return null;
    stated.clue = clue;
  }
  return clued;
}

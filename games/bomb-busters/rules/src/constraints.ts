// The Constraint cards (Surprise box 3; Bomb Busters 09, Q109-Q115): 12 cards, A to L, each binding its
// holder. This file knows the cards and what each one forbids, never how a mission deals them: the
// mission modules say which cards bind a seat now (the `constraintsOn` hook), and the core rules ask
// here, inside the action's own rules, so `canAct` follows: a holder with no allowed action is skipped
// (Q114).
//
// - A to F limit the values cut (Q109): every value named in a Dual Cut, both of the X or Y Ray's, with
//   any detector (Q156), and a Solo Cut's value. It is a refusal when the value is named, never an
//   explosion. Yellow has no number: the "only" cards refuse it, the "CANNOT" card allows it.
// - G refuses every Equipment card and the holder's own character card, Double Detector included; a
//   teammate's Equipment may still touch the holder's wires, and the holder answers it (Q111).
// - H refuses to point at a wire with an Info token and to use the Post-It (Q110).
// - I and J refuse the uncut wire at the right / left end of each of a teammate's stands (Q112): once it
//   is cut, the next one is the end.
//   H, I and J look at every wire a detector points at, the Super Detector's whole stand (Q156); never
//   at the holder's own wires.
//   A failed Dual Cut by the holder, or on the holder's wires, places no Info token and asks nobody
//   where one would go; the dial still advances (Q110).
// - K refuses the Solo Cut.
// - L: the holder's failed Dual Cut advances the dial 2 (Q113); the Stabilizer still stops it.
// Reveal Your Red Wires cuts no number: no card ever refuses it.
//
// The checks read only open data and the seat's own faces, so a view gives the same answer.
import { DETECTOR_CARDS, pointedWires } from './detector';
import type { DualCutMove } from './dualCut';
import type { BoardCardId } from './equipment';
import type { ActionMove } from './moves';
import { missionConstraintsOn } from './missions/modules';
import {
  fail,
  ok,
  parseWireId,
  slotAt,
  type Board,
  type Check,
  type SeatId,
  type WireId,
} from './types';
import { BLUE_VALUES, type NamedValue } from './wires';

export const CONSTRAINT_IDS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'] as const;
export type ConstraintId = (typeof CONSTRAINT_IDS)[number];

/** What a Constraint card does to its holder. */
export type ConstraintRule =
  /** The values the holder may cut. */
  | { kind: 'values'; allowed: readonly NamedValue[] }
  /** No Equipment card and no personal equipment. */
  | { kind: 'no-equipment' }
  /** No Info token for a failed cut, no cut of a wire with an Info token, no Post-It. */
  | { kind: 'no-info' }
  /** Not the uncut wire at this end of a teammate's stand (right: the highest, left: the lowest). */
  | { kind: 'end'; end: 'left' | 'right' }
  | { kind: 'no-solo' }
  /** A failed cut advances the dial by `steps`. */
  | { kind: 'dial'; steps: number };

const only = (test: (value: number) => boolean): ConstraintRule => ({
  kind: 'values',
  allowed: BLUE_VALUES.filter(test),
});

/** The 12 cards as data. */
export const CONSTRAINTS: Record<ConstraintId, ConstraintRule> = {
  A: only((value) => value % 2 === 0),
  B: only((value) => value % 2 === 1),
  C: only((value) => value <= 6),
  D: only((value) => value >= 7),
  E: only((value) => value >= 4 && value <= 9),
  F: {
    kind: 'values',
    allowed: [...BLUE_VALUES.filter((value) => value < 4 || value > 9), 'yellow'],
  },
  G: { kind: 'no-equipment' },
  H: { kind: 'no-info' },
  I: { kind: 'end', end: 'right' },
  J: { kind: 'end', end: 'left' },
  K: { kind: 'no-solo' },
  L: { kind: 'dial', steps: 2 },
};

/** The Constraint cards binding `seat` now (on the state, or on that seat's own view). */
export const constraintsOf = (board: Board, seat: SeatId): ConstraintId[] =>
  missionConstraintsOn(board, seat);

/** What the Constraint cards make of a failed Dual Cut. */
export interface ConstrainedFailure {
  /** How many sections the dial advances (without the Stabilizer). */
  steps: number;
  /** The card that made it more than 1 (L). */
  dialCard?: ConstraintId;
  /** The card that lets no Info token be placed, and no value be revealed (H). */
  tokenCard?: ConstraintId;
}

/** The failure of a Dual Cut `by` made on `owner`'s wires: H of either, L of `by`. */
export function constrainedFailure(board: Board, by: SeatId, owner: SeatId): ConstrainedFailure {
  const failure: ConstrainedFailure = { steps: 1 };
  for (const id of constraintsOf(board, by)) {
    const rule = CONSTRAINTS[id];
    if (rule.kind === 'dial') Object.assign(failure, { steps: rule.steps, dialCard: id });
  }
  const tokenCard = [...constraintsOf(board, by), ...constraintsOf(board, owner)].find(
    (id) => CONSTRAINTS[id].kind === 'no-info',
  );
  return { ...failure, ...(tokenCard && { tokenCard }) };
}

/** What the cards binding `seat` do. */
const rulesOn = (board: Board, seat: SeatId): ConstraintRule[] =>
  constraintsOf(board, seat).map((id) => CONSTRAINTS[id]);

/** Whether `seat`'s constraints let it cut wires of `value` (A to F). */
export function checkConstrainedValue(board: Board, seat: SeatId, value: NamedValue): Check {
  const refused = rulesOn(board, seat).some(
    (rule) => rule.kind === 'values' && !rule.allowed.includes(value),
  );
  return refused ? fail('constraint-value') : ok;
}

/** Whether `wire` is the uncut wire nearest to the `end` of its stand. */
function isStandEnd(board: Board, wire: WireId, end: 'left' | 'right'): boolean {
  const { seat, stand, position } = parseWireId(wire)!;
  const slots = board.stands[seat]?.[stand - 1] ?? [];
  const beyond = end === 'right' ? slots.slice(position) : slots.slice(0, position - 1);
  return beyond.every((slot) => slot.status !== 'uncut');
}

/** Whether `seat`'s constraints let it point at `wire`, a teammate's uncut wire (H, I and J). */
export function checkConstrainedTarget(board: Board, seat: SeatId, wire: WireId): Check {
  for (const rule of rulesOn(board, seat)) {
    if (rule.kind === 'no-info' && slotAt(board, wire)!.slot.info !== null) {
      return fail('constraint-info');
    }
    if (rule.kind === 'end' && isStandEnd(board, wire, rule.end)) return fail('constraint-end');
  }
  return ok;
}

/**
 * Whether `seat`'s constraints let it use an Equipment card, or its own character card
 * (`'character'`): G refuses them all, H the Post-It.
 */
export function checkConstrainedCard(
  board: Board,
  seat: SeatId,
  card: BoardCardId | 'character',
): Check {
  const refused = rulesOn(board, seat).some(
    (rule) => rule.kind === 'no-equipment' || (rule.kind === 'no-info' && card === 'post-it'),
  );
  return refused ? fail('constraint-equipment') : ok;
}

/** The cards a Dual Cut names: its detector, the X or Y Ray. */
function cardsOf(move: DualCutMove): (BoardCardId | 'character')[] {
  const { detector, personal, ray } = move;
  const cards: (BoardCardId | 'character')[] = [];
  if (detector) {
    cards.push(detector === 'double' || personal ? 'character' : DETECTOR_CARDS[detector]);
  }
  if (ray) cards.push(ray.personal ? 'character' : 'x-or-y-ray');
  return cards;
}

/**
 * Whether `seat`'s constraints allow the action `move`, whoever's turn it is; the move must have passed
 * the action's own checks of its wires and values.
 */
export function checkConstraints(board: Board, seat: SeatId, move: ActionMove): Check {
  const rules = rulesOn(board, seat);
  if (rules.length === 0 || move.type === 'reveal-red') return ok;
  if (move.type === 'solo-cut') {
    if (rules.some((rule) => rule.kind === 'no-solo')) return fail('constraint-solo');
    return checkConstrainedValue(board, seat, move.value as NamedValue);
  }
  for (const card of cardsOf(move)) {
    const allowed = checkConstrainedCard(board, seat, card);
    if (!allowed.ok) return allowed;
  }
  for (const value of [move.value, ...(move.ray ? [move.ray.value] : [])]) {
    const allowed = checkConstrainedValue(board, seat, value as NamedValue);
    if (!allowed.ok) return allowed;
  }
  for (const wire of pointedWires(board, move)) {
    const allowed = checkConstrainedTarget(board, seat, wire);
    if (!allowed.ok) return allowed;
  }
  return ok;
}

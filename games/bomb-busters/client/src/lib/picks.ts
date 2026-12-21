// What the player picked on the board (the store's `choices`), turned into moves, and which
// picks are allowed now. Every answer comes from the shared `canActInView`, run on the view.
import {
  canActInView,
  heldOf,
  namedValuesIn,
  slotAt,
  valueOf,
  wiresOf,
  type DualCutMove,
  type NamedValue,
  type SeatId,
  type TableView,
  type WireId,
} from '@bomb-busters/rules';

/**
 * The store's picks by field: `info`, `target`, `value` and `own`; with the Double Detector on
 * (`detector`), `second` is the other wire pointed at, on the same teammate's stand.
 */
export type Choices = Record<string, string>;

/** A value as kept in the choices (`'7'`, `'yellow'`) back into a value. */
export const parseValue = (value: string | undefined): NamedValue | null =>
  value === undefined ? null : value === 'yellow' ? 'yellow' : Number(value);

/** The values the player could name, blue numbers first (lowest first), then yellow. */
export function valuesToName(view: TableView, you: SeatId): NamedValue[] {
  return namedValuesIn(view, you).sort((a, b) =>
    a === 'yellow' ? 1 : b === 'yellow' ? -1 : a - b,
  );
}

/** Every wire of the player's teammates (`canActInView` sorts out the ones out of play). */
const teammateWires = (view: TableView, you: SeatId): string[] =>
  view.seats.filter((seat) => seat !== you).flatMap((seat) => wiresOf(view, seat).map((w) => w.id));

const dualCut = (target: string, value: NamedValue, own: string) =>
  ({ type: 'dual-cut', target, value, own }) as DualCutMove;

/** The player's first wire of `value` in hand (the one cut unless they pick another). */
export const firstOwnOf = (view: TableView, you: SeatId, value: NamedValue): string | null =>
  heldOf(view, you, value)[0]?.id ?? null;

/** The Dual Cut the picks describe, once all three are made (four with the Double Detector). */
export function dualCutOf(choices: Choices): DualCutMove | null {
  const value = parseValue(choices.value);
  if (!choices.target || value === null || !choices.own) return null;
  if (!choices.detector) return dualCut(choices.target, value, choices.own);
  if (!choices.second) return null;
  return {
    ...dualCut(choices.target, value, choices.own),
    detector: 'double',
    second: choices.second as WireId,
  };
}

/** Whether the player's Double Detector is still unused (its toggle may be turned on). */
export const detectorReady = (view: TableView, you: SeatId): boolean =>
  view.phase === 'playing' && view.characters[you]?.used === false && !view.pending;

/** Whether naming `value` could make a Dual Cut (at the picked target, if there is one). */
export function canName(
  view: TableView,
  you: SeatId,
  value: NamedValue,
  choices: Choices,
): boolean {
  const own = firstOwnOf(view, you, value);
  if (!own) return false;
  const targets = choices.target ? [choices.target] : teammateWires(view, you);
  return targets.some((target) => canActInView(view, you, dualCut(target, value, own)));
}

/**
 * Whether a teammate's wire may be pointed at (with the picked value, if there is one). With the
 * Double Detector on and one wire pointed at, another wire is the second one: of the same
 * teammate, and only while no second is pointed at yet.
 */
export function canPoint(view: TableView, you: SeatId, target: string, choices: Choices): boolean {
  const picked = parseValue(choices.value);
  const values = picked === null ? valuesToName(view, you) : [picked];
  const first =
    choices.detector && choices.target && choices.target !== target ? choices.target : null;
  if (first && choices.second && choices.second !== target) return false;
  return values.some((value) => {
    const own = (picked !== null && choices.own) || firstOwnOf(view, you, value);
    if (!own) return false;
    const move: DualCutMove = first
      ? { ...dualCut(first, value, own), detector: 'double', second: target as WireId }
      : dualCut(target, value, own);
    return canActInView(view, you, move);
  });
}

/** The picks after a click on a teammate's wire: point at it, or take it back. */
export function pointAt(choices: Choices, wire: string): Partial<Record<string, string | null>> {
  if (wire === choices.target) return { target: choices.second ?? null, second: null };
  if (wire === choices.second) return { second: null };
  if (choices.detector && choices.target) return { second: wire };
  return { target: wire };
}

/** Whether one of the player's own wires may be the one cut in a Dual Cut. */
export function canPickOwn(view: TableView, you: SeatId, own: string, choices: Choices): boolean {
  const slot = slotAt(view, own)?.slot;
  const value = slot ? valueOf(slot) : null;
  if (value === null || value === 'red') return false;
  const targets = choices.target ? [choices.target] : teammateWires(view, you);
  return targets.some((target) => canActInView(view, you, dualCut(target, value, own)));
}

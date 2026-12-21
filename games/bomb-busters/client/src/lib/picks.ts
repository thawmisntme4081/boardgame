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
} from '@bomb-busters/rules';

/** The store's picks by field: `info`, `target`, `value` and `own`. */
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

/** The Dual Cut the picks describe, once all three are made. */
export function dualCutOf(choices: Choices): DualCutMove | null {
  const value = parseValue(choices.value);
  if (!choices.target || value === null || !choices.own) return null;
  return dualCut(choices.target, value, choices.own);
}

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

/** Whether a teammate's wire may be pointed at (with the picked value, if there is one). */
export function canPoint(view: TableView, you: SeatId, target: string, choices: Choices): boolean {
  const picked = parseValue(choices.value);
  const values = picked === null ? valuesToName(view, you) : [picked];
  return values.some((value) => {
    const own = (picked !== null && choices.own) || firstOwnOf(view, you, value);
    return !!own && canActInView(view, you, dualCut(target, value, own));
  });
}

/** Whether one of the player's own wires may be the one cut in a Dual Cut. */
export function canPickOwn(view: TableView, you: SeatId, own: string, choices: Choices): boolean {
  const slot = slotAt(view, own)?.slot;
  const value = slot ? valueOf(slot) : null;
  if (value === null || value === 'red') return false;
  const targets = choices.target ? [choices.target] : teammateWires(view, you);
  return targets.some((target) => canActInView(view, you, dualCut(target, value, own)));
}

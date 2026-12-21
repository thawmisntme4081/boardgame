// What the player picked on the board (the store's `choices`), turned into moves, and which
// picks are allowed now. Every answer comes from the shared `canActInView`, run on the view.
import {
  canActInView,
  heldOf,
  namedValuesIn,
  parseWireId,
  slotAt,
  valueOf,
  wiresOf,
  type DetectorKind,
  type DualCutMove,
  type NamedValue,
  type SeatId,
  type TableView,
  type WireId,
} from '@bomb-busters/rules';

/**
 * The store's picks by field: `info`, `target`, `value` and `own`; with a detector on
 * (`detector`: `double`, `triple` or `super`), `second` and `third` are the other wires pointed at,
 * on the same teammate's stand (the Super Detector needs only `target`, any wire of the stand);
 * with the X or Y Ray on (`ray`), `rayValue` and `rayOwn` are the second value and the player's
 * own wire of it; `swap` is the wire given back to a Walkie-Talkies offer.
 */
export type Choices = Record<string, string>;

/** A value as kept in the choices (`'7'`, `'yellow'`) back into a value. */
export const parseValue = (value: string | undefined): NamedValue | null =>
  value === undefined ? null : value === 'yellow' ? 'yellow' : Number(value);

/** The detector the picks use (any other set value, as an older `'1'`, is the Double Detector). */
export function detectorOf(choices: Choices): DetectorKind | null {
  const detector = choices.detector;
  if (!detector) return null;
  return detector === 'triple' || detector === 'super' ? detector : 'double';
}

/** How many wires the player points at with `detector` (the Super Detector: one, for its stand). */
export const wiresFor = (detector: DetectorKind | null): number =>
  detector === 'double' ? 2 : detector === 'triple' ? 3 : 1;

/** The wires pointed at so far, in the order pointed (no more than the detector needs). */
export const pointedOf = (choices: Choices): string[] =>
  [choices.target, choices.second, choices.third]
    .filter((wire): wire is string => !!wire)
    .slice(0, wiresFor(detectorOf(choices)));

/** The Triple and Super Detectors may not name yellow. */
const noYellow = (detector: DetectorKind | null): boolean =>
  detector === 'triple' || detector === 'super';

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

/**
 * The Dual Cut on `wires` (in the order pointed) with the detector, once every wire it needs is
 * pointed at; `null` before.
 */
function pointing(
  detector: DetectorKind | null,
  wires: readonly string[],
  value: NamedValue,
  own: string,
): DualCutMove | null {
  if (wires.length !== wiresFor(detector) || !wires[0]) return null;
  const move = dualCut(wires[0], value, own);
  if (!detector) return move;
  return {
    ...move,
    detector,
    ...(wires[1] && { second: wires[1] as WireId }),
    ...(wires[2] && { third: wires[2] as WireId }),
  };
}

/** The X or Y Ray's part of the picks, once both its value and own wire are picked. */
function rayOf(choices: Choices): DualCutMove['ray'] | null {
  const value = parseValue(choices.rayValue);
  return value !== null && choices.rayOwn ? { value, own: choices.rayOwn as WireId } : null;
}

/** The Dual Cut the picks describe, once all are made (the detector's wires, the ray's value). */
export function dualCutOf(choices: Choices): DualCutMove | null {
  const value = parseValue(choices.value);
  if (!choices.target || value === null || !choices.own) return null;
  const move = pointing(detectorOf(choices), pointedOf(choices), value, choices.own);
  if (!move) return null;
  if (!choices.ray) return move;
  const ray = rayOf(choices);
  return ray ? { ...move, ray } : null;
}

/** Whether the player's Double Detector is still unused (its toggle may be turned on). */
export const detectorReady = (view: TableView, you: SeatId): boolean =>
  view.phase === 'playing' && view.characters[you]?.used === false && !view.pending;

/**
 * Whether naming `value` could make a Dual Cut (at the wires pointed at, if they are all
 * pointed at; at the first one, or any teammate's wire, before).
 */
export function canName(
  view: TableView,
  you: SeatId,
  value: NamedValue,
  choices: Choices,
): boolean {
  const own = firstOwnOf(view, you, value);
  if (!own) return false;
  const detector = detectorOf(choices);
  if (noYellow(detector) && value === 'yellow') return false;
  if (choices.ray && parseValue(choices.rayValue) === value) return false;
  const full = pointing(detector, pointedOf(choices), value, own);
  if (full) {
    const ray = choices.ray ? rayOf(choices) : null;
    return canActInView(view, you, ray ? { ...full, ray } : full);
  }
  const targets = choices.target ? [choices.target] : teammateWires(view, you);
  return targets.some((target) => canActInView(view, you, dualCut(target, value, own)));
}

/** Whether `value` may be the X or Y Ray's second value (held, not the first, no yellow with a
 * Triple or Super Detector); with the whole cut picked, the full move must pass. */
export function canNameRay(
  view: TableView,
  you: SeatId,
  value: NamedValue,
  choices: Choices,
): boolean {
  const own = firstOwnOf(view, you, value);
  if (!own || parseValue(choices.value) === value) return false;
  if (noYellow(detectorOf(choices)) && value === 'yellow') return false;
  const cut = dualCutOf({ ...choices, rayValue: String(value), rayOwn: own });
  return cut ? canActInView(view, you, cut) : true;
}

/**
 * Whether a teammate's wire may be pointed at (with the picked value, if there is one). With a
 * detector that needs several wires, the other wires are of the same teammate, and only until
 * all are pointed at; the last one makes the whole move, which must pass.
 */
export function canPoint(view: TableView, you: SeatId, target: string, choices: Choices): boolean {
  const detector = detectorOf(choices);
  const need = wiresFor(detector);
  const pointed = pointedOf(choices);
  if (pointed.includes(target)) return true;
  if (need > 1 && pointed.length >= need) return false;
  if (need > 1 && pointed.length > 0) {
    if (parseWireId(pointed[0]!)?.seat !== parseWireId(target)?.seat) return false;
  }
  const picked = parseValue(choices.value);
  const values = (picked === null ? valuesToName(view, you) : [picked]).filter(
    (value) => !(noYellow(detector) && value === 'yellow'),
  );
  return values.some((value) => {
    const own = (picked !== null && choices.own) || firstOwnOf(view, you, value);
    if (!own) return false;
    const wires = need > 1 ? [...pointed, target] : [target];
    const move = pointing(detector, wires, value, own) ?? dualCut(target, value, own);
    return canActInView(view, you, move);
  });
}

/**
 * The picks after a click on a teammate's wire: point at it, or take it back. Only the fields
 * that change are returned (`null` removes one).
 */
export function pointAt(choices: Choices, wire: string): Partial<Record<string, string | null>> {
  const need = wiresFor(detectorOf(choices));
  const pointed = pointedOf(choices);
  const next = pointed.includes(wire)
    ? pointed.filter((w) => w !== wire)
    : need > 1 && pointed.length > 0 && pointed.length < need
      ? [...pointed, wire]
      : [wire];
  const changes: Partial<Record<string, string | null>> = {};
  (['target', 'second', 'third'] as const).forEach((field, i) => {
    const before = choices[field] ?? null;
    const after = next[i] ?? null;
    if (before !== after) changes[field] = after;
  });
  return changes;
}

/** Whether one of the player's own wires may be the one cut in a Dual Cut. */
export function canPickOwn(view: TableView, you: SeatId, own: string, choices: Choices): boolean {
  const slot = slotAt(view, own)?.slot;
  const value = slot ? valueOf(slot) : null;
  if (value === null || value === 'red') return false;
  if (noYellow(detectorOf(choices)) && value === 'yellow') return false;
  const targets = choices.target ? [choices.target] : teammateWires(view, you);
  return targets.some((target) => canActInView(view, you, dualCut(target, value, own)));
}

/**
 * The picks after a click on one of the player's own wires: it names its value and is the wire
 * cut for it; with the X or Y Ray on, a wire of the second value (or a new value once the first
 * is named) goes to the ray.
 */
export function ownPick(choices: Choices, wire: string, value: NamedValue): Record<string, string> {
  const named = String(value);
  if (choices.ray) {
    if (choices.value === named) return { own: wire };
    if (choices.rayValue === named) return { rayOwn: wire };
    if (choices.value && !choices.rayValue) return { rayValue: named, rayOwn: wire };
  }
  return { value: named, own: wire };
}

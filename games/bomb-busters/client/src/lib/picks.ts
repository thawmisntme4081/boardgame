// What the player picked on the board (the store's `choices`), turned into moves, and which
// picks are allowed now. Every answer comes from the shared `canActInView`, run on the view.
import {
  BLUE_VALUES,
  CUT_FOUR_WIRES,
  CUT_REDS_WIRES,
  blindMayBe,
  blindWireOf,
  canActInView,
  checkConstrainedCard,
  checkConstrainedValue,
  handOf,
  hasTripwires,
  heldOf,
  ignoresEquipment,
  infoChoices,
  namedValuesIn,
  parseWireId,
  slotAt,
  speedValues,
  valueOf,
  wiresOf,
  xWireLocked,
  xWiresOn,
  yellowShotDue,
  yellowsLeft,
  type DetectorKind,
  type AnswerMove,
  type DualCutMove,
  type PendingDetector,
  type CutFourMove,
  type CutRedsMove,
  type CutYellowsMove,
  type NamedValue,
  type PlaceInfoMove,
  type PointTripwireMove,
  type PutInfoMove,
  type SeatId,
  type TableView,
  type WireId,
} from '@bomb-busters/rules';

/**
 * The store's picks by field: `info`, `target`, `value` and `own`; with a detector on
 * (`detector`: `double`, `triple` or `super`), `second` and `third` are the other wires pointed at,
 * on the same teammate's stand (the Super Detector needs only `target`, any wire of the stand);
 * `personal` and `rayPersonal`: the Triple Detector or the X or Y Ray is the player's own character
 * card, not the Equipment card (missions 31 on);
 * with the X or Y Ray on (`ray`), `rayValue` and `rayOwn` are the second value and the player's
 * own wire of it; `clue` and `rayClue` are the clue cards the values are named with (mission 25),
 * none for a number said aloud; `swap` is the wire given back to a Walkie-Talkies offer; `sure` is the
 * action with the flipped wire that waits for its confirmation (mission 38); `tripwire` is on while the player
 * picks a teammate's tripwire, `tripwireAt` the wire picked (mission 41); `act` is the cut wires picked for
 * mission 42's Magician or Juggler (`lib/circus.ts`).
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

/** The wires with an X token in front of them (missions 20 and 35; none elsewhere). */
export const xWiresOf = (view: TableView): readonly WireId[] => xWiresOn(view);

/** The Triple and Super Detectors may not name yellow. */
const noYellow = (detector: DetectorKind | null): boolean =>
  detector === 'triple' || detector === 'super';

/** The values the player could name, blue numbers first (lowest first), then yellow. */
export function valuesToName(view: TableView, you: SeatId): NamedValue[] {
  return namedValuesIn(view, you).sort((a, b) =>
    a === 'yellow' ? 1 : b === 'yellow' ? -1 : a - b,
  );
}

/** Whether the player's own wire picked is their flipped one (mission 38), whose value they do not see. */
export const flippedIsOwn = (view: TableView, you: SeatId, choices: Choices): boolean =>
  !!choices.own && choices.own === blindWireOf(view, you)?.wire;

/** The values the flipped wire may still have, as far as the player knows, in the same order. */
export const flippedValues = (view: TableView, you: SeatId): NamedValue[] =>
  [...BLUE_VALUES, 'yellow' as const].filter((value) => blindMayBe(view, you, value));

/** The wire cut for `value`: the flipped one while it is picked, else the first of the value. */
const ownFor = (view: TableView, you: SeatId, value: NamedValue, choices: Choices) =>
  flippedIsOwn(view, you, choices) ? choices.own! : firstOwnOf(view, you, value);

/** Every wire of the player's teammates (`canActInView` sorts out the ones out of play). */
const teammateWires = (view: TableView, you: SeatId): string[] =>
  view.seats.filter((seat) => seat !== you).flatMap((seat) => wiresOf(view, seat).map((w) => w.id));

const dualCut = (target: string, value: NamedValue, own: string) =>
  ({ type: 'dual-cut', target, value, own }) as DualCutMove;

/**
 * The player's first wire of `value` in hand (the one cut unless they pick another), not an X wire that
 * may not be cut yet while they hold another (mission 35).
 */
export function firstOwnOf(view: TableView, you: SeatId, value: NamedValue): string | null {
  const held = heldOf(view, you, value).map(({ id }) => id);
  return held.find((id) => !xWireLocked(view, id)) ?? held[0] ?? null;
}

/**
 * The Dual Cut on `wires` (in the order pointed) with the detector, once every wire it needs is
 * pointed at; `null` before.
 */
function pointing(
  choices: Choices,
  wires: readonly string[],
  value: NamedValue,
  own: string,
): DualCutMove | null {
  const detector = detectorOf(choices);
  if (wires.length !== wiresFor(detector) || !wires[0]) return null;
  const move = dualCut(wires[0], value, own);
  if (!detector) return move;
  return {
    ...move,
    detector,
    ...(choices.personal && { personal: true as const }),
    ...(wires[1] && { second: wires[1] as WireId }),
    ...(wires[2] && { third: wires[2] as WireId }),
  };
}

/** The X or Y Ray's part of the picks, once both its value and own wire are picked. */
function rayOf(choices: Choices): DualCutMove['ray'] | null {
  const value = parseValue(choices.rayValue);
  return value !== null && choices.rayOwn
    ? {
        value,
        own: choices.rayOwn as WireId,
        ...(choices.rayClue && { clue: choices.rayClue }),
        ...(choices.rayPersonal && { personal: true as const }),
      }
    : null;
}

/** The Dual Cut the picks describe, once all are made (the detector's wires, the ray's value). */
export function dualCutOf(choices: Choices): DualCutMove | null {
  const value = parseValue(choices.value);
  if (!choices.target || value === null || !choices.own) return null;
  const plain = pointing(choices, pointedOf(choices), value, choices.own);
  if (!plain) return null;
  // Mission 25: a value named with a clue card is silent; without one it is said aloud.
  const move = choices.clue ? { ...plain, clue: choices.clue } : plain;
  if (!choices.ray) return move;
  const ray = rayOf(choices);
  return ray ? { ...move, ray } : null;
}

/**
 * Whether the player's Double Detector is still unused (its toggle may be turned on) and no Constraint
 * card forbids it (G).
 */
export const detectorReady = (view: TableView, you: SeatId): boolean =>
  view.phase === 'playing' &&
  view.characters[you]?.used === false &&
  view.characters[you]?.equipment === 'double-detector' &&
  checkConstrainedCard(view, you, 'character').ok &&
  !view.pending;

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
  const own = ownFor(view, you, value, choices);
  if (!own) return false;
  const detector = detectorOf(choices);
  if (noYellow(detector) && value === 'yellow') return false;
  if (choices.ray && parseValue(choices.rayValue) === value) return false;
  const full = pointing(choices, pointedOf(choices), value, own);
  if (full) {
    const ray = choices.ray ? rayOf(choices) : null;
    return canActInView(view, you, ray ? { ...full, ray } : full);
  }
  const targets = (choices.target ? [choices.target] : teammateWires(view, you)).filter(
    (target) => !(detector && ignoresEquipment(view, target as WireId)),
  );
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
  // Mission 30's three Number cards: both values must be theirs.
  if (speedValues(view)?.includes(value as number) === false) return false;
  // Mission 41: nobody names a tripwire.
  if (value === 'yellow' && hasTripwires(view)) return false;
  // Constraint cards A to F: both values must be allowed.
  if (!checkConstrainedValue(view, you, value).ok) return false;
  // Mission 35: an X wire waits for the 4 yellow wires.
  if (xWireLocked(view, own as WireId)) return false;
  const others = { ...choices };
  delete others.rayClue;
  const cut = dualCutOf({ ...others, rayValue: String(value), rayOwn: own });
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
  // An X wire ignores Equipment: the detectors and the Ray may not point at it, while a plain
  // Dual Cut may.
  if ((detector || choices.ray) && ignoresEquipment(view, target as WireId)) return false;
  if (need > 1 && pointed.length >= need) return false;
  if (need > 1 && pointed.length > 0) {
    if (parseWireId(pointed[0]!)?.seat !== parseWireId(target)?.seat) return false;
  }
  const picked = parseValue(choices.value);
  const flipped = flippedIsOwn(view, you, choices);
  const values = (
    picked !== null ? [picked] : flipped ? flippedValues(view, you) : valuesToName(view, you)
  ).filter((value) => !(noYellow(detector) && value === 'yellow'));
  // Mission 38: a player who sees no value to name may still cut with their flipped wire.
  if (picked === null && !flipped && !detector && !choices.ray) {
    if (canCutFlipped(view, you, [target])) return true;
  }
  return values.some((value) => {
    const own = (picked !== null && choices.own) || ownFor(view, you, value, choices);
    if (!own) return false;
    const wires = need > 1 ? [...pointed, target] : [target];
    const move = pointing(choices, wires, value, own) ?? dualCut(target, value, own);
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

/** Whether a Dual Cut of one of `targets` with the player's flipped wire is allowed, for some value. */
function canCutFlipped(view: TableView, you: SeatId, targets: readonly string[]): boolean {
  const flipped = blindWireOf(view, you)?.wire;
  if (!flipped) return false;
  return flippedValues(view, you).some((value) =>
    targets.some((target) => canActInView(view, you, dualCut(target, value, flipped))),
  );
}

/**
 * The picks after a click on the player's flipped wire (mission 38): it is the wire cut, for the value
 * already named if it may be one; clicked again, the first wire of that value is back.
 */
export function flippedPick(
  view: TableView,
  you: SeatId,
  choices: Choices,
): Record<string, string | null> {
  const value = parseValue(choices.value);
  if (flippedIsOwn(view, you, choices)) {
    const own = value === null ? null : firstOwnOf(view, you, value);
    return own ? { own } : { own: null, value: null };
  }
  const own = blindWireOf(view, you)!.wire;
  const keep = value !== null && canName(view, you, value, { ...choices, own });
  return { own, ...(!keep && { value: null }) };
}

/** Whether one of the player's own wires may be the one cut in a Dual Cut. */
export function canPickOwn(view: TableView, you: SeatId, own: string, choices: Choices): boolean {
  if (own === blindWireOf(view, you)?.wire) {
    if (detectorOf(choices) || choices.ray) return false;
    return canCutFlipped(view, you, choices.target ? [choices.target] : teammateWires(view, you));
  }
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

/** The setup Info token's move for a wire (and a fake token's value), if the rules allow it now. */
export function infoMoveOf(
  view: TableView,
  you: SeatId,
  wire: string,
  value?: number,
): PlaceInfoMove | null {
  const move: PlaceInfoMove = {
    type: 'place-info',
    wire: wire as WireId,
    ...(value !== undefined && { value }),
  };
  return canActInView(view, you, move) ? move : null;
}

/**
 * Whether the setup token may go in front of this wire: a true token on the wire as it is, a fake
 * one (a seat whose tokens are fake, `fake`) when some value is allowed after it.
 */
export function canPlaceInfoOn(view: TableView, you: SeatId, wire: string, fake: boolean): boolean {
  return fake
    ? BLUE_VALUES.some((value) => infoMoveOf(view, you, wire, value) !== null)
    : infoMoveOf(view, you, wire) !== null;
}

/** Whether mission 41's "Point at a tripwire" is being picked. */
export const tripwireOn = (choices: Choices): boolean => choices.tripwire === '1';

/** Mission 41's special action the picks describe, once a wire is picked. */
export const pointTripwireOf = (choices: Choices): PointTripwireMove | null =>
  tripwireOn(choices) && choices.tripwireAt
    ? { type: 'point-tripwire', wire: choices.tripwireAt as WireId }
    : null;

/** Whether `wire` may be pointed at as a tripwire now. */
export const canPointTripwire = (view: TableView, you: SeatId, wire: string): boolean =>
  canActInView(view, you, { type: 'point-tripwire', wire: wire as WireId });

/** Whether "Point at a tripwire" is possible at all now. */
export const canStartTripwire = (view: TableView, you: SeatId): boolean =>
  teammateWires(view, you).some((wire) => canPointTripwire(view, you, wire));

/**
 * Mission 39 after its special action: the token `wire` would get, of its own value, if that is one of the
 * player's Number cards and the rules allow it now.
 */
export function putInfoOf(view: TableView, you: SeatId, wire: WireId): PutInfoMove | null {
  const found = slotAt(view, wire);
  const value = found && valueOf(found.slot);
  if (typeof value !== 'number') return null;
  const move: PutInfoMove = { type: 'put-info', value, wire };
  return canActInView(view, you, move) ? move : null;
}

/** Whether the "Cut the 4 wires" of missions 23 and 39 is being picked (`cutFour`). */
export const cutFourOn = (choices: Choices): boolean => choices.cutFour === '1';

/**
 * Whether a special action that taps wires on any stand is being picked: "Cut the 3 red wires"
 * (mission 13, `cutReds`) or "Cut the 4 wires" (missions 23 and 39, `cutFour`); the picks are `reds`.
 */
export const cutRedsOn = (choices: Choices): boolean =>
  choices.cutReds === '1' || cutFourOn(choices);

/**
 * Whether the player owes mission 30's yellow shot: taps on any stand pick its wires (`reds`), with
 * nothing to switch on, since nothing else may be done.
 */
export const yellowShotOn = (view: TableView, you: SeatId | null): boolean =>
  view.phase === 'playing' && you !== null && view.turn === you && yellowShotDue(view);

/**
 * Whether a tap on a teammate's tile is the mute expert's signal (mission 30): always out of turn;
 * on their own turn, where it also aims the Dual Cut, once "Point at a tile" is on (`signal`).
 */
export const pingOn = (view: TableView, you: SeatId | null, choices: Choices): boolean =>
  view.phase === 'playing' &&
  you !== null &&
  view.missionData.speed?.mute === you &&
  (view.turn !== you || choices.signal === '1');

/** The wires picked for the special action, in the order picked. */
export const redsOf = (choices: Choices): string[] =>
  choices.reds ? choices.reds.split(',').filter(Boolean) : [];

/** The `reds` pick after a click on `wire`: added, or taken back. */
export function toggleRed(choices: Choices, wire: string): string | null {
  const reds = redsOf(choices);
  const next = reds.includes(wire) ? reds.filter((w) => w !== wire) : [...reds, wire];
  return next.length > 0 ? next.join(',') : null;
}

/** Whether an uncut wire (on any stand) may be picked now for the special action. */
export function canPickRed(view: TableView, wire: string, choices: Choices): boolean {
  const shot = yellowShotDue(view);
  if (!(shot || cutRedsOn(choices)) || slotAt(view, wire)?.slot.status !== 'uncut') return false;
  const count = shot ? yellowsLeft(view) : cutFourOn(choices) ? CUT_FOUR_WIRES : CUT_REDS_WIRES;
  return redsOf(choices).includes(wire) || redsOf(choices).length < count;
}

/** The special action the picks describe, once 3 wires are picked. */
export const cutRedsOf = (choices: Choices): CutRedsMove | null => {
  const wires = redsOf(choices);
  return !cutFourOn(choices) && wires.length === CUT_REDS_WIRES
    ? { type: 'cut-reds', wires: wires as WireId[] }
    : null;
};

/** The "Cut the 4 wires" the picks describe, once 4 wires are picked. */
export const cutFourOf = (choices: Choices): CutFourMove | null => {
  const wires = redsOf(choices);
  return cutFourOn(choices) && wires.length === CUT_FOUR_WIRES
    ? { type: 'cut-four', wires: wires as WireId[] }
    : null;
};

/** Mission 30's yellow shot, once as many wires are picked as there are yellow wires left. */
export const cutYellowsOf = (view: TableView, choices: Choices): CutYellowsMove | null => {
  const wires = redsOf(choices);
  return yellowShotDue(view) && wires.length === yellowsLeft(view)
    ? { type: 'cut-yellows', wires: wires as WireId[] }
    : null;
};

/** Whether "Cut the 4 wires" is possible at all now (asked of the rules with any 4 wires). */
export function canStartCutFour(view: TableView, you: SeatId): boolean {
  const wires = view.seats.flatMap((seat) => handOf(view, seat).map(({ id }) => id));
  return (
    wires.length >= CUT_FOUR_WIRES &&
    canActInView(view, you, { type: 'cut-four', wires: wires.slice(0, CUT_FOUR_WIRES) })
  );
}

/** Whether the special action is possible at all now (asked of the rules with any 3 wires). */
export function canStartCutReds(view: TableView, you: SeatId): boolean {
  const wires = view.seats.flatMap((seat) => handOf(view, seat).map(({ id }) => id));
  return (
    wires.length >= CUT_REDS_WIRES &&
    canActInView(view, you, { type: 'cut-reds', wires: wires.slice(0, CUT_REDS_WIRES) })
  );
}

/**
 * The answers a detector's asked teammate may give by tapping `wire` on their own stand: one
 * move (`choose-cut` or `choose-info`), or one per named value when the answer also needs a value
 * (mission 17's Rhett). Empty when the wire may not be chosen.
 */
export function answerMovesFor(
  view: TableView,
  you: SeatId,
  pending: PendingDetector,
  wire: WireId,
): AnswerMove[] {
  const prompt = pending.seat === you ? pending.prompt : undefined;
  if (!prompt || !pending.wires.includes(wire)) return [];
  const values = (prompt === 'choose-info' && infoChoices(view, pending)) || null;
  const moves: AnswerMove[] = values
    ? values.map((value) => ({ type: 'choose-info', wire, value }))
    : [{ type: prompt, wire }];
  return moves.filter((move) => canActInView(view, you, move));
}

/** Mission 22's picks of setup tokens (`negatives`, the values in the order picked). */
export const negativesOf = (choices: Choices): NamedValue[] =>
  choices.negatives
    ? choices.negatives
        .split(',')
        .filter(Boolean)
        .map((value) => parseValue(value)!)
    : [];

/** The `negatives` pick after a click on `value`: added (up to `count`), or taken back. */
export function toggleNegative(choices: Choices, value: NamedValue, count: number): string | null {
  const picked = negativesOf(choices);
  const next = picked.includes(value)
    ? picked.filter((v) => v !== value)
    : picked.length < count
      ? [...picked, value]
      : picked;
  return next.length > 0 ? next.join(',') : null;
}

/** The setup move the picks describe, once all the tokens are picked. */
export const placeNegativesOf = (
  choices: Choices,
  count: number,
): { type: 'place-negatives'; values: NamedValue[] } | null => {
  const values = negativesOf(choices);
  return count > 0 && values.length === count ? { type: 'place-negatives', values } : null;
};

/** The token round of mission 22 (`gift`) or 27 (`line`) while it runs, and who is awaited. */
export interface TokenRound {
  kind: 'gift' | 'line';
  /** The seat that must answer, and how: choose a token to give or take, or place one. */
  seat: SeatId;
  step: 'choose' | 'place';
  /** The token to place, during the `place` step. */
  value: NamedValue | null;
  /** Who chose the token to place (mission 22: the player on the receiver's right). */
  by: SeatId | null;
  /** Mission 27's line, faceup (empty in mission 22). */
  line: NamedValue[];
}

/** The round of tokens running now, or `null` (public data: it reads the same for every seat). */
export function tokenRoundOf(view: TableView): TokenRound | null {
  const gift = view.missionData['token-gift'];
  const line = view.missionData['token-line'];
  const kind = gift ? 'gift' : line ? 'line' : null;
  const data = gift ?? line;
  if (!kind || !data?.started) return null;
  const faceup = line?.line ?? [];
  if (data.placing) {
    const { seat, by, value } = data.placing;
    return { kind, seat, step: 'place', value, by, line: faceup };
  }
  const next = data.choosing[0];
  return next ? { kind, seat: next, step: 'choose', value: null, by: null, line: faceup } : null;
}

// The Constraint cards on the table (missions 31 on), as the client shows them: who holds which, and
// why a value, a wire, a card or the Solo Cut is off because of the player's own. Every answer comes
// from the shared rules, run on the view (`constraints.ts` in the rules).
import {
  canActInView,
  checkConstrainedCard,
  checkConstrainedTarget,
  checkConstrainedValue,
  checkMove,
  checkSoloCutRule,
  constraintsOf,
  isBlind,
  linkPairOf,
  missionCheckEquipment,
  pointedWires,
  sharedConstraintOf,
  xWireLocked,
  xWiresLocked,
  type BoardCardId,
  type Check,
  type ConstraintId,
  type ConstraintReplacement,
  type DualCutMove,
  type NamedValue,
  type PerSeat,
  type SeatId,
  type TableView,
  type WireId,
} from '@bomb-busters/rules';
import { t } from '../i18n';
import { errorText } from '../messages';
import { detectorOf, type Choices } from './picks';

/** A Constraint card in front of its holder. */
export interface HeldConstraint {
  /** `null`: a card the viewer does not know (a teammate's, mission 34). */
  id: ConstraintId | null;
  /** Turned facedown for good, so it binds nobody (mission 31), or not known to the viewer. */
  facedown: boolean;
  /** The viewer's own card, which does not bind them (mission 34, not the weakest link). */
  idle?: true;
}

/** The Constraint cards in play, by who they bind. */
export interface ConstraintsShown {
  /** The cards binding everyone: drawn once, above the stands. */
  shared: ConstraintId[];
  /** Each other card, in front of its holder. */
  held: PerSeat<HeldConstraint[]>;
}

/** `seat`'s own card, once it lies facedown. */
function facedownOf(view: TableView, seat: SeatId): HeldConstraint[] {
  const data = view.missionData['constraint-choice'];
  const id = data?.flipped.includes(seat) ? data.cards[seat] : undefined;
  return id ? [{ id, facedown: true }] : [];
}

/**
 * Mission 34's facedown cards: a card nobody else knows in front of each expert, but the viewer's own,
 * drawn faceup for them (the weakest link's binds them, so `constraintsOf` gives it already).
 */
function hiddenOf(view: TableView, seat: SeatId): HeldConstraint[] {
  const data = view.missionData['weakest-link'];
  if (!data || data.found) return [];
  const own = linkPairOf(view, seat);
  if (!own) return [{ id: null, facedown: true }];
  return own.weakest ? [] : [{ id: own.constraint, facedown: false, idle: true }];
}

/** Each card exists once, so one that binds every seat is a shared one. */
export function constraintsShown(view: TableView): ConstraintsShown {
  const bySeat = view.seats.map((seat) => [seat, constraintsOf(view, seat)] as const);
  const shared = (bySeat[0]?.[1] ?? []).filter((id) => bySeat.every(([, ids]) => ids.includes(id)));
  return {
    shared,
    held: Object.fromEntries(
      bySeat.map(([seat, ids]) => [
        seat,
        [
          ...ids.filter((id) => !shared.includes(id)).map((id) => ({ id, facedown: false })),
          ...facedownOf(view, seat),
          ...hiddenOf(view, seat),
        ],
      ]),
    ),
  };
}

/** Why the shared card was replaced, and by which one, in words (missions 32 and 37). */
export function replacementLine({ reason, from, to, value, skull }: ConstraintReplacement): string {
  if (skull) return t('constraints.why.skull');
  const why =
    reason === 'cut'
      ? t('constraints.why.cut', { from, value })
      : t(`constraints.why.${reason}`, { from });
  return `${why} ${to ? t('constraints.next', { to }) : t('constraints.none')}`;
}

/** The replacements of the shared card since `before`, but the Captain's own (the last action). */
export const newReplacements = (view: TableView, before: TableView): ConstraintReplacement[] =>
  (sharedConstraintOf(view)?.replaced ?? [])
    .slice(sharedConstraintOf(before)?.replaced.length ?? 0)
    .filter(({ reason }) => reason !== 'captain');

/** The text of a refusal that comes from a Constraint card, else `undefined`. */
const reasonOf = (check: Check): string | undefined =>
  !check.ok && check.reason.startsWith('constraint-') ? errorText(check.reason) : undefined;

/** Why the player's Constraint card forbids naming `value`, if it does. */
export const valueRefusal = (view: TableView, you: SeatId, value: NamedValue) =>
  reasonOf(checkConstrainedValue(view, you, value));

/**
 * Why it forbids an Equipment card, or the player's own character card (`'character'`); for the Stabilizer,
 * also why the mission does (missions 14, 28 and 38).
 */
export function cardRefusal(
  view: TableView,
  you: SeatId,
  card: BoardCardId | 'character',
): string | undefined {
  const constrained = reasonOf(checkConstrainedCard(view, you, card));
  if (constrained || card !== 'stabilizer') return constrained;
  const mission = missionCheckEquipment(view, you, { type: 'use-equipment', card, params: {} });
  return mission.ok ? undefined : errorText(mission.reason);
}

/**
 * Why `wire` may not be pointed at: an X wire that waits for the yellow wires (mission 35), the flipped
 * wire of a teammate (mission 38), or the
 * player's Constraint card (with the Super Detector: for any wire of its stand).
 */
export function wireRefusal(
  view: TableView,
  you: SeatId,
  wire: WireId,
  choices: Choices,
): string | undefined {
  if (xWireLocked(view, wire)) return errorText('x-wire-locked');
  if (isBlind(view, wire)) return errorText('flipped-wire');
  const pointed =
    detectorOf(choices) === 'super'
      ? pointedWires(view, { detector: 'super', target: wire } as DualCutMove)
      : [wire];
  for (const id of pointed) {
    const reason = reasonOf(checkConstrainedTarget(view, you, id));
    if (reason) return reason;
  }
  return undefined;
}

/** Why it leaves the player no Solo Cut among `values` (nothing when one is allowed). */
export function soloRefusal(
  view: TableView,
  you: SeatId,
  values: readonly NamedValue[],
): string | undefined {
  const moves = values.map((value) => ({ type: 'solo-cut', value }) as const);
  if (moves.some((move) => canActInView(view, you, move))) return undefined;
  // Mission 35: the player holds every wire left of a value, but one is an X wire that must wait.
  if (xWiresLocked(view) && moves.some((move) => checkSoloCutRule(view, you, move).ok)) {
    return errorText('x-wire-locked');
  }
  return moves.map((move) => reasonOf(checkMove(view, you, move))).find((reason) => reason);
}

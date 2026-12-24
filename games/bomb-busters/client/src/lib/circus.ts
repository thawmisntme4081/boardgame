// Mission 42's show in words and picks (module `circus`), read from the view's open data and nothing
// else: the event on, the line of what an event did (the panel's and the toast's), and the cut wires the
// expert awaited picks for the Magician and the Juggler (the Knife Thrower's taps send at once).
import {
  actsOf,
  canActInView,
  clockwiseFrom,
  type CircusAct,
  type CircusOn,
  type CircusResult,
  type JuggleMove,
  type MagicMove,
  type SeatId,
  type TableView,
  type WireId,
} from '@bomb-busters/rules';
import type { SeatPresence } from '@platform/ui/game';
import { t } from '../i18n';
import type { Choices } from './picks';
import { seatName } from './text';

/** The event on now (no wire may be cut), or `null`. */
export const circusOn = (view: TableView): CircusOn | null =>
  view.phase === 'playing' ? (view.missionData.circus?.on ?? null) : null;

/** The move an event awaits, and from whom, or `null`. */
export function circusAwaited(view: TableView): { seat: SeatId; act: CircusAct['type'] } | null {
  const on = circusOn(view);
  return on?.awaits ? { seat: on.seat, act: on.awaits } : null;
}

/** The act `you` owe the event on now, or `null`. */
export function actOf(view: TableView, you: SeatId | null): CircusAct['type'] | null {
  const awaited = circusAwaited(view);
  return awaited && awaited.seat === you ? awaited.act : null;
}

/** Whether `you` must keep their eyes closed: the Magician is choosing a pair, and it is not you. */
export function eyesClosed(view: TableView, you: SeatId | null): boolean {
  const awaited = circusAwaited(view);
  return awaited?.act === 'magic' && awaited.seat !== you;
}

/** What the show did since `before`, cues included. */
export const newResults = (view: TableView, before: TableView): CircusResult[] =>
  view.missionData.circus?.results.slice(before.missionData.circus?.results.length ?? 0) ?? [];

/** Whether the stands moved since `before`: a wire's id no longer names the same wire. */
export const standsMoved = (view: TableView, before: TableView): boolean =>
  newResults(view, before).some((result) => result.side !== undefined);

/** What an event did, in one line. */
export function resultLine(
  view: TableView,
  presence: SeatPresence | null,
  result: CircusResult,
): string {
  const line = eventLine(view, presence, result);
  return result.canceled
    ? `${t('speed.stop.canceled', { name: seatName(presence, result.canceled) })} ${line}`
    : line;
}

function eventLine(
  view: TableView,
  presence: SeatPresence | null,
  { kind, seat, side, passed, check }: CircusResult,
): string {
  const name = seatName(presence, seat);
  switch (kind) {
    case 'magician':
    case 'juggler':
    case 'knife-thrower':
      return t(passed ? `circus.passed.${kind}` : `circus.act.${kind}`, { name });
    case 'tamer':
    case 'hop':
      return t(`circus.${kind}.${side ?? 'right'}`);
    case 'tada-check':
      return t(`circus.check.${check ?? 'safe'}`);
    case 'trampoline':
      return t('circus.trampoline', {
        names: clockwiseFrom(view.seats, seat)
          .map((other) => seatName(presence, other))
          .join(', '),
      });
    case 'tada':
    case 'clowns':
    case 'music':
      return t(`circus.${kind}`);
  }
}

/** The cut wires picked for the Magician or the Juggler (`act`), in the order picked. */
export const actPicksOf = (choices: Choices): WireId[] =>
  (choices.act ? choices.act.split(',') : []) as WireId[];

/** The `act` pick after a click on `wire`: added, or taken back. */
export function toggleAct(choices: Choices, wire: WireId): string | null {
  const picks = actPicksOf(choices);
  const next = picks.includes(wire) ? picks.filter((w) => w !== wire) : [...picks, wire];
  return next.length > 0 ? next.join(',') : null;
}

/** The move 2 picked wires make for the Magician or the Juggler, else `null`. */
export function actMoveOf(
  act: CircusAct['type'],
  picks: readonly WireId[],
): MagicMove | JuggleMove | null {
  const [a, b] = picks;
  if (!a || !b || act === 'throw') return null;
  return act === 'magic' ? { type: 'magic', wires: [a, b] } : { type: 'juggle', a, b };
}

/** The cut wires `you` may tap now for the act owed (none when no act is awaited from you). */
export function actWires(view: TableView, you: SeatId | null, choices: Choices): Set<string> {
  const act = actOf(view, you);
  if (!you || !act) return new Set();
  const picks = actPicksOf(choices);
  if (picks.length > 1) return new Set(picks);
  const wires = actsOf(view, you, act).flatMap((move) =>
    move.type === 'magic' ? move.wires : move.type === 'juggle' ? [move.a, move.b] : [move.wire],
  );
  const [first] = picks;
  if (!first) return new Set(wires);
  return new Set([
    first,
    ...wires.filter((wire) => {
      const move = actMoveOf(act, [first, wire]);
      return move !== null && canActInView(view, you, move);
    }),
  ]);
}

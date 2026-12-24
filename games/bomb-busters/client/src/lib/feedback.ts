// What just changed on the table, for the board's short effects (Bomb Busters 03, task 8): the
// needle's move, the wires just cut, the target of a failed cut, the Info tokens just placed, the
// Equipment cards just unlocked, the explosion and the success. It comes only from a change
// between two views of the same mission seen while connected: never on the first view, a new
// mission, or the view a reconnect brings (so a finished mission does not explode again). The
// effects only show it; nothing here decides a rule.
import { wiresOf, type BombBustersView, type TableView } from '@bomb-busters/rules';
import type { Connection } from '@platform/ui/game';
import { createContext, useContext, useState } from 'react';
import { newResults, standsMoved } from './circus';

export interface Feedback {
  /** Counts the changes, so an effect starts again on the next one (a React `key`). */
  id: number;
  /** The needle moved forward one or more sections. */
  dial: boolean;
  /** The wires just cut or revealed (both wires of a Dual Cut, every wire of a Solo Cut). */
  cut: ReadonlySet<string>;
  /** The wire a failed Dual Cut pointed at. */
  failed: string | null;
  /** The wires whose Info token was just placed. */
  tokens: ReadonlySet<string>;
  /** The Equipment cards just unlocked (by id). */
  unlocked: ReadonlySet<string>;
  /** The mission just ended: exploded or defused. */
  end: 'boom' | 'success' | null;
}

type Change = Omit<Feedback, 'id'>;

/** Whether the last action cut a tripwire (mission 41): the only cut that moves the dial back. */
const tripwireCut = ({ lastAction }: TableView): boolean =>
  lastAction?.type === 'point-tripwire' && lastAction.result === 'cut';

/** Whether `view` follows `before` in the same mission (no new deal, nothing undone). */
function sameMission(before: TableView, view: TableView): boolean {
  return (
    before.mission === view.mission &&
    before.captain === view.captain &&
    before.seats.join() === view.seats.join() &&
    (view.dial >= before.dial || tripwireCut(view)) &&
    !(before.ended && !view.ended)
  );
}

/** What changed from `before` to `view`, or `null` when nothing worth showing did. */
export function changeOf(before: BombBustersView, view: BombBustersView): Change | null {
  if (before.phase === 'waiting' || view.phase === 'waiting') return null;
  if (!sameMission(before, view)) return null;
  const cut = new Set<string>();
  const tokens = new Set<string>();
  // Mission 42: once the stands moved, an id names another wire: nothing to compare.
  for (const seat of standsMoved(view, before) ? [] : view.seats) {
    const old = new Map(wiresOf(before, seat).map(({ id, slot }) => [id, slot]));
    for (const { id, slot } of wiresOf(view, seat)) {
      const was = old.get(id);
      if (!was) return null;
      if (was.status === 'uncut' && slot.status !== 'uncut') cut.add(id);
      if (was.info === null && slot.info !== null) tokens.add(id);
    }
  }
  const dial = view.dial > before.dial;
  const ended = !before.ended && view.ended;
  const action = view.lastAction;
  // A failed Dual Cut moves the needle (or ends the mission): that tells it from an older,
  // identical last action. Under the Stabilizer the needle stays: a last action that changed
  // tells it then. A detector's failure marks the wire given the token.
  const fresh = JSON.stringify(action) !== JSON.stringify(before.lastAction);
  // Mission 30: a stop may move the needle too, long after a failed Dual Cut.
  const stopped =
    (view.missionData.speed?.stops.length ?? 0) > (before.missionData.speed?.stops.length ?? 0);
  // Mission 34: so may the weakest link, stuck after an Equipment card, with no new action.
  const linkStuck =
    !fresh &&
    !before.missionData['weakest-link']?.found &&
    view.missionData['weakest-link']?.found?.reason === 'stuck';
  // Mission 38: so may an expert's skipped turn, after an action that is not new.
  const skippedOf = (table: TableView) => table.missionData['flipped-wire']?.skipped.length ?? 0;
  const turnSkipped = !fresh && skippedOf(view) > skippedOf(before);
  // Mission 42: so may the "Ta-da!" check.
  const tadaMissed = newResults(view, before).some((result) => result.check);
  // Mission 41: a wire pointed at that is no tripwire.
  const noTripwire =
    action?.type === 'point-tripwire' && action.result !== 'cut' && (dial || ended)
      ? action.wire
      : null;
  const failed =
    !stopped &&
    !linkStuck &&
    !turnSkipped &&
    !tadaMissed &&
    action?.type === 'dual-cut' &&
    action.result !== 'cut' &&
    (dial || ended || (!!action.stabilized && fresh))
      ? (action.wire ?? action.target)
      : noTripwire;
  const unlocked = new Set(
    view.equipment
      .filter(
        (card) => card.unlocked && before.equipment.some((b) => b.id === card.id && !b.unlocked),
      )
      .map((card) => card.id),
  );
  const end = ended ? (view.ended?.won ? 'success' : 'boom') : null;
  if (!dial && !cut.size && !tokens.size && !failed && !end && !unlocked.size) return null;
  return { dial, cut, failed, tokens, unlocked, end };
}

interface Seen {
  view: BombBustersView;
  feedback: Feedback | null;
  count: number;
  /** The connection dropped since the last view: the next view only catches up. */
  stale: boolean;
}

/**
 * The feedback for the current view: what changed since the view before it, while the board
 * stayed mounted and connected. Follows the views with state updated during render (React's
 * "storing information from previous renders"), so it is ready in the same render as the view.
 */
export function useFeedback(view: BombBustersView, connection: Connection): Feedback | null {
  const [seen, setSeen] = useState<Seen>({ view, feedback: null, count: 0, stale: false });
  let next = seen;
  if (connection !== 'online' && !seen.stale) next = { ...next, stale: true };
  if (view !== seen.view) {
    const live = !next.stale && connection === 'online';
    const change = live ? changeOf(seen.view, view) : null;
    const count = seen.count + 1;
    next = {
      view,
      count,
      feedback: change && { ...change, id: count },
      stale: connection !== 'online',
    };
  }
  if (next !== seen) setSeen(next);
  return next.feedback;
}

/** The board's feedback, for the drawings deep inside it (stands, tiles, dial). */
export const FeedbackContext = createContext<Feedback | null>(null);

export const useFeedbackOf = (): Feedback | null => useContext(FeedbackContext);

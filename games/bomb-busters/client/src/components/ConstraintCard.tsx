// The purple Constraint cards of the third Surprise box (missions 31 on): the letter and the printed
// text, or the back once turned facedown. One lies in front of each holder; a shared one lies once
// above the stands, with its deck, the experts it skipped and why it was last replaced. In mission 31 the
// experts take theirs from the pick panel (`ConstraintPickCard`).
import {
  sharedConstraintOf,
  type ConstraintId,
  type SeatId,
  type TableView,
} from '@bomb-busters/rules';
import type { SeatPresence } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';
import { constraintsShown, replacementLine } from '../lib/constraints';
import { seatName } from '../lib/text';

const BACK = 'repeating-linear-gradient(45deg, #6b3fa0 0 3px, #57318a 3px 6px)';

export function ConstraintCard({
  id,
  facedown = false,
  shared = false,
  idle = false,
}: {
  /** `null`: a facedown card the player does not know (mission 34). */
  id: ConstraintId | null;
  /** The card no longer binds its holder, or is not known: only its back is drawn. */
  facedown?: boolean;
  /** The player's own card, which does not bind them (mission 34, not the weakest link). */
  idle?: boolean;
  /** The card binds everyone. */
  shared?: boolean;
}) {
  const { t } = useTranslation('bomb-busters');
  const back = facedown || id === null;
  const text = back ? '' : t(`constraints.text.${id}`);
  const title = back
    ? t('constraints.facedown')
    : t(shared ? 'constraints.sharedCard' : 'constraints.card', { id });
  return (
    <div
      role="group"
      data-testid={`constraint-${id ?? 'hidden'}`}
      data-facedown={back || undefined}
      data-idle={idle || undefined}
      aria-label={title}
      title={back ? title : `${title}: ${text}`}
      className={`flex min-w-0 shrink-0 items-center gap-2 rounded-md border px-1.5 py-1 ${
        back || idle
          ? 'border-slate-300 bg-slate-100 text-bb-muted'
          : 'border-[#6b3fa0]/50 bg-[#f4eefb] text-[#3f2466]'
      }`}
    >
      <span
        aria-hidden="true"
        className="flex h-6 w-5 shrink-0 items-center justify-center rounded-sm bg-[#6b3fa0] font-bb-num text-sm leading-none font-bold text-white"
        style={back ? { background: BACK } : undefined}
      >
        {back ? '' : id}
      </span>
      <span className="line-clamp-2 min-w-0 text-xs leading-tight font-medium">
        {back ? title : text}
        {idle && <span className="font-semibold"> {t('constraints.idle')}</span>}
      </span>
    </div>
  );
}

/** The Constraint cards in front of `seat` (none for a shared one). */
export function HeldConstraints({ view, seat }: { view: TableView; seat: SeatId }) {
  return (constraintsShown(view).held[seat] ?? []).map(({ id, facedown, idle }) => (
    <ConstraintCard key={id ?? 'hidden'} id={id} facedown={facedown} idle={idle ?? false} />
  ));
}

/**
 * The Constraint card that binds everyone, above the stands (nothing without one): the cards left in
 * its deck, who was just skipped because of it, and the last replacement.
 */
export function SharedConstraints({
  view,
  presence,
}: {
  view: TableView;
  presence: SeatPresence | null;
}) {
  const { t } = useTranslation('bomb-busters');
  const data = sharedConstraintOf(view);
  if (!data) return null;
  const last = data.replaced.at(-1);
  const skipped = view.phase === 'playing' ? data.skipped : null;
  return (
    <section
      aria-label={t('constraints.heading')}
      data-testid="shared-constraint"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"
    >
      {data.card ? (
        <ConstraintCard id={data.card} shared />
      ) : (
        <span data-testid="no-constraint" className="font-semibold">
          {t('constraints.none')}
        </span>
      )}
      <span data-testid="constraint-deck" className="text-bb-muted">
        {t('constraints.deck', { count: data.deck })}
      </span>
      {skipped && (
        <span data-testid="constraint-skipped" className="font-semibold">
          {t('constraints.skipped', {
            count: skipped.seats.length,
            names: skipped.seats.map((seat) => seatName(presence, seat)).join(', '),
          })}
        </span>
      )}
      {last && (
        <span data-testid="constraint-replaced" aria-live="polite" className="text-bb-muted">
          {replacementLine(last)}
        </span>
      )}
    </section>
  );
}

/**
 * A Constraint card on the table in the pick panel (mission 31): grayed, with why, once taken or refused.
 * A button for the expert who chooses, only to read for the others.
 */
export function ConstraintPickCard({
  id,
  off,
  picked,
  enabled,
  onPick,
}: {
  id: ConstraintId;
  /** Why nobody may take it now: who holds it, or its partner is taken. */
  off?: string;
  picked: boolean;
  enabled: boolean;
  onPick: () => void;
}) {
  const { t } = useTranslation('bomb-busters');
  return (
    <button
      type="button"
      data-testid={`pick-constraint-${id}`}
      data-off={off !== undefined || undefined}
      aria-pressed={picked}
      disabled={off !== undefined || !enabled}
      onClick={onPick}
      className={`flex min-w-0 items-center gap-2 rounded-lg border px-2 py-1.5 text-left disabled:cursor-default ${
        off !== undefined
          ? 'border-slate-300 bg-slate-200 opacity-60'
          : picked
            ? 'cursor-pointer border-bb-pointed bg-[#fff1eb] ring-1 ring-bb-pointed'
            : `border-[#6b3fa0]/50 bg-[#f4eefb] ${enabled ? 'cursor-pointer hover:brightness-95' : ''}`
      }`}
    >
      <span
        aria-hidden="true"
        className="flex h-6 w-5 shrink-0 items-center justify-center rounded-sm bg-[#6b3fa0] font-bb-num text-sm leading-none font-bold text-white"
      >
        {id}
      </span>
      <span className="flex min-w-0 flex-col text-xs leading-tight">
        <span className="sr-only">{t('constraints.card', { id })}</span>
        <span className="font-medium text-[#3f2466]">{t(`constraints.text.${id}`)}</span>
        {off !== undefined && <span className="font-semibold text-bb-muted">{off}</span>}
      </span>
    </button>
  );
}

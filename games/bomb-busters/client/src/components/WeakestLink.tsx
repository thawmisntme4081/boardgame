// Mission 34's panel in the board row: the guesses made so far while the cards are facedown, then who the
// weakest link was and how they came out (every expert's 2 cards when they were stuck). All public; the
// player's own facedown pair is drawn with their stands (`Stands.tsx`, `ConstraintCard.tsx`).
import type { TableView } from '@bomb-busters/rules';
import type { SeatPresence } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';
import { seatName } from '../lib/text';
import { foundLine } from '../lib/weakestLink';

export function WeakestLinkPanel({
  view,
  presence,
}: {
  view: TableView;
  presence: SeatPresence | null;
}) {
  const { t } = useTranslation('bomb-busters');
  const data = view.missionData['weakest-link'];
  if (!data) return null;
  const { found } = data;
  const wrong = data.accusations.filter(({ result }) => result !== 'right');
  const pairs = found?.reason === 'stuck' ? found.pairs : null;
  return (
    <section
      aria-label={t('weakestLink.title')}
      data-testid="weakest-link"
      data-found={found?.reason}
      className="flex flex-col gap-1.5 rounded-[10px] border border-bb-border bg-white px-3 py-2 text-xs text-bb-ink"
    >
      <h3 className="font-semibold tracking-wide text-bb-muted uppercase">
        {t('weakestLink.title')}
      </h3>
      <p data-testid="weakest-link-state" className={found ? 'font-semibold' : 'text-bb-muted'}>
        {foundLine(view, presence) ??
          t(view.phase === 'over' ? 'weakestLink.neverFound' : 'weakestLink.hidden')}
      </p>
      {pairs && (
        <ul data-testid="weakest-link-pairs">
          {view.seats.map((seat) => {
            const pair = pairs[seat];
            return (
              pair && (
                <li key={seat}>
                  {t(pair.weakest ? 'weakestLink.pairWeakest' : 'weakestLink.pair', {
                    name: seatName(presence, seat),
                    card: pair.constraint,
                  })}
                </li>
              )
            );
          })}
        </ul>
      )}
      {!found && wrong.length > 0 && (
        <ul data-testid="weakest-link-guesses">
          {wrong.map(({ by, target, constraint }, i) => (
            <li key={i}>
              {t('weakestLink.wrongGuess', {
                name: seatName(presence, by),
                target: seatName(presence, target),
                card: constraint,
              })}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

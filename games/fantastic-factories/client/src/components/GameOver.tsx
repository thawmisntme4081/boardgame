// The end of the game on the plain board: the ranking with the scores (shared places on a tie),
// then "Play again", which needs every seated player (the first press is an offer).
import { rankingInView, scoreOf, type SeatId, type TableView } from '@factories/rules';
import { Button } from '@platform/ui/components/button';
import { seatInfo, type RematchState, type SeatPresence } from '@platform/ui/game';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { seatName } from '../lib/text';
import { platform } from '../platform';
import { Section } from './Field';

export function GameOver({
  view,
  presence,
  rematch,
}: {
  view: TableView;
  presence: SeatPresence | null;
  rematch: RematchState;
}) {
  const { t } = useTranslation('fantastic-factories');
  const [pending, setPending] = useState(false);
  const ranking = rankingInView(view);
  const { you } = view;
  const accepted = rematch.accepted ?? [];
  const seated = view.seats.filter((seat) => seatInfo(presence, seat));
  const waitingFor = seated.filter((seat) => !accepted.includes(seat));
  const answered = !!you && accepted.includes(you);
  const ask = async (request: () => Promise<boolean>) => {
    if (pending) return;
    setPending(true);
    try {
      await request();
    } finally {
      setPending(false);
    }
  };
  const names = (seats: SeatId[]) => seats.map((seat) => seatName(presence, seat)).join(', ');
  // Places count the players above: two tied for first are both 1st, the next is 3rd.
  const places = ranking.map((_, i) =>
    ranking.slice(0, i).reduce((count, seats) => count + seats.length, 1),
  );
  return (
    <Section title={t('gameOver.title')}>
      <ol aria-label={t('gameOver.title')} className="flex flex-col gap-1 text-sm">
        {ranking.map((seats, i) => {
          const place = places[i];
          return (
            <li key={seats.join('-')}>
              {t('gameOver.place', {
                place,
                names: names(seats),
                score: scoreOf(view, seats[0] as SeatId),
              })}
              {seats.length > 1 && ` (${t('gameOver.shared')})`}
            </li>
          );
        })}
      </ol>
      {rematch.by !== null && (
        <p role="status" className="text-sm">
          {answered
            ? t('gameOver.waitingFor', { names: names(waitingFor) })
            : t('gameOver.offered', { name: seatName(presence, rematch.by as SeatId) })}
        </p>
      )}
      {you && (
        <div className="flex gap-2">
          <Button
            disabled={pending || answered}
            onClick={() => void ask(() => platform().rematch())}
          >
            {t('gameOver.playAgain')}
          </Button>
          {answered && (
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => void ask(() => platform().declineRematch())}
            >
              {t('gameOver.notNow')}
            </Button>
          )}
        </div>
      )}
    </Section>
  );
}

// The end of a mission: success or failure with the mission's text, then "Retry" (a rematch with
// the same config) or "Next mission" (a rematch with the next mission's config). A rematch needs
// every seated player: the first press is an offer, the others accept it or say "Not now"; the
// player who offered can take it back.
import type { MissionId, SeatId, TableView } from '@bomb-busters/rules';
import { Button } from '@platform/ui/components/button';
import { seatInfo, type RematchState, type SeatPresence } from '@platform/ui/game';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { missionName, missionText, nextMission, seatName } from '../lib/text';
import { platform } from '../platform';

export function MissionEnd({
  view,
  presence,
  rematch,
}: {
  view: TableView;
  presence: SeatPresence | null;
  rematch: RematchState;
}) {
  const { t } = useTranslation('bomb-busters');
  const [pending, setPending] = useState(false);
  if (!view.ended) return null;
  const { won, reason } = view.ended;
  const { you } = view;
  const next = nextMission(view.mission);
  const accepted = (rematch.accepted ?? []) as SeatId[];
  const seated = view.seats.filter((seat) => seatInfo(presence, seat));
  const waitingFor = seated.filter((seat) => !accepted.includes(seat));
  const answered = !!you && accepted.includes(you);
  const offered = rematch.by !== null;
  const offeredMission = (rematch.config as { mission?: MissionId } | null)?.mission;
  const names = (seats: SeatId[]) => seats.map((seat) => seatName(presence, seat)).join(', ');
  const ask = async (request: () => Promise<boolean>) => {
    if (pending) return;
    setPending(true);
    try {
      await request();
    } finally {
      setPending(false);
    }
  };
  return (
    <section
      aria-labelledby="bb-end"
      data-testid="mission-end"
      data-result={won ? 'won' : 'lost'}
      className={`flex flex-col gap-2 rounded border-2 p-3 text-sm ${
        won ? 'border-emerald-600 bg-emerald-50' : 'border-red-600 bg-red-50'
      }`}
    >
      <h2 id="bb-end" className="text-lg font-bold">
        {t(won ? 'end.won' : 'end.lost')}
      </h2>
      <p>{t(`end.reason.${reason}`)}</p>
      <p data-testid="mission-text">{missionText(view.mission, won)}</p>
      {offered && (
        <p role="status" data-testid="rematch-offer">
          {offeredMission && offeredMission !== view.mission
            ? t('end.offeredNext', {
                name: seatName(presence, rematch.by as SeatId),
                mission: missionName(offeredMission),
              })
            : t('end.offeredRetry', { name: seatName(presence, rematch.by as SeatId) })}{' '}
          {waitingFor.length > 0 && t('end.waitingFor', { names: names(waitingFor) })}
        </p>
      )}
      {you && (
        <div className="flex flex-wrap gap-2">
          {!offered && (
            <>
              <Button
                data-testid="retry"
                disabled={pending}
                onClick={() => void ask(() => platform().rematch())}
              >
                {t('end.retry')}
              </Button>
              {next && (
                <Button
                  data-testid="next-mission"
                  variant="outline"
                  disabled={pending}
                  onClick={() => void ask(() => platform().rematch({ mission: next }))}
                >
                  {t('end.nextMission', { mission: missionName(next) })}
                </Button>
              )}
            </>
          )}
          {offered && !answered && (
            <Button
              data-testid="accept-rematch"
              disabled={pending}
              onClick={() => void ask(() => platform().rematch())}
            >
              {t('end.accept')}
            </Button>
          )}
          {offered && answered && (
            <Button
              data-testid="decline-rematch"
              variant="outline"
              disabled={pending}
              onClick={() => void ask(() => platform().declineRematch())}
            >
              {rematch.by === you ? t('end.takeBack') : t('end.notNow')}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

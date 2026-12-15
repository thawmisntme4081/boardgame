import type { PlayerView, Presence } from '@sky/rules';
import { WifiOff } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import { leaveGame } from '../api';
import { GameHeader } from '@platform/ui/GameHeader';
import { formatNumber } from '../i18n';
import { SEAT_STYLE } from '../lib/seatStyle';
import { useNextTurnLeft } from '../lib/useNextTurn';
import { DIFFICULTY_BADGE, difficultyLevel } from '../scenarioText';
import { cn } from '@platform/ui/utils';
import { seatName } from '../messages';
import { partnerOf } from '../partner';
import type { Connection } from '@platform/ui/game';
import { NextTurnCountdown } from './NextTurnCountdown';
import { RoundCountdown } from './RoundCountdown';

/** Whose turn it is (or the game's phase); in your seat's color while you place. */
function TurnPill({ view, partnerName }: { view: PlayerView; partnerName: string }) {
  const { t } = useTranslation('sky-team');
  const myTurn = view.phase === 'placing' && view.currentSeat === view.seat;
  const text = {
    setup: () => t('preflight.title'),
    strategy: () => (view.autoRoll ? t('moduleText.total-trust.name') : t('status.strategy')),
    placing: () =>
      myTurn ? t('status.yourTurn') : t('status.partnersTurn', { name: partnerName }),
    won: () => t('status.landed'),
    lost: () => t('status.crashed'),
  }[view.phase]();
  return (
    <p
      role="status"
      className={cn(
        'rounded-full px-3 py-1 text-sm font-semibold whitespace-nowrap',
        myTurn ? SEAT_STYLE[view.seat].pill : 'bg-muted',
      )}
    >
      {text}
    </p>
  );
}

export function StatusBar({
  view,
  presence,
  connection,
}: {
  view: PlayerView;
  presence: Presence | null;
  connection: Connection;
}) {
  const { t } = useTranslation('sky-team');
  const { info: partner, name: partnerName } = partnerOf(view, presence);
  // During the green "Next turn in 5s" pause, that countdown is the only pill.
  const pauseLeft = useNextTurnLeft();
  const pausing = view.phase === 'strategy' && pauseLeft !== null;

  return (
    <GameHeader
      banner={
        connection !== 'online' && (
          <p
            className="flex items-center gap-2 rounded-md bg-danger/10 px-3 py-1 text-sm text-danger"
            role="alert"
          >
            <WifiOff className="size-4" aria-hidden="true" />
            {connection === 'connecting' ? t('status.reconnecting') : t('status.offline')}
          </p>
        )
      }
      info={
        <div className="flex min-w-0 items-start gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold tabular-nums">
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset',
                  DIFFICULTY_BADGE[view.scenario.difficulty],
                )}
              >
                {t('status.difficulty', {
                  level: difficultyLevel(view.scenario.difficulty),
                })}
              </span>
              <p>
                {t('status.round', {
                  round: view.round,
                  rounds: view.scenario.altitudes.length,
                  altitude: formatNumber(view.altitude),
                })}
                {view.finalRound && (
                  <span className="ml-2 rounded bg-danger px-1.5 py-0.5 text-xs text-white">
                    {t('status.final')}
                  </span>
                )}
              </p>
            </div>
            <p className="flex flex-col text-xs text-muted-foreground tablet:flex-row tablet:gap-1">
              <span className="truncate">
                <Trans
                  ns="sky-team"
                  i18nKey="status.youAre"
                  values={{ seat: seatName(view.seat) }}
                  components={{ seat: <span className={SEAT_STYLE[view.seat].text} /> }}
                />
                <span className="hidden tablet:inline"> ·</span>
              </span>
              <span className="inline-flex min-w-0 items-center gap-1">
                <span
                  className={cn(
                    'inline-block size-2 rounded-full',
                    partner?.online ? 'bg-light-on' : 'bg-danger',
                  )}
                  aria-hidden="true"
                />
                {partner?.online
                  ? t('status.partnerOnline', { name: partnerName })
                  : t('status.partnerOffline', { name: partnerName })}
              </span>
            </p>
          </div>
        </div>
      }
      status={
        <>
          {!pausing && <TurnPill view={view} partnerName={partnerName} />}
          {/* Dice are rolled (or Total Trust): silence until the round ends, as at the table. */}
          {(view.phase === 'placing' ||
            (view.autoRoll && view.phase === 'strategy' && !pausing)) && (
            <p className="rounded-full bg-danger px-3 py-1 text-sm font-semibold whitespace-nowrap text-white">
              {t('status.noTalking')}
            </p>
          )}
          {view.phase === 'placing' && <RoundCountdown />}
          {view.phase === 'strategy' && <NextTurnCountdown />}
        </>
      }
      // Your partner's game restarts.
      leave={{
        button: t('leave.button'),
        title: t('leave.title'),
        body: t('leave.body', { name: partnerName }),
        stay: t('leave.stay'),
        onLeave: () => void leaveGame(),
      }}
    />
  );
}

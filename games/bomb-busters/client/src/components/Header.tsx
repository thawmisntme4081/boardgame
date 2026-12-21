// The header: the shared game bar with the mission, the Captain and whose turn it is.
import type { TableView } from '@bomb-busters/rules';
import { GameHeader } from '@platform/ui/GameHeader';
import type { SeatPresence } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';
import { missionName, seatName } from '../lib/text';
import { platform } from '../platform';

export function Header({ view, presence }: { view: TableView; presence: SeatPresence | null }) {
  const { t } = useTranslation('bomb-busters');
  const mine = view.turn === view.you;
  const name = seatName(presence, view.turn);
  const status =
    view.phase === 'over'
      ? t(view.ended?.won ? 'board.status.won' : 'board.status.lost')
      : view.phase === 'info'
        ? mine
          ? t('board.status.infoYours')
          : t('board.status.infoOther', { name })
        : mine
          ? t('board.status.yours')
          : t('board.status.other', { name });
  return (
    <GameHeader
      info={
        <div className="flex flex-col text-sm leading-tight">
          <h1 className="font-semibold">
            {t('board.title')} - {missionName(view.mission)}
          </h1>
          <span className="text-muted-foreground">
            {t('board.captain', { name: seatName(presence, view.captain) })}
          </span>
        </div>
      }
      status={
        <p role="status" data-testid="turn-status" className="text-sm font-semibold">
          {status}
        </p>
      }
      // The wires stay on the table for whoever takes the seat (`meta.leave: 'hold'`).
      leave={{
        button: t('leave.button'),
        title: t('leave.title'),
        body: t('leave.body'),
        stay: t('leave.stay'),
        onLeave: () => void platform().leave(),
      }}
    />
  );
}

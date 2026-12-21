// The header: the shared game bar with the mission, the Captain and whose turn it is.
import type { TableView } from '@bomb-busters/rules';
import { GameHeader } from '@platform/ui/GameHeader';
import type { SeatPresence } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';
import { missionName, seatName } from '../lib/text';
import { RulesDialog } from './RulesDialog';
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
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm">
          <p
            role="status"
            data-testid="turn-status"
            className={`rounded-full px-3 py-1 font-semibold ${
              mine && view.phase !== 'over'
                ? 'bg-green-600 text-white'
                : 'bg-muted text-muted-foreground'
            }`}
          >
            {status}
          </p>
          {view.phase !== 'over' && (
            <span className="rounded-full bg-amber-100 px-3 py-1 font-semibold text-amber-900">
              {t('board.talkReminder')}
            </span>
          )}
        </div>
      }
      actions={<RulesDialog />}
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

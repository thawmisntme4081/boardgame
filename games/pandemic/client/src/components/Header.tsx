// Pandemic's header: the shared game bar with who else is online.
import type { SeatId, TableView } from '@pandemic/rules';
import { GameHeader } from '@platform/ui/GameHeader';
import type { SeatPresence } from '@platform/ui/game';
import { seatInfo } from '@platform/ui/game';
import { cn } from '@platform/ui/utils';
import { useTranslation } from 'react-i18next';
import { seatName } from '../lib/names';
import { platform } from '../platform';

/** A player's name with an online / offline dot, like Sky Team's header. */
function PlayerStatus({ presence, seat }: { presence: SeatPresence | null; seat: SeatId }) {
  const { t } = useTranslation('pandemic');
  const info = seatInfo(presence, seat);
  const name = seatName(presence, seat);
  return (
    <span className="inline-flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
      <span
        className={cn(
          'inline-block size-2 shrink-0 rounded-full',
          info?.online ? 'bg-light-on' : 'bg-danger',
        )}
        aria-hidden="true"
      />
      <span className="truncate">
        {info?.online ? t('status.playerOnline', { name }) : t('status.playerOffline', { name })}
      </span>
    </span>
  );
}

export function Header({ view, presence }: { view: TableView; presence: SeatPresence | null }) {
  const { t } = useTranslation('pandemic');
  const { t: tPlatform } = useTranslation();
  const others = 'seats' in view ? view.seats.filter((seat) => seat !== view.you) : [];
  return (
    <GameHeader
      info={<h1 className="text-lg font-semibold">{tPlatform('games.pandemic.name')}</h1>}
      status={others.map((seat) => (
        <PlayerStatus key={seat} presence={presence} seat={seat} />
      ))}
      // Whoever stays plays on with the seat open.
      leave={{
        button: t('leave.button'),
        title: t('leave.title'),
        body: t('leave.body'),
        stay: t('leave.stay'),
        confirm: t('common.leave'),
        onLeave: () => void platform().leave(),
      }}
    />
  );
}

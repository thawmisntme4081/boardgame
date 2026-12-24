import type { BombBustersView } from '@bomb-busters/rules';
import type { SeatPresence } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';

/** The waiting room's heading: who is seated, how many players are still missing. */
export function WaitingInfo({ view }: { view: BombBustersView; presence?: SeatPresence | null }) {
  const { t } = useTranslation('bomb-busters');
  if (view.phase !== 'waiting') return null;
  const missing = Math.max(view.players - view.seated.length, 0);
  return (
    <>
      <h2 className="text-xl font-semibold">{t('lobby.waitingForPlayers', { count: missing })}</h2>
      <p className="text-sm text-muted-foreground">
        {t('lobby.playerCount', { count: view.players })}
      </p>
      <p className="text-sm text-muted-foreground">
        {t('lobby.seated', { seats: view.seated.join(', ') })}
      </p>
    </>
  );
}

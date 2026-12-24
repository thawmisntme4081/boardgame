// The moves mission 42's events ask of the active expert (module `circus`), in the action panel: the
// Magician's pair of cut wires on any stands and the Juggler's 2 on their own (tapped, then confirmed), and
// the Knife Thrower's taps, each one sent at once; the others see who is awaited. While the Magician chooses,
// everyone else's table is covered (`CloseEyes`, drawn by the board in its place).
import { canActInView, wiresOf, type SeatId, type TableView } from '@bomb-busters/rules';
import { Button } from '@platform/ui/components/button';
import type { SeatPresence } from '@platform/ui/game';
import { EyeOff } from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { actMoveOf, actPicksOf, circusAwaited } from '../lib/circus';
import { seatName, wiresLabel } from '../lib/text';
import { useBombBusters } from '../store';

export function CircusActPanel({
  view,
  presence,
  you,
  Panel,
  buttonClass,
}: {
  view: TableView;
  presence: SeatPresence | null;
  you: SeatId;
  /** The action panel's frame and its main button's look. */
  Panel: ComponentType<{ title: ReactNode; children: ReactNode }>;
  buttonClass: string;
}) {
  const { t } = useTranslation('bomb-busters');
  const choices = useBombBusters((s) => s.choices);
  const choose = useBombBusters((s) => s.choose);
  const send = useBombBusters((s) => s.send);
  const busy = useBombBusters((s) => s.busy);
  const awaited = circusAwaited(view);
  if (!awaited) return null;
  const { seat, act } = awaited;
  if (seat !== you) {
    return (
      <Panel title={t('actions.headingWaiting')}>
        <p data-testid="circus-waiting" className="font-medium">
          {t(`circus.waiting.${act}`, { name: seatName(presence, seat) })}
        </p>
        <p className="text-bb-muted">{t('circus.waitingHint')}</p>
      </Panel>
    );
  }
  if (act === 'throw') {
    const left = wiresOf(view, you).filter(({ slot }) => slot.status === 'cut' && !slot.thrown);
    return (
      <Panel title={t('circus.names.knife-thrower')}>
        <p className="font-medium">{t('circus.asked.throw')}</p>
        <p data-testid="throw-left" className="text-bb-muted">
          {t('circus.throwLeft', { count: left.length })}
        </p>
      </Panel>
    );
  }
  const picks = actPicksOf(choices);
  const move = actMoveOf(act, picks);
  return (
    <Panel title={t(act === 'magic' ? 'circus.names.magician' : 'circus.names.juggler')}>
      <p className="font-medium">{t(`circus.asked.${act}`)}</p>
      <p data-testid="act-picked">
        {picks.length > 0 ? (
          t('circus.picked', { wires: wiresLabel(view, presence, picks) })
        ) : (
          <span className="text-bb-muted">{t('circus.pickedNone')}</span>
        )}
      </p>
      <div className="flex gap-2">
        <Button
          data-testid="act-confirm"
          className={`flex-1 ${buttonClass}`}
          disabled={busy || !move || !canActInView(view, you, move)}
          onClick={() => move && void send(move)}
        >
          {t(`circus.confirm.${act}`)}
        </Button>
        <Button
          variant="outline"
          data-testid="act-clear"
          className="h-9 px-4 text-[14px] font-semibold"
          disabled={picks.length === 0}
          onClick={() => choose('act', null)}
        >
          {t('actions.clear')}
        </Button>
      </div>
    </Panel>
  );
}

/**
 * The table is not drawn while the Magician chooses: once it is back, nothing moves to tell which wires
 * came back. The header stays, so a player can still leave.
 */
export function CloseEyes({ view, presence }: { view: TableView; presence: SeatPresence | null }) {
  const { t } = useTranslation('bomb-busters');
  const awaited = circusAwaited(view);
  return (
    <main
      data-testid="close-eyes"
      className="flex flex-1 flex-col items-center justify-center gap-4 bg-bb-rail px-5 text-center text-white"
    >
      <EyeOff className="size-16" aria-hidden="true" />
      <h2 role="alert" className="text-3xl font-bold">
        {t('circus.closeEyes')}
      </h2>
      <p className="max-w-xl text-base">
        {t('circus.closeEyesHint', { name: awaited ? seatName(presence, awaited.seat) : '' })}
      </p>
    </main>
  );
}

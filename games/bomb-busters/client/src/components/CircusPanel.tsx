// Mission 42's show on the board (module `circus`): whether an event stops the table now, what the last
// event or cue did, and the rules the show has changed for good ("Ta-da!", no Validation token). No
// countdown: the events come as surprises (Q152).
import type { TableView } from '@bomb-busters/rules';
import type { SeatPresence } from '@platform/ui/game';
import { Pause } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { circusOn, resultLine } from '../lib/circus';

export function CircusPanel({
  view,
  presence,
}: {
  view: TableView;
  presence: SeatPresence | null;
}) {
  const { t } = useTranslation('bomb-busters');
  const data = view.missionData.circus;
  // Nothing to follow while the setup tokens are placed: the opening message comes first.
  if (!data || view.phase === 'info') return null;
  const playing = view.phase === 'playing';
  const on = circusOn(view);
  const last = data.results.at(-1);
  const tone = !playing
    ? 'border-bb-border bg-[#f4f6f8]'
    : on
      ? 'border-destructive bg-[#fdeeea]'
      : 'border-bb-good/40 bg-bb-good-fill';
  return (
    <section
      aria-label={t('circus.title')}
      data-testid="circus-panel"
      data-event={on?.kind}
      data-step={data.step}
      className={`flex items-center gap-3 rounded-lg border-2 px-3 py-2 text-[13px] leading-snug ${tone}`}
    >
      {playing && (
        <span
          data-testid="circus-state"
          className={`shrink-0 rounded-full px-3 text-sm font-bold text-white uppercase ${
            on ? 'bg-destructive' : 'bg-bb-good'
          }`}
        >
          {t(on ? 'circus.stop' : 'circus.play')}
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        {on && (
          <p data-testid="circus-event" className="font-semibold">
            {t('circus.now', { event: t(`circus.names.${on.kind}`) })}
          </p>
        )}
        <p data-testid="circus-last" aria-live="polite">
          {last ? resultLine(view, presence, last) : t('circus.noEvent')}
        </p>
        {(data.tada || data.clowns) && (
          <p data-testid="circus-rules" className="text-xs text-bb-muted">
            {[
              ...(data.tada ? [t('circus.rule.tada')] : []),
              ...(data.clowns ? [t('circus.rule.clowns')] : []),
            ].join(' ')}
          </p>
        )}
        {playing && view.held.length > 0 && (
          <p
            data-testid="circus-paused"
            className="flex items-center gap-1 text-[11px] font-semibold text-amber-900"
          >
            <Pause className="size-3" aria-hidden="true" />
            {t('timer.paused')}
          </p>
        )}
      </div>
    </section>
  );
}

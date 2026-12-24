// Mission 30's mute expert (module `speed`, `mute.ts` in the rules): the banner everyone sees until
// the end of the mission, the expert's signal bar (point at a tile on a teammate's stand, thumbs up,
// thumbs down) and, for every other seat, "They spoke: +1". A signal shows for a moment on every
// board (the store's `signal`): the tile is ringed on its stand, and the panel says it.
import { canActInView, type PingSign, type TableView } from '@bomb-busters/rules';
import { Button } from '@platform/ui/components/button';
import type { SeatPresence } from '@platform/ui/game';
import { MicOff, Pointer, ThumbsDown, ThumbsUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { pingOn } from '../lib/picks';
import { seatName, wireLabel } from '../lib/text';
import { useBombBusters } from '../store';

const THUMBS = { up: ThumbsUp, down: ThumbsDown } as const;

/** The signal shown now, in words and with its thumb. */
function Signal({
  view,
  presence,
  name,
}: {
  view: TableView;
  presence: SeatPresence | null;
  name: string;
}) {
  const { t } = useTranslation('bomb-busters');
  const signal = useBombBusters((s) => s.signal);
  const Thumb = signal?.sign && THUMBS[signal.sign];
  return (
    <p data-testid="mute-signal" aria-live="polite" className="min-w-0 flex-1 font-semibold">
      {signal && (
        <span
          key={signal.n}
          data-sign={signal.sign}
          data-wire={signal.wire}
          className="inline-flex items-center gap-1.5 rounded-md bg-bb-ping px-2 py-0.5 text-white"
        >
          {Thumb && <Thumb className="size-5" aria-hidden="true" />}
          {signal.wire && <Pointer className="size-4" aria-hidden="true" />}
          {signal.wire
            ? t('mute.pointed', { name, wire: wireLabel(view, presence, signal.wire) })
            : t(`mute.sign.${signal.sign ?? 'up'}`, { name })}
        </span>
      )}
    </p>
  );
}

export function MutePanel({ view, presence }: { view: TableView; presence: SeatPresence | null }) {
  const { t } = useTranslation('bomb-busters');
  const choices = useBombBusters((s) => s.choices);
  const choose = useBombBusters((s) => s.choose);
  const send = useBombBusters((s) => s.send);
  const busy = useBombBusters((s) => s.busy);
  const data = view.missionData.speed;
  if (!data?.mute || view.phase !== 'playing') return null;
  const { you } = view;
  const name = seatName(presence, data.mute);
  const report = { type: 'report-speech' } as const;
  const pointing = pingOn(view, you, choices);
  const thumb = (sign: PingSign) => {
    const move = { type: 'ping', sign } as const;
    const Icon = THUMBS[sign];
    return (
      <Button
        variant="outline"
        data-testid={`ping-${sign}`}
        aria-label={t(`mute.thumb.${sign}`)}
        title={t(`mute.thumb.${sign}`)}
        className="h-8 px-2.5"
        disabled={busy || !you || !canActInView(view, you, move)}
        onClick={() => void send(move)}
      >
        <Icon className="size-4.5" aria-hidden="true" />
      </Button>
    );
  };
  return (
    <div
      data-testid="mute-panel"
      className="flex flex-col gap-1.5 border-t border-bb-border pt-1.5"
    >
      <p data-testid="mute-banner" className="flex items-center gap-1.5 font-bold text-destructive">
        <MicOff className="size-4 shrink-0" aria-hidden="true" />
        {t(you === data.mute ? 'mute.bannerYou' : 'mute.banner', { name })}
      </p>
      <div className="flex min-h-8 items-center gap-2">
        {you === data.mute && (
          <div role="group" aria-label={t('mute.bar')} className="flex shrink-0 gap-1.5">
            {/* Out of turn a tap on a teammate's tile always points; on their own turn it would
                also aim the Dual Cut, so pointing is switched on first. */}
            <Button
              variant="outline"
              data-testid="ping-point"
              aria-pressed={pointing}
              className={`h-8 px-2.5 text-[13px] font-semibold ${
                pointing ? 'border-bb-ping text-bb-ping disabled:opacity-100' : ''
              }`}
              disabled={busy || view.turn !== you}
              onClick={() => choose('signal', pointing ? null : '1')}
            >
              <Pointer className="size-4" aria-hidden="true" />
              {t(pointing ? 'mute.pointOn' : 'mute.point')}
            </Button>
            {thumb('up')}
            {thumb('down')}
          </div>
        )}
        <Signal view={view} presence={presence} name={name} />
        {you && you !== data.mute && (
          <Button
            variant="outline"
            data-testid="report-speech"
            title={t(data.reports?.closed ? 'mute.reportWait' : 'mute.reportHint', { name })}
            className="h-8 shrink-0 border-destructive/50 px-3 text-[13px] font-semibold text-destructive"
            disabled={busy || !canActInView(view, you, report)}
            onClick={() => void send(report)}
          >
            {t('mute.report')}
          </Button>
        )}
      </div>
      {!!you && you !== data.mute && data.reports?.closed && (
        <p data-testid="report-wait" className="text-right text-xs text-bb-muted">
          {t('mute.reportWait')}
        </p>
      )}
    </div>
  );
}

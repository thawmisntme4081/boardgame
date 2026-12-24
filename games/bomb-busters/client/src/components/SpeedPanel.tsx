// Mission 30's timed steps on the board (module `speed`): whether wires may be cut now, the
// countdown to the next step, the Number card or cards with how many of their wires are cut, what
// the crew must do and what the last stop did. The countdown is display only (the view's time left,
// counted down on this device's clock; the server plays the steps); it replaces the header's.
import {
  BLUE_COPIES,
  SPEED_CUTS,
  SPEED_STAGES,
  cutCount,
  speedValues,
  type TableView,
} from '@bomb-busters/rules';
import type { SeatPresence } from '@platform/ui/game';
import { Pause } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatClock } from '../lib/clock';
import { drewLine, speedStepOf, stopLine, yellowsLine } from '../lib/speed';
import { seatName } from '../lib/text';
import { useNow } from '../lib/useNow';
import { useBombBusters } from '../store';
import { MutePanel } from './MutePanel';
import { Card } from './NumberCards';

/** The last seconds of a step are shown in red. */
const WARN_MS = 5_000;

/** The countdown to the next step, still (with a note) while the clock is stopped. */
function StepClock({ view }: { view: TableView }) {
  const { t } = useTranslation('bomb-busters');
  const data = view.missionData.speed!;
  const deadline = useBombBusters((s) => s.speedDeadline);
  const now = useNow(deadline);
  const left = deadline === null ? (data.leftMs ?? 0) : Math.max(0, deadline - now);
  const paused = !view.missionData.timer?.running;
  const next = !data.open ? 'go' : data.step < SPEED_STAGES.length ? 'stop' : 'end';
  return (
    <div className="flex flex-col items-center">
      <span className="text-[11px] leading-tight font-medium">{t(`speed.next.${next}`)}</span>
      <span
        role="timer"
        data-testid="speed-clock"
        aria-label={t(`speed.nextLabel.${next}`, { time: formatClock(left) })}
        className={`rounded-md px-1.5 font-bb-num text-3xl leading-tight font-bold tabular-nums ${
          data.open && !paused && left <= WARN_MS ? 'bg-destructive text-white' : ''
        }`}
      >
        {formatClock(left)}
      </span>
      {paused && (
        <span
          data-testid="speed-paused"
          className="flex items-center gap-1 text-[11px] font-semibold text-amber-900"
        >
          <Pause className="size-3" aria-hidden="true" />
          {t(view.missionData.timer?.popup ? 'timer.pausedMessage' : 'timer.paused')}
        </span>
      )}
    </div>
  );
}

/** A Number card with a mark per wire to cut, filled once cut. */
function CutCard({ view, value, need }: { view: TableView; value: number; need: number }) {
  const { t } = useTranslation('bomb-busters');
  const cut = Math.min(cutCount(view, value), need);
  return (
    <div className="flex flex-col items-center gap-0.5" data-testid={`speed-card-${value}`}>
      <Card value={value} label={t('speed.card', { value, n: cut, need })} />
      <span aria-hidden="true" className="flex gap-0.5">
        {Array.from({ length: need }, (_, i) => (
          <span
            key={i}
            className={`size-2 rounded-full border border-bb-good ${i < cut ? 'bg-bb-good' : 'bg-white'}`}
          />
        ))}
      </span>
      <span aria-hidden="true" className="text-[11px] leading-none text-bb-muted">
        {t('speed.cutOf', { n: cut, need })}
      </span>
    </div>
  );
}

export function SpeedPanel({ view, presence }: { view: TableView; presence: SeatPresence | null }) {
  const { t } = useTranslation('bomb-busters');
  const data = view.missionData.speed;
  const step = speedStepOf(view);
  // Nothing to follow while the setup tokens are placed: the opening message comes first.
  if (!data || !step || view.phase === 'info') return null;
  const playing = view.phase === 'playing';
  const need = speedValues(view) ? BLUE_COPIES : SPEED_CUTS;
  const last = data.stops.at(-1);
  const earlier = data.stops.slice(0, -1);
  const yellows = earlier.find((stop) => stop.yellows)?.yellows;
  const drew = earlier.find((stop) => stop.drew)?.drew;
  const tone = !playing
    ? 'border-bb-border bg-[#f4f6f8]'
    : data.open
      ? 'border-bb-good/40 bg-bb-good-fill'
      : 'border-destructive bg-[#fdeeea]';
  return (
    <section
      aria-label={t('speed.title')}
      data-testid="speed-panel"
      data-step={step}
      data-open={data.open}
      className={`flex flex-col gap-1.5 rounded-lg border-2 px-3 py-2 text-[13px] ${tone}`}
    >
      <div className="flex items-center gap-4">
        {playing && (
          <div className="flex w-32 shrink-0 flex-col items-center gap-0.5">
            <span
              data-testid="speed-state"
              className={`rounded-full px-3 text-sm font-bold text-white uppercase ${
                data.open ? 'bg-bb-good' : 'bg-destructive'
              }`}
            >
              {t(data.open ? 'speed.go' : 'speed.stopped')}
            </span>
            <StepClock view={view} />
          </div>
        )}
        {data.cards.length > 0 && (
          <div className="flex shrink-0 gap-3" data-testid="speed-cards">
            {data.cards.map((value) => (
              <CutCard key={value} view={view} value={value} need={need} />
            ))}
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1 leading-snug">
          {playing && (
            <p data-testid="speed-step" className="font-semibold">
              {t(`speed.step.${step}`, {
                value: data.cards[0],
                values: data.cards.join(', '),
                name: view.turn ? seatName(presence, view.turn) : '',
              })}
            </p>
          )}
          {playing && data.skipped && data.skipped.seats.length > 0 && (
            <p data-testid="speed-skipped" className="text-xs font-semibold">
              {t('speed.skipped', {
                count: data.skipped.seats.length,
                names: data.skipped.seats.map((seat) => seatName(presence, seat)).join(', '),
              })}
            </p>
          )}
          <p data-testid="speed-last-stop" aria-live="polite" className="text-xs">
            {last && t('speed.lastStop', { line: stopLine(view, presence, last) })}
          </p>
          {(yellows || drew) && (
            <p data-testid="speed-earlier" className="text-xs text-bb-muted">
              {t('speed.earlier', {
                line: [
                  ...(yellows ? [yellowsLine(view, presence, yellows)] : []),
                  ...(drew ? [drewLine(presence, drew)] : []),
                ].join(' '),
              })}
            </p>
          )}
        </div>
      </div>
      <MutePanel view={view} presence={presence} />
    </section>
  );
}

// The mission timer's countdown (missions 10 and 19): the time left from the view (the server owns
// the deadline; this is only a display, refreshed by the shared clock hook), frozen with a note
// while a seat is empty or a message (mission 19's popup) is open.
import type { TableView } from '@bomb-busters/rules';
import { Pause, Timer } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatClock } from '../lib/clock';
import { useNow } from '../lib/useNow';
import { useBombBusters } from '../store';

/** The last stretch of the mission is shown in red. */
const WARN_MS = 60_000;

export function MissionTimer({ view }: { view: TableView }) {
  const { t } = useTranslation('bomb-busters');
  const data = view.missionData.timer;
  const deadline = useBombBusters((s) => s.timerDeadline);
  const now = useNow(deadline);
  if (!data || view.phase === 'over') return null;
  const left = deadline === null ? data.leftMs : Math.max(0, deadline - now);
  const messageOpen = !!data.popup;
  const paused = view.phase === 'playing' && !data.running && (view.held.length > 0 || messageOpen);
  const time = formatClock(left);
  return (
    <>
      <p
        role="timer"
        data-testid="mission-timer"
        aria-label={t('timer.left', { time })}
        className={`flex items-center gap-1 rounded-full px-3 py-1 font-semibold whitespace-nowrap tabular-nums ${
          left <= WARN_MS && !paused ? 'bg-red-600 text-white' : 'bg-muted'
        }`}
      >
        <Timer className="size-4" aria-hidden="true" />
        {time}
      </p>
      {paused && (
        <span
          data-testid="timer-paused"
          className="flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 font-semibold text-amber-900"
        >
          <Pause className="size-4" aria-hidden="true" />
          {t(messageOpen ? 'timer.pausedMessage' : 'timer.paused')}
        </span>
      )}
    </>
  );
}

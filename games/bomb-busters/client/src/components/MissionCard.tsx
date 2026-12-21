// The mission card, drawn from the mission data: a hazard stripe, the title (as printed on the
// card until phase 06 translates the names), the red and yellow setup lines for this table's
// player count with their markers (blank for an exact count, "?" for "x out of y"), the blue
// numbers when a training mission uses only some of them, and the special rules (none yet).
import {
  BLUE_VALUES,
  missionOf,
  setupFor,
  type MissionId,
  type WireCount,
} from '@bomb-busters/rules';
import { useTranslation } from 'react-i18next';
import { MarkerChip } from './NumberTrack';

/** Yellow and black diagonal stripes, as on the cards. */
const HAZARD =
  'repeating-linear-gradient(-45deg, #151b23 0 7px, var(--color-bb-wire-yellow) 7px 14px)';

function SetupLine({
  color,
  count,
  changed,
}: {
  color: 'red' | 'yellow';
  count: WireCount;
  /** The card's "2 players:" line changed this count. */
  changed: boolean;
}) {
  const { t } = useTranslation('bomb-busters');
  const line =
    count.kind === 'exact'
      ? t(`missionCard.${color}Exact`, { n: count.count })
      : t(`missionCard.${color}OutOf`, { keep: count.keep, of: count.of });
  return (
    <li className="flex items-center gap-2" data-testid={`mission-${color}`}>
      <MarkerChip color={color} side={count.kind === 'out-of' ? '?' : 'blank'} />
      <span>{changed ? t('missionCard.twoPlayers', { line }) : line}</span>
    </li>
  );
}

export function MissionCard({
  mission: id,
  players,
}: {
  mission: MissionId;
  /** How many players the table has (`view.seats.length`): picks the "2 players:" line. */
  players: number;
}) {
  const { t } = useTranslation('bomb-busters');
  const mission = missionOf(id);
  const setup = setupFor(mission, players);
  const two = players === 2 ? mission.twoPlayers : undefined;
  const blues = [...setup.blueValues].sort((a, b) => a - b);
  const someBlues = blues.length > 0 && blues.length < BLUE_VALUES.length;
  return (
    <article
      data-testid="mission-card"
      aria-labelledby="bb-mission-title"
      className="flex flex-col overflow-hidden rounded-[10px] border border-bb-border bg-white text-bb-ink"
    >
      <div aria-hidden className="h-2 shrink-0" style={{ backgroundImage: HAZARD }} />
      <div className="flex flex-col gap-2 p-3">
        <div className="flex flex-col gap-1">
          <h2 id="bb-mission-title" className="font-bb-num text-xl leading-tight font-bold">
            {mission.card?.title ?? t('board.missionDev')}
          </h2>
          {mission.card?.subtitle && (
            <p className="text-xs text-bb-muted">{mission.card.subtitle}</p>
          )}
        </div>
        <ul className="flex flex-col gap-1 text-sm" aria-label={t('missionCard.setup')}>
          {someBlues && (
            <li className="flex items-center gap-2" data-testid="mission-blue">
              <span aria-hidden className="size-[18px] shrink-0 rounded-[3px] bg-bb-wire-blue" />
              <span>{t('missionCard.blue', { low: blues[0], high: blues[blues.length - 1] })}</span>
            </li>
          )}
          {setup.red && <SetupLine color="red" count={setup.red} changed={!!two?.red} />}
          {setup.yellow && (
            <SetupLine color="yellow" count={setup.yellow} changed={!!two?.yellow} />
          )}
        </ul>
        {mission.rules.length === 0 && (
          <p className="text-sm text-bb-muted">{t('missionCard.noRules')}</p>
        )}
      </div>
    </article>
  );
}

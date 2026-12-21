// The board's number track, drawn from the view: one bar with the blue numbers 1-12; a number
// whose four wires are cut (a Validation token on it) turns green. The red and yellow markers sit
// on the bar between two numbers (3.5 and 3.1 between 3 and 4), yellow above, red below; a "?"
// marker stands for an "x out of y" setup (the marker's `side`, set by the rules from the mission
// data), a blank one for an exact count.
import { BLUE_VALUES, type Marker } from '@bomb-busters/rules';
import { useTranslation } from 'react-i18next';

/** A red or yellow marker: a small colored square, with "?" for "one of several". */
export function MarkerChip({
  color,
  side,
  label,
  className = '',
}: {
  color: Marker['color'];
  side: Marker['side'];
  /** Read out instead of the drawing; without one the chip is decorative. */
  label?: string;
  className?: string;
}) {
  const fill = color === 'red' ? 'bg-bb-wire-red text-white' : 'bg-bb-wire-yellow text-bb-ink';
  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-testid="marker"
      data-color={color}
      data-side={side}
      className={`inline-flex size-[18px] shrink-0 items-center justify-center rounded-[3px] font-bb-num text-xs leading-none font-bold ${fill} ${className}`}
    >
      {side === '?' ? '?' : null}
    </span>
  );
}

/** The whole number a marker's face sits after: `'3.5'` is between 3 and 4. */
const gapOf = (marker: Marker): number => Math.floor(Number(marker.face));

export function NumberTrack({
  markers,
  validated,
  legend = true,
}: {
  /** The board's markers (`view.markers`). */
  markers: readonly Marker[];
  /** The blue numbers with a Validation token (`view.validated`). */
  validated: readonly number[];
  /** Show the legend next to the title (green numbers, where the markers sit, "?"). */
  legend?: boolean;
}) {
  const { t } = useTranslation('bomb-busters');
  const markerLabel = (marker: Marker) =>
    t(`numberTrack.marker.${marker.color}${marker.side === '?' ? 'Maybe' : ''}`, {
      low: gapOf(marker),
      high: gapOf(marker) + 1,
    });
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline gap-2">
        <h3 className="shrink-0 text-sm font-semibold text-bb-ink">{t('numberTrack.title')}</h3>
        {legend && <p className="text-xs text-bb-muted">{t('numberTrack.legend')}</p>}
      </div>
      <ol
        aria-label={t('numberTrack.label')}
        data-testid="number-track"
        className="flex items-stretch rounded-lg bg-bb-ground px-2 py-1.5"
      >
        {BLUE_VALUES.map((value) => {
          const done = validated.includes(value);
          const after = markers.filter((marker) => gapOf(marker) === value);
          const yellow = after.find((marker) => marker.color === 'yellow');
          const red = after.find((marker) => marker.color === 'red');
          return (
            <li key={value} className="flex min-w-0 flex-1 items-stretch">
              <span
                data-testid="track-number"
                data-value={value}
                data-validated={done}
                aria-label={
                  done
                    ? t('numberTrack.numberCut', { n: value })
                    : t('numberTrack.number', { n: value })
                }
                className={`flex h-11 min-w-0 flex-1 items-center justify-center rounded-md border font-bb-num text-2xl font-bold ${
                  done
                    ? 'border-[1.5px] border-bb-good bg-bb-good-fill text-bb-good'
                    : 'border-bb-border bg-white text-bb-ink'
                }`}
              >
                {value}
              </span>
              {value < BLUE_VALUES.length && (
                <span className="relative w-[22px] shrink-0">
                  {yellow && (
                    <MarkerChip
                      color="yellow"
                      side={yellow.side}
                      label={markerLabel(yellow)}
                      className="absolute top-0 left-1/2 -translate-x-1/2"
                    />
                  )}
                  {red && (
                    <MarkerChip
                      color="red"
                      side={red.side}
                      label={markerLabel(red)}
                      className="absolute bottom-0 left-1/2 -translate-x-1/2"
                    />
                  )}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// The table's open information as text: the detonator dial, the markers, the Validation tokens,
// what the mission put in play, and the last action as a line.
import {
  DIAL_SECTIONS,
  SKULL,
  slotAt,
  type DialSection,
  type LastAction,
  type TableView,
} from '@bomb-busters/rules';
import type { SeatPresence } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';
import { t as tr } from '../i18n';
import { faceLabel, seatName, valueLabel, wireLabel } from '../lib/text';

/** The blue numbers in play: "1-12" when they follow each other, else listed. */
function blueRange(values: readonly number[]): string {
  if (values.length === 0) return '-';
  const sorted = [...values].sort((a, b) => a - b);
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  return last - first + 1 === sorted.length ? `${first}-${last}` : sorted.join(', ');
}

/** The last action in words: who did what, with which wire and value, and how it went. */
function lastActionLine(
  view: TableView,
  presence: SeatPresence | null,
  action: LastAction | null,
): string {
  if (!action) return tr('last.none');
  const name = seatName(presence, action.seat);
  switch (action.type) {
    case 'place-info':
      return tr('last.placeInfo', {
        name,
        value: valueLabel(action.value),
        wire: wireLabel(view, presence, action.wire),
      });
    case 'dual-cut': {
      const actual = slotAt(view, action.target)?.slot.info;
      const result =
        action.result === 'cut'
          ? tr('last.result.cut', { own: action.own ? wireLabel(view, presence, action.own) : '' })
          : action.result === 'info'
            ? tr('last.result.info', { actual: actual == null ? '?' : valueLabel(actual) })
            : tr(`last.result.${action.result}`);
      return tr('last.dualCut', {
        name,
        wire: wireLabel(view, presence, action.target),
        value: valueLabel(action.value),
        result,
      });
    }
    case 'solo-cut':
      return tr('last.soloCut', {
        name,
        count: action.wires.length,
        value: valueLabel(action.value),
      });
    case 'reveal-red':
      return tr('last.revealRed', { name, count: action.wires.length });
  }
}

export function TableInfo({ view, presence }: { view: TableView; presence: SeatPresence | null }) {
  const { t } = useTranslation('bomb-busters');
  const section = DIAL_SECTIONS[view.dial] as DialSection;
  const markers = view.markers.map((marker) =>
    marker.side === '?'
      ? t('table.markerMaybe', { face: faceLabel(marker.face) })
      : faceLabel(marker.face),
  );
  return (
    <section aria-labelledby="bb-table" className="flex flex-col gap-1 rounded border p-3 text-sm">
      <h2 id="bb-table" className="font-semibold">
        {t('table.heading')}
      </h2>
      <p data-testid="dial">
        {t('table.dial', {
          section: t(`table.section.${section}`),
          count: Math.max(SKULL - view.dial, 0),
        })}
      </p>
      <p data-testid="markers">
        {markers.length ? t('table.markers', { list: markers.join(', ') }) : t('table.markersNone')}
      </p>
      <p data-testid="validated">
        {view.validated.length
          ? t('table.validated', { list: view.validated.join(', ') })
          : t('table.validatedNone')}
      </p>
      <p data-testid="in-play">
        {t('table.inPlay', {
          blue: blueRange(view.inPlay.blue),
          red: view.inPlay.red,
          yellow: view.inPlay.yellow,
        })}
      </p>
      <p data-testid="last-action" aria-live="polite" className="font-medium">
        {t('last.line', { line: lastActionLine(view, presence, view.lastAction) })}
      </p>
    </section>
  );
}

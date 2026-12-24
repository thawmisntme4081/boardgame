// Mission 30's timed steps in words (module `speed`), read from the view's open data and nothing
// else: what the crew must do now, and what a stop did (the panel's line and the toast).
import {
  SPEED_STAGES,
  speedCardCut,
  yellowShotDue,
  type SpeedStop,
  type TableView,
} from '@bomb-busters/rules';
import type { SeatPresence } from '@platform/ui/game';
import { t } from '../i18n';
import { seatName } from './text';

/** What is asked of the crew now (the texts `speed.step.*`). */
export type SpeedStep = 'free' | 'stopped' | 'card' | 'cardCut' | 'three' | 'shot' | 'last';

/** The current step of the mission, or `null` in another mission. */
export function speedStepOf(view: TableView): SpeedStep | null {
  const data = view.missionData.speed;
  if (!data) return null;
  // The yellow shot is made at once, before "Go" too.
  if (yellowShotDue(view)) return 'shot';
  if (!data.open) return 'stopped';
  if (data.step === 0) return 'free';
  if (data.cards.length > 1) return 'three';
  const [card] = data.cards;
  if (card === undefined) return 'last';
  return speedCardCut(view, card) ? 'cardCut' : 'card';
}

/** Each expert's count of uncut yellow wires, as announced at a stop. */
export const yellowsLine = (
  view: TableView,
  presence: SeatPresence | null,
  yellows: NonNullable<SpeedStop['yellows']>,
): string =>
  t('speed.stop.yellows', {
    list: view.seats
      .map((seat) =>
        t('speed.stop.yellowsOf', { name: seatName(presence, seat), n: yellows[seat] ?? 0 }),
      )
      .join(', '),
  });

/** What an expert said of the Number card they drew (never its value). */
export const drewLine = (
  presence: SeatPresence | null,
  drew: NonNullable<SpeedStop['drew']>,
): string =>
  t(drew.has ? 'speed.stop.drewHas' : 'speed.stop.drewHasNot', {
    name: seatName(presence, drew.seat),
  });

/** What a stop did, in order, in one line. */
export function stopLine(view: TableView, presence: SeatPresence | null, stop: SpeedStop): string {
  const parts: string[] = [];
  if (stop.canceled) {
    parts.push(t('speed.stop.canceled', { name: seatName(presence, stop.canceled) }));
  }
  if (stop.card !== null) {
    parts.push(t(stop.cut ? 'speed.stop.cut' : 'speed.stop.notCut', { value: stop.card }));
  }
  if (stop.dial) parts.push(t('speed.stop.dial'));
  if (stop.equipment) {
    parts.push(t('speed.stop.equipment', { card: t(`equipment.names.${stop.equipment}`) }));
  }
  if (stop.yellows) parts.push(yellowsLine(view, presence, stop.yellows));
  if (stop.mute) parts.push(t('speed.stop.mute', { name: seatName(presence, stop.mute) }));
  if (stop.drew) parts.push(drewLine(presence, stop.drew));
  if (stop.finished) parts.push(t('speed.stop.finished', { count: stop.finished.length }));
  if (stop.shot) parts.push(t(`speed.stop.shot.${stop.shot}`));
  if (parts.length === 0) parts.push(t('speed.stop.first'));
  return parts.join(' ');
}

/** The toast of the stop that just came: what it did, then the Number cards it revealed. */
export function stopToast(view: TableView, presence: SeatPresence | null, stop: SpeedStop): string {
  const cards = view.missionData.speed?.cards ?? [];
  const revealed = view.phase === 'playing' && (SPEED_STAGES[stop.stop - 1]?.reveal ?? 0) > 0;
  const line = t('speed.toast', { line: stopLine(view, presence, stop) });
  if (!revealed || cards.length === 0) return line;
  return `${line} ${t('speed.revealed', { count: cards.length, values: cards.join(', ') })}`;
}

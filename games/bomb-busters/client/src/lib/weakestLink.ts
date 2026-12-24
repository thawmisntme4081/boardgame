// Mission 34's guess and reveal, as the client picks and words them.
import type { AccuseMove, ConstraintChoice, SeatId, TableView } from '@bomb-busters/rules';
import type { SeatPresence } from '@platform/ui/game';
import { t } from '../i18n';
import type { Choices } from './picks';
import { seatName } from './text';

/** Whether the player is making the guess: `accuse` is on, `accuseSeat` and `accuseCard` are the picks. */
export const accusingOn = (choices: Choices): boolean => choices.accuse === '1';

/** The guess the picks describe, once both are made. */
export function accuseOf(choices: Choices): AccuseMove | null {
  const { accuseSeat, accuseCard } = choices;
  return accuseSeat && accuseCard
    ? {
        type: 'accuse',
        target: accuseSeat as SeatId,
        constraint: accuseCard as ConstraintChoice,
      }
    : null;
}

/** How the weakest link came out, in words; `null` while the cards are facedown. */
export function foundLine(view: TableView, presence: SeatPresence | null): string | null {
  const found = view.missionData['weakest-link']?.found;
  if (!found) return null;
  const key = found.reason === 'guessed' ? 'guessed' : found.skull ? 'stuckSkull' : 'stuck';
  return t(`weakestLink.found.${key}`, {
    name: seatName(presence, found.seat),
    card: found.constraint,
  });
}

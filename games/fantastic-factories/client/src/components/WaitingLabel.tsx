// The yellow label of a contractor whose effect waits (Foreman, Hired Hands, Specialist), shown
// beside its player from hiring until it is used. In the work phase it says what is happening now:
// a player with Foreman has no dice until they are chosen.
import type { PlayerState, SeatId, TableView } from '@factories/rules';
import { useTranslation } from 'react-i18next';

export function WaitingLabel({ view, seat }: { view: TableView; seat: SeatId }) {
  const { t } = useTranslation('fantastic-factories');
  const { waiting: effect, done } = view.players[seat] as PlayerState;
  // After "Done" an extra die not taken can no longer be taken, so there is nothing left to wait for.
  if (!effect || (view.phase === 'work' && done)) return null;
  // Hired Hands is used by the roll itself, so it never shows in the work phase.
  const key =
    view.phase === 'work' && effect !== 'hired-hands' ? (`${effect}Now` as const) : effect;
  return (
    <span className="rounded-md bg-ff-utility px-2 py-0.5 text-xs leading-4 font-bold text-ff-ink">
      {t(`effect.${key}`)}
    </span>
  );
}

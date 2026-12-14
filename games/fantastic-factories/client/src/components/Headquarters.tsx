// The player's dice and Headquarters: a button per unplaced die on each floor it may go to.
import {
  canActInView,
  FLOORS,
  floorDice,
  type PlayerState,
  type SeatId,
  type TableView,
} from '@factories/rules';
import { Button } from '@platform/ui/components/button';
import { useTranslation } from 'react-i18next';
import { placeText } from '../lib/text';
import { useFactories } from '../store';
import { Section } from './Field';

export function Headquarters({ view, you }: { view: TableView; you: SeatId }) {
  const { t } = useTranslation('fantastic-factories');
  const busy = useFactories((s) => s.busy);
  const send = useFactories((s) => s.send);
  const player = view.players[you] as PlayerState;
  return (
    <Section title={t('hq.title')}>
      <ul aria-label={t('dice.title')} className="flex flex-wrap gap-3 text-sm">
        {player.dice.map((die, i) => (
          <li key={i} className={die.place ? 'text-muted-foreground' : 'font-medium'}>
            {die.place
              ? t('dice.placed', { n: i + 1, value: die.value, place: placeText(die.place) })
              : t('dice.free', { n: i + 1, value: die.value })}
          </li>
        ))}
      </ul>
      <ul className="flex flex-col gap-2 text-sm">
        {FLOORS.map((floor) => {
          const workers = floorDice(player, floor);
          return (
            <li key={floor} className="flex flex-col gap-1">
              <span>
                {t(`hq.${floor}`)}
                {workers.length > 0 && ` · ${t('hq.workers', { values: workers.join(', ') })}`}
              </span>
              <div className="flex flex-wrap gap-1">
                {player.dice.map((die, i) =>
                  die.place ||
                  !canActInView(view, you, { type: 'place-hq', die: i, floor }) ? null : (
                    <Button
                      key={i}
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void send({ type: 'place-hq', die: i, floor })}
                      aria-label={`${t(`places.${floor}`)}: ${t('hq.place', { n: i + 1, value: die.value })}`}
                    >
                      {t('hq.place', { n: i + 1, value: die.value })}
                    </Button>
                  ),
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

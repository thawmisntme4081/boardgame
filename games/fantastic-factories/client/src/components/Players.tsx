// Every player's table as text: resources, goods, hand size, score, compound and dice (others'
// moves show up live, as each view arrives).
import { scoreOf, type PlayerState, type TableView } from '@factories/rules';
import type { SeatPresence } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';
import { cardName, placeText, seatName } from '../lib/text';
import { Section } from './Field';

export function Players({ view, presence }: { view: TableView; presence: SeatPresence | null }) {
  const { t } = useTranslation('fantastic-factories');
  return (
    <Section title={t('players.title')}>
      <ul className="flex flex-col gap-3 text-sm">
        {view.seats.map((seat) => {
          const player = view.players[seat] as PlayerState;
          const status =
            view.phase === 'market'
              ? view.market?.seat === seat
                ? t('players.turn')
                : ''
              : view.phase === 'work'
                ? player.done
                  ? t('players.done')
                  : t('players.working')
                : '';
          const compound = player.compound
            .map((built) =>
              built.activated
                ? t('players.activatedMark', { name: cardName(built.card) })
                : cardName(built.card),
            )
            .join(', ');
          const dice = player.dice
            .map((die) => (die.place ? `${die.value} (${placeText(die.place)})` : `${die.value}`))
            .join(', ');
          return (
            <li key={seat} aria-label={seatName(presence, seat)} className="flex flex-col gap-0.5">
              <span className="font-medium">
                {seatName(presence, seat)} {seat === view.you && t('board.you')}
                {status && ` · ${status}`}
              </span>
              <span>
                {t('players.line', {
                  metal: player.metal,
                  energy: player.energy,
                  goods: player.goods,
                  cards: view.handCounts[seat] ?? 0,
                  score: scoreOf(view, seat),
                })}
              </span>
              <span className="text-xs text-muted-foreground">
                {t('players.compound', { cards: compound || t('board.none') })}
              </span>
              {player.dice.length > 0 && (
                <span className="text-xs text-muted-foreground">{t('players.dice', { dice })}</span>
              )}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

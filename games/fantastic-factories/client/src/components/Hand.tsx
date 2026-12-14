// The player's hand, and "Build": a card from it, paid with another blueprint of the same tool.
import {
  blueprintOf,
  canActInView,
  type BlueprintId,
  type BuildMove,
  type SeatId,
  type TableView,
} from '@factories/rules';
import { Button } from '@platform/ui/components/button';
import { useTranslation } from 'react-i18next';
import { cardLine, cardName, recipesText } from '../lib/text';
import { useFactories } from '../store';
import { Pick, Section } from './Field';

export function Hand({ view, you }: { view: TableView; you: SeatId }) {
  const { t } = useTranslation('fantastic-factories');
  const choices = useFactories((s) => s.choices);
  const choose = useFactories((s) => s.choose);
  const busy = useFactories((s) => s.busy);
  const send = useFactories((s) => s.send);
  const hand = view.hands[you] ?? [];
  const card = (choices['build:card'] ?? '') as BlueprintId | '';
  const discard = (choices['build:discard'] ?? '') as BlueprintId | '';
  const move: BuildMove | null = card && discard ? { type: 'build', card, discard } : null;
  const working = view.phase === 'work';
  return (
    <Section title={t('hand.title', { count: hand.length })}>
      {hand.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('hand.empty')}</p>
      ) : (
        <ul className="flex flex-col gap-1 text-sm">
          {hand.map((entry) => (
            <li key={entry}>
              {cardLine(entry)}
              <br />
              <span className="text-xs text-muted-foreground">
                {t('card.recipe', { text: recipesText(entry) })}
              </span>
            </li>
          ))}
        </ul>
      )}
      {working && (
        <div className="flex flex-wrap items-end gap-2">
          <Pick
            label={t('hand.buildCard')}
            value={card}
            options={hand.map((entry) => ({ value: entry, text: cardName(entry) }))}
            onChange={(value) => {
              choose('build:card', value);
              choose('build:discard', '');
            }}
          />
          <Pick
            label={t('hand.buildDiscard')}
            value={discard}
            options={hand
              .filter(
                (entry) =>
                  card && entry !== card && blueprintOf(entry).tool === blueprintOf(card).tool,
              )
              .map((entry) => ({ value: entry, text: cardName(entry) }))}
            onChange={(value) => choose('build:discard', value)}
          />
          <Button
            size="sm"
            disabled={busy || !move || !canActInView(view, you, move)}
            onClick={() => move && void send(move)}
          >
            {t('hand.build')}
          </Button>
        </div>
      )}
    </Section>
  );
}

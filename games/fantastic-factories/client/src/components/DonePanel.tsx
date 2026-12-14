// "Done" for the work phase, with the discard down to the limits when the player is over them
// (12 metal and energy together, 10 cards): prefilled with the rules' default, changeable.
import {
  canActInView,
  defaultDiscard,
  discardOwed,
  type BlueprintId,
  type DoneMove,
  type PlayerState,
  type SeatId,
  type TableView,
} from '@factories/rules';
import { Button } from '@platform/ui/components/button';
import { useTranslation } from 'react-i18next';
import { cardName } from '../lib/text';
import { useFactories } from '../store';
import { Pick, Section } from './Field';

const upTo = (max: number) =>
  Array.from({ length: max + 1 }, (_, i) => ({ value: String(i), text: String(i) }));

export function DonePanel({ view, you }: { view: TableView; you: SeatId }) {
  const { t } = useTranslation('fantastic-factories');
  const choices = useFactories((s) => s.choices);
  const choose = useFactories((s) => s.choose);
  const busy = useFactories((s) => s.busy);
  const send = useFactories((s) => s.send);
  const player = view.players[you] as PlayerState;
  const hand = view.hands[you] ?? [];
  if (player.done) {
    return (
      <Section title={t('done.button')}>
        <p role="status" className="text-sm">
          {t('done.waiting')}
        </p>
      </Section>
    );
  }
  const owed = discardOwed(player, hand);
  const owes = owed.resources + owed.cards > 0;
  const fallback = defaultDiscard(player, hand);
  const metal = Number(choices['done:metal'] ?? fallback.metal);
  const energy = Number(choices['done:energy'] ?? fallback.energy);
  const cards = (
    choices['done:cards'] === undefined
      ? fallback.cards
      : choices['done:cards'].split(',').filter(Boolean)
  ) as BlueprintId[];
  const move: DoneMove = owes
    ? { type: 'done', discard: { metal, energy, cards } }
    : { type: 'done' };
  const toggle = (card: BlueprintId) =>
    choose(
      'done:cards',
      (cards.includes(card) ? cards.filter((c) => c !== card) : [...cards, card]).join(','),
    );
  return (
    <Section title={t('done.button')}>
      {owes && (
        <div className="flex flex-col gap-2 text-sm">
          <p role="alert">{t('done.owed', owed)}</p>
          <div className="flex flex-wrap items-end gap-2">
            <Pick
              label={t('done.metal')}
              value={String(metal)}
              options={upTo(player.metal)}
              onChange={(value) => choose('done:metal', value || '0')}
            />
            <Pick
              label={t('done.energy')}
              value={String(energy)}
              options={upTo(player.energy)}
              onChange={(value) => choose('done:energy', value || '0')}
            />
          </div>
          {owed.cards > 0 && (
            <fieldset className="flex flex-col gap-1">
              <legend className="text-xs text-muted-foreground">{t('done.cards')}</legend>
              {hand.map((card) => (
                <label key={card} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={cards.includes(card)}
                    onChange={() => toggle(card)}
                  />
                  {cardName(card)}
                </label>
              ))}
            </fieldset>
          )}
        </div>
      )}
      <Button
        className="self-start"
        disabled={busy || !canActInView(view, you, move)}
        onClick={() => void send(move)}
      >
        {t('done.button')}
      </Button>
    </Section>
  );
}

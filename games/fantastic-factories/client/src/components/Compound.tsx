// The player's compound: each built card with its recipes, and "Activate" with the dice, the
// blueprints to discard and the recipe to use chosen in selects.
import {
  blueprintOf,
  canActInView,
  diceNeeded,
  type ActivateMove,
  type BlueprintId,
  type BuiltCard,
  type PlayerState,
  type SeatId,
  type TableView,
} from '@factories/rules';
import { Button } from '@platform/ui/components/button';
import { useTranslation } from 'react-i18next';
import { cardLine, cardName, recipeText, recipesText } from '../lib/text';
import { useFactories } from '../store';
import { Pick, Section } from './Field';

function Activate({ view, you, built }: { view: TableView; you: SeatId; built: BuiltCard }) {
  const { t } = useTranslation('fantastic-factories');
  const choices = useFactories((s) => s.choices);
  const choose = useFactories((s) => s.choose);
  const busy = useFactories((s) => s.busy);
  const send = useFactories((s) => s.send);
  const recipe = blueprintOf(built.card).recipe;
  if (!recipe) return null;
  const key = `activate:${built.card}`;
  const option = Number(choices[`${key}:option`] ?? 0);
  const chosen = recipe[option] ?? recipe[0];
  if (!chosen) return null;
  const player = view.players[you] as PlayerState;
  const hand = view.hands[you] ?? [];
  const dieSlots = diceNeeded(chosen.dice);
  const discardSlots = chosen.cost.discard ?? 0;
  const dice = Array.from({ length: dieSlots }, (_, i) => choices[`${key}:die:${i}`] ?? '');
  const discards = Array.from(
    { length: discardSlots },
    (_, i) => choices[`${key}:discard:${i}`] ?? '',
  );
  const complete = dice.every(Boolean) && discards.every(Boolean);
  const move: ActivateMove | null = complete
    ? {
        type: 'activate',
        card: built.card,
        dice: dice.map(Number),
        ...(discardSlots > 0 && { discard: discards as BlueprintId[] }),
        ...(recipe.length > 1 && { option }),
      }
    : null;
  const freeDice = player.dice.flatMap((die, i) =>
    die.place ? [] : [{ value: String(i), text: t('dice.option', { n: i + 1, value: die.value }) }],
  );
  return (
    <div className="flex flex-wrap items-end gap-2">
      {recipe.length > 1 && (
        <Pick
          label={t('compound.recipe')}
          value={String(option)}
          options={recipe.map((entry, i) => ({ value: String(i), text: recipeText(entry) }))}
          onChange={(value) => choose(`${key}:option`, value || '0')}
        />
      )}
      {dice.map((value, i) => (
        <Pick
          key={`die-${i}`}
          label={t('compound.die', { n: i + 1 })}
          value={value}
          options={freeDice}
          onChange={(next) => choose(`${key}:die:${i}`, next)}
        />
      ))}
      {discards.map((value, i) => (
        <Pick
          key={`discard-${i}`}
          label={t('compound.discard', { n: i + 1 })}
          value={value}
          options={hand.map((card) => ({ value: card, text: cardName(card) }))}
          onChange={(next) => choose(`${key}:discard:${i}`, next)}
        />
      ))}
      <Button
        size="sm"
        disabled={busy || !move || !canActInView(view, you, move)}
        onClick={() => move && void send(move)}
        aria-label={`${t('compound.activate')} ${cardName(built.card)}`}
      >
        {t('compound.activate')}
      </Button>
    </div>
  );
}

export function Compound({ view, you }: { view: TableView; you: SeatId }) {
  const { t } = useTranslation('fantastic-factories');
  const player = view.players[you] as PlayerState;
  return (
    <Section title={t('compound.title')}>
      {player.compound.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('compound.empty')}</p>
      ) : (
        <ul className="flex flex-col gap-3 text-sm">
          {player.compound.map((built) => (
            <li key={built.card} className="flex flex-col gap-1">
              <span>{cardLine(built.card)}</span>
              <span className="text-xs text-muted-foreground">
                {t('card.recipe', { text: recipesText(built.card) })}
              </span>
              {built.activated ? (
                <span className="text-xs font-medium">{t('compound.activated')}</span>
              ) : (
                view.phase === 'work' && <Activate view={view} you={you} built={built} />
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

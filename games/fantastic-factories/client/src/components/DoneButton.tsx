// "Done" for the work phase: its label warns of unplaced dice. Over the limits (12 metal and
// energy together, 10 cards) it first opens the discard prompt, prefilled with the rules'
// default and changeable.
import {
  canActInView,
  defaultDiscard,
  discardOwed,
  HAND_LIMIT,
  kindOf,
  RESOURCE_LIMIT,
  type BlueprintId,
  type DoneMove,
  type PlayerState,
  type SeatId,
  type TableView,
} from '@factories/rules';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@platform/ui/components/dialog';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cardLine } from '../lib/text';
import { useFactories } from '../store';
import { BlueprintCard } from './art/BlueprintCard';
import { SymbolIcon } from './art/symbols';

const PRIMARY =
  'h-10 cursor-pointer rounded-lg bg-ff-ink px-[18px] text-[15px] font-bold text-white disabled:cursor-default disabled:bg-[#d9dfe6] disabled:text-ff-muted';
const STEP =
  'size-8 cursor-pointer rounded-[7px] border border-[#aab4bf] bg-white text-lg leading-none font-bold disabled:cursor-default disabled:opacity-40';

export function DoneButton({ view, you }: { view: TableView; you: SeatId }) {
  const { t } = useTranslation('fantastic-factories');
  const choices = useFactories((s) => s.choices);
  const choose = useFactories((s) => s.choose);
  const busy = useFactories((s) => s.busy);
  const send = useFactories((s) => s.send);
  const [open, setOpen] = useState(false);
  const player = view.players[you] as PlayerState;
  const hand = view.hands[you] ?? [];
  const owed = discardOwed(player, hand);
  const owes = owed.resources + owed.cards > 0;
  const fallback = defaultDiscard(player, hand);
  const amounts = {
    metal: Number(choices['done:metal'] ?? fallback.metal),
    energy: Number(choices['done:energy'] ?? fallback.energy),
  };
  const cards = (
    choices['done:cards'] === undefined
      ? fallback.cards
      : choices['done:cards'].split(',').filter(Boolean)
  ) as BlueprintId[];
  const move: DoneMove = owes ? { type: 'done', discard: { ...amounts, cards } } : { type: 'done' };
  const toggle = (card: BlueprintId) =>
    choose(
      'done:cards',
      (cards.includes(card) ? cards.filter((c) => c !== card) : [...cards, card]).join(','),
    );
  const unplaced = player.dice.filter((die) => !die.place).length;
  const label = player.done
    ? t('done.waitingShort')
    : unplaced > 0
      ? t('done.leave', { count: unplaced })
      : t('done.button');

  return (
    <>
      <button
        type="button"
        className={PRIMARY}
        // Over the limits, the prompt opens when "Done" with the default discard would be allowed.
        disabled={
          player.done ||
          busy ||
          !canActInView(view, you, owes ? { type: 'done', discard: fallback } : move)
        }
        onClick={() => (owes ? setOpen(true) : void send(move))}
      >
        {label}
      </button>
      <Dialog open={open && owes && !player.done} onOpenChange={setOpen}>
        <DialogContent className="font-ff-text text-ff-ink sm:max-w-3xl">
          <DialogTitle>{t('done.title')}</DialogTitle>
          <DialogDescription>
            {t('done.limits', { resources: RESOURCE_LIMIT, cards: HAND_LIMIT })}
          </DialogDescription>
          {owed.resources > 0 && (
            <div className="flex flex-col gap-2">
              <p aria-live="polite" className="font-semibold">
                {t('done.resources', {
                  picked: amounts.metal + amounts.energy,
                  owed: owed.resources,
                })}
              </p>
              <div className="flex gap-6">
                {(['metal', 'energy'] as const).map((key) => (
                  <div
                    key={key}
                    role="group"
                    aria-label={t(`done.${key}`)}
                    className="flex items-center gap-2"
                  >
                    <SymbolIcon name={key} label={t(`art.${key}`)} className="size-5" />
                    <button
                      type="button"
                      className={STEP}
                      aria-label={t(`done.less.${key}`)}
                      disabled={amounts[key] <= 0}
                      onClick={() => choose(`done:${key}`, String(amounts[key] - 1))}
                    >
                      -
                    </button>
                    <span className="w-6 text-center text-lg font-bold">{amounts[key]}</span>
                    <button
                      type="button"
                      className={STEP}
                      aria-label={t(`done.more.${key}`)}
                      disabled={amounts[key] >= player[key]}
                      onClick={() => choose(`done:${key}`, String(amounts[key] + 1))}
                    >
                      +
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
          {owed.cards > 0 && (
            <div className="flex flex-col gap-2">
              <p aria-live="polite" className="font-semibold">
                {t('done.cards', { picked: cards.length, owed: owed.cards })}
              </p>
              <ul className="flex max-h-[45vh] flex-wrap gap-2 overflow-y-auto p-1">
                {hand.map((card) => (
                  <li key={card} className="w-26">
                    <button
                      type="button"
                      className="block w-full cursor-pointer rounded-md"
                      aria-label={cardLine(card)}
                      aria-pressed={cards.includes(card)}
                      onClick={() => toggle(card)}
                    >
                      <BlueprintCard
                        kind={kindOf(card)}
                        state={cards.includes(card) ? 'picked' : 'idle'}
                      />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <button
            type="button"
            className={`${PRIMARY} self-start justify-self-end`}
            disabled={busy || !canActInView(view, you, move)}
            onClick={() => void send(move)}
          >
            {t('done.confirm')}
          </button>
        </DialogContent>
      </Dialog>
    </>
  );
}

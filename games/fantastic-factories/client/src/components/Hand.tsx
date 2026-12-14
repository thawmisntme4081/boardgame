// The hand in one row. In the work phase: click a card to build, then another blueprint of its
// tool to discard; while a compound card is being activated, click the cards it discards. While
// hiring on the market turn: click the card that pays.
import {
  blueprintOf,
  buildCost,
  canActInView,
  contractorKindOf,
  HAND_LIMIT,
  kindOf,
  type BlueprintId,
  type BuildMove,
  type PlayerState,
  type SeatId,
  type TableView,
} from '@factories/rules';
import { useTranslation } from 'react-i18next';
import { ACT_FIELDS, activateMoves, activation, marketMoves, marketPick } from '../lib/picks';
import { cardLine, cardName } from '../lib/text';
import { useFactories } from '../store';
import { BlueprintCard, type CardState } from './art/BlueprintCard';

interface HandCard {
  state: CardState;
  picked?: boolean;
  /** What a click does; absent, the card cannot be clicked. */
  onClick?: () => void;
}

export function Hand({ view, you }: { view: TableView; you: SeatId }) {
  const { t } = useTranslation('fantastic-factories');
  const choices = useFactories((s) => s.choices);
  const choose = useFactories((s) => s.choose);
  const busy = useFactories((s) => s.busy);
  const send = useFactories((s) => s.send);
  const hand = view.hands[you] ?? [];
  const player = view.players[you] as PlayerState;
  const pick = marketPick(marketMoves(view, you), choices);
  const hiring = pick?.row === 'contractors' ? pick : null;
  const working = view.phase === 'work';
  const building = working ? (hand.find((c) => c === choices['build:card']) ?? null) : null;
  const act = working ? activation(activateMoves(view, you), choices) : null;
  const discarding = act && act.discardSlots > 0 ? act : null;

  const move = (card: BlueprintId, discard: BlueprintId): BuildMove => ({
    type: 'build',
    card,
    discard,
  });
  const buildable = (card: BlueprintId) =>
    hand.some((discard) => canActInView(view, you, move(card, discard)));

  const describe = (card: BlueprintId): HandCard => {
    if (hiring) {
      if (!hiring.payable.includes(card)) return { state: 'off' };
      const picked = hiring.pay === card;
      return {
        state: picked ? 'picked' : 'legal',
        picked,
        onClick: () => choose('market:pay', card),
      };
    }
    if (!working) return { state: 'idle' };
    if (discarding) {
      const { discard } = discarding;
      if (discard.includes(card)) {
        const rest = discard.filter((other) => other !== card);
        return {
          state: 'picked',
          picked: true,
          onClick: () => choose('act:discard', rest.join(',')),
        };
      }
      if (!discarding.canAddDiscard(card)) return { state: 'off' };
      return {
        state: 'legal',
        onClick: () => choose('act:discard', [...discard, card].join(',')),
      };
    }
    if (building === card) {
      return { state: 'picked', picked: true, onClick: () => choose('build:card', '') };
    }
    if (building && canActInView(view, you, move(building, card))) {
      return { state: 'legal', onClick: () => void send(move(building, card)) };
    }
    if (!buildable(card)) return { state: 'off' };
    return {
      state: building ? 'off' : 'idle',
      onClick: () => {
        ACT_FIELDS.forEach((field) => choose(field, ''));
        choose('build:card', card);
      },
    };
  };

  const note = () => {
    if (hiring) {
      const contractor = view.marketplace.contractors[hiring.position];
      const tool = view.tools[hiring.position];
      return contractor && tool
        ? t('hand.onlyTool', {
            tool: t(`tools.${tool}`),
            name: t(`contractors.${contractorKindOf(contractor)}`),
          })
        : '';
    }
    if (discarding) {
      return t('hand.pickActivateDiscard', {
        count: discarding.discardSlots,
        name: cardName(discarding.card),
      });
    }
    if (building) {
      const { metal, energy } = buildCost(player.compound, building);
      const key = metal && energy ? 'both' : metal ? 'metal' : energy ? 'energy' : 'free';
      return t('hand.pickDiscard', {
        name: cardName(building),
        cost: t(`hand.cost.${key}`, { metal, energy }),
        tool: t(`tools.${blueprintOf(building).tool}`),
      });
    }
    const count = t('hand.count', { count: hand.length, limit: HAND_LIMIT });
    return working ? `${count} ${t('hand.dimmed')}` : count;
  };

  return (
    <section
      aria-label={t('hand.title', { count: hand.length })}
      className="px-1 font-ff-text text-ff-ink"
    >
      <div className="flex items-baseline gap-2.5 pb-2">
        <h2 className="font-ff-title text-lg leading-none font-semibold">{t('hand.heading')}</h2>
        <span aria-live="polite" className="text-sm">
          {hand.length === 0 ? t('hand.empty') : note()}
        </span>
      </div>
      <ul className="flex min-h-[161px] gap-2">
        {hand.map((card) => {
          const { state, picked, onClick } = describe(card);
          // The card Laboratory drew this round.
          const drawn = view.laboratoryDraw === card;
          return (
            <li key={card} className="relative min-w-0 flex-[0_1_114px]">
              <button
                type="button"
                className={`block w-full cursor-pointer rounded-md disabled:cursor-default ${drawn ? 'outline-3 outline-[#f2b705]' : ''}`}
                aria-label={drawn ? `${cardLine(card)}. ${t('hand.new')}` : cardLine(card)}
                aria-pressed={!!picked}
                disabled={busy || !onClick}
                onClick={onClick}
              >
                <BlueprintCard kind={kindOf(card)} state={state} />
              </button>
              {drawn && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-lg bg-[#f2b705] px-2 text-xs leading-4 font-bold whitespace-nowrap"
                >
                  {t('hand.new')}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

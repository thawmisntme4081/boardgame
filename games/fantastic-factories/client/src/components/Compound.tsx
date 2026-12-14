// The player's compound: the built cards in 7 columns, grouped by type. In the work phase a card
// that takes the picked die (or needs no die) lights up; a click puts the die on it and runs it
// at once when nothing else is needed, otherwise the card is filled (dice, recipe, discards from
// the hand) and confirmed in the strip. A used card keeps its dice and shows what it made.
import {
  blueprintOf,
  canActInView,
  CARD_TYPES,
  END_COMPOUND,
  kindOf,
  powerOf,
  prestigeOf,
  type BlueprintId,
  type BuiltCard,
  type Made,
  type PlayerState,
  type SeatId,
  type TableView,
} from '@factories/rules';
import { useTranslation } from 'react-i18next';
import { dieColor } from '../lib/dieColor';
import {
  ACT_FIELDS,
  activateMoves,
  activation,
  immediateMove,
  pickedDie,
  startMoves,
  type Activation,
} from '../lib/picks';
import { cardLine, cardName, gainText, recipesText } from '../lib/text';
import { useFactories } from '../store';
import { BuiltBlueprintCard, type CardState } from './art/BlueprintCard';
import type { PlacedDie } from './art/RecipeTokens';
import { SymbolIcon, type SymbolName } from './art/symbols';
import { Resources } from './Resources';
import { WaitingLabel } from './WaitingLabel';

const MADE: readonly (readonly [keyof Made, SymbolName])[] = [
  ['goods', 'goods'],
  ['metal', 'metal'],
  ['energy', 'energy'],
  ['draw', 'blueprint'],
];

/** The footer of a used card: "+2 goods +1 metal" in symbols. */
function MadeLine({ made }: { made: Made | undefined }) {
  const { t } = useTranslation('fantastic-factories');
  const parts = MADE.filter(([key]) => (made?.[key] ?? 0) > 0);
  if (parts.length === 0) return <>{t('art.used')}</>;
  return (
    <>
      <span className="sr-only">{t('compound.made')}</span>
      {parts.map(([key, symbol]) => (
        <span key={key} className="inline-flex items-center gap-[0.1em]">
          +{made?.[key]}
          <SymbolIcon name={symbol} label={t(`art.${symbol}`)} className="size-[1.2em]" />
        </span>
      ))}
    </>
  );
}

const STRIP_BUTTON =
  'h-7.5 flex-none cursor-pointer rounded-[7px] border px-3 text-sm font-semibold disabled:cursor-default disabled:opacity-50';

function ActivationStrip({ view, you, act }: { view: TableView; you: SeatId; act: Activation }) {
  const { t } = useTranslation('fantastic-factories');
  const choose = useFactories((s) => s.choose);
  const busy = useFactories((s) => s.busy);
  const send = useFactories((s) => s.send);
  const name = cardName(act.card);
  const recipe = blueprintOf(act.card).recipe ?? [];
  const dice = act.diceSlots - act.dice.length;
  const discards = act.discardSlots - act.discard.length;
  const message =
    dice > 0
      ? t('compound.addDice', { count: dice, name })
      : discards > 0
        ? t('compound.pickDiscards', { count: discards, name })
        : act.options.length > 1 && act.option === null
          ? t('compound.chooseRecipe', { name })
          : t('compound.ready', { name });
  const { move } = act;
  return (
    <div className="flex min-h-8.5 min-w-0 flex-1 items-center gap-2 rounded-lg bg-white py-0.5 pr-0.5 pl-3">
      <p aria-live="polite" className="min-w-0 flex-1 text-sm leading-tight">
        {message}
      </p>
      {act.options.length > 1 && (
        <div role="group" aria-label={t('compound.recipe')} className="flex gap-1.5">
          {act.options.map((option) => {
            const entry = recipe[option];
            return (
              entry && (
                <button
                  key={option}
                  type="button"
                  className={`${STRIP_BUTTON} ${act.option === option ? 'border-ff-ink bg-ff-ink text-white' : 'border-[#aab4bf] bg-white'}`}
                  aria-pressed={act.option === option}
                  onClick={() => choose('act:option', act.option === option ? '' : String(option))}
                >
                  {gainText(entry)}
                </button>
              )
            );
          })}
        </div>
      )}
      <button
        type="button"
        className={`${STRIP_BUTTON} border-[#aab4bf] bg-white`}
        onClick={() => ACT_FIELDS.forEach((field) => choose(field, ''))}
      >
        {t('compound.cancel')}
      </button>
      <button
        type="button"
        className="h-7.5 flex-none cursor-pointer rounded-[7px] bg-ff-ink px-4.5 text-sm font-bold text-white disabled:cursor-default disabled:bg-[#d9dfe6] disabled:text-ff-muted"
        aria-label={`${t('compound.activate')} ${name}`}
        disabled={busy || !move || !canActInView(view, you, move)}
        onClick={() => move && void send(move)}
      >
        {t('compound.activate')}
      </button>
    </div>
  );
}

export function Compound({ view, you }: { view: TableView; you: SeatId }) {
  const { t } = useTranslation('fantastic-factories');
  const choices = useFactories((s) => s.choices);
  const choose = useFactories((s) => s.choose);
  const busy = useFactories((s) => s.busy);
  const send = useFactories((s) => s.send);
  const player = view.players[you] as PlayerState;
  const moves = activateMoves(view, you);
  const act = activation(moves, choices);
  // A card with a power is set up in the work panel; only recipe cards use the strip here.
  const filling = act && !powerOf(act.card) ? act : null;
  const picked = pickedDie(view, you, choices);
  const prestige = prestigeOf(player.compound);
  const cards = player.compound
    .map((built, i) => ({ built, prestige: prestige[i] }))
    .sort(
      (a, b) =>
        CARD_TYPES.indexOf(blueprintOf(a.built.card).type) -
        CARD_TYPES.indexOf(blueprintOf(b.built.card).type),
    );

  /** Forgets every other pick and starts filling `card` with `die` on it. */
  const open = (card: BlueprintId, die: number | null) => {
    ACT_FIELDS.forEach((field) => choose(field, ''));
    choose('build:card', '');
    choose('die', '');
    choose('act:card', card);
    choose('act:dice', die === null ? '' : String(die));
  };

  /** Training and Golem are set up in the work panel (Mega Factory takes its dice first). */
  const inPanel = (card: BlueprintId) => {
    const power = powerOf(card);
    return !!power && power !== 'robot' && power !== 'mega-factory';
  };

  const start = (card: BlueprintId) => {
    if (inPanel(card)) {
      // A die clicked in the tray before the card is taken along, when the card can change it.
      const die = choices['die'] ? Number(choices['die']) : null;
      const fits = die !== null && moves.some((m) => m.card === card && m.dice.includes(die));
      open(card, fits ? die : null);
      return;
    }
    const now = immediateMove(moves, card, picked);
    if (now) {
      void send(now);
      return;
    }
    const needsDice = startMoves(moves, card, picked).some((m) => m.dice.length > 0);
    open(card, needsDice ? picked : null);
  };

  const describe = (
    built: BuiltCard,
  ): { state: CardState; dice?: PlacedDie[]; action?: string; onClick?: () => void } => {
    const { card } = built;
    if (built.activated) {
      const dice = player.dice.flatMap((die) =>
        die.place?.kind === 'card' && die.place.card === card
          ? [{ value: die.value, color: dieColor(you, die.extra) }]
          : [],
      );
      return { state: 'used', dice };
    }
    if (act?.card === card) {
      if (inPanel(card)) return { state: 'picked' };
      const dice = act.dice.map((i) => ({
        value: player.dice[i]?.value ?? 0,
        color: dieColor(you, player.dice[i]?.extra),
      }));
      if (picked === null || !act.canAddDie(picked)) return { state: 'picked', dice };
      return {
        state: 'legal',
        dice,
        onClick: () => {
          choose('die', '');
          choose('act:dice', [...act.dice, picked].join(','));
        },
      };
    }
    // A card set up in the panel lights up whatever die is picked: its die is chosen there.
    const options = inPanel(card)
      ? moves.filter((m) => m.card === card)
      : startMoves(moves, card, picked);
    if (options.length === 0) return { state: 'idle' };
    const needsDice = !inPanel(card) && options.some((m) => m.dice.length > 0);
    return {
      state: 'legal',
      ...(!needsDice && { action: t('compound.activate') }),
      onClick: () => start(card),
    };
  };

  return (
    <section
      aria-label={t('compound.title')}
      className="flex flex-col gap-2 rounded-[10px] bg-[#c2cbd5] px-3 py-2.5 font-ff-text text-ff-ink"
    >
      {/* While a card is being activated, the strip takes the rest of the heading's row (and a
          little of its margins), so the board does not grow past the screen. */}
      <div className={`flex gap-2.5 ${filling ? '-mt-1.5 -mb-1 items-center' : 'items-baseline'}`}>
        <h2 className="font-ff-title text-lg leading-none font-semibold whitespace-nowrap">
          {t('compound.title')}
        </h2>
        {filling ? (
          <ActivationStrip view={view} you={you} act={filling} />
        ) : (
          <span className="text-sm">
            {t('compound.built', { count: player.compound.length, limit: END_COMPOUND })}
          </span>
        )}
        {/* In the work phase the panel beside the Headquarters shows them and the label. */}
        {view.phase !== 'work' && <WaitingLabel view={view} seat={you} />}
        {view.phase !== 'work' && (
          <div className="ml-auto">
            <Resources player={player} />
          </div>
        )}
      </div>
      {player.compound.length === 0 ? (
        <p className="text-sm text-ff-muted">{t('compound.empty')}</p>
      ) : (
        <ul className="grid grid-cols-7 gap-2">
          {cards.map(({ built, prestige: worth }) => {
            const { state, dice, action, onClick } = describe(built);
            const label = [
              cardLine(built.card),
              t('card.recipe', { text: recipesText(built.card) }),
              ...(built.activated ? [t('compound.activated')] : []),
            ].join('. ');
            return (
              <li key={built.card} className="min-w-0">
                <button
                  type="button"
                  className="block w-full cursor-pointer rounded-[6px] text-left disabled:cursor-default"
                  aria-label={label}
                  aria-pressed={act?.card === built.card}
                  disabled={busy || !onClick}
                  onClick={onClick}
                >
                  <BuiltBlueprintCard
                    kind={kindOf(built.card)}
                    state={state}
                    {...(kindOf(built.card) === 'beacon' && { prestige: worth })}
                    {...(dice && { dice })}
                    {...(action && { action })}
                    {...(built.activated && { made: <MadeLine made={built.made} /> })}
                  />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

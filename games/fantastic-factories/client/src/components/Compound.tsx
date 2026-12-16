// The player's compound: the built cards in 7 columns, grouped by type. In the work phase a card
// that takes the picked die (or needs no die) lights up; a click puts the die on it and runs it
// at once when nothing else is needed, otherwise the card is filled (dice, recipe, discards from
// the hand) and confirmed in the strip. Replicator first asks for the marketplace card it copies
// (`CopyRow`), then is filled with that card's recipe. A used card, or one that triggered on its
// own, keeps its dice and shows what it made.
import {
  blueprintOf,
  canActInView,
  CARD_TYPES,
  END_COMPOUND,
  kindOf,
  powerOf,
  prestigeOf,
  REPLICATOR_ENERGY,
  type BlueprintId,
  type BuiltCard,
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
  actSource,
  choosingCopy,
  immediateMove,
  pickedDie,
  slotsOnCard,
  startMoves,
  type Activation,
} from '../lib/picks';
import { cardLine, cardName, gainText, recipesText, recipeText } from '../lib/text';
import { useFactories } from '../store';
import { BuiltBlueprintCard, type CardState } from './art/BlueprintCard';
import type { PlacedDie } from './art/RecipeTokens';
import { MadeLine } from './Made';
import { Resources } from './Resources';
import { WaitingLabel } from './WaitingLabel';

const STRIP_BUTTON =
  'h-7.5 flex-none cursor-pointer rounded-[7px] border px-3 text-sm font-semibold disabled:cursor-default disabled:opacity-50';

function ActivationStrip({
  view,
  you,
  act,
  source,
}: {
  view: TableView;
  you: SeatId;
  act: Activation;
  /** The card whose recipe is filled: the card itself, or the one Replicator copies. */
  source: BlueprintId;
}) {
  const { t } = useTranslation('fantastic-factories');
  const choose = useFactories((s) => s.choose);
  const busy = useFactories((s) => s.busy);
  const send = useFactories((s) => s.send);
  const name = cardName(act.card);
  const recipe = blueprintOf(source).recipe ?? [];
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
  const chosen = act.option === null ? undefined : recipe[act.option];
  const copied =
    act.copy === null
      ? ''
      : `${t('replicator.costs', {
          name: cardName(source),
          recipe: chosen ? recipeText(chosen) : recipesText(source),
          energy: REPLICATOR_ENERGY,
        })} `;
  return (
    <div className="flex min-h-8.5 min-w-0 flex-1 items-center gap-2 rounded-lg bg-white py-0.5 pr-0.5 pl-3">
      <p aria-live="polite" className="min-w-0 flex-1 text-sm leading-tight">
        {copied}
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
  const source = actSource(view, choices);
  const copying = choosingCopy(view, you, choices);
  // A card with a power is set up in the work panel; only recipes use the strip here.
  const filling = act && source && !powerOf(source) ? { act, source } : null;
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

  /** Training and Golem are set up in the work panel, their dice picked there. */
  const inPanel = (card: BlueprintId) => {
    const power = powerOf(card);
    return !!power && power !== 'robot' && slotsOnCard(power) === 0;
  };

  const start = (card: BlueprintId) => {
    if (inPanel(card) || blueprintOf(card).copier) {
      // A die clicked in the tray before the card is taken along, when the card can use it
      // (Replicator checks that once its card is picked).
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
          ? [{ value: die.value, color: dieColor(you, die.extra, !!view.machine) }]
          : [],
      );
      return { state: 'used', dice };
    }
    if (copying === card) return { state: 'picked' };
    if (act?.card === card && source) {
      const power = powerOf(source);
      if (power && slotsOnCard(power) === 0) return { state: 'picked' };
      const dice = act.dice.map((i) => ({
        value: player.dice[i]?.value ?? 0,
        color: dieColor(you, player.dice[i]?.extra, !!view.machine),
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
    // A card set up in the panel, or Replicator, lights up whatever die is picked: its die is
    // chosen afterwards.
    const later = inPanel(card) || !!blueprintOf(card).copier;
    const options = later ? moves.filter((m) => m.card === card) : startMoves(moves, card, picked);
    if (options.length === 0) return { state: 'idle' };
    const needsDice = !later && options.some((m) => m.dice.length > 0);
    return {
      state: 'legal',
      ...(!needsDice && { action: t('compound.activate') }),
      onClick: () => start(card),
    };
  };

  /** The card Replicator copies: being filled now, or copied earlier this round. */
  const copiedBy = (built: BuiltCard): BlueprintId | undefined =>
    built.copied ??
    (act?.card === built.card && act.copy !== null ? (source ?? undefined) : undefined);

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
          <ActivationStrip view={view} you={you} {...filling} />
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
            const copied = copiedBy(built);
            const copyTag =
              copied &&
              t(built.activated ? 'compound.copied' : 'compound.copying', {
                name: cardName(copied),
              });
            const label = [
              cardLine(built.card),
              ...(copyTag ? [copyTag] : []),
              t('card.recipe', { text: recipesText(copied ?? built.card) }),
              ...(built.activated
                ? [t(blueprintOf(built.card).trigger ? 'compound.triggered' : 'compound.activated')]
                : []),
            ].join('. ');
            return (
              <li key={built.card} className="relative min-w-0">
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
                    {...(copied && { recipeKind: kindOf(copied) })}
                    {...(dice && { dice })}
                    {...(action && { action })}
                    {...(built.activated && {
                      made: <MadeLine card={built.card} made={built.made} />,
                    })}
                  />
                </button>
                {copyTag && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute -bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-lg px-2 text-xs leading-4 font-bold whitespace-nowrap ${built.activated ? 'bg-[#cdd5dd] text-ff-ink' : 'bg-ff-ink text-white'}`}
                  >
                    {copyTag}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

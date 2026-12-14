// The work panel's part for card powers and Specialist: the value picker for an extra die (Golem,
// Mega Factory, Specialist), Black Market's split, the strip saying what will happen, with
// "Cancel" and the confirm button, and Specialist's strip while its die waits. Replicator's
// copies of these powers are set up here too.
import {
  BLACK_MARKET_MAX,
  blackMarketValue,
  canActInView,
  changedValue,
  DIE_MAX,
  DIE_MIN,
  MEGA_FACTORY_DICE,
  REPLICATOR_ENERGY,
  TRAINING_ENERGY,
  type PlayerState,
  type SeatId,
  type TableView,
} from '@factories/rules';
import { useTranslation } from 'react-i18next';
import { ACT_FIELDS, powerMove, type PowerPick } from '../lib/picks';
import { cardName } from '../lib/text';
import { useFactories } from '../store';
import { Die } from './art/Die';
import { SymbolIcon } from './art/symbols';

const VALUES = Array.from({ length: DIE_MAX - DIE_MIN + 1 }, (_, i) => DIE_MIN + i);

const STRIP = 'flex min-h-11 items-center gap-2 rounded-lg bg-[#eef2f5] py-1 pr-1 pl-3';
const SECONDARY =
  'h-8.5 flex-none cursor-pointer rounded-[7px] border border-[#aab4bf] bg-white px-3 text-sm font-semibold';
const CONFIRM =
  'h-9 flex-none cursor-pointer rounded-lg bg-ff-ink px-4 text-[15px] font-bold text-white disabled:cursor-default disabled:bg-[#d9dfe6] disabled:text-ff-muted';

/** Six white dice, 1 to 6; Golem's show what each costs. */
export function ValuePicker({
  view,
  you,
  pick,
}: {
  view: TableView;
  you: SeatId;
  pick: PowerPick;
}) {
  const { t } = useTranslation('fantastic-factories');
  const choose = useFactories((s) => s.choose);
  const golem = pick.power === 'golem';
  return (
    <ul aria-label={t('power.values')} className="flex min-h-[68px] items-center gap-1.5">
      {VALUES.map((value) => {
        const selected = pick.value === value;
        return (
          <li key={value}>
            <button
              type="button"
              className={`flex cursor-pointer flex-col items-center gap-0.5 rounded-[13px] border-[3px] p-0.5 text-[13px] leading-none font-semibold disabled:cursor-default disabled:opacity-40 ${selected ? 'border-ff-ink bg-[#f2b705]' : 'border-transparent'}`}
              aria-pressed={selected}
              aria-label={t(golem ? 'power.valueFor' : 'power.value', { value })}
              disabled={!canActInView(view, you, powerMove(pick, pick.dice, value))}
              onClick={() => choose('act:value', String(value))}
            >
              <Die value={value} color="white" size={42} />
              {golem && (
                <span className="inline-flex items-center gap-0.5">
                  {value}
                  <SymbolIcon name="energy" className="size-3.5" />
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

const STEP =
  'h-8.5 w-8.5 cursor-pointer rounded-[7px] border border-[#aab4bf] bg-white text-base leading-none font-bold disabled:cursor-default disabled:opacity-40';

/** Black Market's split: "-" and "+" move one of the 4 between metal and energy. */
export function SplitPicker({
  view,
  you,
  pick,
}: {
  view: TableView;
  you: SeatId;
  pick: PowerPick;
}) {
  const { t } = useTranslation('fantastic-factories');
  const choose = useFactories((s) => s.choose);
  const split = pick.split;
  if (!split) return null;
  const step = (key: 'metal' | 'energy', by: 1 | -1) => {
    const metal = split.metal + (key === 'metal' ? by : -by);
    const next = { metal, energy: BLACK_MARKET_MAX - metal };
    return {
      disabled: !canActInView(view, you, powerMove({ ...pick, split: next })),
      onClick: () => choose('act:metal', String(metal)),
    };
  };
  return (
    <div className="flex min-h-[68px] flex-wrap items-center gap-7">
      {(['metal', 'energy'] as const).map((key) => (
        <div
          key={key}
          role="group"
          aria-label={t(`blackMarket.${key}`)}
          className="flex items-center gap-2 text-[15px] font-semibold"
        >
          <span className="inline-flex w-20 items-center gap-1">
            <SymbolIcon name={key} className="size-5" />
            {t(`blackMarket.${key}`)}
          </span>
          <button
            type="button"
            className={STEP}
            aria-label={t(`blackMarket.less.${key}`)}
            {...step(key, -1)}
          >
            -
          </button>
          <span aria-live="polite" className="w-5.5 text-center text-[22px]">
            {split[key]}
          </span>
          <button
            type="button"
            className={STEP}
            aria-label={t(`blackMarket.more.${key}`)}
            {...step(key, 1)}
          >
            +
          </button>
        </div>
      ))}
    </div>
  );
}

export function PowerStrip({ view, you, pick }: { view: TableView; you: SeatId; pick: PowerPick }) {
  const { t } = useTranslation('fantastic-factories');
  const choose = useFactories((s) => s.choose);
  const busy = useFactories((s) => s.busy);
  const send = useFactories((s) => s.send);
  const player = view.players[you] as PlayerState;
  const { power, dice, value } = pick;
  const name = pick.source ? cardName(pick.source) : t('contractors.specialist');
  const move = powerMove(pick);
  const energy = TRAINING_ENERGY;
  // What Black Market's card costs, and what is taken of it.
  const discarded = power === 'black-market' ? pick.discard[0] : undefined;
  const cost = discarded ? blackMarketValue(discarded) : null;
  const taken = cost ? (cost.split ? BLACK_MARKET_MAX : cost.metal + cost.energy) : 0;

  const message = () => {
    switch (power) {
      case 'flip':
      case 'down':
      case 'up': {
        const die = player.dice[dice[0] ?? -1];
        return die
          ? t(`power.${power}`, {
              name,
              from: die.value,
              to: changedValue(power, die.value),
              energy,
            })
          : t('power.pickDie', { name });
      }
      case 'reroll':
        return dice.length > 0
          ? t('power.picked', { count: dice.length })
          : t('power.pickDice', { name });
      case 'golem':
        return value === null
          ? t('power.golemPick', { name, energy: player.energy })
          : t('power.golemValue', { value, energy: player.energy });
      case 'mega-factory':
        if (dice.length < MEGA_FACTORY_DICE) {
          return t('compound.addDice', { count: MEGA_FACTORY_DICE - dice.length, name });
        }
        return value === null ? t('power.pickValue', { name }) : t('power.extraValue', { value });
      case 'black-market': {
        if (dice.length === 0) return t('blackMarket.addDie', { name });
        if (!discarded || !cost) return t('blackMarket.pickCard', { name });
        const parts = (['metal', 'energy'] as const)
          .filter((key) => cost[key] > 0)
          .map((key) => t(`recipe.${key}`, { amount: cost[key] }))
          .join(', ');
        return t(cost.split ? 'blackMarket.split' : 'blackMarket.all', {
          card: cardName(discarded),
          cost: parts,
          count: taken,
          total: cost.metal + cost.energy,
        });
      }
      // On its own card Robot runs at once: only Replicator's copy of it is set up here.
      case 'robot':
        return t('power.robot', { name });
      case 'specialist':
        return value === null ? t('power.pickValue', { name }) : t('power.extraValue', { value });
    }
  };

  const confirm = () => {
    switch (power) {
      case 'flip':
      case 'down':
      case 'up':
        return t(`power.confirm.${power}`);
      case 'reroll':
        return t('power.confirm.reroll', { count: dice.length, energy });
      case 'black-market':
        return discarded ? t('blackMarket.take', { count: taken }) : t('compound.activate');
      case 'robot':
        return t('compound.activate');
      default:
        return t('power.confirm.take');
    }
  };

  return (
    <div className={STRIP}>
      <p aria-live="polite" className="min-w-0 flex-1 text-sm leading-tight">
        {message()}
        {pick.copy !== null && ` ${t('replicator.extra', { energy: REPLICATOR_ENERGY })}`}
      </p>
      <button
        type="button"
        className={SECONDARY}
        onClick={() => ACT_FIELDS.forEach((field) => choose(field, ''))}
      >
        {t('compound.cancel')}
      </button>
      <button
        type="button"
        className={CONFIRM}
        disabled={busy || !canActInView(view, you, move)}
        onClick={() => void send(move)}
      >
        {confirm()}
      </button>
    </div>
  );
}

/** Specialist's die waits: what it is, and the button that takes it. */
export function SpecialistStrip({ message }: { message: string }) {
  const { t } = useTranslation('fantastic-factories');
  const choose = useFactories((s) => s.choose);
  return (
    <div className={STRIP}>
      <p aria-live="polite" className="min-w-0 flex-1 text-sm leading-tight">
        {message}
      </p>
      <button
        type="button"
        className={SECONDARY}
        onClick={() => {
          ACT_FIELDS.forEach((field) => choose(field, ''));
          choose('build:card', '');
          choose('act:take', 'specialist');
        }}
      >
        {t('specialist.take')}
      </button>
    </div>
  );
}

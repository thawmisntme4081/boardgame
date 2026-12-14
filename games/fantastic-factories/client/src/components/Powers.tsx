// The work panel's part for card powers and Specialist: the value picker for an extra die (Golem,
// Mega Factory, Specialist), the strip saying what will happen, with "Cancel" and the confirm
// button, and Specialist's strip while its die waits.
import {
  canActInView,
  changedValue,
  DIE_MAX,
  DIE_MIN,
  MEGA_FACTORY_DICE,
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
              disabled={!canActInView(view, you, powerMove(pick.card, pick.dice, value))}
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

export function PowerStrip({ view, you, pick }: { view: TableView; you: SeatId; pick: PowerPick }) {
  const { t } = useTranslation('fantastic-factories');
  const choose = useFactories((s) => s.choose);
  const busy = useFactories((s) => s.busy);
  const send = useFactories((s) => s.send);
  const player = view.players[you] as PlayerState;
  const { power, dice, value } = pick;
  const name = pick.card ? cardName(pick.card) : t('contractors.specialist');
  const move = powerMove(pick.card, dice, value);
  const energy = TRAINING_ENERGY;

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
      // Robot runs at once, so it is never set up here.
      case 'robot':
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
      default:
        return t('power.confirm.take');
    }
  };

  return (
    <div className={STRIP}>
      <p aria-live="polite" className="min-w-0 flex-1 text-sm leading-tight">
        {message()}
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

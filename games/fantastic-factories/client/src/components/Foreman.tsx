// Foreman, in place of the roll: one box per die, "-" and "+" stepping through "?" and 1 to 6.
// Dice left at "?" are rolled.
import { canActInView, DIE_MAX, type SeatId, type TableView } from '@factories/rules';
import { useTranslation } from 'react-i18next';
import { dieColor } from '../lib/dieColor';
import { useForeman } from '../lib/foreman';
import { useFactories } from '../store';
import { Die } from './art/Die';

const STEP =
  'h-7 w-7.5 cursor-pointer rounded-[7px] border border-[#aab4bf] bg-white text-base leading-none font-bold disabled:cursor-default disabled:opacity-40';

/** "?" is one step below 1 and one above 6. */
function stepped(value: number | null, by: 1 | -1): number | null {
  const steps = DIE_MAX + 1;
  return ((value ?? 0) + by + steps) % steps || null;
}

export function ForemanPicker({ view, you }: { view: TableView; you: SeatId }) {
  const { t } = useTranslation('fantastic-factories');
  const choose = useFactories((s) => s.choose);
  const { values } = useForeman(view, you);
  const step = (at: number, by: 1 | -1) => {
    const next = values.map((value, i) => (i === at ? stepped(value, by) : value));
    const allowed = canActInView(view, you, { type: 'choose-dice', values: next });
    return {
      disabled: !allowed,
      onClick: () => choose('foreman', next.map((value) => value ?? '').join(',')),
    };
  };
  return (
    <ul aria-label={t('foreman.title')} className="flex justify-start gap-3.5">
      {values.map((value, i) => (
        <li key={i} className="flex flex-col items-center gap-1">
          <span
            className="flex size-14 items-center justify-center"
            role="group"
            aria-label={
              value === null
                ? t('foreman.rolled', { n: i + 1 })
                : t('foreman.die', { n: i + 1, value })
            }
          >
            {value === null ? (
              <span className="box-border flex size-14 items-center justify-center rounded-[12px] border-[3px] border-dashed border-[#aab4bf] text-[26px] font-bold">
                ?
              </span>
            ) : (
              <Die value={value} color={dieColor(you, false, !!view.machine)} size={56} />
            )}
          </span>
          <span className="flex gap-1">
            <button
              type="button"
              className={STEP}
              aria-label={t('foreman.lower', { n: i + 1 })}
              {...step(i, -1)}
            >
              -
            </button>
            <button
              type="button"
              className={STEP}
              aria-label={t('foreman.raise', { n: i + 1 })}
              {...step(i, 1)}
            >
              +
            </button>
          </span>
        </li>
      ))}
    </ul>
  );
}

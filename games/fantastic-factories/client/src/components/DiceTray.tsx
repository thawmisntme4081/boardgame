// The unplaced dice of the work phase. Usually a click picks the die the next space takes; while
// a Training card is set up, clicks pick the dice it changes, and the new value shows beside the
// die. Extra dice are white. With 6 dice or more they shrink, so the tray stays on one row.
import {
  canActInView,
  changedValue,
  type PlayerState,
  type SeatId,
  type TableView,
} from '@factories/rules';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { dieColor } from '../lib/dieColor';
import { diceOnCard, pickedDie, powerMove, powerPick } from '../lib/picks';
import { useFactories } from '../store';
import { Die } from './art/Die';

/** The dice's size and frame, by how many the tray shows. */
function sizeFor(count: number) {
  if (count < 6) return { size: 56, frame: 'rounded-[15px] border-[3px] p-[3px]', gap: 'gap-2' };
  if (count < 8) return { size: 44, frame: 'rounded-[13px] border-[3px] p-[2px]', gap: 'gap-1' };
  return { size: 36, frame: 'rounded-[10px] border-2 p-px', gap: 'gap-0.5' };
}

export function DiceTray({ view, you }: { view: TableView; you: SeatId }) {
  const { t } = useTranslation('fantastic-factories');
  const choices = useFactories((s) => s.choices);
  const choose = useFactories((s) => s.choose);
  const player = view.players[you] as PlayerState;
  const picked = pickedDie(view, you, choices);
  const power = powerPick(view, you, choices);
  // Training picks its dice here: one (Dojo, Fitness Center, Gymnasium) or any (Temp Agency).
  const changes =
    power && (power.power === 'flip' || power.power === 'down' || power.power === 'up')
      ? power.power
      : null;
  const training = changes || power?.power === 'reroll' ? power : null;
  const onCard = diceOnCard(choices);
  const free = player.dice.flatMap((die, i) =>
    die.place || onCard.includes(i) ? [] : [{ die, i }],
  );
  if (free.length === 0) return <p className="text-[15px]">{t('dice.none')}</p>;

  const previewed =
    changes &&
    training &&
    canActInView(view, you, powerMove(training.card, training.dice, null)) &&
    free.some(({ i }) => i === training.dice[0])
      ? training.dice[0]
      : null;
  const { size, frame, gap } = sizeFor(free.length + (previewed === null ? 0 : 1));

  const toggle = (i: number) => {
    if (!training) {
      choose('build:card', '');
      choose('die', String(i));
      return;
    }
    const { dice } = training;
    const rest = dice.filter((other) => other !== i);
    const next = dice.includes(i) ? rest : changes ? [i] : [...dice, i];
    choose('act:dice', next.join(','));
  };

  return (
    <ul aria-label={t('dice.title')} className={`flex min-h-[68px] items-center ${gap}`}>
      {free.map(({ die, i }) => {
        const selected = training ? training.dice.includes(i) : picked === i;
        const allowed =
          !training ||
          selected ||
          canActInView(
            view,
            you,
            powerMove(training.card, changes ? [i] : [...training.dice, i], null),
          );
        const color = dieColor(you, die.extra);
        return (
          <Fragment key={i}>
            <li>
              <button
                type="button"
                className={`block cursor-pointer disabled:cursor-default ${frame} ${selected ? 'border-ff-ink bg-[#f2b705]' : 'border-transparent'} ${training && !allowed ? 'opacity-40' : ''}`}
                aria-pressed={selected}
                aria-label={t(die.extra ? 'dice.freeExtra' : 'dice.free', {
                  n: i + 1,
                  value: die.value,
                })}
                disabled={player.done || !allowed}
                onClick={() => toggle(i)}
              >
                <Die value={die.value} color={color} size={size} />
              </button>
            </li>
            {changes && previewed === i && (
              <li className="flex items-center gap-1">
                <span aria-hidden="true" className="text-2xl leading-none font-bold">
                  →
                </span>
                <span className="sr-only">
                  {t('power.newValue', { value: changedValue(changes, die.value) })}
                </span>
                <span aria-hidden="true">
                  <Die value={changedValue(changes, die.value)} color={color} size={size} />
                </span>
              </li>
            )}
          </Fragment>
        );
      })}
    </ul>
  );
}

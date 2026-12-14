// The panel beside the Headquarters: resources and score, the unplaced dice (click one, then a
// space), a message line, the button showing the marketplace and "Done".
import { scoreOf, type PlayerState, type SeatId, type TableView } from '@factories/rules';
import { useTranslation } from 'react-i18next';
import { dieColor } from '../lib/dieColor';
import { pickedDie } from '../lib/picks';
import { useFactories, type Gain } from '../store';
import { Die } from './art/Die';
import { DoneButton } from './DoneButton';
import { Resources } from './Resources';

const GAINS = ['goods', 'metal', 'energy', 'cards'] as const;

export function WorkPanel({ view, you }: { view: TableView; you: SeatId }) {
  const { t } = useTranslation('fantastic-factories');
  const choices = useFactories((s) => s.choices);
  const choose = useFactories((s) => s.choose);
  const lastGain = useFactories((s) => s.lastGain);
  const marketShown = useFactories((s) => s.marketShown);
  const toggleMarket = useFactories((s) => s.toggleMarket);
  const player = view.players[you] as PlayerState;
  const picked = pickedDie(view, you, choices);
  // Dice already put on a card being activated sit on that card, not in the tray.
  const onCard = choices['act:card'] ? (choices['act:dice'] ?? '').split(',') : [];
  const free = player.dice.flatMap((die, i) =>
    die.place || onCard.includes(String(i)) ? [] : [{ i, value: die.value }],
  );
  const score = scoreOf(view, you);
  const gained = (gain: Gain) =>
    t('work.gained', {
      list: GAINS.filter((key) => gain[key] > 0)
        .map((key) => t(`work.gain.${key}`, { count: gain[key] }))
        .join(', '),
    });
  const next = player.done ? 'waiting' : free.length > 0 ? 'place' : 'finish';
  return (
    <section
      aria-label={t('work.panel')}
      className="flex min-w-0 flex-1 flex-col justify-between gap-2 rounded-[10px] bg-white px-4 py-3 font-ff-text text-ff-ink"
    >
      <div className="flex flex-col gap-1.5">
        <Resources player={player} />
        <p className="text-[15px] font-semibold">
          {t('work.score', { score, goods: player.goods, prestige: score - player.goods })}
        </p>
      </div>
      {free.length === 0 ? (
        <p className="text-[15px]">{t('dice.none')}</p>
      ) : (
        <ul aria-label={t('dice.title')} className="flex min-h-[68px] flex-wrap items-center gap-2">
          {free.map(({ i, value }) => (
            <li key={i}>
              <button
                type="button"
                className={`block cursor-pointer rounded-[15px] border-[3px] p-[3px] disabled:cursor-default ${picked === i ? 'border-ff-ink bg-[#f2b705]' : 'border-transparent'}`}
                aria-pressed={picked === i}
                aria-label={t('dice.free', { n: i + 1, value })}
                disabled={player.done}
                onClick={() => {
                  choose('build:card', '');
                  choose('die', String(i));
                }}
              >
                <Die value={value} color={dieColor(you)} size={56} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p aria-live="polite" className="text-[15px]">
        {lastGain && `${gained(lastGain)} `}
        {t(`work.next.${next}`)}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          className="h-10 cursor-pointer rounded-[7px] border border-[#aab4bf] bg-white px-3 text-sm font-semibold"
          aria-expanded={marketShown}
          onClick={toggleMarket}
        >
          {marketShown ? t('work.hideMarket') : t('work.showMarket')}
        </button>
        <DoneButton view={view} you={you} />
      </div>
    </section>
  );
}

// The panel beside the Headquarters: resources and score, the unplaced dice (click one, then a
// space), a message line, the button showing the marketplace and "Done". A card power or
// Specialist's die is set up here (the value picker takes the tray's place, a strip the message
// line's), and with Foreman the dice are chosen here before anything else.
import {
  canActInView,
  scoreOf,
  type PlayerState,
  type SeatId,
  type TableView,
} from '@factories/rules';
import { useTranslation } from 'react-i18next';
import { useForeman } from '../lib/foreman';
import { asksSplit, asksValue, powerPick } from '../lib/picks';
import { useFactories, type Gain } from '../store';
import { DiceTray } from './DiceTray';
import { DoneButton } from './DoneButton';
import { ForemanPicker } from './Foreman';
import { PowerStrip, SpecialistStrip, SplitPicker, ValuePicker } from './Powers';
import { Resources } from './Resources';
import { WaitingLabel } from './WaitingLabel';

const GAINS = ['goods', 'metal', 'energy', 'cards'] as const;

export function WorkPanel({ view, you }: { view: TableView; you: SeatId }) {
  const { t } = useTranslation('fantastic-factories');
  const choices = useFactories((s) => s.choices);
  const lastGain = useFactories((s) => s.lastGain);
  const marketShown = useFactories((s) => s.marketShown);
  const toggleMarket = useFactories((s) => s.toggleMarket);
  const busy = useFactories((s) => s.busy);
  const send = useFactories((s) => s.send);
  const foreman = useForeman(view, you);
  const player = view.players[you] as PlayerState;
  const power = powerPick(view, you, choices);
  const specialist = canActInView(view, you, { type: 'take-extra-die', value: 1 });
  const score = scoreOf(view, you);
  const gained = (gain: Gain) =>
    t('work.gained', {
      list: GAINS.filter((key) => gain[key] > 0)
        .map((key) => t(`work.gain.${key}`, { count: gain[key] }))
        .join(', '),
    });
  const withGain = (text: string) => (lastGain ? `${gained(lastGain)} ${text}` : text);
  const free = player.dice.some((die) => !die.place);
  const next = player.done ? 'waiting' : free ? 'place' : 'finish';
  const rolled = foreman.values.filter((value) => value === null).length;

  const line = () => {
    if (power) return <PowerStrip view={view} you={you} pick={power} />;
    if (specialist) return <SpecialistStrip message={withGain(t('specialist.waiting'))} />;
    return (
      <p aria-live="polite" className="text-[15px]">
        {foreman.choosing
          ? t('foreman.status', { set: foreman.values.length - rolled, rolled })
          : withGain(t(`work.next.${next}`))}
      </p>
    );
  };

  return (
    <section
      aria-label={t('work.panel')}
      className="flex min-w-0 flex-1 flex-col justify-between gap-2 rounded-[10px] bg-white px-4 py-3 font-ff-text text-ff-ink"
    >
      <div className="flex flex-col gap-1.5">
        <Resources player={player} />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="text-[15px] font-semibold">
            {t('work.score', { score, goods: player.goods, prestige: score - player.goods })}
          </p>
          <WaitingLabel view={view} seat={you} />
        </div>
      </div>
      {foreman.choosing ? (
        <ForemanPicker view={view} you={you} />
      ) : power && asksValue(power) ? (
        <ValuePicker view={view} you={you} pick={power} />
      ) : power && asksSplit(power) ? (
        <SplitPicker view={view} you={you} pick={power} />
      ) : (
        <DiceTray view={view} you={you} />
      )}
      {line()}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          className="h-10 cursor-pointer rounded-[7px] border border-[#aab4bf] bg-white px-3 text-sm font-semibold"
          aria-expanded={marketShown}
          onClick={toggleMarket}
        >
          {marketShown ? t('work.hideMarket') : t('work.showMarket')}
        </button>
        {/* "Done" is not possible before Foreman's dice are chosen: their button takes its place. */}
        {foreman.choosing ? (
          <button
            type="button"
            className="h-10 cursor-pointer rounded-lg bg-ff-ink px-[18px] text-[15px] font-bold text-white disabled:cursor-default disabled:bg-[#d9dfe6] disabled:text-ff-muted"
            disabled={busy || !canActInView(view, you, foreman.move)}
            onClick={() => void send(foreman.move)}
          >
            {t('foreman.confirm')}
          </button>
        ) : (
          <DoneButton view={view} you={you} />
        )}
      </div>
    </section>
  );
}

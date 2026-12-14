// The top bar: round, the two phases, what is going on, who goes first, the end condition (or
// the "final round" banner), "Rules" (a short summary) and "Leave".
import {
  END_COMPOUND,
  END_GOODS,
  HAND_LIMIT,
  isLastRound,
  RESOURCE_LIMIT,
  type PlayerState,
  type TableView,
} from '@factories/rules';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@platform/ui/components/dialog';
import type { SeatPresence } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';
import { seatName } from '../lib/text';
import { platform } from '../platform';

const BUTTON =
  'h-8.5 cursor-pointer rounded-[7px] border border-white/40 px-3 text-sm font-semibold hover:bg-white/10';
const LIMITS = {
  goods: END_GOODS,
  built: END_COMPOUND,
  resources: RESOURCE_LIMIT,
  cards: HAND_LIMIT,
};
const SECTIONS = ['goal', 'market', 'work', 'headquarters', 'done', 'end'] as const;

function Rules() {
  const { t } = useTranslation('fantastic-factories');
  return (
    <Dialog>
      <DialogTrigger className={BUTTON}>{t('rules.button')}</DialogTrigger>
      <DialogContent
        className="max-h-[85vh] overflow-y-auto font-ff-text text-ff-ink sm:max-w-xl"
        aria-describedby={undefined}
      >
        <DialogTitle>{t('rules.title')}</DialogTitle>
        {SECTIONS.map((section) => (
          <section key={section} className="flex flex-col gap-0.5">
            <h3 className="font-ff-title text-lg leading-tight font-semibold">
              {t(`rules.${section}.title`)}
            </h3>
            <p>{t(`rules.${section}.text`, LIMITS)}</p>
          </section>
        ))}
      </DialogContent>
    </Dialog>
  );
}

export function TopBar({ view, presence }: { view: TableView; presence: SeatPresence | null }) {
  const { t } = useTranslation('fantastic-factories');
  const working = view.seats.filter((seat) => !(view.players[seat] as PlayerState).done);
  const status =
    view.phase === 'market' && view.market
      ? view.market.seat === view.you
        ? t('board.yourMarketTurn')
        : t('board.marketTurn', { name: seatName(presence, view.market.seat) })
      : view.phase === 'work'
        ? `${t('board.workPhase')} ${t('board.stillWorking', {
            names: working.map((seat) => seatName(presence, seat)).join(', '),
          })}`
        : t('board.phase.over');
  return (
    <header className="flex min-h-13 items-center gap-4 rounded-[10px] bg-ff-ink px-4 py-1.5 font-ff-text text-sm text-white">
      <h1 className="sr-only">{t('board.title')}</h1>
      <span className="font-ff-title text-xl leading-none font-bold whitespace-nowrap">
        {t('board.round', { round: view.round })}
      </span>
      <ol aria-label={t('board.phases')} className="flex gap-1">
        {(['market', 'work'] as const).map((phase, i) => (
          <li
            key={phase}
            className={`rounded-md px-2.5 py-1 font-semibold whitespace-nowrap ${view.phase === phase ? 'bg-[#f2b705] text-ff-ink' : 'text-white/70'}`}
            {...(view.phase === phase && { 'aria-current': 'step' as const })}
          >
            {i + 1} {t(`board.phaseName.${phase}`)}
          </li>
        ))}
      </ol>
      <p role="status" className="line-clamp-2 min-w-0 flex-1 leading-tight font-semibold">
        {status}
      </p>
      <span className="whitespace-nowrap">
        {t('board.firstPlayer', { name: seatName(presence, view.firstPlayer) })}
      </span>
      {/* Once the end is triggered, the "final round" banner takes the end condition's place. */}
      {view.endTriggered === null || view.phase === 'over' ? (
        <span className="text-white/70">{t('board.endsAt', LIMITS)}</span>
      ) : (
        <span className="rounded-md bg-ff-utility px-2.5 py-1 font-bold text-ff-ink">
          {isLastRound(view)
            ? t('board.lastRound')
            : t('board.endTriggered', { last: view.endTriggered + 1 })}
        </span>
      )}
      <Rules />
      <button type="button" className={BUTTON} onClick={() => void platform().leave()}>
        {t('board.leave')}
      </button>
    </header>
  );
}

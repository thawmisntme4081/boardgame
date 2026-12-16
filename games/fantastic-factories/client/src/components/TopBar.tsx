// The header: the shared game bar with the round, the two phases, what is going on, who goes
// first, the end condition (or the "final round" banner) and "Rules" (a short summary).
import {
  END_COMPOUND,
  END_GOODS,
  HAND_LIMIT,
  isLastRound,
  RESOURCE_LIMIT,
  type PlayerState,
  type TableView,
} from '@factories/rules';
import { Button } from '@platform/ui/components/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@platform/ui/components/dialog';
import { GameHeader } from '@platform/ui/GameHeader';
import type { SeatPresence } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';
import { seatName } from '../lib/text';
import { platform } from '../platform';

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
      <DialogTrigger asChild>
        <Button variant="outline" className="h-9">
          {t('rules.button')}
        </Button>
      </DialogTrigger>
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
    <GameHeader
      contentClassName="min-[1440px]:max-w-352"
      info={
        <div className="flex items-center gap-3 font-ff-text text-sm">
          <h1 className="sr-only">{t('board.title')}</h1>
          <span className="font-ff-title text-xl leading-none font-bold whitespace-nowrap">
            {t('board.round', { round: view.round })}
          </span>
          <ol aria-label={t('board.phases')} className="flex gap-1">
            {(['market', 'work'] as const).map((phase, i) => (
              <li
                key={phase}
                className={`rounded-md px-2.5 py-1 font-semibold whitespace-nowrap ${view.phase === phase ? 'bg-[#f2b705] text-ff-ink' : 'text-muted-foreground'}`}
                {...(view.phase === phase && { 'aria-current': 'step' as const })}
              >
                {i + 1} {t(`board.phaseName.${phase}`)}
              </li>
            ))}
          </ol>
        </div>
      }
      status={
        <div className="flex min-w-0 flex-1 items-center gap-4 font-ff-text text-sm">
          <p role="status" className="line-clamp-2 min-w-0 flex-1 leading-tight font-semibold">
            {status}
          </p>
          {!view.machine && (
            <span className="whitespace-nowrap">
              {t('board.firstPlayer', { name: seatName(presence, view.firstPlayer) })}
            </span>
          )}
          {/* Once the end is triggered, the "final round" banner takes the end condition's place. */}
          {view.endTriggered === null || view.phase === 'over' ? (
            <span className="text-muted-foreground">{t('board.endsAt', LIMITS)}</span>
          ) : (
            <span className="rounded-md bg-ff-utility px-2.5 py-1 font-bold text-ff-ink">
              {isLastRound(view)
                ? t('board.lastRound')
                : t('board.endTriggered', { last: view.endTriggered + 1 })}
            </span>
          )}
        </div>
      }
      actions={<Rules />}
      // The factory stays on the table for whoever takes the seat (`meta.leave: 'hold'`).
      leave={{
        button: t('leave.button'),
        title: t('leave.title'),
        body: t('leave.body'),
        stay: t('leave.stay'),
        onLeave: () => void platform().leave(),
      }}
    />
  );
}

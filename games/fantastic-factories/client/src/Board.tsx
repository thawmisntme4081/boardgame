// The plain board of Fantastic Factories 02: everything as lists, text and buttons, every button
// enabled by the shared `canActInView`. The real board comes in Fantastic Factories 03.
import { isLastRound, type FactoriesView } from '@factories/rules';
import { Button } from '@platform/ui/components/button';
import type { BoardProps } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';
import { Compound } from './components/Compound';
import { DonePanel } from './components/DonePanel';
import { GameOver } from './components/GameOver';
import { Hand } from './components/Hand';
import { Headquarters } from './components/Headquarters';
import { Marketplace } from './components/Marketplace';
import { Players } from './components/Players';
import { seatName } from './lib/text';
import { platform } from './platform';

export function Board({ view, presence, rematch }: BoardProps<FactoriesView>) {
  const { t } = useTranslation('fantastic-factories');
  // The last seat can be taken a moment before the game is dealt: nothing to show yet.
  if (view.phase === 'waiting') return null;
  const { you } = view;
  const status =
    view.phase === 'market' && view.market
      ? view.market.seat === you
        ? t('board.yourMarketTurn')
        : t('board.marketTurn', { name: seatName(presence, view.market.seat) })
      : view.phase === 'work'
        ? t('board.workPhase')
        : '';
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-3 overflow-auto p-3">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <h1 className="text-lg font-semibold">{t('board.title')}</h1>
        <span>{t('board.round', { round: view.round })}</span>
        <span>{t(`board.phase.${view.phase}`)}</span>
        <span>{t('board.firstPlayer', { name: seatName(presence, view.firstPlayer) })}</span>
        <span className="text-muted-foreground">
          {t('board.decks', {
            blueprints: view.blueprintDeckSize,
            contractors: view.contractorDeckSize,
          })}
        </span>
        <span className="text-muted-foreground">
          {t('board.discards', {
            blueprints: view.blueprintDiscard.length,
            contractors: view.contractorDiscard.length,
          })}
        </span>
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto"
          onClick={() => void platform().leave()}
        >
          {t('board.leave')}
        </Button>
      </header>
      {status && (
        <p role="status" className="text-sm font-medium">
          {status}
        </p>
      )}
      {view.endTriggered !== null && view.phase !== 'over' && (
        <p className="text-sm">
          {isLastRound(view)
            ? t('board.lastRound')
            : t('board.endTriggered', {
                round: view.endTriggered,
                last: view.endTriggered + 1,
              })}
        </p>
      )}
      {view.phase === 'over' && <GameOver view={view} presence={presence} rematch={rematch} />}
      <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
        <div className="flex flex-col gap-3">
          {view.phase === 'market' && <Marketplace view={view} presence={presence} />}
          {view.phase === 'work' && you && (
            <>
              <Headquarters view={view} you={you} />
              <DonePanel view={view} you={you} />
            </>
          )}
          {you && <Compound view={view} you={you} />}
          {you && <Hand view={view} you={you} />}
        </div>
        <div className="flex flex-col gap-3">
          <Players view={view} presence={presence} />
          {view.phase !== 'market' && <Marketplace view={view} presence={presence} />}
        </div>
      </div>
    </main>
  );
}

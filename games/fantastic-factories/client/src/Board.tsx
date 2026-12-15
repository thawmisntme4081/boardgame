// The board: the top bar, then the main column (marketplace or Headquarters by phase, compound,
// hand) and the opponents column. Every button is enabled by the shared `canActInView`. Desktop
// only: it fits 1440x840 and, below 1440px, drawn at 90% so it is no wider than the header
// (72rem at 1280px), 1280x800 (the work phase may scroll while
// the marketplace is shown, or Replicator's pick of a marketplace card).
import type { FactoriesView } from '@factories/rules';
import type { BoardProps } from '@platform/ui/game';
import { Compound } from './components/Compound';
import { EngineerBox } from './components/EngineerReveal';
import { GameOver } from './components/GameOver';
import { Hand } from './components/Hand';
import { Headquarters } from './components/Headquarters';
import { CopyRow, Marketplace, MarketplaceRow } from './components/Marketplace';
import { Players } from './components/Players';
import { TopBar } from './components/TopBar';
import { WorkPanel } from './components/WorkPanel';
import { choosingCopy } from './lib/picks';
import { useFactories } from './store';

export function Board({ view, presence, rematch }: BoardProps<FactoriesView>) {
  const marketShown = useFactories((s) => s.marketShown);
  const choices = useFactories((s) => s.choices);
  // The last seat can be taken a moment before the game is dealt: nothing to show yet.
  if (view.phase === 'waiting') return null;
  const { you } = view;
  const copying = you ? choosingCopy(view, you, choices) : null;
  return (
    <div className="min-h-dvh w-full bg-[#d3dae2] text-ff-ink">
      <TopBar view={view} presence={presence} />
      <main className="max-[1439px]:zoom-[0.9] mx-auto flex w-full max-w-360 flex-col gap-2.5 px-4 py-3 max-[1439px]:max-w-320 max-[1439px]:py-2">
        {view.phase === 'over' && <GameOver view={view} presence={presence} rematch={rematch} />}
        {view.engineer && view.phase !== 'over' && (
          <EngineerBox view={view} presence={presence} engineer={view.engineer} />
        )}
        <div className="grid grid-cols-[minmax(0,1fr)_282px] gap-3 min-[1440px]:grid-cols-[minmax(0,1fr)_320px]">
          <div className="flex min-w-0 flex-col gap-2.5">
            {view.phase === 'market' && <Marketplace view={view} presence={presence} />}
            {view.phase === 'work' && you && (
              <>
                <div className="flex gap-2.5">
                  <Headquarters view={view} you={you} />
                  <WorkPanel view={view} you={you} />
                </div>
                {copying ? (
                  <CopyRow view={view} you={you} card={copying} />
                ) : (
                  marketShown && <MarketplaceRow view={view} />
                )}
              </>
            )}
            {you && <Compound view={view} you={you} />}
            {you && <Hand view={view} you={you} />}
          </div>
          <Players view={view} presence={presence} />
        </div>
      </main>
    </div>
  );
}

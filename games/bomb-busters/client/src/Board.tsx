// The plain board (Bomb Busters 02): the header, the mission's end, the table's open information,
// the player's own stands and actions, then the teammates' stands. Ugly but complete: the drawn
// board comes in Bomb Busters 03. Every button is enabled by the shared `canActInView`. Desktop
// only.
import type { BombBustersView } from '@bomb-busters/rules';
import type { BoardProps } from '@platform/ui/game';
import { Actions } from './components/Actions';
import { Header } from './components/Header';
import { MissionEnd } from './components/MissionEnd';
import { OwnStands, Teammates } from './components/Stands';
import { TableInfo } from './components/TableInfo';

export function Board({ view, presence, rematch }: BoardProps<BombBustersView>) {
  // The last seat can be taken a moment before the mission is dealt: nothing to show yet.
  if (view.phase === 'waiting') return null;
  const { you } = view;
  return (
    <div className="min-h-dvh w-full bg-background text-bb-ink">
      <Header view={view} presence={presence} />
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-3">
        {view.phase === 'over' && <MissionEnd view={view} presence={presence} rematch={rematch} />}
        <TableInfo view={view} presence={presence} />
        {you && <OwnStands view={view} you={you} />}
        {you && <Actions view={view} presence={presence} you={you} />}
        <Teammates view={view} presence={presence} />
      </main>
    </div>
  );
}

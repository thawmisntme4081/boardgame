// The board, desktop only, in one centered container that fills the window's height: the header,
// the teammates' drawn stands in a row on top, the board row (mission card, Equipment spaces and
// number track with the last action, detonator dial), then the player's own stands next to the
// action panel (once the mission is over, its result is a dialog over the revealed table). The own stands take the height left and
// size their tiles to it, so the page does not scroll with 2 to 5 players at 1280x800. Every
// button is enabled by the shared `canActInView`. What a new view changed (the needle, the cut
// wires, a failed cut, the end) reaches the drawings as `FeedbackContext`, and the mission's end
// shows as "BOOM" or a success banner over the board for a moment. A dropped connection is told
// to the store, so the view a reconnect brings shows no toast. While mission 42's Magician chooses, the
// others see "Close your eyes" instead of the table.
import type { BombBustersView } from '@bomb-busters/rules';
import type { BoardProps } from '@platform/ui/game';
import { useEffect } from 'react';
import { Actions } from './components/Actions';
import { CloseEyes } from './components/CircusAct';
import { SharedConstraints } from './components/ConstraintCard';
import { Header } from './components/Header';
import { MissionEnd } from './components/MissionEnd';
import { OwnStands, Teammates } from './components/Stands';
import { Outcome } from './components/Outcome';
import { TimerPopup } from './components/TimerPopup';
import { TableInfo } from './components/TableInfo';
import { eyesClosed } from './lib/circus';
import { FeedbackContext, useFeedback } from './lib/feedback';
import { useBombBusters } from './store';

export function Board({ view, presence, connection, rematch }: BoardProps<BombBustersView>) {
  const feedback = useFeedback(view, connection);
  useEffect(() => {
    if (connection !== 'online') useBombBusters.getState().setStale();
  }, [connection]);
  // The last seat can be taken a moment before the mission is dealt: nothing to show yet.
  if (view.phase === 'waiting') return null;
  const { you } = view;
  return (
    <FeedbackContext value={feedback}>
      <div className="flex min-h-dvh w-full flex-col bg-bb-ground text-bb-ink">
        <Header view={view} presence={presence} />
        {eyesClosed(view, you) ? (
          <CloseEyes view={view} presence={presence} />
        ) : (
          <main className="mx-auto flex w-full max-w-360 flex-1 flex-col gap-2.5 px-5 py-2.5">
            <SharedConstraints view={view} presence={presence} />
            <Teammates view={view} presence={presence} />
            <TableInfo view={view} presence={presence} />
            {you ? (
              // Grows into the height left (its own size never pushes the page: the stands are
              // drawn out of the flow); at least as tall as the action panel.
              <div className="flex flex-1 basis-0 items-stretch gap-2.5">
                <div className="min-w-0 flex-1">
                  <OwnStands view={view} presence={presence} you={you} />
                </div>
                <div className="w-104 shrink-0">
                  {view.phase !== 'over' && <Actions view={view} presence={presence} you={you} />}
                </div>
              </div>
            ) : null}
          </main>
        )}
        {view.phase === 'over' && (
          <MissionEnd
            view={view}
            presence={presence}
            rematch={rematch}
            outcomeId={feedback?.end ? feedback.id : null}
          />
        )}
        <TimerPopup view={view} presence={presence} />
        {feedback?.end && <Outcome key={feedback.id} kind={feedback.end} />}
      </div>
    </FeedbackContext>
  );
}

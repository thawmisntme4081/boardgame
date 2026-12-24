// The messages of mission 19 and the openings of missions 30 and 42: a dialog that stays open until every seated player has pressed OK (no X,
// no Escape, no click outside). The server owns the popup (`missionData.timer.popup`, mission 42's
// `missionData.circus.popup`); this only
// draws it, so a reload brings it back while it is open. Someone who already pressed, or only
// watches, sees who is still to press and no button.
import { canActInView, missionPopup, type TableView } from '@bomb-busters/rules';
import { Button } from '@platform/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@platform/ui/components/dialog';
import type { SeatPresence } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';
import { seatName } from '../lib/text';
import { useBombBusters } from '../store';

export function TimerPopup({ view, presence }: { view: TableView; presence: SeatPresence | null }) {
  const { t } = useTranslation('bomb-busters');
  const send = useBombBusters((s) => s.send);
  const busy = useBombBusters((s) => s.busy);
  const popup = view.missionData.timer?.popup ?? view.missionData.circus?.popup;
  const waiting = missionPopup(view);
  if (!popup || !waiting || view.phase !== 'playing') return null;
  // Mission 30's opening has its own words; mission 19's are its villain's.
  const text = popup.id === 'opening' && view.missionData.speed ? 'speed' : popup.id;
  const { you } = view;
  const move = { type: 'ack-popup' } as const;
  const canPress = !!you && canActInView(view, you, move);
  return (
    <Dialog open>
      <DialogContent
        showCloseButton={false}
        data-testid={`timer-popup-${popup.id}`}
        onEscapeKeyDown={(event) => event.preventDefault()}
        onPointerDownOutside={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogTitle>{t(`popup.${text}.title`)}</DialogTitle>
        <DialogDescription data-testid="timer-popup-text" className="text-foreground">
          {t(`popup.${text}.text`)}
        </DialogDescription>
        {popup.id === 'surprise' && (
          <p data-testid="timer-popup-note" className="font-semibold">
            {t('popup.surpriseNote')}
          </p>
        )}
        <p data-testid="timer-popup-waiting" className="text-muted-foreground">
          {t('popup.waitingFor', {
            names: waiting.map((seat) => seatName(presence, seat)).join(', '),
          })}
        </p>
        {canPress && (
          <Button
            data-testid="timer-popup-ok"
            className="h-11"
            disabled={busy}
            onClick={() => void send(move)}
          >
            {t('popup.ok')}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}

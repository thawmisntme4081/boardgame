// The game-over dialog: the ranking with each player's goods and prestige and the tie breaks
// used, then "Play again", which needs every seated player (the first press is an offer). Closed,
// a button brings it back.
import { MACHINE_ID, standingsInView, type SeatId, type TableView } from '@factories/rules';
import { Button } from '@platform/ui/components/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@platform/ui/components/dialog';
import { seatInfo, type RematchState, type SeatPresence } from '@platform/ui/game';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { seatName } from '../lib/text';
import { platform } from '../platform';

export function GameOver({
  view,
  presence,
  rematch,
}: {
  view: TableView;
  presence: SeatPresence | null;
  rematch: RematchState;
}) {
  const { t } = useTranslation('fantastic-factories');
  const [open, setOpen] = useState(true);
  const [pending, setPending] = useState(false);
  const { you } = view;
  const accepted = rematch.accepted ?? [];
  const seated = view.seats.filter((seat) => seatInfo(presence, seat));
  const waitingFor = seated.filter((seat) => !accepted.includes(seat));
  const answered = !!you && accepted.includes(you);
  const ask = async (request: () => Promise<boolean>) => {
    if (pending) return;
    setPending(true);
    try {
      await request();
    } finally {
      setPending(false);
    }
  };
  const lines = standingsInView(view);
  // Solo: one line says how the game against The Machine went.
  const result = !view.machine
    ? null
    : lines.some((line) => line.seat === MACHINE_ID && line.place === 1)
      ? new Set(lines.map((line) => line.score)).size === 1
        ? 'loseTie'
        : 'lose'
      : 'win';
  const names = (seats: SeatId[]) => seats.map((seat) => seatName(presence, seat)).join(', ');
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className="h-10 cursor-pointer self-center rounded-lg bg-ff-ink px-4.5 font-ff-text text-[15px] font-bold text-white">
        {t('gameOver.title')}
      </DialogTrigger>
      <DialogContent className="font-ff-text text-ff-ink sm:max-w-lg" aria-describedby={undefined}>
        <DialogTitle>{t('gameOver.title')}</DialogTitle>
        {result && (
          <p role="status" className="text-base font-bold">
            {t(`gameOver.result.${result}`)}
          </p>
        )}
        <ol aria-label={t('gameOver.title')} className="flex flex-col gap-1.5">
          {lines.map((line) => {
            // A place held by several lines is shared, also on the first of them.
            const tieBreak =
              line.tieBreak ??
              (lines.some((other) => other !== line && other.place === line.place)
                ? 'shared'
                : null);
            return (
              <li
                key={line.seat}
                className={`rounded-lg px-3 py-2 ${line.place === 1 ? 'bg-ff-utility-tint' : 'bg-[#eef2f5]'}`}
              >
                <div className="flex items-baseline gap-2 text-base font-bold">
                  <span>{line.place}.</span>
                  <span className="min-w-0 flex-1 truncate">
                    {line.seat === MACHINE_ID
                      ? t('gameOver.machine')
                      : seatName(presence, line.seat as SeatId)}
                  </span>
                  <span>{t('gameOver.points', { count: line.score })}</span>
                </div>
                <p className="text-sm">
                  {t(line.seat === MACHINE_ID ? 'gameOver.machineParts' : 'gameOver.parts', {
                    goods: line.goods,
                    prestige: line.prestige,
                  })}
                </p>
                {tieBreak && (
                  <p className="text-sm text-ff-muted">
                    {t(`gameOver.tieBreak.${tieBreak}`, {
                      metal: line.metal,
                      energy: line.energy,
                      cards: line.cards,
                    })}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
        {rematch.by !== null && (
          <p role="status" className="text-sm">
            {answered
              ? t('gameOver.waitingFor', { names: names(waitingFor) })
              : t('gameOver.offered', { name: seatName(presence, rematch.by as SeatId) })}
          </p>
        )}
        {you && (
          <div className="flex justify-end gap-2">
            {answered && (
              <Button
                variant="outline"
                disabled={pending}
                onClick={() => void ask(() => platform().declineRematch())}
              >
                {t('gameOver.notNow')}
              </Button>
            )}
            <Button
              disabled={pending || answered}
              onClick={() => void ask(() => platform().rematch())}
            >
              {t('gameOver.playAgain')}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

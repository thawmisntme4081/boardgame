// The end of a mission as a dialog (the shared `GameOverFrame`): success or failure with its reason and
// the mission's text, "Show the table" to look at the revealed stands (a bar at the bottom brings
// the result back), then "Retry" (a rematch with
// the same config) or "Next mission" (a rematch with the next mission's config). A rematch needs
// every seated player: the first press is an offer, the others accept it or say "Not now"; the
// player who offered can take it back.
import {
  minPlayersOf,
  speedValues,
  type MissionId,
  type SeatId,
  type TableView,
} from '@bomb-busters/rules';
import { Button } from '@platform/ui/components/button';
import { GameOverFrame, OfferNote } from '@platform/ui/GameOver';
import { seatInfo, type RematchState, type SeatPresence } from '@platform/ui/game';
import { Bomb, Hourglass, PartyPopper, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MissionPicker } from './MissionPicker';
import { wonMissions } from '../lib/record';
import { missionName, missionText, missionTimeUpText, nextMission, seatName } from '../lib/text';
import { platform } from '../platform';
import { useBombBusters } from '../store';
import { OUTCOME_MS } from './Outcome';

export function MissionEnd({
  view,
  presence,
  rematch,
  outcomeId,
}: {
  view: TableView;
  presence: SeatPresence | null;
  rematch: RematchState;
  /** The id of the BOOM / success overlay playing now (the dialog opens when it ends), or null. */
  outcomeId: number | null;
}) {
  const { t } = useTranslation('bomb-busters');
  const [pending, setPending] = useState(false);
  // The picker of the next mission, open with the choice made (the next mission preselected).
  const [choosing, setChoosing] = useState<MissionId | null>(null);
  // The result hidden to look at the table; a new rematch offer (or taking it back) shows it again.
  const [hiddenFor, setHiddenFor] = useState<string | null | false>(false);
  // The overlay of the mission's end plays alone first; a reload opens the dialog at once.
  const [shownFor, setShownFor] = useState<number | null>(null);
  // The player's Mission record (this mission already in it) marks the won missions in the picker.
  const records = useBombBusters((s) => s.records);
  const wonBefore = useMemo(() => wonMissions(records), [records]);
  useEffect(() => {
    if (outcomeId === null) return;
    const timer = setTimeout(() => setShownFor(outcomeId), OUTCOME_MS);
    return () => clearTimeout(timer);
  }, [outcomeId]);
  if (!view.ended) return null;
  const { won, reason } = view.ended;
  const reasonText = () => {
    // Mission 30 is won with the three Number cards' wires, whatever else is left.
    if (won && speedValues(view)) return t('end.speedCards');
    // Mission 23's special action went wrong: the stored reason is `red-wire` (Q79), but the 4 wires
    // named were just not all of the Number card's value.
    const last = view.lastAction;
    if (reason === 'red-wire' && last?.type === 'cut-four' && last.result === 'red-wire') {
      return t('end.cutFourWrong');
    }
    // Mission 13's "Cut the 3 red wires" went wrong: the same, the 3 wires named were not all red.
    if (reason === 'red-wire' && last?.type === 'cut-reds' && last.result === 'red-wire') {
      return t('end.cutRedsWrong');
    }
    return t(`end.reason.${reason}`);
  };
  const ready = outcomeId === null || shownFor === outcomeId;
  const hidden = hiddenFor !== false && hiddenFor === rematch.by;
  const { you } = view;
  const accepted = (rematch.accepted ?? []) as SeatId[];
  const seated = view.seats.filter((seat) => seatInfo(presence, seat));
  // Whoever is still seated plays the next mission (the presence may not be known yet).
  const players = seated.length || view.seats.length;
  const next = nextMission(view.mission, players);
  const waitingFor = seated.filter((seat) => !accepted.includes(seat));
  const answered = !!you && accepted.includes(you);
  const offered = rematch.by !== null;
  const offeredMission = (rematch.config as { mission?: MissionId } | null)?.mission;
  const names = (seats: SeatId[]) => seats.map((seat) => seatName(presence, seat)).join(', ');
  const ask = async (request: () => Promise<boolean>) => {
    if (pending) return;
    setPending(true);
    try {
      await request();
    } finally {
      setPending(false);
    }
  };
  return (
    <GameOverFrame
      over={ready}
      won={won}
      icon={won ? PartyPopper : Bomb}
      title={t(won ? 'end.won' : 'end.lost')}
      description={reasonText()}
      hidden={hidden}
      onHideResult={() => setHiddenFor(rematch.by)}
      onShowResult={() => setHiddenFor(false)}
      viewBoardLabel={t('end.showTable')}
      showResultLabel={t('end.showResult')}
    >
      <div
        data-testid="mission-end"
        data-result={won ? 'won' : 'lost'}
        className="flex flex-col gap-4"
      >
        <p data-testid="mission-text" className="text-sm">
          {missionText(view.mission, won)}
        </p>
        {!won && reason === 'time' && missionTimeUpText(view.mission) && (
          <p data-testid="mission-time-up" className="text-sm font-semibold italic">
            {missionTimeUpText(view.mission)}
          </p>
        )}
        {offered && (
          <div data-testid="rematch-offer">
            <OfferNote icon={answered ? Hourglass : RefreshCw}>
              {offeredMission && offeredMission !== view.mission
                ? t('end.offeredNext', {
                    name: seatName(presence, rematch.by as SeatId),
                    mission: missionName(offeredMission),
                  })
                : t('end.offeredRetry', { name: seatName(presence, rematch.by as SeatId) })}{' '}
              {waitingFor.length > 0 && t('end.waitingFor', { names: names(waitingFor) })}
            </OfferNote>
          </div>
        )}
        {you && (
          <div className="flex flex-wrap justify-center gap-2">
            {!offered && choosing === null && (
              <>
                <Button
                  data-testid="retry"
                  className="h-11"
                  disabled={pending}
                  onClick={() => void ask(() => platform().rematch())}
                >
                  {t('end.retry')}
                </Button>
                {next && (
                  <Button
                    data-testid="next-mission"
                    variant="outline"
                    className="h-11"
                    disabled={pending}
                    onClick={() => setChoosing(next)}
                  >
                    {t('end.nextMission')}
                  </Button>
                )}
              </>
            )}
            {!offered && choosing !== null && (
              <div className="flex w-full flex-col gap-3">
                <MissionPicker
                  id="bomb-busters-next-mission"
                  value={choosing}
                  players={players}
                  won={wonBefore}
                  onChange={setChoosing}
                />
                <div className="flex justify-center gap-2">
                  <Button
                    data-testid="offer-next-mission"
                    className="h-11"
                    disabled={pending || players < minPlayersOf(choosing)}
                    onClick={() => void ask(() => platform().rematch({ mission: choosing }))}
                  >
                    {t('end.offerNext', { mission: missionName(choosing) })}
                  </Button>
                  <Button
                    variant="outline"
                    className="h-11"
                    disabled={pending}
                    onClick={() => setChoosing(null)}
                  >
                    {t('end.cancelNext')}
                  </Button>
                </div>
              </div>
            )}
            {offered && !answered && (
              <Button
                data-testid="accept-rematch"
                className="h-11"
                disabled={pending}
                onClick={() => void ask(() => platform().rematch())}
              >
                {t('end.accept')}
              </Button>
            )}
            {offered && answered && (
              <Button
                data-testid="decline-rematch"
                variant="outline"
                className="h-11"
                disabled={pending}
                onClick={() => void ask(() => platform().declineRematch())}
              >
                {rematch.by === you ? t('end.takeBack') : t('end.notNow')}
              </Button>
            )}
            {offered && !answered && (
              <Button
                data-testid="decline-rematch"
                variant="outline"
                className="h-11"
                disabled={pending}
                onClick={() => void ask(() => platform().declineRematch())}
              >
                {t('end.notNow')}
              </Button>
            )}
          </div>
        )}
      </div>
    </GameOverFrame>
  );
}

// The header: the shared game bar with the mission, the Captain and whose turn it is.
import {
  choosingSeat,
  pickingSeat,
  redStandChoosers,
  sequencePlacer,
  yellowShotDue,
  type TableView,
} from '@bomb-busters/rules';
import { GameHeader } from '@platform/ui/GameHeader';
import type { SeatPresence } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';
import { circusAwaited, circusOn } from '../lib/circus';
import { missionName, seatName } from '../lib/text';
import { MissionTimer } from './MissionTimer';
import { RulesDialog } from './RulesDialog';
import { platform } from '../platform';

export function Header({ view, presence }: { view: TableView; presence: SeatPresence | null }) {
  const { t } = useTranslation('bomb-busters');
  const mine = view.turn === view.you;
  const name = view.turn ? seatName(presence, view.turn) : '';
  const radar = view.missionData['bat-radar'];
  const value = radar?.card ?? 0;
  // Mission 36: the Sequence card's end, at setup (after the character pick) and after some cuts.
  const sequencer = sequencePlacer(view);
  const sequencing = sequencer !== null && sequencer === view.you;
  const sequenceStatus = sequencing
    ? t('board.status.sequenceYours')
    : t('board.status.sequenceOther', { name: sequencer ? seatName(presence, sequencer) : '' });
  // Mission 39: an Info token for one of the expert's Number cards, after the special action.
  const putter = view.phase === 'playing' ? view.missionData['noble-wires']?.placing : null;
  const putting = !!putter && putter === view.you;
  // Mission 42: an event stops the table, and may await a move from the active expert.
  const event = circusOn(view);
  const act = circusAwaited(view);
  // Mission 10: a turn is claimed with Snip!; mission 18: the active expert indicates who cuts.
  function playingStatus(): string {
    if (sequencer !== null) return sequenceStatus;
    if (event) {
      if (act && act.seat === view.you) return t(`board.status.circusYours.${act.act}`);
      return act
        ? t('board.status.circusOther', { name: seatName(presence, act.seat) })
        : t('board.status.circusStop', { event: t(`circus.names.${event.kind}`) });
    }
    if (putter) {
      return putting
        ? t('board.status.putInfoYours')
        : t('board.status.putInfoOther', { name: seatName(presence, putter) });
    }
    if (radar && radar.card !== null) {
      const active = radar.active ? seatName(presence, radar.active) : '';
      if (radar.indicated === null) {
        return mine
          ? t('board.status.indicateYours', { value })
          : t('board.status.indicateOther', { name: active, value });
      }
      return mine
        ? t('board.status.cutYours', { value })
        : t('board.status.cutOther', { name, value });
    }
    // Mission 30: the last stop asks for all the yellow wires left.
    if (yellowShotDue(view)) {
      return mine ? t('board.status.shotYours') : t('board.status.shotOther', { name });
    }
    if (view.missionData.snip) {
      return mine ? t('board.status.snippedYours') : t('board.status.snippedOther', { name });
    }
    return mine ? t('board.status.yours') : t('board.status.other', { name });
  }
  const playing = view.turn === null ? t('board.status.snip') : playingStatus();
  // Mission 13: an expert chooses the stand of their red wire before the deal (Q63).
  const choosers = redStandChoosers(view);
  const choosing = view.you !== null && choosers.includes(view.you);
  // Missions 31 on: the character cards are picked before the Info tokens.
  const picking = pickingSeat(view);
  // Mission 31: then each expert chooses a Constraint card.
  const constraint = picking === null ? choosingSeat(view) : null;
  const pickingMine = view.you !== null && (picking ?? constraint) === view.you;
  const status =
    view.phase === 'over'
      ? t(view.ended?.won ? 'board.status.won' : 'board.status.lost')
      : view.phase === 'info' && choosers.length > 0
        ? choosing
          ? t('board.status.redStandYours')
          : t('board.status.redStandOther', {
              names: choosers.map((seat) => seatName(presence, seat)).join(', '),
            })
        : picking !== null
          ? pickingMine
            ? t('board.status.characterYours')
            : t('board.status.characterOther', { name: seatName(presence, picking) })
          : constraint !== null
            ? pickingMine
              ? t('board.status.constraintYours')
              : t('board.status.constraintOther', { name: seatName(presence, constraint) })
            : view.phase === 'info'
              ? sequencer !== null
                ? sequenceStatus
                : mine
                  ? t('board.status.infoYours')
                  : t('board.status.infoOther', { name })
              : playing;
  return (
    <GameHeader
      info={
        <div className="flex flex-col text-sm leading-tight">
          <h1 className="font-semibold">
            {t('board.title')} - {missionName(view.mission)}
          </h1>
          <span className="text-muted-foreground">
            {t('board.captain', { name: seatName(presence, view.captain) })}
          </span>
        </div>
      }
      status={
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm">
          <p
            role="status"
            data-testid="turn-status"
            className={`rounded-full px-3 py-1 font-semibold ${
              ((mine && !putter && (!event || act)) ||
                putting ||
                choosing ||
                pickingMine ||
                (sequencing && picking === null)) &&
              view.phase !== 'over'
                ? 'bg-green-600 text-white'
                : 'bg-muted text-muted-foreground'
            }`}
          >
            {status}
          </p>
          {/* Mission 30 counts down to its next step in its own panel (`SpeedPanel`). */}
          {!view.missionData.speed && <MissionTimer view={view} />}
          {view.phase !== 'over' && (
            <span className="rounded-full bg-amber-100 px-3 py-1 font-semibold text-amber-900">
              {t('board.talkReminder')}
            </span>
          )}
        </div>
      }
      actions={<RulesDialog />}
      // The wires stay on the table for whoever takes the seat (`meta.leave: 'hold'`).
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

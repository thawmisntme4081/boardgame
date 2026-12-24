// The board row between the teammates' stands and the player's own: the mission card, the
// shared board (the Equipment spaces above the number track with its markers and Validation
// tokens, then the last action as a line, with the detectors, the X or Y Ray and the Stabilizer
// it used) and the detonator dial. The table's facts are also
// written out for screen readers (and the end-to-end tests): the dial, the markers, the
// Validation tokens and what the mission put in play.
import {
  DIAL_SECTIONS,
  SKULL,
  slotAt,
  type DialSection,
  type LastAction,
  type TableView,
  type WireId,
} from '@bomb-busters/rules';
import type { SeatPresence } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';
import { t as tr } from '../i18n';
import { resultLine } from '../lib/circus';
import { useFeedbackOf } from '../lib/feedback';
import {
  detectorLabel,
  faceLabel,
  namedLabel,
  pointedLabel,
  seatName,
  valueLabel,
  wireLabel,
  wiresLabel,
} from '../lib/text';
import { CircusPanel } from './CircusPanel';
import { ClueCard } from './ClueCard';
import { Dial } from './Dial';
import { EquipmentRow } from './EquipmentRow';
import { NumberCards } from './NumberCards';
import { MissionCard } from './MissionCard';
import { NumberTrack } from './NumberTrack';
import { SpeedPanel } from './SpeedPanel';
import { WeakestLinkPanel } from './WeakestLink';

/** The blue numbers in play: "1-12" when they follow each other, else listed. */
function blueRange(values: readonly number[]): string {
  if (values.length === 0) return '-';
  const sorted = [...values].sort((a, b) => a - b);
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  return last - first + 1 === sorted.length ? `${first}-${last}` : sorted.join(', ');
}

/** The last action in words: who did what, with which wire and value, and how it went. */
function lastActionLine(
  view: TableView,
  presence: SeatPresence | null,
  action: LastAction | null,
): string {
  if (!action) {
    // Mission 42: the stands moved, so the last action's places no longer hold.
    const moved = view.missionData.circus?.results.findLast((result) => result.side);
    return moved ? resultLine(view, presence, moved) : tr('last.none');
  }
  const name = seatName(presence, action.seat);
  switch (action.type) {
    case 'pick-character':
      return action.card === 'double-detector'
        ? tr('last.keepDetector', { name })
        : tr('last.pickCharacter', { name, card: tr(`character.names.${action.card}`) });
    case 'pick-constraint':
      return tr('last.pickConstraint', { name, card: action.card });
    case 'swap-constraint':
      return tr('last.swapConstraint', { name, from: action.from, to: action.to });
    case 'place-sequence': {
      const place = { name, end: tr(`lineEnds.${action.end}`), next: action.next };
      return action.removed === undefined
        ? tr('last.placeSequence', place)
        : tr('last.placeSequenceAfter', { ...place, removed: action.removed });
    }
    case 'accuse':
      return tr(`last.accuse.${action.result}`, {
        name,
        target: seatName(presence, action.target),
        card: action.constraint,
      });
    case 'place-info':
    case 'put-info':
      return tr('last.placeInfo', {
        name,
        value: valueLabel(action.value),
        wire: wireLabel(view, presence, action.wire),
      });
    case 'dual-cut': {
      // Said aloud at the edge of the dial: the bomb exploded before any wire was looked at.
      if (action.aloud === 'skull') {
        return tr('last.aloudSkull', { name, value: namedLabel(action.value, action.clue) });
      }
      const dual = dualCutLine(view, presence, action);
      const steps = action.dialCard
        ? tr('last.dialConstraint', { line: dual, card: action.dialCard })
        : dual;
      const line = action.stabilized ? tr('last.withStabilizer', { line: steps }) : steps;
      return withTada(action, action.aloud ? tr('last.aloudAdvanced', { line }) : line);
    }
    case 'solo-cut': {
      const value = namedLabel(action.value, action.clue);
      if (action.result) return tr(`last.soloResult.${action.result}`, { name, value });
      const line = tr('last.soloCut', { name, count: action.wires.length, value });
      return withTada(action, action.aloud ? tr('last.aloudAdvanced', { line }) : line);
    }
    case 'reveal-red':
      // Mission 38: the flipped wire, revealed with the others, was not red.
      if (action.result) return tr('last.revealFlipped', { name });
      return tr('last.revealRed', { name, count: action.wires.length });
    case 'cut-reds':
      return tr(`last.cutReds.${action.result}`, {
        name,
        wires: wiresLabel(view, presence, action.wires),
      });
    case 'cut-four': {
      const line = tr(`last.cutFour.${action.result}`, {
        name,
        wires: wiresLabel(view, presence, action.wires),
      });
      const added = action.result === 'cut' ? (action.added ?? []) : [];
      const dealt = action.result === 'cut' ? (action.dealt ?? 0) : 0;
      if (dealt > 0) return `${line} ${tr('last.cutFourDealt', { count: dealt })}`;
      if (added.length === 0) return line;
      const cards = added.map((id) => tr(`equipment.names.${id}`)).join(', ');
      return `${line} ${tr('last.cutFourAdded', { count: added.length, cards })}`;
    }
    case 'point-tripwire': {
      const actual = slotAt(view, action.wire)?.slot.info;
      return tr(`last.pointTripwire.${action.result}`, {
        name,
        wire: wireLabel(view, presence, action.wire),
        actual: actual == null ? '?' : valueLabel(actual),
      });
    }
    case 'magic':
      return tr('last.magic', { name });
    case 'juggle':
      return tr('last.juggle', { name, wires: wiresLabel(view, presence, action.wires) });
    case 'throw':
      return tr('last.throw', { name, wire: wireLabel(view, presence, action.wire) });
    case 'cut-yellows':
      return tr(`last.cutYellows.${action.result}`, {
        name,
        wires: wiresLabel(view, presence, action.wires),
      });
    case 'report-speech':
      return tr(`last.reportSpeech.${action.result}`, {
        name,
        mute: seatName(presence, action.mute),
      });
    case 'place-negatives':
      return tr('last.placeNegatives', {
        name,
        values: action.values.map(valueLabel).join(', '),
      });
    case 'give-token':
      return tr('last.giveToken', {
        name,
        to: seatName(presence, action.to),
        value: valueLabel(action.value),
      });
    case 'take-token':
      return tr('last.takeToken', { name, value: valueLabel(action.value) });
    case 'place-token':
      return action.wire
        ? tr('last.placeInfo', {
            name,
            value: valueLabel(action.value),
            wire: wireLabel(view, presence, action.wire),
          })
        : tr('last.placeTokenAside', { name, value: valueLabel(action.value) });
  }
}

/** A cut's line, with its "Ta-da!" when the player announced it (mission 42). */
const withTada = ({ tada }: { tada?: true }, line: string): string =>
  tada ? tr('last.tada', { line }) : line;

type DualCutAction = Extract<LastAction, { type: 'dual-cut' }>;

/** A failed cut without an Info token: a Constraint card allows none (H), or the wire takes none. */
const noTokenLine = ({ tokenCard, stabilized }: DualCutAction): string =>
  tokenCard
    ? tr(stabilized ? 'last.noTokenConstraintStabilized' : 'last.noTokenConstraint', {
        card: tokenCard,
      })
    : tr(stabilized ? 'last.noTokenStabilized' : 'last.noToken');

/** A Dual Cut in words, with its detector (the wires pointed at) and the X or Y Ray's value. */
function dualCutLine(
  view: TableView,
  presence: SeatPresence | null,
  action: DualCutAction,
): string {
  const name = seatName(presence, action.seat);
  // With a detector, `wire` is the wire cut or given the token (one of those pointed at).
  const wire = action.wire ?? action.target;
  const actual = slotAt(view, wire)?.slot.info;
  const own = action.own ? wireLabel(view, presence, action.own) : '';
  const value =
    action.ray === undefined && action.rayClue === undefined
      ? namedLabel(action.value, action.clue)
      : tr(action.rayPersonal ? 'last.valueOrPersonal' : 'last.valueOr', {
          value: namedLabel(action.value, action.clue),
          ray: namedLabel(action.ray, action.rayClue),
        });
  if (action.detector) {
    const result =
      action.result === 'cut'
        ? tr('last.detectorResult.cut', { wire: wireLabel(view, presence, wire), own })
        : action.result === 'info' && action.noToken
          ? noTokenLine(action)
          : action.result === 'info'
            ? tr(
                action.stabilized
                  ? 'last.detectorResult.infoStabilized'
                  : 'last.detectorResult.info',
                {
                  wire: wireLabel(view, presence, wire),
                  actual: actual == null ? '?' : valueLabel(actual),
                },
              )
            : tr(`last.detectorResult.${action.result}`);
    const pointed =
      action.pointed ??
      [action.target, action.second, action.third].filter((w): w is WireId => !!w);
    return tr('last.detector', {
      name,
      detector: detectorLabel(action),
      wires: pointedLabel(view, presence, action.detector, pointed),
      value,
      result,
    });
  }
  const result =
    action.result === 'cut'
      ? tr('last.result.cut', { own })
      : action.result === 'info' && action.noToken
        ? noTokenLine(action)
        : action.result === 'info'
          ? tr(action.stabilized ? 'last.result.infoStabilized' : 'last.result.info', {
              actual: actual == null ? '?' : valueLabel(actual),
            })
          : tr(`last.result.${action.result}`);
  return tr('last.dualCut', {
    name,
    wire: wireLabel(view, presence, action.target),
    value,
    result,
  });
}

/** The clue cards the last action was named with (their drawings, next to the words). */
function LastClues({ action }: { action: LastAction | null }) {
  const ids =
    action?.type === 'dual-cut'
      ? [action.clue, action.rayClue]
      : action?.type === 'solo-cut'
        ? [action.clue]
        : [];
  const shown = ids.filter((id): id is string => id !== undefined);
  if (shown.length === 0) return null;
  return (
    <span className="ml-2 flex shrink-0 gap-1">
      {shown.map((id) => (
        <ClueCard key={id} id={id} />
      ))}
    </span>
  );
}

/** How the last action went: green for a cut, red for a mistake, plain otherwise. */
function toneOf(action: LastAction | null): 'good' | 'bad' | 'plain' {
  if (
    action?.type === 'cut-reds' ||
    action?.type === 'cut-four' ||
    action?.type === 'cut-yellows' ||
    action?.type === 'point-tripwire'
  )
    return action.result === 'cut' ? 'good' : 'bad';
  if (action?.type === 'accuse') return action.result === 'right' ? 'good' : 'bad';
  if (action?.type === 'report-speech') return 'bad';
  if ((action?.type === 'solo-cut' || action?.type === 'reveal-red') && action.result) return 'bad';
  if (action?.type !== 'dual-cut') return action?.type === 'solo-cut' ? 'good' : 'plain';
  return action.result === 'cut' ? 'good' : 'bad';
}

const TONE = {
  good: 'border-bb-good/35 bg-bb-good-fill text-[#14633a]',
  bad: 'border-[#f2b8ae] bg-[#fdeeea] text-[#8f2414]',
  plain: 'border-bb-border bg-[#f4f6f8] text-bb-ink',
} as const;

/** The table's facts as text, read out instead of the drawings and read by the tests. */
function TableFacts({ view }: { view: TableView }) {
  const { t } = useTranslation('bomb-busters');
  const section = DIAL_SECTIONS[view.dial] as DialSection;
  const markers = view.markers.map((marker) =>
    marker.side === '?'
      ? t('table.markerMaybe', { face: faceLabel(marker.face) })
      : faceLabel(marker.face),
  );
  return (
    <div className="sr-only">
      <p data-testid="dial">
        {t('table.dial', {
          section: t(`table.section.${section}`),
          count: Math.max(SKULL - view.dial, 0),
        })}
      </p>
      <p data-testid="markers">
        {markers.length ? t('table.markers', { list: markers.join(', ') }) : t('table.markersNone')}
      </p>
      <p data-testid="validated">
        {view.validated.length
          ? t('table.validated', { list: view.validated.join(', ') })
          : t('table.validatedNone')}
      </p>
      <p data-testid="in-play">
        {t('table.inPlay', {
          blue: blueRange(view.inPlay.blue),
          red: view.inPlay.red,
          yellow: view.inPlay.yellow,
        })}
      </p>
    </div>
  );
}

export function TableInfo({ view, presence }: { view: TableView; presence: SeatPresence | null }) {
  const { t } = useTranslation('bomb-busters');
  const feedback = useFeedbackOf();
  return (
    <div className="grid grid-cols-[236px_minmax(0,1fr)_250px] gap-2.5">
      <div className="flex min-w-0 flex-col gap-2">
        <MissionCard mission={view.mission} players={view.seats.length} />
        <NumberCards board={view} presence={presence} />
        <WeakestLinkPanel view={view} presence={presence} />
      </div>
      <section
        aria-labelledby="bb-table"
        className="flex min-w-0 flex-col gap-2 rounded-[10px] border border-bb-border bg-white px-3.5 py-2.5"
      >
        <h2 id="bb-table" className="sr-only">
          {t('table.heading')}
        </h2>
        <SpeedPanel view={view} presence={presence} />
        <CircusPanel view={view} presence={presence} />
        <EquipmentRow view={view} presence={presence} />
        <NumberTrack markers={view.markers} validated={view.validated} />
        <p
          data-testid="last-action"
          aria-live="polite"
          className={`flex min-h-10 items-center rounded-lg border px-3 py-0.5 text-[13px] leading-4.25 font-medium ${
            TONE[toneOf(view.lastAction)]
          }`}
        >
          {t('last.line', { line: lastActionLine(view, presence, view.lastAction) })}
          <LastClues action={view.lastAction} />
        </p>
        <TableFacts view={view} />
      </section>
      <section
        aria-labelledby="bb-dial"
        className="flex flex-col gap-2 rounded-[10px] border border-bb-border bg-white px-3.5 py-2.5"
      >
        <h2 id="bb-dial" className="text-sm font-semibold text-bb-ink">
          {t('dial.title')}
        </h2>
        <div className="flex flex-1 items-center justify-center">
          <Dial
            dial={view.dial}
            size={150}
            moved={!!feedback?.dial}
            flash={feedback?.dial ? feedback.id : null}
          />
        </div>
      </section>
    </div>
  );
}

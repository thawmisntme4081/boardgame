// The player's action panel: the setup Info token, then Dual Cut (point at a teammate's wire,
// name a value you hold, confirm; with a detector switched on, the Double Detector on the
// character card or the Triple or Super Detector, several wires of one teammate; with the X or Y
// Ray, a second value), Solo Cut and Reveal Red Wires; a waiting note out of turn. While a
// detector or the Walkie-Talkies wait, the teammate asked answers here and everyone else waits.
// An Equipment card picked in the Equipment row (from any seat) shows its flow here: its choices,
// then "Use". Every button is enabled by `canActInView`.
import {
  BLUE_VALUES,
  EQUIPMENT,
  RHETT_FAKE_TOKENS,
  canActInView,
  infoChoices,
  infoIsFake,
  lockedValues,
  redStandChoosers,
  slotAt,
  wiresOf,
  type AnswerMove,
  type ChooseSwapMove,
  type NamedValue,
  type PendingDetector,
  type PendingSwap,
  type PlaceInfoMove,
  type SeatId,
  type TableView,
  type WireId,
} from '@bomb-busters/rules';
import { Button } from '@platform/ui/components/button';
import type { SeatPresence } from '@platform/ui/game';
import { Lock } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { t as tr } from '../i18n';
import {
  canPickFlowSeat,
  canRadar,
  dualCutCardReady,
  flowSeats,
  legalFlowMove,
  pickFlowSeat,
  picksWires,
  type Flow,
} from '../lib/equipment';
import {
  canName,
  canNameRay,
  canStartCutReds,
  cutRedsOf,
  cutRedsOn,
  detectorOf,
  detectorReady,
  dualCutOf,
  firstOwnOf,
  infoMoveOf,
  parseValue,
  pointedOf,
  redsOf,
  valuesToName,
} from '../lib/picks';
import { faceLabel, pointedLabel, seatName, valueLabel, wireLabel, wiresLabel } from '../lib/text';
import { useBombBusters } from '../store';
import { DetectorToggle } from './CharacterCard';

/** Mission 18's open data on the turn's Number card, when the mission has it. */
const radarOf = (view: TableView) => view.missionData['bat-radar'];

const PANEL =
  'flex flex-col gap-2 rounded-[10px] border border-bb-border bg-white px-4 py-2.5 text-sm';
const PRIMARY = 'h-9 bg-bb-wire-blue text-[15px] font-semibold text-white hover:bg-bb-wire-blue/90';

/** The panel's frame and title. */
function Panel({
  title,
  aside,
  children,
}: {
  title: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby="bb-actions" className={PANEL}>
      <div className="flex items-center justify-between gap-2">
        <h2 id="bb-actions" className="text-[15px] font-bold">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** A gray button for Solo Cut and Reveal Red, white once it may be used. */
function SideButton({
  testId,
  enabled,
  onClick,
  children,
}: {
  testId: string;
  enabled: boolean;
  onClick?: () => void;
  children: string;
}) {
  return (
    <Button
      variant="outline"
      data-testid={testId}
      disabled={!enabled}
      onClick={onClick}
      className={`h-9 flex-1 text-[14px] font-semibold ${
        enabled
          ? 'border-bb-ink/25 bg-white text-bb-ink hover:bg-slate-50'
          : 'border-bb-border bg-[#eef1f4] text-bb-muted disabled:opacity-100'
      }`}
    >
      {children}
    </Button>
  );
}

/** A value the player may name: a blue number, or "Yellow". */
function ValueChip({
  value,
  picked,
  enabled,
  locked = false,
  onPick,
}: {
  value: NamedValue;
  picked: boolean;
  enabled: boolean;
  /** The Sequence card locks this value: naming it explodes the bomb (missions 9 and 16). */
  locked?: boolean;
  onPick: () => void;
}) {
  const { t } = useTranslation('bomb-busters');
  const color =
    value === 'yellow'
      ? picked
        ? 'border-[#c49300] bg-bb-wire-yellow text-bb-ink'
        : 'border-[#e0b000] bg-[#fff4cc] text-[#6b5200]'
      : picked
        ? 'border-bb-wire-blue bg-bb-wire-blue text-white'
        : 'border-bb-wire-blue bg-white text-bb-wire-blue';
  return (
    <button
      type="button"
      data-testid={`value-${value}`}
      aria-label={t('actions.nameValue', { value: valueLabel(value) })}
      aria-pressed={picked}
      data-locked={locked || undefined}
      title={locked ? t('actions.lockedValue') : undefined}
      disabled={!enabled}
      onClick={onPick}
      className={`${locked ? 'border-dashed' : ''}h-7.5 min-w-9 rounded-md border-[1.5px] px-2 font-bb-num text-[15px] font-bold disabled:cursor-default disabled:opacity-35 ${color} ${
        enabled ? 'cursor-pointer hover:brightness-95' : ''
      }`}
    >
      {locked && <Lock aria-hidden="true" className="mr-0.5 inline size-3" />}
      {locked && <span className="sr-only">{t('actions.lockedValue')} </span>}
      {valueLabel(value)}
    </button>
  );
}

/** A small toggle chip (a seat, a number, an Equipment card in the Dual Cut). */
function Chip({
  testId,
  label,
  picked,
  enabled,
  onPick,
  children,
}: {
  testId: string;
  label?: string;
  picked: boolean;
  enabled: boolean;
  onPick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-label={label}
      aria-pressed={picked}
      disabled={!enabled}
      onClick={onPick}
      className={`min-h-7 min-w-8 rounded-md border-[1.5px] px-2 py-0.5 text-[13px] leading-tight font-semibold whitespace-nowrap disabled:cursor-default disabled:opacity-35 ${
        picked
          ? 'border-bb-pointed bg-[#fff1eb] text-[#b23a0b]'
          : 'border-bb-ink/25 bg-white text-bb-ink'
      } ${enabled ? 'cursor-pointer hover:brightness-95' : ''}`}
    >
      {children}
    </button>
  );
}

/** The value or values a detector named: "7", or "7 or 9" with the X or Y Ray. */
function namedText(value: NamedValue, ray: NamedValue | undefined): string {
  return ray === undefined
    ? valueLabel(value)
    : tr('actions.valueOr', { value: valueLabel(value), ray: valueLabel(ray) });
}

/**
 * A detector waiting for the teammate's answer: the teammate picks one of the wires pointed at
 * (the one to cut, or the one for the Info token); everyone else sees who answers.
 */
function AnswerPanel({
  view,
  presence,
  you,
  pending,
}: {
  view: TableView;
  presence: SeatPresence | null;
  you: SeatId;
  pending: PendingDetector;
}) {
  const { t } = useTranslation('bomb-busters');
  const choices = useBombBusters((s) => s.choices);
  const send = useBombBusters((s) => s.send);
  const busy = useBombBusters((s) => s.busy);
  const by = seatName(presence, pending.by);
  const value = namedText(pending.value, pending.ray);
  const detector = t(`detectors.${pending.detector ?? 'ray'}`);
  const prompt = pending.seat === you ? pending.prompt : undefined;
  if (!prompt) {
    return (
      <Panel title={t('actions.headingWaiting')}>
        <p data-testid="answer-waiting" className="font-medium">
          {t('actions.waitingAnswer', {
            by,
            detector,
            name: seatName(presence, pending.seat),
            value,
            wires: pointedLabel(view, presence, pending.detector, pending.wires),
          })}
        </p>
        <p className="text-bb-muted">{t('actions.waitingAnswerHint')}</p>
      </Panel>
    );
  }
  // Mission 17: Rhett also chooses which of the two values named the Info token shows (Q66): he
  // taps the wire on his stand, then a value here. Otherwise the tap on the wire answers at once.
  const values = (prompt === 'choose-info' && infoChoices(view, pending)) || null;
  const wire = choices.answer as WireId | undefined;
  const face = wire ? slotAt(view, wire)?.slot.face : undefined;
  return (
    <Panel title={t('actions.headingAnswer', { detector })}>
      <p className="font-medium">{t('actions.answerAsked', { name: by, detector, value })}</p>
      <p data-testid="answer-hint" className="text-bb-muted">
        {t(values ? 'actions.answerHint.choose-info-value' : `actions.answerHint.${prompt}`)}
      </p>
      {values && (
        <>
          <p data-testid="answer-wire">
            {wire && pending.wires.includes(wire) ? (
              t('actions.answerValueFor', {
                wire: wireLabel(view, presence, wire),
                face: face ? faceLabel(face) : '?',
              })
            ) : (
              <span className="text-bb-muted">{t('actions.answerValueNone')}</span>
            )}
          </p>
          <div className="flex gap-1.5">
            {values.map((named) => {
              const move: AnswerMove | null = wire
                ? { type: 'choose-info', wire, value: named }
                : null;
              return (
                <Button
                  key={named}
                  data-testid={`answer-value-${named}`}
                  className={PRIMARY}
                  disabled={busy || !move || !canActInView(view, you, move)}
                  onClick={() => move && void send(move)}
                >
                  {valueLabel(named)}
                </Button>
              );
            })}
          </div>
        </>
      )}
    </Panel>
  );
}

/**
 * The Walkie-Talkies waiting for the teammate's wire: they tap one of their uncut wires and give
 * it; everyone else sees who swaps with whom (places only, never a value).
 */
function SwapPanel({
  view,
  presence,
  you,
  pending,
}: {
  view: TableView;
  presence: SeatPresence | null;
  you: SeatId;
  pending: PendingSwap;
}) {
  const { t } = useTranslation('bomb-busters');
  const choices = useBombBusters((s) => s.choices);
  const send = useBombBusters((s) => s.send);
  const busy = useBombBusters((s) => s.busy);
  const by = seatName(presence, pending.by);
  const wire = wireLabel(view, presence, pending.give);
  if (pending.seat !== you || !pending.prompt) {
    return (
      <Panel title={t('actions.headingWaiting')}>
        <p data-testid="swap-waiting" className="font-medium">
          {t('actions.swapWaiting', { by, wire, name: seatName(presence, pending.seat) })}
        </p>
        <p className="text-bb-muted">{t('actions.waitingAnswerHint')}</p>
      </Panel>
    );
  }
  const move: ChooseSwapMove | null = choices.swap
    ? { type: 'choose-swap', wire: choices.swap as WireId }
    : null;
  return (
    <Panel title={t('actions.headingSwap')}>
      <p className="font-medium">{t('actions.swapAsked', { by, wire })}</p>
      <p data-testid="swap-pick">
        {choices.swap ? (
          t('actions.swapPicked', { wire: wireLabel(view, presence, choices.swap) })
        ) : (
          <span className="text-bb-muted">{t('actions.swapNone')}</span>
        )}
      </p>
      <Button
        data-testid="swap-confirm"
        className={PRIMARY}
        disabled={busy || !move || !canActInView(view, you, move)}
        onClick={() => move && void send(move)}
      >
        {t('actions.swapConfirm')}
      </Button>
    </Panel>
  );
}

/** An Equipment card's flow: its choices (own wires, seats, a number), then "Use". */
function FlowPanel({
  view,
  presence,
  you,
  flow,
}: {
  view: TableView;
  presence: SeatPresence | null;
  you: SeatId;
  flow: Flow;
}) {
  const { t } = useTranslation('bomb-busters');
  const setFlow = useBombBusters((s) => s.setFlow);
  const send = useBombBusters((s) => s.send);
  const busy = useBombBusters((s) => s.busy);
  const name = t(`equipment.names.${flow.card}`);
  const move = legalFlowMove(view, you, flow);
  const seats = flowSeats(view, you, flow.card);
  return (
    <Panel
      title={name}
      aside={
        <Button
          variant="outline"
          data-testid="flow-cancel"
          className="h-8 px-3 text-[13px] font-semibold"
          onClick={() => setFlow(null)}
        >
          {t('flow.cancel')}
        </Button>
      }
    >
      <p data-testid="flow-hint" className="text-bb-muted">
        {t(`equipment.text.${flow.card}`)}
      </p>
      {picksWires(flow.card) && (
        <p data-testid="flow-picked">
          {flow.wires.length > 0 ? (
            t('flow.picked', { list: wiresLabel(view, presence, flow.wires) })
          ) : (
            <span className="text-bb-muted">{t('flow.pickedNone')}</span>
          )}
        </p>
      )}
      {seats.length > 0 && (
        <div className="flex flex-col gap-1">
          <p>
            {t(
              flow.card === 'emergency-batteries'
                ? 'flow.characters'
                : flow.card === 'coffee-mug'
                  ? 'flow.next'
                  : 'flow.teammate',
            )}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {seats.map((seat) => {
              const seatText =
                flow.card === 'emergency-batteries'
                  ? t('flow.seatCard', { name: seatName(presence, seat) })
                  : seatName(presence, seat);
              return (
                <Chip
                  key={seat}
                  testId={`flow-seat-${seat}`}
                  picked={flow.seats.includes(seat)}
                  enabled={!busy && canPickFlowSeat(view, you, flow, seat)}
                  onPick={() => setFlow(pickFlowSeat(flow, seat))}
                >
                  {seatText}
                </Chip>
              );
            })}
          </div>
        </div>
      )}
      {flow.card === 'general-radar' && (
        <div className="flex flex-col gap-1">
          <p>{t('flow.number')}</p>
          <div className="flex flex-wrap gap-1.5">
            {Array.from({ length: 12 }, (_, i) => i + 1).map((value) => (
              <Chip
                key={value}
                testId={`radar-${value}`}
                picked={flow.value === value}
                enabled={!busy && canRadar(view, you, value)}
                onPick={() => setFlow({ ...flow, value: flow.value === value ? null : value })}
              >
                {value}
              </Chip>
            ))}
          </div>
        </div>
      )}
      <Button
        data-testid="flow-confirm"
        className={PRIMARY}
        disabled={busy || !move}
        onClick={() => move && void send(move)}
      >
        {t('flow.confirm', { card: name })}
      </Button>
    </Panel>
  );
}

/** Mission 10: nobody is active, the first expert to press Snip! takes the turn. */
function SnipPanel({
  view,
  presence,
  you,
}: {
  view: TableView;
  presence: SeatPresence | null;
  you: SeatId;
}) {
  const { t } = useTranslation('bomb-busters');
  const send = useBombBusters((s) => s.send);
  const busy = useBombBusters((s) => s.busy);
  const snip = { type: 'snip' } as const;
  const enabled = !busy && canActInView(view, you, snip);
  const last = view.missionData.snip?.last;
  return (
    <Panel title={t('actions.headingSnip')}>
      <p data-testid="snip-status" className="font-medium">
        {t('board.status.snip')}
      </p>
      <p className="text-bb-muted">
        {last ? t('actions.snipLast', { name: seatName(presence, last) }) : t('actions.snipHint')}
      </p>
      <Button
        data-testid="snip"
        className={PRIMARY}
        disabled={!enabled}
        onClick={() => void send(snip)}
      >
        {t('actions.snip')}
      </Button>
      {!enabled && <p className="text-xs text-bb-muted">{t('actions.snipWait')}</p>}
    </Panel>
  );
}

/**
 * Mission 13, before the blue wires are dealt (Q63): the expert with two stands who was dealt one
 * red wire chooses its stand, unseen by the others; everyone else waits.
 */
function RedStandPanel({
  view,
  presence,
  you,
}: {
  view: TableView;
  presence: SeatPresence | null;
  you: SeatId;
}) {
  const { t } = useTranslation('bomb-busters');
  const send = useBombBusters((s) => s.send);
  const busy = useBombBusters((s) => s.busy);
  const choosers = redStandChoosers(view);
  if (!choosers.includes(you)) {
    return (
      <Panel title={t('actions.headingWaiting')}>
        <p data-testid="red-stand-waiting" className="font-medium">
          {t('actions.redStandWaiting', {
            names: choosers.map((seat) => seatName(presence, seat)).join(', '),
          })}
        </p>
        <p className="text-bb-muted">{t('actions.redStandWaitingHint')}</p>
      </Panel>
    );
  }
  return (
    <Panel title={t('actions.headingRedStand')}>
      <p className="font-medium">{t('actions.redStandAsked')}</p>
      <p className="text-bb-muted">{t('actions.redStandHint')}</p>
      <div className="flex flex-col gap-1.5">
        {(view.stands[you] ?? []).map((_, i) => {
          const move = { type: 'choose-red-stand', stand: i + 1 } as const;
          return (
            <Button
              key={i}
              data-testid={`red-stand-${i + 1}`}
              className={PRIMARY}
              disabled={busy || !canActInView(view, you, move)}
              onClick={() => void send(move)}
            >
              {t('actions.redStandButton', { stand: i + 1 })}
            </Button>
          );
        })}
      </div>
    </Panel>
  );
}

/** Mission 18: the active expert names the player who cuts the turn's Number card value. */
function IndicatePanel({
  view,
  presence,
  you,
  value,
}: {
  view: TableView;
  presence: SeatPresence | null;
  you: SeatId;
  value: number;
}) {
  const { t } = useTranslation('bomb-busters');
  const send = useBombBusters((s) => s.send);
  const busy = useBombBusters((s) => s.busy);
  return (
    <Panel title={t('actions.headingIndicate')}>
      <p className="font-medium">{t('actions.indicateHint', { value })}</p>
      <p className="text-bb-muted">{t('actions.indicateRadar')}</p>
      <div className="flex flex-wrap gap-1.5">
        {view.seats.map((seat) => {
          const move = { type: 'indicate', seat } as const;
          const name = seatName(presence, seat);
          return (
            <Button
              key={seat}
              data-testid={`indicate-${seat}`}
              className={PRIMARY}
              disabled={busy || !canActInView(view, you, move)}
              onClick={() => void send(move)}
            >
              {seat === you ? t('actions.indicateSelf', { name }) : name}
            </Button>
          );
        })}
      </div>
    </Panel>
  );
}

/** Mission 13's special action: tap 3 uncut wires on any stand, then confirm. */
function CutRedsPanel({
  view,
  presence,
  you,
}: {
  view: TableView;
  presence: SeatPresence | null;
  you: SeatId;
}) {
  const { t } = useTranslation('bomb-busters');
  const choices = useBombBusters((s) => s.choices);
  const choose = useBombBusters((s) => s.choose);
  const send = useBombBusters((s) => s.send);
  const busy = useBombBusters((s) => s.busy);
  const reds = redsOf(choices);
  const move = cutRedsOf(choices);
  const cancel = () => {
    for (const field of Object.keys(choices)) choose(field, null);
  };
  return (
    <Panel title={t('actions.headingCutReds')}>
      <p className="text-bb-muted">{t('actions.cutRedsHint')}</p>
      <p data-testid="cut-reds-picked">
        {reds.length > 0 ? (
          t('actions.cutRedsPicked', { count: reds.length, list: wiresLabel(view, presence, reds) })
        ) : (
          <span className="text-bb-muted">{t('actions.cutRedsNone')}</span>
        )}
      </p>
      <div className="flex gap-2">
        <Button
          data-testid="cut-reds-confirm"
          className={`flex-1 ${PRIMARY}`}
          disabled={busy || !move || !canActInView(view, you, move)}
          onClick={() => move && void send(move)}
        >
          {t('actions.cutRedsConfirm')}
        </Button>
        <Button
          variant="outline"
          data-testid="cut-reds-cancel"
          className="h-9 px-4 text-[14px] font-semibold"
          onClick={cancel}
        >
          {t('flow.cancel')}
        </Button>
      </div>
    </Panel>
  );
}

/** The setup Info token of a seat whose tokens are fake (Rhett, mission 17): a wire, then a value. */
function FakeInfoPanel({
  view,
  presence,
  you,
}: {
  view: TableView;
  presence: SeatPresence | null;
  you: SeatId;
}) {
  const { t } = useTranslation('bomb-busters');
  const choices = useBombBusters((s) => s.choices);
  const choose = useBombBusters((s) => s.choose);
  const send = useBombBusters((s) => s.send);
  const busy = useBombBusters((s) => s.busy);
  const placed = wiresOf(view, you).filter(({ slot }) => slot.info !== null).length;
  const wire = choices.info;
  const value = choices.infoValue ? Number(choices.infoValue) : undefined;
  const move = wire ? infoMoveOf(view, you, wire, value) : null;
  return (
    <Panel title={t('actions.headingFakeInfo', { n: Math.min(placed + 1, RHETT_FAKE_TOKENS) })}>
      <p className="text-bb-muted">{t('actions.fakeInfoHint')}</p>
      <p data-testid="info-pick">
        {wire ? (
          t('actions.infoPicked', { wire: wireLabel(view, presence, wire) })
        ) : (
          <span className="text-bb-muted">{t('actions.infoNone')}</span>
        )}
      </p>
      <div className="flex flex-col gap-1.5">
        <p>{t('actions.fakeInfoValue')}</p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('actions.valueLabel')}>
          {BLUE_VALUES.map((number) => (
            <Chip
              key={number}
              testId={`fake-value-${number}`}
              picked={value === number}
              enabled={!busy && !!wire && infoMoveOf(view, you, wire, number) !== null}
              onPick={() => choose('infoValue', value === number ? null : String(number))}
            >
              {number}
            </Chip>
          ))}
        </div>
      </div>
      <Button
        data-testid="place-info"
        className={PRIMARY}
        disabled={busy || !move}
        onClick={() => move && void send(move)}
      >
        {t('actions.placeInfo')}
      </Button>
    </Panel>
  );
}

/** The cards that change a Dual Cut, as chips in its panel, while they are ready. */
const CUT_CARDS = ['triple-detector', 'super-detector', 'x-or-y-ray'] as const;

export function Actions({
  view,
  presence,
  you,
}: {
  view: TableView;
  presence: SeatPresence | null;
  you: SeatId;
}) {
  const { t } = useTranslation('bomb-busters');
  const choices = useBombBusters((s) => s.choices);
  const choose = useBombBusters((s) => s.choose);
  const send = useBombBusters((s) => s.send);
  const busy = useBombBusters((s) => s.busy);
  const flow = useBombBusters((s) => s.flow);
  const toggleDetector = useBombBusters((s) => s.toggleDetector);
  const toggleRay = useBombBusters((s) => s.toggleRay);
  if (view.phase === 'over') return null;
  if (view.pending?.kind === 'detector') {
    return <AnswerPanel view={view} presence={presence} you={you} pending={view.pending} />;
  }
  if (view.pending?.kind === 'swap') {
    return <SwapPanel view={view} presence={presence} you={you} pending={view.pending} />;
  }
  if (flow && view.phase === 'playing') {
    return <FlowPanel view={view} presence={presence} you={you} flow={flow} />;
  }
  // Mission 13: an expert chooses the stand of their red wire before the deal (Q63).
  if (view.phase === 'info' && redStandChoosers(view).length > 0) {
    return <RedStandPanel view={view} presence={presence} you={you} />;
  }
  // Nobody is active while a turn waits to be claimed (mission 10).
  if (view.phase === 'playing' && view.turn === null) {
    return <SnipPanel view={view} presence={presence} you={you} />;
  }
  const mine = view.turn === you;
  const turnName = view.turn ? seatName(presence, view.turn) : '';
  const radar = radarOf(view);
  const drawn = view.missionData['red-alert']?.tokens[you];

  if (view.phase === 'info') {
    if (!mine) {
      const placed = wiresOf(view, you).some(({ slot }) => slot.info !== null);
      return (
        <Panel title={t('actions.headingWaiting')}>
          <p data-testid="info-waiting" className="font-medium">
            {t('actions.waitingInfo', { name: turnName })}
          </p>
          <p className="text-bb-muted">{t(placed ? 'actions.infoPlaced' : 'actions.infoLater')}</p>
        </Panel>
      );
    }
    if (infoIsFake(view, you)) return <FakeInfoPanel view={view} presence={presence} you={you} />;
    const move: PlaceInfoMove | null = choices.info
      ? { type: 'place-info', wire: choices.info as WireId }
      : null;
    return (
      <Panel title={t('actions.headingInfo')}>
        <p className="text-bb-muted">
          {drawn ? t('actions.infoDrawn', { value: drawn.value }) : t('actions.infoHint')}
        </p>
        <p data-testid="info-pick">
          {choices.info ? (
            t('actions.infoPicked', { wire: wireLabel(view, presence, choices.info) })
          ) : (
            <span className="text-bb-muted">{t('actions.infoNone')}</span>
          )}
        </p>
        <Button
          data-testid="place-info"
          className={PRIMARY}
          disabled={busy || !move || !canActInView(view, you, move)}
          onClick={() => move && void send(move)}
        >
          {t('actions.placeInfo')}
        </Button>
      </Panel>
    );
  }

  const reveal = { type: 'reveal-red' } as const;
  if (!mine) {
    return (
      <Panel title={t('actions.headingWaiting')}>
        <p className="text-bb-muted">
          {radar && radar.card !== null
            ? t(radar.indicated === null ? 'actions.waitingIndicate' : 'actions.waitingRadarCut', {
                name: turnName,
                value: radar.card,
              })
            : t('actions.waitingTurn', { name: turnName })}
        </p>
        {view.stabilized && (
          <p data-testid="stabilizer-armed" className="font-medium text-bb-good">
            {t('actions.stabilizerOther', { name: turnName })}
          </p>
        )}
        <div className="flex gap-2">
          <SideButton testId="dual-cut" enabled={false}>
            {t('actions.dualCut')}
          </SideButton>
          <SideButton testId="solo-cut" enabled={false}>
            {t('actions.soloCutButton')}
          </SideButton>
        </div>
        <div className="flex">
          <SideButton testId="reveal-red" enabled={false}>
            {t('actions.revealRed')}
          </SideButton>
        </div>
      </Panel>
    );
  }

  // Mission 18: the player indicated cuts the turn's value only; the active expert indicates first.
  if (radar && radar.card !== null && radar.indicated === null) {
    return <IndicatePanel view={view} presence={presence} you={you} value={radar.card} />;
  }
  if (cutRedsOn(choices)) return <CutRedsPanel view={view} presence={presence} you={you} />;
  const fixed = radar && radar.indicated !== null ? radar.card : null;
  const values = valuesToName(view, you).filter((value) => fixed === null || value === fixed);
  const locked = lockedValues(view);
  const picked = parseValue(choices.value);
  const rayPicked = parseValue(choices.rayValue);
  const dual = dualCutOf(choices);
  const solo = values.filter((value) => canActInView(view, you, { type: 'solo-cut', value }));
  const character = view.characters[you];
  const detector = detectorOf(choices);
  const ray = !!choices.ray;
  const pointed = pointedOf(choices);
  const cutCards = CUT_CARDS.filter((card) =>
    view.equipment.some((onBoard) => onBoard.id === card && onBoard.unlocked && !onBoard.used),
  );
  const cardOn = (card: (typeof CUT_CARDS)[number]) =>
    card === 'x-or-y-ray' ? ray : detector === (card === 'triple-detector' ? 'triple' : 'super');
  const heading = detector
    ? {
        double: t('actions.headingDetector'),
        triple: t('actions.headingTriple'),
        super: t('actions.headingSuper'),
      }[detector]
    : ray
      ? t('actions.headingRay')
      : t('actions.headingDual');
  const step = {
    none: t('actions.stepPoint'),
    double: t('actions.stepPointTwo'),
    triple: t('actions.stepPointThree'),
    super: t('actions.stepPointStand'),
  }[detector ?? 'none'];
  const buttonName = detector ? t(`detectors.${detector}`) : t('actions.dualCut');
  // With the X or Y Ray the same chips name both values: the first pick, then the second.
  const pickValue = (value: NamedValue) => {
    const named = String(value);
    if (ray && picked === value) {
      // The second value, if any, becomes the first.
      choose('value', choices.rayValue ?? null);
      choose('own', choices.rayOwn ?? null);
      choose('rayValue', null);
      choose('rayOwn', null);
    } else if (ray && rayPicked === value) {
      choose('rayValue', null);
      choose('rayOwn', null);
    } else if (ray && picked !== null) {
      choose('rayValue', named);
      choose('rayOwn', firstOwnOf(view, you, value));
    } else {
      choose('value', named);
      // The first wire of the value is cut unless the player picks another of theirs.
      const own = choices.own && picked === value ? choices.own : null;
      choose('own', own ?? firstOwnOf(view, you, value));
    }
  };
  const valueEnabled = (value: NamedValue) =>
    !ray || picked === null
      ? canName(view, you, value, choices)
      : picked === value || rayPicked === value || canNameRay(view, you, value, choices);
  return (
    <Panel
      title={heading}
      aside={
        character && (
          <span
            className="-my-2"
            title={t(
              character.used
                ? 'actions.detectorUsedHint'
                : detector === 'double'
                  ? 'actions.detectorOnHint'
                  : 'actions.detectorHint',
            )}
          >
            <DetectorToggle
              seat={you}
              captain={character.captain}
              used={character.used}
              on={detector === 'double'}
              enabled={!busy && detectorReady(view, you)}
              onToggle={() => toggleDetector('double')}
            />
          </span>
        )
      }
    >
      {(cutCards.length > 0 || view.stabilized) && (
        <div
          role="group"
          aria-label={t('actions.equipmentInCut')}
          className="flex flex-wrap items-center gap-1.5"
        >
          {cutCards.map((card) => {
            const name = t(`equipment.names.${card}`);
            return (
              <Chip
                key={card}
                testId={`cut-${card}`}
                label={t('actions.useCard', { card: name })}
                picked={cardOn(card)}
                enabled={!busy && dualCutCardReady(view, you, card)}
                onPick={() =>
                  card === 'x-or-y-ray'
                    ? toggleRay()
                    : toggleDetector(card === 'triple-detector' ? 'triple' : 'super')
                }
              >
                <span className="mr-1 font-bb-num">{EQUIPMENT[card].value}</span>
                {name}
              </Chip>
            );
          })}
          {view.stabilized && (
            <span
              data-testid="stabilizer-armed"
              title={t('actions.stabilizerOnHint')}
              className="rounded-full border border-bb-good/40 bg-bb-good-fill px-2 py-0.5 text-[12px] font-semibold text-bb-good"
            >
              {t('actions.stabilizerOn')}
            </span>
          )}
        </div>
      )}
      {fixed !== null && (
        <p data-testid="radar-fixed" className="font-medium text-bb-good">
          {t('actions.mustCut', { value: fixed })}
        </p>
      )}
      <p data-testid="dual-cut-target">
        {step}{' '}
        {pointed.length > 0 ? (
          <span className="font-semibold text-bb-pointed">
            {detector === 'super'
              ? pointedLabel(view, presence, 'super', pointed)
              : pointed.map((wire) => wireLabel(view, presence, wire)).join(t('actions.and'))}
          </span>
        ) : (
          <span className="text-bb-muted">{t('actions.stepPointNone')}</span>
        )}
      </p>
      <div className="flex flex-col gap-1.5">
        <p>{t(ray ? 'actions.stepValueRay' : 'actions.stepValue')}</p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('actions.valueLabel')}>
          {values.map((value) => (
            <ValueChip
              key={value}
              value={value}
              picked={picked === value || (ray && rayPicked === value)}
              enabled={valueEnabled(value)}
              locked={locked.includes(value as number)}
              onPick={() => pickValue(value)}
            />
          ))}
        </div>
        <p data-testid="dual-cut-own" className="text-xs text-bb-muted">
          {ray && choices.own && choices.rayOwn && picked !== null && rayPicked !== null
            ? t('actions.ownBoth', {
                own: wireLabel(view, presence, choices.own),
                value: valueLabel(picked),
                rayOwn: wireLabel(view, presence, choices.rayOwn),
                ray: valueLabel(rayPicked),
              })
            : choices.own
              ? t('actions.own', { wire: wireLabel(view, presence, choices.own) })
              : t('actions.ownNone')}
        </p>
      </div>
      <div className="flex gap-2">
        <Button
          data-testid="dual-cut"
          className={`flex-1 ${PRIMARY}`}
          disabled={busy || !dual || !canActInView(view, you, dual)}
          onClick={() => dual && void send(dual)}
        >
          {picked === null
            ? buttonName
            : t('actions.cutWith', {
                name: buttonName,
                value: namedText(picked, ray && rayPicked !== null ? rayPicked : undefined),
              })}
        </Button>
        <Button
          variant="outline"
          data-testid="clear-picks"
          className="h-9 px-4 text-[14px] font-semibold"
          disabled={Object.keys(choices).length === 0}
          onClick={() => {
            for (const field of Object.keys(choices)) choose(field, null);
          }}
        >
          {t('actions.clear')}
        </Button>
      </div>
      <div className="flex gap-2 border-t border-bb-border pt-2">
        {solo.length === 0 ? (
          <SideButton testId="solo-cut" enabled={false}>
            {t('actions.soloCutButton')}
          </SideButton>
        ) : (
          // One button per value the player may cut alone, after a "Solo Cut" label.
          <div
            role="group"
            aria-label={t('actions.soloCutButton')}
            className="flex h-9 flex-auto items-center gap-1.5 rounded-md border border-bb-ink/25 px-2.5"
          >
            <span
              aria-hidden="true"
              className="mr-auto text-[14px] font-semibold whitespace-nowrap"
            >
              {t('actions.soloCutButton')}
            </span>
            {solo.map((value) => {
              const move = { type: 'solo-cut', value } as const;
              return (
                <button
                  key={value}
                  type="button"
                  data-testid={`solo-cut-${value}`}
                  aria-label={t('actions.soloCut', { value: valueLabel(value) })}
                  disabled={busy}
                  onClick={() => void send(move)}
                  className={`h-7 min-w-7 cursor-pointer rounded-md border-[1.5px] px-1.5 font-bb-num text-[14px] font-bold hover:brightness-95 disabled:cursor-default disabled:opacity-35 ${
                    value === 'yellow'
                      ? 'border-[#e0b000] bg-[#fff4cc] text-[#6b5200]'
                      : 'border-bb-wire-blue bg-white text-bb-wire-blue'
                  }`}
                >
                  {valueLabel(value)}
                </button>
              );
            })}
          </div>
        )}
        <SideButton
          testId="reveal-red"
          enabled={!busy && canActInView(view, you, reveal)}
          onClick={() => void send(reveal)}
        >
          {t('actions.revealRed')}
        </SideButton>
      </div>
      {view.missionData['red-alert'] && (
        <div className="flex">
          <SideButton
            testId="cut-reds"
            enabled={!busy && canStartCutReds(view, you)}
            onClick={() => {
              for (const field of Object.keys(choices)) choose(field, null);
              choose('cutReds', '1');
            }}
          >
            {t('actions.cutReds')}
          </SideButton>
        </div>
      )}
    </Panel>
  );
}

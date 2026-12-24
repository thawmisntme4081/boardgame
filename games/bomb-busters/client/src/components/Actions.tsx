// The player's action panel: the setup Info token, then Dual Cut (point at a teammate's wire,
// name a value you hold, confirm; with a detector switched on, the Double Detector on the
// character card or the Triple or Super Detector, several wires of one teammate; with the X or Y
// Ray, a second value), Solo Cut and Reveal Red Wires; a waiting note out of turn. While a
// detector or the Walkie-Talkies wait, the teammate asked answers here and everyone else waits.
// An Equipment card picked in the Equipment row (from any seat) shows its flow here: its choices,
// then "Use". Every button is enabled by `canActInView`.
import {
  BLUE_VALUES,
  CHARACTER_CARDS,
  SKULL,
  CONSTRAINT_CHOICES,
  EQUIPMENT,
  LINE_ENDS,
  NEW_CHARACTERS,
  clueById,
  RHETT_FAKE_TOKENS,
  blindWireOf,
  canActInView,
  choosingSeat,
  constraintHolder,
  constraintPaired,
  hasUsualAction,
  missionCheckTada,
  pickingSeat,
  infoChoices,
  infoIsFake,
  leftOf,
  linkPairOf,
  cutFourValue,
  hasTripwires,
  lockedValues,
  missingValues,
  negativesToPlace,
  nextInLine,
  nobleHandOf,
  redStandChoosers,
  sequencePlacer,
  speedValues,
  standTokens,
  wiresForToken,
  slotAt,
  uncutElsewhere,
  wiresOf,
  yellowShotDue,
  yellowsLeft,
  type AnswerMove,
  type ConstraintChoice,
  type ChooseSwapMove,
  type NamedValue,
  type NewCharacter,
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
  characterUsable,
  dualCutCardReady,
  flowSeats,
  legalFlowMove,
  newCharacterOf,
  newFlow,
  pickFlowSeat,
  picksWires,
  type Flow,
} from '../lib/equipment';
import {
  canName,
  canNameRay,
  canStartCutFour,
  canStartCutReds,
  canStartTripwire,
  cutFourOf,
  cutFourOn,
  cutRedsOf,
  cutRedsOn,
  cutYellowsOf,
  detectorOf,
  detectorReady,
  dualCutOf,
  firstOwnOf,
  flippedIsOwn,
  flippedValues,
  infoMoveOf,
  negativesOf,
  parseValue,
  placeNegativesOf,
  pointTripwireOf,
  pointedOf,
  redsOf,
  toggleNegative,
  tokenRoundOf,
  tripwireOn,
  valuesToName,
  yellowShotOn,
  type TokenRound,
} from '../lib/picks';
import {
  detectorLabel,
  faceLabel,
  namedLabel,
  pointedLabel,
  seatName,
  tokenHint,
  valueLabel,
  wireLabel,
  wiresLabel,
} from '../lib/text';
import { circusAwaited, circusOn } from '../lib/circus';
import { cardRefusal, soloRefusal, valueRefusal } from '../lib/constraints';
import { accuseOf, accusingOn } from '../lib/weakestLink';
import { useBombBusters } from '../store';
import { CircusActPanel } from './CircusAct';
import { ClueButton, ClueCard } from './ClueCard';
import { ConstraintPickCard } from './ConstraintCard';
import { CharacterPowerCard, CharacterToggle } from './CharacterCard';

/** Mission 18's open data on the turn's Number card, when the mission has it. */
const radarOf = (view: TableView) => view.missionData['bat-radar'];

// Tight row gaps: with two own stands the values take two rows, and the page must fit 1280x800.
const PANEL =
  'flex flex-col gap-1.5 rounded-[10px] border border-bb-border bg-white px-4 py-2.5 text-sm';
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
  reason,
  onClick,
  children,
}: {
  testId: string;
  enabled: boolean;
  /** Why it is off, shown on hover (a Constraint card's reason). */
  reason?: string;
  onClick?: () => void;
  children: string;
}) {
  return (
    <Button
      variant="outline"
      data-testid={testId}
      title={enabled ? undefined : reason}
      disabled={!enabled}
      onClick={onClick}
      className={`h-9 flex-1 text-[14px] font-semibold ${
        enabled
          ? 'border-bb-ink/25 bg-white text-bb-ink hover:bg-slate-50'
          : 'border-bb-border bg-[#eef1f4] text-bb-muted disabled:pointer-events-auto disabled:opacity-100'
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
  cardOff,
  refused,
  onPick,
}: {
  value: NamedValue;
  picked: boolean;
  enabled: boolean;
  /** The Sequence card locks this value: naming it explodes the bomb (missions 9 and 16). */
  locked?: boolean;
  /** Mission 26: why this value's Number card cannot be named (facedown or out of the game). */
  cardOff?: 'facedown' | 'removed';
  /** Why the player's Constraint card forbids this value (missions 31 on). */
  refused?: string;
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
      title={
        refused ??
        (cardOff ? t(`flipNumbers.${cardOff}Tip`) : locked ? t('actions.lockedValue') : undefined)
      }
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
  reason,
  onPick,
  children,
}: {
  testId: string;
  label?: string;
  picked: boolean;
  enabled: boolean;
  /** Why it is off, shown on hover (a Constraint card's reason). */
  reason?: string;
  onPick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-label={label}
      aria-pressed={picked}
      title={enabled ? undefined : reason}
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
function namedText({
  value,
  clue,
  ray,
  rayClue,
}: Pick<PendingDetector, 'value' | 'clue' | 'ray' | 'rayClue'>): string {
  return ray === undefined && rayClue === undefined
    ? namedLabel(value, clue)
    : tr('actions.valueOr', {
        value: namedLabel(value, clue),
        ray: namedLabel(ray, rayClue),
      });
}

/** The clue cards a pending detector was named with, drawn (nothing when a number was said). */
function PendingClues({ pending }: { pending: PendingDetector }) {
  const ids = [pending.clue, pending.rayClue].filter((id): id is string => id !== undefined);
  if (ids.length === 0) return null;
  return (
    <div className="flex gap-1.5" data-testid="pending-clues">
      {ids.map((id) => (
        <ClueCard key={id} id={id} />
      ))}
    </div>
  );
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
  const value = namedText(pending);
  const detector = detectorLabel(pending);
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
        <PendingClues pending={pending} />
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
      <PendingClues pending={pending} />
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
  const offered = view.missionData.clues?.offered ?? [];
  return (
    <Panel
      title={flow.personal ? t('flow.personal', { card: name }) : name}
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
        {flow.personal && (flow.card === 'general-radar' || flow.card === 'walkie-talkies')
          ? t(`character.powers.${flow.card}`)
          : t(`equipment.text.${flow.card}`)}
      </p>
      {flow.card === 'post-it' && flow.wires[0] && tokenHint(view, flow.wires[0]) && (
        <p data-testid="token-hint">{tokenHint(view, flow.wires[0])}</p>
      )}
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
                picked={flow.value === value && flow.clue === null}
                enabled={!busy && canRadar(view, you, value, flow.personal)}
                onPick={() =>
                  setFlow({
                    ...flow,
                    value: flow.value === value && flow.clue === null ? null : value,
                    clue: null,
                  })
                }
              >
                {value}
              </Chip>
            ))}
          </div>
          {offered.length > 0 && (
            <>
              <p>{t('clues.radarClue')}</p>
              <div className="flex flex-wrap gap-1.5">
                {offered
                  .filter((id) => canRadar(view, you, clueById(id)!.value, flow.personal))
                  .map((id) => (
                    <ClueButton
                      key={id}
                      id={id}
                      picked={flow.clue === id}
                      enabled={!busy}
                      onPick={() =>
                        setFlow(
                          flow.clue === id
                            ? { ...flow, value: null, clue: null }
                            : { ...flow, value: clueById(id)!.value, clue: id },
                        )
                      }
                    />
                  ))}
              </div>
            </>
          )}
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

/**
 * Missions 31 on, before the Info tokens: the expert whose turn it is to pick takes one of the 4 new
 * character cards or keeps the Double Detector; the others read the cards and wait.
 */
function CharacterPickPanel({
  view,
  presence,
  you,
  picking,
}: {
  view: TableView;
  presence: SeatPresence | null;
  you: SeatId;
  picking: SeatId;
}) {
  const { t } = useTranslation('bomb-busters');
  const choices = useBombBusters((s) => s.choices);
  const choose = useBombBusters((s) => s.choose);
  const send = useBombBusters((s) => s.send);
  const busy = useBombBusters((s) => s.busy);
  const mine = picking === you;
  const picks = view.missionData['character-pick']?.picks ?? {};
  const ownerOf = (character: NewCharacter) => {
    const seat = view.seats.find((s) => picks[s] === character);
    return seat && seatName(presence, seat);
  };
  const picked = mine ? NEW_CHARACTERS.find((card) => card === choices.character) : undefined;
  const take = picked && ({ type: 'pick-character', card: picked } as const);
  const keep = { type: 'pick-character', card: 'double-detector' } as const;
  return (
    <Panel title={t('actions.headingCharacter')}>
      {mine ? (
        <p className="font-medium">{t('actions.characterAsked')}</p>
      ) : (
        <p data-testid="character-waiting" className="font-medium">
          {t('actions.characterWaiting', { name: seatName(presence, picking) })}
        </p>
      )}
      <div className="grid grid-cols-2 gap-1.5">
        {NEW_CHARACTERS.map((character) => (
          <CharacterPowerCard
            key={character}
            character={character}
            takenBy={ownerOf(character)}
            picked={picked === character}
            enabled={!busy && canActInView(view, you, { type: 'pick-character', card: character })}
            onPick={() => choose('character', picked === character ? null : character)}
          />
        ))}
      </div>
      {mine && (
        <div className="flex gap-2">
          <Button
            data-testid="take-character"
            className={`flex-1 ${PRIMARY}`}
            disabled={busy || !take || !canActInView(view, you, take)}
            onClick={() => take && void send(take)}
          >
            {picked
              ? t('actions.takeCharacter', { card: t(`character.names.${picked}`) })
              : t('actions.takeCharacterNone')}
          </Button>
          <Button
            variant="outline"
            data-testid="keep-detector"
            className="h-9 px-3 text-[14px] font-semibold"
            disabled={busy || !canActInView(view, you, keep)}
            onClick={() => void send(keep)}
          >
            {t('actions.keepDetector')}
          </Button>
        </div>
      )}
    </Panel>
  );
}

/**
 * Mission 31, after the character pick: the expert whose turn it is to choose takes one of the Constraint
 * cards left; the others read the cards and wait. With 2 players the partner of the first card is off.
 */
function ConstraintPickPanel({
  view,
  presence,
  you,
  choosing,
}: {
  view: TableView;
  presence: SeatPresence | null;
  you: SeatId;
  choosing: SeatId;
}) {
  const { t } = useTranslation('bomb-busters');
  const choices = useBombBusters((s) => s.choices);
  const choose = useBombBusters((s) => s.choose);
  const send = useBombBusters((s) => s.send);
  const busy = useBombBusters((s) => s.busy);
  const mine = choosing === you;
  const offReason = (card: ConstraintChoice): string | undefined => {
    const holder = constraintHolder(view, card);
    if (holder) return t('character.taken', { name: seatName(presence, holder) });
    return constraintPaired(view, card) ? t('constraints.paired') : undefined;
  };
  const picked = mine ? CONSTRAINT_CHOICES.find((card) => card === choices.constraint) : undefined;
  const take = picked && ({ type: 'pick-constraint', card: picked } as const);
  return (
    <Panel title={t('actions.headingConstraint')}>
      {mine ? (
        <p className="font-medium">{t('actions.constraintAsked')}</p>
      ) : (
        <p data-testid="constraint-waiting" className="font-medium">
          {t('actions.constraintWaiting', { name: seatName(presence, choosing) })}
        </p>
      )}
      <div className="flex flex-col gap-1.5">
        {CONSTRAINT_CHOICES.map((card) => (
          <ConstraintPickCard
            key={card}
            id={card}
            off={offReason(card)}
            picked={picked === card}
            enabled={!busy && canActInView(view, you, { type: 'pick-constraint', card })}
            onPick={() => choose('constraint', picked === card ? null : card)}
          />
        ))}
      </div>
      {mine && (
        <Button
          data-testid="take-constraint"
          className={PRIMARY}
          disabled={busy || !take || !canActInView(view, you, take)}
          onClick={() => take && void send(take)}
        >
          {picked ? t('actions.takeConstraint', { id: picked }) : t('actions.takeCharacterNone')}
        </Button>
      )}
    </Panel>
  );
}

/**
 * Mission 32, on the Captain's turn: replace the visible Constraint card, once, before their action. When
 * the card leaves them no other action, the panel says so.
 */
function SwapConstraint({ view, you }: { view: TableView; you: SeatId }) {
  const { t } = useTranslation('bomb-busters');
  const send = useBombBusters((s) => s.send);
  const busy = useBombBusters((s) => s.busy);
  const data = view.missionData['constraint-shared'];
  if (!data || you !== view.captain) return null;
  const move = { type: 'swap-constraint' } as const;
  const allowed = canActInView(view, you, move);
  return (
    <div className="flex flex-col gap-1.5">
      {allowed && !hasUsualAction(view, you) && (
        <p data-testid="must-swap" className="text-xs font-semibold text-destructive">
          {t('actions.mustSwapConstraint')}
        </p>
      )}
      <div className="flex">
        <SideButton
          testId="swap-constraint"
          enabled={!busy && allowed}
          reason={
            allowed ? undefined : t(data.swapped ? 'errors.already-swapped' : 'errors.deck-empty')
          }
          onClick={() => void send(move)}
        >
          {t('actions.swapConstraint')}
        </SideButton>
      </div>
    </div>
  );
}

/**
 * The player's own character card in the panel's corner: the Double Detector, switched on in the
 * Dual Cut, or a new character (missions 31 on): the Triple Detector and the X or Y Ray are switched
 * on in the Dual Cut too, General Radar and the Walkie-Talkies open their flow. `null` with no power.
 */
function OwnCharacter({ view, you }: { view: TableView; you: SeatId }) {
  const { t } = useTranslation('bomb-busters');
  const choices = useBombBusters((s) => s.choices);
  const toggleDetector = useBombBusters((s) => s.toggleDetector);
  const toggleRay = useBombBusters((s) => s.toggleRay);
  const setFlow = useBombBusters((s) => s.setFlow);
  const busy = useBombBusters((s) => s.busy);
  const character = view.characters[you];
  if (!character) return null;
  if (character.equipment === 'none') {
    // Mission 34: the character cards are facedown, or were discarded with the weakest link's.
    const link = view.missionData['weakest-link'];
    return (
      <span className="text-xs text-bb-muted" data-testid="no-detector">
        {t(
          character.facedown
            ? 'character.noneFacedown'
            : link
              ? 'character.noneDiscarded'
              : 'character.noDetector',
        )}
      </span>
    );
  }
  const own = newCharacterOf(view, you);
  const shared = { seat: you, captain: character.captain, used: character.used };
  // Mission 38: no card may change a cut made with the flipped wire.
  const flipped = flippedIsOwn(view, you, choices);
  const refused = character.used
    ? undefined
    : (cardRefusal(view, you, 'character') ??
      (flipped ? t('errors.flipped-no-equipment') : undefined));
  if (!own) {
    const on = detectorOf(choices) === 'double';
    return (
      <span
        title={
          refused ??
          t(
            character.used
              ? 'actions.detectorUsedHint'
              : on
                ? 'actions.detectorOnHint'
                : 'actions.detectorHint',
          )
        }
      >
        <CharacterToggle
          {...shared}
          power="double-detector"
          on={on}
          enabled={!busy && !flipped && detectorReady(view, you)}
          onToggle={() => toggleDetector('double')}
        />
      </span>
    );
  }
  const card = CHARACTER_CARDS[own];
  const inCut = card === 'triple-detector' || card === 'x-or-y-ray';
  const toggle = () => {
    if (card === 'triple-detector') toggleDetector('triple', true);
    else if (card === 'x-or-y-ray') toggleRay(true);
    else if (card === 'general-radar' || card === 'walkie-talkies') setFlow(newFlow(card, true));
  };
  return (
    <span
      title={
        character.used
          ? t('character.usedShort', { card: t(`character.names.${own}`) })
          : (refused ?? t(`character.powers.${own}`))
      }
    >
      <CharacterToggle
        {...shared}
        power={own}
        on={
          own === 'triple-detector' ? !!choices.personal : own === 'xy-ray' && !!choices.rayPersonal
        }
        enabled={!busy && !(inCut && flipped) && characterUsable(view, you)}
        onToggle={toggle}
      />
    </span>
  );
}

/** Mission 34: opens the guess (`AccusePanel`), but for the weakest link and once they are known. */
function AccuseButton({ view, you }: { view: TableView; you: SeatId }) {
  const { t } = useTranslation('bomb-busters');
  const choices = useBombBusters((s) => s.choices);
  const choose = useBombBusters((s) => s.choose);
  const busy = useBombBusters((s) => s.busy);
  const data = view.missionData['weakest-link'];
  if (!data || data.found || linkPairOf(view, you)?.weakest !== false) return null;
  return (
    <div className="flex">
      <SideButton
        testId="accuse"
        enabled={!busy && !data.accused}
        reason={t('errors.already-accused')}
        onClick={() => {
          for (const field of Object.keys(choices)) choose(field, null);
          choose('accuse', '1');
        }}
      >
        {t('actions.accuse')}
      </SideButton>
    </div>
  );
}

/**
 * Mission 34's guess, before the player's action: an expert, and one of the 5 Constraint cards (dealt or
 * not). The turn goes on after it.
 */
function AccusePanel({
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
  const move = accuseOf(choices);
  return (
    <Panel title={t('actions.headingAccuse')}>
      <p className="text-bb-muted">{t('actions.accuseHint')}</p>
      <div role="group" aria-label={t('actions.accuseWho')} className="flex flex-wrap gap-1.5">
        {view.seats
          .filter((seat) => seat !== you)
          .map((seat) => (
            <Chip
              key={seat}
              testId={`accuse-${seat}`}
              picked={choices.accuseSeat === seat}
              enabled={!busy}
              onPick={() => choose('accuseSeat', choices.accuseSeat === seat ? null : seat)}
            >
              {seatName(presence, seat)}
            </Chip>
          ))}
      </div>
      <div role="group" aria-label={t('actions.accuseCard')} className="grid grid-cols-2 gap-1.5">
        {CONSTRAINT_CHOICES.map((card) => (
          <ConstraintPickCard
            key={card}
            id={card}
            picked={choices.accuseCard === card}
            enabled={!busy}
            onPick={() => choose('accuseCard', choices.accuseCard === card ? null : card)}
          />
        ))}
      </div>
      <div className="flex gap-2">
        <Button
          data-testid="accuse-confirm"
          className={`flex-1 ${PRIMARY}`}
          disabled={busy || !move || !canActInView(view, you, move)}
          onClick={() => move && void send(move)}
        >
          {t('actions.accuseConfirm')}
        </Button>
        <Button
          variant="outline"
          data-testid="accuse-cancel"
          className="h-9 px-4 text-[14px] font-semibold"
          onClick={() => {
            for (const field of Object.keys(choices)) choose(field, null);
          }}
        >
          {t('flow.cancel')}
        </Button>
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

/**
 * Mission 13's special action (tap 3 uncut wires on any stand, then confirm) and mission 23's
 * (the same with 4 wires, all of the Number card's value).
 */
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
  const four = cutFourOn(choices);
  const move = four ? cutFourOf(choices) : cutRedsOf(choices);
  const cancel = () => {
    for (const field of Object.keys(choices)) choose(field, null);
  };
  return (
    <Panel title={t(four ? 'actions.headingCutFour' : 'actions.headingCutReds')}>
      <p className="text-bb-muted">{t(four ? 'actions.cutFourHint' : 'actions.cutRedsHint')}</p>
      <p data-testid="cut-reds-picked">
        {reds.length > 0 ? (
          t(four ? 'actions.cutFourPicked' : 'actions.cutRedsPicked', {
            count: reds.length,
            list: wiresLabel(view, presence, reds),
          })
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
          {t(four ? 'actions.cutFourConfirm' : 'actions.cutRedsConfirm')}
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

/**
 * Mission 30's yellow shot, asked at the last stop: the active expert taps all the yellow wires
 * left, on any stand, and confirms once as many are picked; everyone else waits.
 */
function CutYellowsPanel({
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
  const left = yellowsLeft(view);
  if (!yellowShotOn(view, you)) {
    return (
      <Panel title={t('actions.headingWaiting')}>
        <p data-testid="cut-yellows-waiting" className="font-medium">
          {t('actions.cutYellowsWaiting', {
            name: view.turn ? seatName(presence, view.turn) : '',
            count: left,
          })}
        </p>
        <p className="text-bb-muted">{t('actions.waitingAnswerHint')}</p>
      </Panel>
    );
  }
  const picked = redsOf(choices);
  const move = cutYellowsOf(view, choices);
  return (
    <Panel title={t('actions.headingCutYellows')}>
      <p data-testid="cut-yellows-left" className="font-medium">
        {t('actions.cutYellowsLeft', { count: left })}
      </p>
      <p className="text-bb-muted">{t('actions.cutYellowsHint')}</p>
      <p data-testid="cut-yellows-picked">
        {picked.length > 0 ? (
          t('actions.cutYellowsPicked', {
            n: picked.length,
            total: left,
            list: wiresLabel(view, presence, picked),
          })
        ) : (
          <span className="text-bb-muted">{t('actions.cutRedsNone')}</span>
        )}
      </p>
      <div className="flex gap-2">
        <Button
          data-testid="cut-yellows-confirm"
          className={`flex-1 ${PRIMARY}`}
          disabled={busy || !move || !canActInView(view, you, move)}
          onClick={() => move && void send(move)}
        >
          {t('actions.cutYellowsConfirm', { count: left })}
        </Button>
        <Button
          variant="outline"
          data-testid="cut-yellows-clear"
          className="h-9 px-4 text-[14px] font-semibold"
          disabled={picked.length === 0}
          onClick={() => choose('reds', null)}
        >
          {t('actions.clear')}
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

/** The values a token may show: 1-12, then yellow. */
const TOKEN_VALUES: NamedValue[] = [...BLUE_VALUES, 'yellow'];

/** Mission 22's setup: the values missing from the whole hand, as tokens beside the stands (Q76). */
function NegativesPanel({ view, you }: { view: TableView; you: SeatId }) {
  const { t } = useTranslation('bomb-busters');
  const choices = useBombBusters((s) => s.choices);
  const choose = useBombBusters((s) => s.choose);
  const send = useBombBusters((s) => s.send);
  const busy = useBombBusters((s) => s.busy);
  const count = negativesToPlace(view, you);
  const missing = missingValues(view, you);
  const picked = negativesOf(choices);
  const move = placeNegativesOf(choices, count);
  const stands = view.stands[you]?.length ?? 1;
  return (
    <Panel title={t('actions.headingNegatives')}>
      <p className="text-bb-muted">{t('actions.negativesHint', { count })}</p>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('actions.negativesLabel')}>
        {missing.map((value) => (
          <Chip
            key={value}
            testId={`negative-${value}`}
            label={t('actions.negativePick', { value: valueLabel(value) })}
            picked={picked.includes(value)}
            enabled={!busy && (picked.includes(value) || picked.length < count)}
            onPick={() => choose('negatives', toggleNegative(choices, value, count))}
          >
            {valueLabel(value)}
          </Chip>
        ))}
      </div>
      <p data-testid="negatives-picked">
        {picked.length > 0 ? (
          t('actions.negativesPicked', {
            n: picked.length,
            total: count,
            list: picked
              .map((value, i) =>
                stands > 1
                  ? t('actions.negativeOnStand', { value: valueLabel(value), stand: i + 1 })
                  : valueLabel(value),
              )
              .join(', '),
          })
        ) : (
          <span className="text-bb-muted">{t('actions.negativesNone', { count })}</span>
        )}
      </p>
      <Button
        data-testid="place-negatives"
        className={PRIMARY}
        disabled={busy || !move || !canActInView(view, you, move)}
        onClick={() => move && void send(move)}
      >
        {t('actions.placeNegatives')}
      </Button>
    </Panel>
  );
}

/** Mission 27's line of tokens, faceup. */
function TokenLine({ line }: { line: NamedValue[] }) {
  const { t } = useTranslation('bomb-busters');
  return (
    <p data-testid="token-line" className="flex flex-wrap items-center gap-1.5">
      <span className="text-bb-muted">{t('actions.tokenLine')}</span>
      {line.length === 0 ? (
        <span className="text-bb-muted">{t('actions.tokenLineEmpty')}</span>
      ) : (
        line.map((value, i) => (
          <span
            key={i}
            className={`rounded-md border px-2 font-bb-num text-[13px] font-bold ${
              value === 'yellow'
                ? 'border-[#c49300] bg-bb-wire-yellow'
                : 'border-[#98a3ae] bg-bb-info-gray'
            }`}
          >
            {valueLabel(value)}
          </span>
        ))
      )}
    </p>
  );
}

/**
 * Missions 22 and 27, after the second yellow wire is cut: the awaited expert gives a token to the
 * player on their left (22) or takes one from the line (27), then whoever got it places it; the
 * others see who is awaited.
 */
function TokenRoundPanel({
  view,
  presence,
  you,
  round,
}: {
  view: TableView;
  presence: SeatPresence | null;
  you: SeatId;
  round: TokenRound;
}) {
  const { t } = useTranslation('bomb-busters');
  const choices = useBombBusters((s) => s.choices);
  const choose = useBombBusters((s) => s.choose);
  const send = useBombBusters((s) => s.send);
  const busy = useBombBusters((s) => s.busy);
  const gift = round.kind === 'gift';
  const name = seatName(presence, round.seat);
  const line = gift ? null : <TokenLine line={round.line} />;
  const mine = round.seat === you;

  if (!mine) {
    const text =
      round.step === 'place'
        ? t('actions.tokenWaitPlace', { name, value: valueLabel(round.value!) })
        : gift
          ? t('actions.tokenWaitGive', {
              name,
              to: seatName(presence, leftOf(view, round.seat)),
            })
          : t('actions.tokenWaitTake', { name });
    return (
      <Panel title={t('actions.headingWaiting')}>
        <p data-testid="token-waiting" className="font-medium">
          {text}
        </p>
        {line}
        <p className="text-bb-muted">{t('actions.waitingAnswerHint')}</p>
      </Panel>
    );
  }

  if (round.step === 'place') {
    const value = round.value!;
    const fitting = wiresForToken(view, you, value);
    const from = round.by && round.by !== you ? seatName(presence, round.by) : null;
    return (
      <Panel title={t('actions.headingPlaceToken', { value: valueLabel(value) })}>
        <p className="font-medium">
          {from
            ? t('actions.placeTokenFrom', { name: from, value: valueLabel(value) })
            : t('actions.placeTokenTaken', { value: valueLabel(value) })}
        </p>
        {fitting.length > 0 ? (
          <p data-testid="place-token-hint" className="text-bb-muted">
            {t('actions.placeTokenWire', { count: fitting.length })}
          </p>
        ) : (
          <>
            <p data-testid="place-token-hint" className="text-bb-muted">
              {t('actions.placeTokenNone')}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(view.stands[you] ?? []).map((_, i) => {
                const move = { type: 'place-token', stand: i + 1 } as const;
                return (
                  <Button
                    key={i}
                    data-testid={`token-stand-${i + 1}`}
                    className={PRIMARY}
                    disabled={busy || !canActInView(view, you, move)}
                    onClick={() => void send(move)}
                  >
                    {t('actions.placeTokenStand', { stand: i + 1 })}
                  </Button>
                );
              })}
            </div>
          </>
        )}
        {line}
      </Panel>
    );
  }

  const picked = parseValue(choices.tokenValue);
  const choices_ = gift ? TOKEN_VALUES : [...new Set(round.line)];
  const move =
    picked === null
      ? null
      : gift
        ? ({ type: 'give-token', value: picked } as const)
        : ({ type: 'take-token', value: picked } as const);
  return (
    <Panel title={t(gift ? 'actions.headingGive' : 'actions.headingTake')}>
      <p className="font-medium">
        {gift
          ? t('actions.giveAsked', { to: seatName(presence, leftOf(view, you)) })
          : t('actions.takeAsked')}
      </p>
      <p className="text-bb-muted">{t(gift ? 'actions.giveHint' : 'actions.takeHint')}</p>
      {line}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('actions.tokenValues')}>
        {choices_.map((value) => (
          <Chip
            key={value}
            testId={`token-value-${value}`}
            label={t('actions.tokenPick', { value: valueLabel(value) })}
            picked={picked === value}
            enabled={!busy}
            onPick={() => choose('tokenValue', picked === value ? null : String(value))}
          >
            {valueLabel(value)}
          </Chip>
        ))}
      </div>
      <Button
        data-testid={gift ? 'give-token' : 'take-token'}
        className={PRIMARY}
        disabled={busy || !move || !canActInView(view, you, move)}
        onClick={() => move && void send(move)}
      >
        {t(gift ? 'actions.giveToken' : 'actions.takeToken')}
      </Button>
    </Panel>
  );
}

/**
 * Mission 36: the Captain at setup, then whoever took a card off the line, puts the Sequence card at one
 * end of it (the card there is the only one of the line that may be cut); the others wait.
 */
function SequencePanel({
  view,
  presence,
  you,
  placer,
}: {
  view: TableView;
  presence: SeatPresence | null;
  you: SeatId;
  placer: SeatId;
}) {
  const { t } = useTranslation('bomb-busters');
  const send = useBombBusters((s) => s.send);
  const busy = useBombBusters((s) => s.busy);
  const data = view.missionData['moving-sequence'];
  if (!data) return null;
  if (placer !== you) {
    return (
      <Panel title={t('actions.headingWaiting')}>
        <p data-testid="sequence-waiting" className="font-medium">
          {t('actions.sequenceWaiting', { name: seatName(presence, placer) })}
        </p>
        <p className="text-bb-muted">{t('actions.waitingAnswerHint')}</p>
      </Panel>
    );
  }
  const removed = data.placing === null ? undefined : data.removed.at(-1);
  return (
    <Panel title={t('actions.headingSequence')}>
      <p className="font-medium">
        {removed === undefined
          ? t('actions.sequenceAsked')
          : t('actions.sequenceAskedAfter', { value: removed })}
      </p>
      <p className="text-bb-muted">{t('actions.sequenceHint')}</p>
      <div className="flex gap-2">
        {LINE_ENDS.map((end) => {
          const move = { type: 'place-sequence', end } as const;
          return (
            <Button
              key={end}
              data-testid={`place-sequence-${end}`}
              className={`flex-1 ${PRIMARY}`}
              disabled={busy || !canActInView(view, you, move)}
              onClick={() => void send(move)}
            >
              {t(`actions.sequenceEnd.${end}`, { value: nextInLine({ line: data.line, end }) })}
            </Button>
          );
        })}
      </div>
    </Panel>
  );
}

/** Mission 39, after its special action: an Info token for one of the expert's Number cards; the others wait. */
function PutInfoPanel({
  view,
  presence,
  you,
  placer,
}: {
  view: TableView;
  presence: SeatPresence | null;
  you: SeatId;
  placer: SeatId;
}) {
  const { t } = useTranslation('bomb-busters');
  if (placer !== you) {
    return (
      <Panel title={t('actions.headingWaiting')}>
        <p data-testid="put-info-waiting" className="font-medium">
          {t('actions.putInfoWaiting', { name: seatName(presence, placer) })}
        </p>
        <p className="text-bb-muted">{t('actions.waitingAnswerHint')}</p>
      </Panel>
    );
  }
  return (
    <Panel title={t('actions.headingPutInfo')}>
      <p data-testid="put-info-cards" className="font-medium">
        {t('actions.putInfoCards', { list: (nobleHandOf(view, you) ?? []).join(', ') })}
      </p>
      <p className="text-bb-muted">{t('actions.putInfoHint')}</p>
    </Panel>
  );
}

/** Mission 41's special action: tap the teammate's wire taken for a tripwire, then confirm. */
function TripwirePanel({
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
  const move = pointTripwireOf(choices);
  return (
    <Panel title={t('actions.headingTripwire')}>
      <p className="text-bb-muted">
        {t('actions.tripwireHint', { count: uncutElsewhere(view, you, 'yellow') })}
      </p>
      {view.dial === SKULL - 1 && (
        <p data-testid="tripwire-last" className="text-xs font-semibold text-destructive">
          {t('actions.tripwireLast')}
        </p>
      )}
      <p data-testid="tripwire-picked">
        {move ? (
          t('actions.tripwirePicked', { wire: wireLabel(view, presence, move.wire) })
        ) : (
          <span className="text-bb-muted">{t('actions.tripwireNone')}</span>
        )}
      </p>
      <div className="flex gap-2">
        <Button
          data-testid="tripwire-confirm"
          className={`flex-1 ${PRIMARY}`}
          disabled={busy || !move || !canActInView(view, you, move)}
          onClick={() => move && void send(move)}
        >
          {t('actions.tripwireConfirm')}
        </Button>
        <Button
          variant="outline"
          data-testid="tripwire-cancel"
          className="h-9 px-4 text-[14px] font-semibold"
          onClick={() => {
            for (const field of Object.keys(choices)) choose(field, null);
          }}
        >
          {t('flow.cancel')}
        </Button>
      </div>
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
  // Mission 42: while an event awaits a move, nothing else may be done.
  if (circusAwaited(view)) {
    return (
      <CircusActPanel
        view={view}
        presence={presence}
        you={you}
        Panel={Panel}
        buttonClass={PRIMARY}
      />
    );
  }
  // Missions 22 and 27: while a token is chosen or placed nothing else may be done.
  const round = view.phase === 'playing' ? tokenRoundOf(view) : null;
  if (round) {
    return <TokenRoundPanel view={view} presence={presence} you={you} round={round} />;
  }
  // Mission 36: after a cut that takes a card off the line, the cutter chooses the Sequence card's end.
  const placer = pickingSeat(view) ? null : sequencePlacer(view);
  if (placer) {
    return <SequencePanel view={view} presence={presence} you={you} placer={placer} />;
  }
  // Mission 39: after its special action, each expert in turn puts a token for one of their cards.
  const putter = view.missionData['noble-wires']?.placing;
  if (putter && view.phase === 'playing') {
    return <PutInfoPanel view={view} presence={presence} you={you} placer={putter} />;
  }
  // Mission 30's last stop: nothing else may be done before the yellow shot.
  if (view.phase === 'playing' && yellowShotDue(view)) {
    return <CutYellowsPanel view={view} presence={presence} you={you} />;
  }
  if (flow && view.phase === 'playing') {
    return <FlowPanel view={view} presence={presence} you={you} flow={flow} />;
  }
  // Mission 13: an expert chooses the stand of their red wire before the deal (Q63).
  if (view.phase === 'info' && redStandChoosers(view).length > 0) {
    return <RedStandPanel view={view} presence={presence} you={you} />;
  }
  // Missions 31 on: the character cards are picked before the Info tokens.
  const picking = pickingSeat(view);
  if (picking) {
    return <CharacterPickPanel view={view} presence={presence} you={you} picking={picking} />;
  }
  // Mission 31: then each expert chooses a Constraint card.
  const choosing = choosingSeat(view);
  if (choosing) {
    return <ConstraintPickPanel view={view} presence={presence} you={you} choosing={choosing} />;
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
    const negatives = view.missionData['negative-tokens'] !== undefined;
    if (!mine) {
      const placed = negatives
        ? standTokens(view).some((token) => token.seat === you)
        : wiresOf(view, you).some(({ slot }) => slot.info !== null);
      return (
        <Panel title={t('actions.headingWaiting')}>
          <p data-testid="info-waiting" className="font-medium">
            {t(negatives ? 'actions.waitingNegatives' : 'actions.waitingInfo', { name: turnName })}
          </p>
          <p className="text-bb-muted">
            {t(
              placed
                ? negatives
                  ? 'actions.negativesPlaced'
                  : 'actions.infoPlaced'
                : negatives
                  ? 'actions.negativesLater'
                  : 'actions.infoLater',
            )}
          </p>
        </Panel>
      );
    }
    if (negatives) return <NegativesPanel view={view} you={you} />;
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
        {choices.info && tokenHint(view, choices.info) && (
          <p data-testid="token-hint">{tokenHint(view, choices.info)}</p>
        )}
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
      <Panel
        title={t('actions.headingWaiting')}
        // A new character stays in sight; the Walkie-Talkies may be used on anyone's turn.
        aside={newCharacterOf(view, you) && <OwnCharacter view={view} you={you} />}
      >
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
  if (accusingOn(choices)) return <AccusePanel view={view} presence={presence} you={you} />;
  if (cutRedsOn(choices)) return <CutRedsPanel view={view} presence={presence} you={you} />;
  if (tripwireOn(choices)) return <TripwirePanel view={view} presence={presence} you={you} />;
  const fixed = radar && radar.indicated !== null ? radar.card : null;
  // Mission 38: with the flipped wire as their own, the player names any value it may still have.
  const flippedWire = blindWireOf(view, you)?.wire ?? null;
  const flipped = flippedIsOwn(view, you, choices);
  const held = valuesToName(view, you).filter((value) => fixed === null || value === fixed);
  const values = flipped ? flippedValues(view, you) : held;
  // Mission 30's three Number cards: the only values that may be cut while they lie there.
  const onlyValues = speedValues(view);
  // Mission 42: an event stops the table.
  const event = circusOn(view);
  // Once its rule is on, each cut has a second button that announces it.
  const tadaOn = missionCheckTada(view, true).ok;
  const forbidden = cutFourValue(view);
  const locked = [...lockedValues(view), ...(forbidden === null ? [] : [forbidden])];
  const picked = parseValue(choices.value);
  const rayPicked = parseValue(choices.rayValue);
  const dual = dualCutOf(choices);
  const dualTada = tadaOn && dual ? { ...dual, tada: true as const } : null;
  const solo = held.filter((value) => canActInView(view, you, { type: 'solo-cut', value }));
  const soloFlipped = flippedWire
    ? held.filter((value) => canActInView(view, you, { type: 'solo-cut', value, blind: true }))
    : [];
  // An action with the flipped wire may explode the bomb: it is confirmed first (`solo:7`, `reveal`).
  const sureSolo = soloFlipped.find((value) => choices.sure === `solo:${value}`) ?? null;
  const sureReveal = choices.sure === 'reveal' && !!flippedWire && canActInView(view, you, reveal);
  const character = view.characters[you];
  const detector = detectorOf(choices);
  const ray = !!choices.ray;
  const pointed = pointedOf(choices);
  const cutCards = CUT_CARDS.filter((card) =>
    view.equipment.some((onBoard) => onBoard.id === card && onBoard.unlocked && !onBoard.used),
  );
  const cardOn = (card: (typeof CUT_CARDS)[number]) =>
    card === 'x-or-y-ray'
      ? ray && !choices.rayPersonal
      : detector === (card === 'triple-detector' ? 'triple' : 'super') && !choices.personal;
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
  // Mission 25 shows only this name on the button, never the value or the clue.
  const buttonName = detector ? t(`detectors.${detector}`) : t('actions.dualCut');
  // With the X or Y Ray the same chips name both values: the first pick, then the second.
  // `clue`: the clue card the value is named with (mission 25); none: the number, said aloud.
  const pickValue = (value: NamedValue, clue?: string) => {
    const named = String(value);
    if (ray && picked === value) {
      // The same value named the other way (its clue, or its number) swaps that in.
      if (choices.clue !== clue) return choose('clue', clue ?? null);
      // The second value, if any, becomes the first.
      choose('value', choices.rayValue ?? null);
      choose('own', choices.rayOwn ?? null);
      choose('clue', choices.rayClue ?? null);
      choose('rayValue', null);
      choose('rayOwn', null);
      choose('rayClue', null);
    } else if (ray && rayPicked === value) {
      if (choices.rayClue !== clue) return choose('rayClue', clue ?? null);
      choose('rayValue', null);
      choose('rayOwn', null);
      choose('rayClue', null);
    } else if (ray && picked !== null) {
      choose('rayValue', named);
      choose('rayOwn', firstOwnOf(view, you, value));
      choose('rayClue', clue ?? null);
    } else {
      choose('value', named);
      choose('clue', clue ?? null);
      // The first wire of the value is cut unless the player picks another of theirs.
      const own = choices.own && (picked === value || flipped) ? choices.own : null;
      choose('own', own ?? firstOwnOf(view, you, value));
    }
  };
  const offered = view.missionData.clues?.offered ?? [];
  const flip = view.missionData['flip-numbers'];
  const valueEnabled = (value: NamedValue) =>
    !ray || picked === null
      ? canName(view, you, value, choices)
      : picked === value || rayPicked === value || canNameRay(view, you, value, choices);
  return (
    <Panel title={heading} aside={<OwnCharacter view={view} you={you} />}>
      {view.missionData.speed?.open === false && (
        <p data-testid="speed-stopped" className="text-xs font-semibold text-destructive">
          {t('speed.noCutting')}
        </p>
      )}
      {event && (
        <p data-testid="circus-stopped" className="text-xs font-semibold text-destructive">
          {t('circus.noCutting')}
        </p>
      )}
      {onlyValues && (
        <p data-testid="speed-only" className="text-xs font-semibold text-bb-good">
          {t('speed.onlyValues', { values: onlyValues.join(', ') })}
        </p>
      )}
      {character?.role === 'careless' && (
        <p data-testid="careless-reminder" className="text-xs font-semibold text-destructive">
          {t('character.carelessReminder')}
        </p>
      )}
      <SwapConstraint view={view} you={you} />
      <AccuseButton view={view} you={you} />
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
                enabled={!busy && !flipped && dualCutCardReady(view, you, card)}
                reason={
                  cardRefusal(view, you, card) ??
                  (flipped ? t('errors.flipped-no-equipment') : undefined)
                }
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
        <p>
          {t(
            flipped
              ? 'actions.stepValueFlipped'
              : ray
                ? 'actions.stepValueRay'
                : 'actions.stepValue',
          )}
        </p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('actions.valueLabel')}>
          {values.map((value) => (
            <ValueChip
              key={value}
              value={value}
              picked={
                (picked === value && !choices.clue) ||
                (ray && rayPicked === value && !choices.rayClue)
              }
              enabled={valueEnabled(value)}
              locked={locked.includes(value as number)}
              refused={
                value === 'yellow' && hasTripwires(view)
                  ? t('errors.tripwire-not-cut')
                  : valueRefusal(view, you, value)
              }
              cardOff={
                typeof value !== 'number'
                  ? undefined
                  : flip?.removed.includes(value)
                    ? 'removed'
                    : flip?.facedown.includes(value)
                      ? 'facedown'
                      : undefined
              }
              onPick={() => pickValue(value)}
            />
          ))}
        </div>
        {offered.length > 0 && (
          <div
            role="group"
            aria-label={t('clues.offerHeading')}
            data-testid="clue-offer"
            className="flex flex-wrap items-center gap-1.5"
          >
            {offered
              .filter((id) => valueEnabled(clueById(id)!.value))
              .map((id) => (
                <ClueButton
                  key={id}
                  id={id}
                  picked={choices.clue === id || (ray && choices.rayClue === id)}
                  enabled={!busy}
                  onPick={() => pickValue(clueById(id)!.value, id)}
                />
              ))}
          </div>
        )}
        {offered.length === 0 && (
          <p data-testid="dual-cut-own" className="text-xs text-bb-muted">
            {ray && choices.own && choices.rayOwn && picked !== null && rayPicked !== null
              ? t('actions.ownBoth', {
                  own: wireLabel(view, presence, choices.own),
                  value: valueLabel(picked),
                  rayOwn: wireLabel(view, presence, choices.rayOwn),
                  ray: valueLabel(rayPicked),
                })
              : flipped
                ? t('actions.ownFlipped')
                : choices.own
                  ? t('actions.own', { wire: wireLabel(view, presence, choices.own) })
                  : t('actions.ownNone')}
          </p>
        )}
      </div>
      <div className="flex gap-2">
        <Button
          data-testid="dual-cut"
          className={`flex-1 ${PRIMARY}`}
          disabled={busy || !dual || !canActInView(view, you, dual)}
          title={event ? t('errors.circus-event-on') : undefined}
          onClick={() => dual && void send(dual)}
        >
          {picked === null || offered.length > 0
            ? buttonName
            : t('actions.cutWith', {
                name: buttonName,
                value: namedText({
                  value: picked,
                  ...(ray && rayPicked !== null && { ray: rayPicked }),
                }),
              })}
        </Button>
        {tadaOn && (
          <Button
            data-testid="dual-cut-tada"
            aria-label={t('actions.dualCutTada')}
            className={PRIMARY}
            disabled={busy || !dualTada || !canActInView(view, you, dualTada)}
            title={event ? t('errors.circus-event-on') : undefined}
            onClick={() => dualTada && void send(dualTada)}
          >
            {t('actions.tada')}
          </Button>
        )}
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
        {solo.length === 0 && soloFlipped.length === 0 ? (
          <SideButton
            testId="solo-cut"
            enabled={false}
            reason={event ? t('errors.circus-event-on') : soloRefusal(view, you, held)}
          >
            {t('actions.soloCutButton')}
          </SideButton>
        ) : (
          // One button per value the player may cut alone, after a "Solo Cut" label.
          <div
            role="group"
            aria-label={t('actions.soloCutButton')}
            className="flex min-h-9 flex-auto flex-wrap items-center gap-1.5 rounded-md border border-bb-ink/25 px-2.5 py-0.5"
          >
            <span
              aria-hidden="true"
              className="mr-auto text-[14px] font-semibold whitespace-nowrap"
            >
              {t('actions.soloCutButton')}
            </span>
            {offered
              .filter((id) => solo.includes(clueById(id)!.value))
              .map((id) => (
                <ClueButton
                  key={id}
                  id={id}
                  testId={`solo-clue-${id}`}
                  picked={false}
                  enabled={!busy}
                  onPick={() =>
                    void send({ type: 'solo-cut', value: clueById(id)!.value, clue: id })
                  }
                />
              ))}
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
            {tadaOn &&
              solo.map((value) => (
                <Chip
                  key={`tada-${value}`}
                  testId={`solo-cut-tada-${value}`}
                  label={t('actions.soloCutTada', { value: valueLabel(value) })}
                  picked={false}
                  enabled={!busy}
                  onPick={() => void send({ type: 'solo-cut', value, tada: true })}
                >
                  {valueLabel(value)} {t('actions.tada')}
                </Chip>
              ))}
            {soloFlipped.map((value) => (
              <Chip
                key={`flipped-${value}`}
                testId={`solo-flipped-${value}`}
                label={t('actions.soloCutFlipped', { value: valueLabel(value) })}
                picked={sureSolo === value}
                enabled={!busy}
                onPick={() => choose('sure', sureSolo === value ? null : `solo:${value}`)}
              >
                {valueLabel(value)} + ?
              </Chip>
            ))}
          </div>
        )}
        <SideButton
          testId="reveal-red"
          enabled={!busy && canActInView(view, you, reveal)}
          reason={event ? t('errors.circus-event-on') : undefined}
          onClick={() =>
            flippedWire ? choose('sure', sureReveal ? null : 'reveal') : void send(reveal)
          }
        >
          {t('actions.revealRed')}
        </SideButton>
      </div>
      {(sureSolo !== null || sureReveal) && (
        <div data-testid="flipped-sure" className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-destructive">
            {sureSolo !== null
              ? t('actions.soloFlippedSure', { value: valueLabel(sureSolo) })
              : t('actions.revealFlippedSure')}
          </p>
          <Button
            variant="destructive"
            data-testid="flipped-confirm"
            className="h-9 shrink-0 text-[14px] font-semibold"
            disabled={busy}
            onClick={() =>
              void send(
                sureSolo !== null ? { type: 'solo-cut', value: sureSolo, blind: true } : reveal,
              )
            }
          >
            {t(sureSolo !== null ? 'actions.soloFlippedConfirm' : 'actions.revealFlippedConfirm')}
          </Button>
        </div>
      )}
      {hasTripwires(view) && (
        <div className="flex">
          <SideButton
            testId="point-tripwire"
            enabled={!busy && canStartTripwire(view, you)}
            reason={
              uncutElsewhere(view, you, 'yellow') === 0 ? t('errors.no-tripwire-left') : undefined
            }
            onClick={() => {
              for (const field of Object.keys(choices)) choose(field, null);
              choose('tripwire', '1');
            }}
          >
            {t('actions.pointTripwire')}
          </SideButton>
        </div>
      )}
      {cutFourValue(view) !== null && (
        <div className="flex">
          <SideButton
            testId="cut-four"
            enabled={!busy && canStartCutFour(view, you)}
            onClick={() => {
              for (const field of Object.keys(choices)) choose(field, null);
              choose('cutFour', '1');
            }}
          >
            {t('actions.cutFour')}
          </SideButton>
        </div>
      )}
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

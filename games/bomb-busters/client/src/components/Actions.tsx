// The player's action panel: the setup Info token, then Dual Cut (point at a teammate's wire,
// name a value you hold, confirm; with the Double Detector toggled on the character card, two
// wires of one teammate), Solo Cut and Reveal Red Wires; a waiting note out of turn. While a
// Double Detector waits, the teammate asked answers here and everyone else waits. Every button is
// enabled by `canActInView`.
import {
  canActInView,
  slotAt,
  wiresOf,
  type AnswerMove,
  type NamedValue,
  type PendingAnswer,
  type PlaceInfoMove,
  type SeatId,
  type TableView,
  type WireId,
} from '@bomb-busters/rules';
import { Button } from '@platform/ui/components/button';
import type { SeatPresence } from '@platform/ui/game';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  canName,
  detectorReady,
  dualCutOf,
  firstOwnOf,
  parseValue,
  valuesToName,
} from '../lib/picks';
import { faceLabel, seatName, valueLabel, wireLabel } from '../lib/text';
import { useBombBusters } from '../store';
import { DetectorToggle } from './CharacterCard';

const PANEL =
  'flex flex-col gap-2 rounded-[10px] border border-bb-border bg-white px-4 py-2.5 text-sm';
const PRIMARY = 'h-9 bg-bb-wire-blue text-[15px] font-semibold text-white hover:bg-bb-wire-blue/90';

/** The panel's frame and title. */
function Panel({
  title,
  aside,
  children,
}: {
  title: string;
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
  onPick,
}: {
  value: NamedValue;
  picked: boolean;
  enabled: boolean;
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
      disabled={!enabled}
      onClick={onPick}
      className={`h-7.5 min-w-9 rounded-md border-[1.5px] px-2 font-bb-num text-[15px] font-bold disabled:cursor-default disabled:opacity-35 ${color} ${
        enabled ? 'cursor-pointer hover:brightness-95' : ''
      }`}
    >
      {valueLabel(value)}
    </button>
  );
}

/**
 * A Double Detector waiting for the teammate's answer: the teammate picks one of the two wires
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
  pending: PendingAnswer;
}) {
  const { t } = useTranslation('bomb-busters');
  const send = useBombBusters((s) => s.send);
  const busy = useBombBusters((s) => s.busy);
  const by = seatName(presence, pending.by);
  const value = valueLabel(pending.value);
  const prompt = pending.seat === you ? pending.prompt : undefined;
  if (!prompt) {
    return (
      <Panel title={t('actions.headingWaiting')}>
        <p data-testid="answer-waiting" className="font-medium">
          {t('actions.waitingAnswer', {
            by,
            name: seatName(presence, pending.seat),
            value,
            first: wireLabel(view, presence, pending.wires[0]),
            second: wireLabel(view, presence, pending.wires[1]),
          })}
        </p>
        <p className="text-bb-muted">{t('actions.waitingAnswerHint')}</p>
      </Panel>
    );
  }
  return (
    <Panel title={t('actions.headingAnswer')}>
      <p className="font-medium">{t('actions.answerAsked', { name: by, value })}</p>
      <p className="text-bb-muted">{t(`actions.answerHint.${prompt}`)}</p>
      <div className="flex flex-col gap-1.5">
        {pending.wires.map((wire) => {
          const move: AnswerMove = { type: prompt, wire };
          const face = slotAt(view, wire)?.slot.face;
          return (
            <Button
              key={wire}
              data-testid={`answer-${wire}`}
              className={PRIMARY}
              disabled={busy || !canActInView(view, you, move)}
              onClick={() => void send(move)}
            >
              {t(prompt === 'choose-cut' ? 'actions.answerCut' : 'actions.answerInfo', {
                wire: wireLabel(view, presence, wire),
                face: face ? faceLabel(face) : '?',
              })}
            </Button>
          );
        })}
      </div>
    </Panel>
  );
}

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
  if (view.phase === 'over') return null;
  if (view.pending) {
    return <AnswerPanel view={view} presence={presence} you={you} pending={view.pending} />;
  }
  const mine = view.turn === you;
  const turnName = seatName(presence, view.turn);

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
    const move: PlaceInfoMove | null = choices.info
      ? { type: 'place-info', wire: choices.info as WireId }
      : null;
    return (
      <Panel title={t('actions.headingInfo')}>
        <p className="text-bb-muted">{t('actions.infoHint')}</p>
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
        <p className="text-bb-muted">{t('actions.waitingTurn', { name: turnName })}</p>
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

  const values = valuesToName(view, you);
  const picked = parseValue(choices.value);
  const dual = dualCutOf(choices);
  const solo = values.filter((value) => canActInView(view, you, { type: 'solo-cut', value }));
  const character = view.characters[you];
  const detector = !!choices.detector;
  const pointed = [choices.target, choices.second].filter((wire): wire is string => !!wire);
  return (
    <Panel
      title={t(detector ? 'actions.headingDetector' : 'actions.headingDual')}
      aside={
        character && (
          <span
            className="-my-2"
            title={t(
              character.used
                ? 'actions.detectorUsedHint'
                : detector
                  ? 'actions.detectorOnHint'
                  : 'actions.detectorHint',
            )}
          >
            <DetectorToggle
              seat={you}
              captain={character.captain}
              used={character.used}
              on={detector}
              enabled={!busy && detectorReady(view, you)}
              onToggle={() => {
                choose('detector', detector ? null : '1');
                choose('second', null);
              }}
            />
          </span>
        )
      }
    >
      <p data-testid="dual-cut-target">
        {t(detector ? 'actions.stepPointTwo' : 'actions.stepPoint')}{' '}
        {pointed.length > 0 ? (
          <span className="font-semibold text-bb-pointed">
            {pointed.map((wire) => wireLabel(view, presence, wire)).join(t('actions.and'))}
          </span>
        ) : (
          <span className="text-bb-muted">{t('actions.stepPointNone')}</span>
        )}
      </p>
      <div className="flex flex-col gap-1.5">
        <p>{t('actions.stepValue')}</p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('actions.valueLabel')}>
          {values.map((value) => (
            <ValueChip
              key={value}
              value={value}
              picked={picked === value}
              enabled={canName(view, you, value, choices)}
              onPick={() => {
                choose('value', String(value));
                // The first wire of the value is cut unless the player picks another of theirs.
                const own = choices.own && picked === value ? choices.own : null;
                choose('own', own ?? firstOwnOf(view, you, value));
              }}
            />
          ))}
        </div>
        <p data-testid="dual-cut-own" className="text-xs text-bb-muted">
          {choices.own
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
            ? t(detector ? 'actions.detectorCut' : 'actions.dualCut')
            : t(detector ? 'actions.detectorCutValue' : 'actions.dualCutValue', {
                value: valueLabel(picked),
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
    </Panel>
  );
}

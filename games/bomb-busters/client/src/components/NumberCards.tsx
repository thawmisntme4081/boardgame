// The Number cards of the missions that use them (Bomb Busters 07), drawn from the view's open
// mission data and nothing else: the Sequence card with cards a, b and c (missions 9 and 16, the
// done cards facedown), mission 36's line with the Sequence card at one end, mission 11's red value, the faceup card of mission 15's deck and mission
// 18's revealed card. Mission 30's cards are in `SpeedPanel`. Mission 12's Number cards lie on the Equipment cards (`EquipmentRow`). The
// deck's order and the facedown cards are never in a view, only their count.
import {
  canActInView,
  lockedValues,
  nobleHandOf,
  numberHandOf,
  type Board,
  type TableView,
} from '@bomb-busters/rules';
import { Button } from '@platform/ui/components/button';
import type { SeatPresence } from '@platform/ui/game';
import { ArrowLeft, ArrowRight, Lock } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { seatName } from '../lib/text';
import { radarAnswers, useBombBusters } from '../store';

const PANEL =
  'flex flex-col gap-1.5 rounded-[10px] border border-bb-border bg-white px-3 py-2 text-bb-ink';

/** One Number card: its value faceup, or the plain back when it is turned facedown. */
export function Card({
  value,
  down = false,
  label,
  testId,
}: {
  value: number | null;
  down?: boolean;
  label: string;
  testId?: string;
}) {
  return (
    <span
      role="img"
      aria-label={label}
      data-testid={testId}
      data-down={down || undefined}
      className={`flex h-12 w-9 items-center justify-center rounded-md border-2 font-bb-num text-xl font-bold ${
        down || value === null
          ? 'bb-back border-bb-rail/60 text-transparent'
          : 'border-bb-rail bg-bb-ground text-bb-ink'
      }`}
    >
      {down || value === null ? '' : value}
    </span>
  );
}

function Title({ children }: { children: string }) {
  return (
    <h3 className="text-xs font-semibold tracking-wide text-bb-muted uppercase">{children}</h3>
  );
}

/** The Sequence card over cards a, b, c (missions 9 and 16). */
function Sequence({ board }: { board: Board }) {
  const { t } = useTranslation('bomb-busters');
  const data = board.missionData.sequence;
  if (!data) return null;
  const cards = ['a', 'b', 'c'] as const;
  return (
    <section aria-label={t('numberCards.sequenceTitle')} className={PANEL} data-testid="sequence">
      <Title>{t('numberCards.sequenceTitle', { side: data.side })}</Title>
      <div className="flex gap-2">
        {data.cards.map((value, i) => {
          const down = i < data.done;
          return (
            <div key={cards[i]} className="flex flex-col items-center gap-0.5">
              <span
                className={`rounded-sm px-1 text-[10px] font-bold ${
                  i === data.done ? 'bg-bb-pointed text-white' : 'invisible'
                }`}
                data-testid={i === data.done ? 'sequence-card' : undefined}
              >
                {t('numberCards.sequenceCard')}
              </span>
              <Card
                value={value}
                down={down}
                testId={`sequence-${cards[i]}`}
                label={t(down ? 'numberCards.cardDone' : 'numberCards.card', {
                  letter: cards[i],
                  value,
                })}
              />
              <span className="text-[11px] font-semibold text-bb-muted">{cards[i]}</span>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-bb-muted">
        {t('numberCards.sequenceRule', { count: data.side === 'A' ? 2 : 4 })}
      </p>
    </section>
  );
}

/** Mission 36: the line of Number cards, the Sequence card over its end, its arrow toward the line. */
function MovingSequence({ board }: { board: Board }) {
  const { t } = useTranslation('bomb-busters');
  const data = board.missionData['moving-sequence'];
  if (!data) return null;
  const locked = data.end === null ? [] : lockedValues(board);
  return (
    <section aria-label={t('numberCards.lineTitle')} className={PANEL} data-testid="sequence-line">
      <Title>{t('numberCards.lineTitle')}</Title>
      {data.line.length === 0 ? (
        <p className="text-xs text-bb-muted">{t('numberCards.lineEmpty')}</p>
      ) : (
        <div className="flex w-max flex-col gap-0.5">
          <span
            role="img"
            data-testid="sequence-card"
            data-end={data.end ?? undefined}
            aria-label={
              data.end === null
                ? t('numberCards.lineNoEnd')
                : t('numberCards.lineEnd', { end: t(`lineEnds.${data.end}`) })
            }
            className={`flex items-center gap-0.5 rounded-sm px-1 text-[10px] font-bold ${
              data.end === null
                ? 'text-bb-muted'
                : `bg-bb-pointed text-white ${data.end === 'left' ? 'self-start' : 'self-end'}`
            }`}
          >
            {data.end === 'right' && <ArrowLeft aria-hidden="true" className="size-3" />}
            {t(data.end === null ? 'numberCards.lineNoEnd' : 'numberCards.sequenceCard')}
            {data.end === 'left' && <ArrowRight aria-hidden="true" className="size-3" />}
          </span>
          <div className="flex gap-1">
            {data.line.map((value) => {
              const off = locked.includes(value);
              return (
                <span
                  key={value}
                  data-testid={`line-${value}`}
                  data-locked={off || undefined}
                  className="relative"
                >
                  <span className={`block ${off ? 'opacity-45' : ''}`}>
                    <Card
                      value={value}
                      label={t(
                        off
                          ? 'numberCards.lineLocked'
                          : data.end === null
                            ? 'numberCards.faceupCard'
                            : 'numberCards.lineCard',
                        { value },
                      )}
                    />
                  </span>
                  {off && <Lock aria-hidden="true" className="absolute top-0.5 right-0.5 size-3" />}
                </span>
              );
            })}
          </div>
        </div>
      )}
      {data.removed.length > 0 && (
        <p data-testid="line-removed" className="text-xs text-bb-muted">
          {t('numberCards.lineRemoved', { list: data.removed.join(', ') })}
        </p>
      )}
      {data.line.length > 0 && <p className="text-xs text-bb-muted">{t('numberCards.lineRule')}</p>}
    </section>
  );
}

/** Mission 11's red value. */
function RedValue({ board }: { board: Board }) {
  const { t } = useTranslation('bomb-busters');
  const data = board.missionData['red-value'];
  if (!data) return null;
  return (
    <section aria-label={t('numberCards.redValueTitle')} className={PANEL} data-testid="red-value">
      <Title>{t('numberCards.redValueTitle')}</Title>
      <div className="flex items-center gap-2">
        <Card value={data.value} label={t('numberCards.redValueCard', { value: data.value })} />
        <p className="text-xs text-bb-muted">
          {t('numberCards.redValueRule', { value: data.value })}
        </p>
      </div>
    </section>
  );
}

/** Mission 15's deck: its faceup card and what is left. */
function Facedown({ board }: { board: Board }) {
  const { t } = useTranslation('bomb-busters');
  const data = board.missionData['facedown-equipment'];
  if (!data) return null;
  return (
    <section aria-label={t('numberCards.deckTitle')} className={PANEL} data-testid="facedown-deck">
      <Title>{t('numberCards.deckTitle')}</Title>
      <div className="flex items-center gap-2">
        <Card
          value={data.card}
          down={data.card === null}
          testId="deck-card"
          label={
            data.card === null
              ? t('numberCards.noCard')
              : t('numberCards.faceupCard', { value: data.card })
          }
        />
        <div className="flex flex-col text-xs text-bb-muted">
          <span>{t('numberCards.deckLeft', { count: data.deck })}</span>
          <span>{t('numberCards.facedownLeft', { count: data.facedown })}</span>
        </div>
      </div>
      <p className="text-xs text-bb-muted">{t('numberCards.deckRule')}</p>
    </section>
  );
}

/** Mission 23's Number card (the value of the 4 wires), the deck's count and the discard pile. */
function CutFour({ board }: { board: Board }) {
  const { t } = useTranslation('bomb-busters');
  const data = board.missionData['cut-four'];
  if (!data) return null;
  return (
    <section aria-label={t('numberCards.cutFourTitle')} className={PANEL} data-testid="cut-four">
      <Title>{t('numberCards.cutFourTitle')}</Title>
      <div className="flex items-center gap-2">
        <Card
          value={data.value}
          down={data.done}
          testId="cut-four-card"
          label={t('numberCards.cutFourCard', { value: data.value })}
        />
        <div className="flex flex-col text-xs text-bb-muted">
          <span>{t('numberCards.facedownLeft', { count: data.deck })}</span>
          <span>{t('numberCards.discardLeft', { count: data.discarded.length })}</span>
        </div>
      </div>
      <p className="text-xs text-bb-muted">
        {data.done
          ? t('numberCards.cutFourDone')
          : t('numberCards.cutFourRule', { value: data.value })}
      </p>
      <div data-testid="cut-four-discard" className="flex flex-col gap-0.5 text-xs">
        <span className="font-semibold">{t('numberCards.cutFourDiscard')}</span>
        {data.discarded.length === 0 ? (
          <span className="text-bb-muted">{t('numberCards.cutFourDiscardNone')}</span>
        ) : (
          <ul className="flex flex-wrap gap-1">
            {data.discarded.map((id) => (
              <li
                key={id}
                aria-label={t('numberCards.cutFourDiscarded', { card: t(`equipment.names.${id}`) })}
                className="rounded border border-bb-border bg-bb-ground px-1.5 py-0.5"
              >
                {t(`equipment.names.${id}`)}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/**
 * Mission 39: the value of the 4 wires, the Number deck and its discards; after the special action, your own
 * cards (only you see them), each expert's count and who had no Info token to place.
 */
function NobleWires({ view, presence }: { view: TableView; presence: SeatPresence | null }) {
  const { t } = useTranslation('bomb-busters');
  const data = view.missionData['noble-wires'];
  if (!data) return null;
  const mine = view.you ? nobleHandOf(view, view.you) : null;
  return (
    <section aria-label={t('numberCards.cutFourTitle')} className={PANEL} data-testid="noble-wires">
      <Title>{t('numberCards.cutFourTitle')}</Title>
      <div className="flex items-center gap-2">
        <Card
          value={data.value}
          down={data.done}
          testId="noble-card"
          label={t('numberCards.cutFourCard', { value: data.value })}
        />
        <div className="flex flex-col text-xs text-bb-muted">
          <span data-testid="noble-deck">{t('numberCards.deckLeft', { count: data.deck })}</span>
          <span>{t('numberCards.discardLeft', { count: data.discarded.length })}</span>
        </div>
      </div>
      <p className="text-xs text-bb-muted">
        {data.done ? t('numberCards.nobleDone') : t('numberCards.nobleRule', { value: data.value })}
      </p>
      <div data-testid="noble-discard" className="flex flex-col gap-0.5 text-xs">
        <span className="font-semibold">{t('numberCards.cutFourDiscard')}</span>
        {data.discarded.length === 0 ? (
          <span className="text-bb-muted">{t('numberCards.cutFourDiscardNone')}</span>
        ) : (
          <div className="flex flex-wrap gap-1">
            {data.discarded.map((value) => (
              <Card key={value} value={value} label={t('numberCards.nobleDiscarded', { value })} />
            ))}
          </div>
        )}
      </div>
      {mine && (
        <div data-testid="noble-hand" className="flex flex-col gap-0.5 text-xs">
          <span className="font-semibold">{t('numberCards.nobleYours')}</span>
          <div className="flex flex-wrap gap-1.5">
            {mine.length === 0 && (
              <span className="text-bb-muted">{t('numberCards.nobleNone')}</span>
            )}
            {mine.map((value) => (
              <Card key={value} value={value} label={t('numberCards.nobleOwn', { value })} />
            ))}
          </div>
        </div>
      )}
      {data.done && (
        <ul className="flex flex-col text-xs text-bb-muted">
          {view.seats.map((seat) => (
            <li key={seat} data-testid={`noble-count-${seat}`}>
              {t('numberCards.nobleCount', {
                name: seatName(presence, seat),
                count: data.counts[seat] ?? 0,
              })}
            </li>
          ))}
          {data.skipped.map((seat) => (
            <li key={`skipped-${seat}`} data-testid={`noble-skipped-${seat}`}>
              {t('numberCards.nobleSkipped', { name: seatName(presence, seat) })}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Mission 18's revealed card, this turn's radar answers, who indicates and who cuts. */
function BatRadar({ view, presence }: { view: TableView; presence: SeatPresence | null }) {
  const { t } = useTranslation('bomb-busters');
  const data = view.missionData['bat-radar'];
  if (!data) return null;
  const answers = data.answers ? radarAnswers(view, presence, data.answers) : null;
  const none = t('equipment.radarNobody');
  return (
    <section aria-label={t('numberCards.radarTitle')} className={PANEL} data-testid="bat-radar">
      <Title>{t('numberCards.radarTitle')}</Title>
      <div className="flex items-center gap-2">
        <Card
          value={data.card}
          down={data.card === null}
          testId="radar-card"
          label={
            data.card === null
              ? t('numberCards.noCard')
              : t('numberCards.revealedCard', { value: data.card })
          }
        />
        <div className="flex flex-col text-xs text-bb-muted">
          <span>{t('numberCards.deckLeft', { count: data.deck })}</span>
          <span>{t('numberCards.discardLeft', { count: data.discard.length })}</span>
          <span>{t('numberCards.removedCount', { count: data.removed.length })}</span>
        </div>
      </div>
      {answers && (
        <div data-testid="radar-answers" className="flex flex-col gap-0.5 text-xs">
          <p>{t('equipment.radarYes', { list: answers.yes.join(', ') || none })}</p>
          <p>{t('equipment.radarNo', { list: answers.no.join(', ') || none })}</p>
        </div>
      )}
      {data.card === null && data.active && (
        <p className="text-xs text-bb-muted">
          {t('numberCards.radarNoCard', { name: seatName(presence, data.active) })}
        </p>
      )}
      {data.indicated && (
        <p data-testid="radar-indicated" className="text-xs font-semibold text-bb-good">
          {t('numberCards.radarIndicated', {
            name: seatName(presence, data.indicated),
            value: data.card,
          })}
        </p>
      )}
    </section>
  );
}

/** Mission 26: the 12 Number cards (faceup, facedown, out of the game), and how the turn began. */
function FlipNumbers({ view, presence }: { view: TableView; presence: SeatPresence | null }) {
  const { t } = useTranslation('bomb-busters');
  const data = view.missionData['flip-numbers'];
  if (!data) return null;
  return (
    <section aria-label={t('flipNumbers.title')} className={PANEL} data-testid="flip-numbers">
      <Title>{t('flipNumbers.title')}</Title>
      <div className="flex flex-wrap gap-1">
        {Array.from({ length: 12 }, (_, i) => i + 1).map((value) => {
          const state = data.removed.includes(value)
            ? 'removed'
            : data.facedown.includes(value)
              ? 'facedown'
              : 'faceup';
          return (
            <span
              key={value}
              data-testid={`flip-${value}`}
              data-state={state}
              className={state === 'removed' ? 'opacity-30 grayscale' : undefined}
            >
              <Card
                value={value}
                down={state === 'facedown'}
                label={t(`flipNumbers.${state}Card`, { value })}
              />
            </span>
          );
        })}
      </div>
      <p className="text-xs text-bb-muted">{t('flipNumbers.rule')}</p>
      <p data-testid="flip-reminder" className="text-xs font-semibold text-destructive">
        {t('flipNumbers.reminder')}
      </p>
      {data.opening?.returned && (
        <p data-testid="flip-returned" className="text-xs font-semibold text-bb-pointed">
          {t('flipNumbers.returned')}
        </p>
      )}
      {data.opening?.skipped.map((seat) => (
        <p key={seat} data-testid={`flip-skipped-${seat}`} className="text-xs text-bb-muted">
          {t('flipNumbers.skipped', { name: seatName(presence, seat) })}
        </p>
      ))}
    </section>
  );
}

/**
 * Mission 29: your own Number cards (only you see them), each player's count, the deck, the discard
 * pile, the panel to put a card down, the card facedown and the last reveal.
 */
function Guessing({ view, presence }: { view: TableView; presence: SeatPresence | null }) {
  const { t } = useTranslation('bomb-busters');
  const send = useBombBusters((s) => s.send);
  const busy = useBombBusters((s) => s.busy);
  const [picked, setPicked] = useState<number | null>(null);
  const data = view.missionData.guessing;
  if (!data) return null;
  const { you } = view;
  const mine = you ? numberHandOf(view, you) : null;
  const over = view.phase !== 'playing';
  const guesser = data.guesser;
  const owes = !!you && !over && guesser === you && !data.down;
  const waiting = !!guesser && !data.down && !owes && !over;
  const active = view.turn ? seatName(presence, view.turn) : '';
  const reveal = data.reveal;
  return (
    <section aria-label={t('guessing.title')} className={PANEL} data-testid="guessing">
      <Title>{t('guessing.title')}</Title>
      {mine && (
        <div data-testid="guessing-hand" className="flex flex-col gap-0.5">
          <span className="text-xs font-semibold">{t('guessing.yours')}</span>
          <div className="flex gap-1.5">
            {mine.length === 0 && (
              <span className="text-xs text-bb-muted">{t('guessing.none')}</span>
            )}
            {mine.map((value) =>
              owes ? (
                <button
                  key={value}
                  type="button"
                  data-testid={`guess-pick-${value}`}
                  aria-pressed={picked === value}
                  aria-label={t('guessing.pick', { value })}
                  onClick={() => setPicked(picked === value ? null : value)}
                  className={`rounded-md ${picked === value ? 'ring-2 ring-bb-pointed' : ''}`}
                >
                  <Card value={value} label={t('guessing.card', { value })} />
                </button>
              ) : (
                <Card
                  key={value}
                  value={value}
                  testId={`guess-card-${value}`}
                  label={t('guessing.card', { value })}
                />
              ),
            )}
          </div>
        </div>
      )}
      <ul className="flex flex-col text-xs text-bb-muted" data-testid="guessing-counts">
        {view.seats.map((seat) => (
          <li key={seat} data-testid={`guessing-count-${seat}`}>
            {t('guessing.count', { name: seatName(presence, seat), count: data.counts[seat] ?? 0 })}
          </li>
        ))}
        <li data-testid="guessing-deck">{t('numberCards.deckLeft', { count: data.deck })}</li>
      </ul>
      <div data-testid="guessing-discard" className="flex flex-col gap-0.5 text-xs">
        <span className="font-semibold">{t('guessing.discard')}</span>
        {data.discarded.length === 0 ? (
          <span className="text-bb-muted">{t('guessing.discardNone')}</span>
        ) : (
          <div className="flex flex-wrap gap-1">
            {data.discarded.map((value, i) => (
              <Card
                key={`${value}-${i}`}
                value={value}
                label={t('guessing.discarded', { value })}
              />
            ))}
          </div>
        )}
      </div>
      {owes && (
        <div data-testid="guessing-put" className="flex flex-col gap-1">
          <p className="text-xs font-semibold text-bb-pointed">
            {t('guessing.owes', { name: active })}
          </p>
          <Button
            data-testid="guess-confirm"
            className="h-9"
            disabled={
              busy ||
              picked === null ||
              !you ||
              !canActInView(view, you, { type: 'put-number', card: picked })
            }
            onClick={() => {
              if (picked !== null)
                void send({ type: 'put-number', card: picked }).then(() => setPicked(null));
            }}
          >
            {picked === null ? t('guessing.choose') : t('guessing.putDown', { value: picked })}
          </Button>
        </div>
      )}
      {waiting && guesser && (
        <p data-testid="guessing-waiting" className="text-xs font-semibold text-bb-pointed">
          {t('guessing.waiting', { name: seatName(presence, guesser), active })}
        </p>
      )}
      {guesser && data.down && !over && (
        <div data-testid="guessing-down" className="flex items-center gap-2">
          <Card
            value={data.card ?? null}
            down={data.card === undefined}
            label={
              data.card === undefined
                ? t('guessing.facedown')
                : t('guessing.facedownYours', { value: data.card })
            }
          />
          <p className="text-xs text-bb-muted">
            {data.card === undefined
              ? t('guessing.downBy', { name: seatName(presence, guesser), active })
              : t('guessing.downYours', { active })}
          </p>
        </div>
      )}
      {reveal && (
        <p
          data-testid="guessing-reveal"
          data-result={reveal.result}
          className={`text-xs font-semibold ${reveal.result === 'missed' ? 'text-bb-muted' : 'text-destructive'}`}
        >
          {t(`guessing.reveal.${reveal.result}`, {
            guesser: seatName(presence, reveal.guesser),
            active: seatName(presence, reveal.active),
            value: reveal.card,
          })}{' '}
          {t(`guessing.to.${reveal.to}`, { active: seatName(presence, reveal.active) })}
        </p>
      )}
      <p className="text-xs text-bb-muted">{t('guessing.rule')}</p>
    </section>
  );
}

/** Every Number-card panel the mission has (none for the training missions). */
export function NumberCards({
  board,
  presence,
}: {
  board: TableView;
  presence: SeatPresence | null;
}) {
  return (
    <>
      <Sequence board={board} />
      <MovingSequence board={board} />
      <RedValue board={board} />
      <Facedown board={board} />
      <CutFour board={board} />
      <NobleWires view={board} presence={presence} />
      <FlipNumbers view={board} presence={presence} />
      <BatRadar view={board} presence={presence} />
      <Guessing view={board} presence={presence} />
    </>
  );
}

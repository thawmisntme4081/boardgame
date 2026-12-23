// The Number cards of the missions that use them (Bomb Busters 07), drawn from the view's open
// mission data and nothing else: the Sequence card with cards a, b and c (missions 9 and 16, the
// done cards facedown), mission 11's red value, the faceup card of mission 15's deck and mission
// 18's revealed card. Mission 12's Number cards lie on the Equipment cards (`EquipmentRow`). The
// deck's order and the facedown cards are never in a view, only their count.
import type { Board, TableView } from '@bomb-busters/rules';
import type { SeatPresence } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';
import { seatName } from '../lib/text';
import { radarAnswers } from '../store';

const PANEL =
  'flex flex-col gap-1.5 rounded-[10px] border border-bb-border bg-white px-3 py-2 text-bb-ink';

/** One Number card: its value faceup, or the plain back when it is turned facedown. */
function Card({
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
      <RedValue board={board} />
      <Facedown board={board} />
      <BatRadar view={board} presence={presence} />
    </>
  );
}

// The board's five Equipment spaces (more when False Bottom adds cards): one card per player on them (from mission 3 on), sorted by
// value, the other spaces empty (dashed). A card is locked until a pair of its number is cut,
// then "Ready" with its checkmark and the moment it may be used ("Any time", "Your turn"), and
// lies facedown once used, with who used it (the Stabilizer shows "On this turn" while it works).
// A card the player may use now is a button, for any seat: the Triple and Super Detectors and the
// X or Y Ray switch the Dual Cut panel to them, every other card opens its flow in the action
// panel. A card just unlocked glows for a moment. The latest General Radar answers sit next to
// the title.
import {
  FALSE_BOTTOM,
  boardCardOf,
  type BoardEquipment,
  type TableView,
} from '@bomb-busters/rules';
import type { SeatPresence } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';
import { cardRefusal } from '../lib/constraints';
import { cardUsable, isDualCutCard, newFlow } from '../lib/equipment';
import { useFeedbackOf } from '../lib/feedback';
import { detectorOf } from '../lib/picks';
import { namedLabel, seatName } from '../lib/text';
import { radarAnswers, useBombBusters } from '../store';

/** The board's Equipment spaces. */
export const EQUIPMENT_SPACES = 5;

const BACK = 'repeating-linear-gradient(45deg, #475569 0 3px, #334155 3px 6px)';

function Lock() {
  return (
    <svg aria-hidden viewBox="0 0 12 14" className="h-3.5 w-3 fill-current">
      <path d="M3 6V4a3 3 0 0 1 6 0v2h.5A1.5 1.5 0 0 1 11 7.5v5A1.5 1.5 0 0 1 9.5 14h-7A1.5 1.5 0 0 1 1 12.5v-5A1.5 1.5 0 0 1 2.5 6H3Zm1.5 0h3V4a1.5 1.5 0 0 0-3 0v2Z" />
    </svg>
  );
}

function Check() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="absolute top-1.5 right-1.5 size-4">
      <circle cx="8" cy="8" r="8" className="fill-bb-good" />
      <path d="m4.5 8.2 2.3 2.3 4.7-4.9" fill="none" stroke="white" strokeWidth="1.8" />
    </svg>
  );
}

/** Whether the card is the one the player is using now (its flow, or switched on in the cut). */
function useSelected(card: BoardEquipment): boolean {
  const flow = useBombBusters((s) => s.flow);
  const choices = useBombBusters((s) => s.choices);
  // The player's own character card (missions 31 on) is another card than the one on the board.
  if (flow?.card === card.id) return !flow.personal;
  if (card.id === 'x-or-y-ray') return !!choices.ray && !choices.rayPersonal;
  const detector = detectorOf(choices);
  return (
    (card.id === 'triple-detector' && detector === 'triple' && !choices.personal) ||
    (card.id === 'super-detector' && detector === 'super')
  );
}

/** The Number card lying on an Equipment card (mission 12): struck out once its pair is cut. */
function NumberBadge({ value, discarded }: { value: number; discarded: boolean }) {
  const { t } = useTranslation('bomb-busters');
  return (
    <span
      data-testid="equipment-number-card"
      data-discarded={discarded || undefined}
      title={t(discarded ? 'equipment.numberDiscarded' : 'equipment.numberCard', { value })}
      className={`absolute -top-2 -right-1 flex h-6 w-5 items-center justify-center rounded-sm border-2 border-bb-rail bg-bb-ground font-bb-num text-xs font-bold text-bb-ink ${
        discarded ? 'line-through opacity-50' : ''
      }`}
    >
      <span className="sr-only">
        {t(discarded ? 'equipment.numberDiscarded' : 'equipment.numberCard', { value })}
      </span>
      <span aria-hidden="true">{value}</span>
    </span>
  );
}

/** An Equipment card nobody may look at yet (mission 15), left of the faceup cards. */
function FacedownCard() {
  const { t } = useTranslation('bomb-busters');
  return (
    <li
      data-testid="equipment-facedown"
      aria-label={t('equipment.facedownLabel')}
      title={t('equipment.facedownHint')}
      className="flex h-20 min-w-0 items-center gap-2.5 rounded-lg border border-slate-400 px-2.5"
      style={{ background: BACK }}
    >
      <span aria-hidden className="font-bb-num text-3xl font-bold text-white/80">
        ?
      </span>
      <span className="line-clamp-2 text-xs font-semibold text-white/90">
        {t('equipment.facedown')}
      </span>
    </li>
  );
}

function Card({
  view,
  presence,
  card,
}: {
  view: TableView;
  presence: SeatPresence | null;
  card: BoardEquipment;
}) {
  const { t } = useTranslation('bomb-busters');
  const feedback = useFeedbackOf();
  const setFlow = useBombBusters((s) => s.setFlow);
  const toggleDetector = useBombBusters((s) => s.toggleDetector);
  const toggleRay = useBombBusters((s) => s.toggleRay);
  const busy = useBombBusters((s) => s.busy);
  const selected = useSelected(card);
  const { value: cardValue, moment } = boardCardOf(card.id);
  // False Bottom has no number: its corner shows "+2" (the cards it brings).
  const value = cardValue ?? '+2';
  const name = t(`equipment.names.${card.id}`);
  const text = t(`equipment.text.${card.id}`);
  const momentText = t(`equipment.moment.${moment}`);
  const glow = feedback?.unlocked.has(card.id) ? feedback.id : null;
  const data = {
    'data-testid': 'equipment',
    'data-number': value,
    'data-card': card.id,
    'data-ready': String(card.unlocked && !card.used),
    'data-used': String(card.used),
  };

  if (card.used) {
    const by = card.usedBy ? seatName(presence, card.usedBy) : '?';
    const armed = card.id === 'stabilizer' && view.stabilized;
    return (
      <li
        {...data}
        data-armed={armed || undefined}
        aria-label={t('equipment.usedLabel', { card: name, name: by })}
        title={text}
        className={`flex h-20 min-w-0 items-center gap-2.5 rounded-lg border px-2.5 ${
          armed
            ? 'border-bb-good bg-bb-good-fill ring-1 ring-bb-good'
            : 'border-slate-300 bg-slate-100'
        }`}
      >
        <span
          aria-hidden="true"
          className="flex h-12 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-400 font-bb-num text-sm font-bold text-white/80"
          style={{ background: BACK }}
        >
          {value}
        </span>
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="line-clamp-2 text-[13px] font-semibold text-bb-muted">{name}</span>
          <span className={`text-xs ${armed ? 'font-semibold text-bb-good' : 'text-bb-muted'}`}>
            {armed
              ? t('equipment.armed')
              : card.id === FALSE_BOTTOM
                ? t('equipment.playedFalseBottom')
                : t('equipment.used', { name: by })}
          </span>
        </span>
      </li>
    );
  }

  if (!card.unlocked) {
    const falseBottom = card.id === FALSE_BOTTOM;
    const number = card.number;
    // What unlocks it: its own pair (2 yellow wires for False Bottom), and its Number card's pair
    // when one lies on it (mission 12).
    const need = falseBottom
      ? number
        ? t('equipment.lockedYellowNumber', { number: number.value })
        : t('equipment.lockedYellow')
      : number && number.value !== cardValue
        ? t('equipment.lockedNumber', { n: value, number: number.value })
        : t('equipment.locked', { n: value });
    return (
      <li
        {...data}
        data-number-card={number?.value}
        aria-label={
          falseBottom || (number && number.value !== cardValue)
            ? t('equipment.lockedLabelNeed', { card: name, need, text })
            : t('equipment.lockedLabel', { card: name, n: value, text })
        }
        title={text}
        className="relative flex h-20 min-w-0 items-center gap-2.5 rounded-lg border border-bb-border bg-[#eef1f4] px-2.5 text-bb-muted"
      >
        {number && <NumberBadge value={number.value} discarded={number.discarded} />}
        <span aria-hidden className="flex shrink-0 flex-col items-center gap-1">
          <Lock />
          <span className="font-bb-num text-2xl leading-none font-bold">{value}</span>
        </span>
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="line-clamp-2 text-[13px] font-semibold text-bb-ink">{name}</span>
          <span className="line-clamp-2 text-xs">{need}</span>
        </span>
      </li>
    );
  }

  // False Bottom is played by the game as soon as it unlocks: it is never ready to use.
  const id = card.id;
  if (id === FALSE_BOTTOM) return null;
  // Mission 18: General Radar is run by the game on every turn's card and never used up.
  if (view.missionData['bat-radar']) {
    return (
      <li
        {...data}
        data-always-ready="true"
        aria-label={t('equipment.alwaysLabel', { card: name, text })}
        title={text}
        className="relative flex h-20 min-w-0 items-center gap-2.5 rounded-lg border-2 border-bb-good bg-bb-good-fill px-2.5 text-bb-good"
      >
        <Check />
        <span aria-hidden className="font-bb-num text-4xl leading-none font-bold">
          {value}
        </span>
        <span className="flex min-w-0 flex-col pr-3 leading-tight">
          <span className="line-clamp-2 text-[13px] font-semibold text-bb-ink">{name}</span>
          <span className="text-xs">{t('equipment.alwaysReady')}</span>
        </span>
      </li>
    );
  }
  const usable = !!view.you && !busy && cardUsable(view, view.you, id);
  const pick = () => {
    if (isDualCutCard(id)) {
      setFlow(null);
      if (id === 'x-or-y-ray') toggleRay();
      else toggleDetector(id === 'triple-detector' ? 'triple' : 'super');
    } else {
      setFlow(selected ? null : newFlow(id));
    }
  };
  return (
    <li {...data} className="min-w-0">
      <button
        type="button"
        data-testid={`use-${card.id}`}
        aria-pressed={selected}
        aria-label={t('equipment.readyLabel', { card: name, moment: momentText, text })}
        title={
          !usable && view.you && view.characters[view.you]?.role === 'careless'
            ? t('character.carelessNoEquipment')
            : ((view.you && cardRefusal(view, view.you, id)) ?? text)
        }
        disabled={!usable}
        onClick={pick}
        className={`relative flex h-20 w-full min-w-0 items-center gap-2.5 rounded-lg border-2 bg-bb-good-fill px-2.5 text-left text-bb-good disabled:cursor-default ${
          selected ? 'border-bb-pointed ring-2 ring-bb-pointed/40' : 'border-bb-good'
        } ${usable ? 'cursor-pointer hover:brightness-95' : ''}`}
      >
        <Check />
        <span aria-hidden className="font-bb-num text-4xl leading-none font-bold">
          {value}
        </span>
        <span className="flex min-w-0 flex-col pr-3 leading-tight">
          <span className="line-clamp-2 text-[13px] font-semibold text-bb-ink">{name}</span>
          <span className="text-xs">{t('equipment.readyMoment', { moment: momentText })}</span>
        </span>
        {glow !== null && (
          <span
            key={glow}
            aria-hidden="true"
            className="bb-fx-glow pointer-events-none absolute inset-0 rounded-lg"
          />
        )}
      </button>
    </li>
  );
}

/** Mission 39's faceup Number card on the first Equipment space: the value of the 4 wires. */
function NobleCard({ value, done }: { value: number; done: boolean }) {
  const { t } = useTranslation('bomb-busters');
  return (
    <li
      data-testid="equipment-number"
      data-done={done || undefined}
      aria-label={t(done ? 'equipment.nobleSpaceDone' : 'equipment.nobleSpace', { value })}
      className={`flex h-20 min-w-0 items-center gap-2.5 rounded-lg border-2 px-2.5 ${
        done
          ? 'border-bb-border bg-[#eef1f4] text-bb-muted'
          : 'border-bb-rail bg-bb-ground text-bb-ink'
      }`}
    >
      <span aria-hidden className="font-bb-num text-4xl leading-none font-bold">
        {value}
      </span>
      <span className="line-clamp-3 text-[13px] leading-tight font-semibold">
        {t(done ? 'equipment.nobleCardDone' : 'equipment.nobleCard')}
      </span>
    </li>
  );
}

/** The latest General Radar's answers, next to the row's title. */
function RadarResult({ view, presence }: { view: TableView; presence: SeatPresence | null }) {
  const { t } = useTranslation('bomb-busters');
  const entry = [...view.equipmentLog].reverse().find((e) => e.card === 'general-radar');
  if (entry?.card !== 'general-radar') return null;
  if (entry.aloud === 'skull') return null;
  const { yes, no } = radarAnswers(view, presence, entry.answers);
  const none = t('equipment.radarNobody');
  const line = `${t('equipment.radarTitle', { value: namedLabel(entry.value, entry.clue) })} - ${t(
    'equipment.radarYes',
    {
      list: yes.join(', ') || none,
    },
  )}. ${t('equipment.radarNo', { list: no.join(', ') || none })}.`;
  return (
    <p
      data-testid="radar-result"
      title={line}
      className="min-w-0 truncate rounded-full bg-[#e8f0fe] px-2.5 text-xs font-medium text-[#1c4fb0]"
    >
      {line}
    </p>
  );
}

export function EquipmentRow({
  view,
  presence,
  legend = true,
}: {
  view: TableView;
  presence: SeatPresence | null;
  /** Show the hint next to the title. */
  legend?: boolean;
}) {
  const { t } = useTranslation('bomb-busters');
  const cards = view.equipment;
  // Mission 15's facedown cards lie left of the faceup ones (their identity is never in a view).
  const facedown =
    view.missionData['facedown-equipment']?.facedown ?? view.missionData['cut-four']?.deck ?? 0;
  // Mission 39 has no Equipment card: its Number card lies faceup on the first space.
  const noble = view.missionData['noble-wires'];
  const total = cards.length + facedown + (noble ? 1 : 0);
  const empty = Math.max(EQUIPMENT_SPACES - total, 0);
  // Up to 7 cards (5 players + False Bottom's 2): the row grows past its 5 spaces.
  const columns = Math.max(EQUIPMENT_SPACES, total);
  const radar = view.equipmentLog.some((e) => e.card === 'general-radar');
  return (
    <div className="flex flex-col gap-1">
      <div className="flex min-w-0 items-baseline gap-2">
        <h3 className="shrink-0 text-sm font-semibold text-bb-ink">{t('equipment.title')}</h3>
        {radar ? (
          <RadarResult view={view} presence={presence} />
        ) : (
          legend &&
          !noble && <p className="truncate text-xs text-bb-muted">{t('equipment.hint')}</p>
        )}
      </div>
      <ol
        aria-label={t('equipment.label')}
        data-testid="equipment-row"
        className="grid gap-2"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {noble && <NobleCard value={noble.value} done={noble.done} />}
        {Array.from({ length: facedown }, (_, i) => (
          <FacedownCard key={`facedown-${i}`} />
        ))}
        {cards.map((card) => (
          <Card key={card.id} view={view} presence={presence} card={card} />
        ))}
        {Array.from({ length: empty }, (_, i) => (
          <li
            key={`empty-${i}`}
            aria-label={t('equipment.empty')}
            data-testid="equipment-empty"
            className="h-20 rounded-lg border border-dashed border-[#c3ccd5]"
          />
        ))}
      </ol>
    </div>
  );
}

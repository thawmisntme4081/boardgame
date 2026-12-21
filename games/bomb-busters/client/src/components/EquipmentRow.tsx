// The board's five Equipment spaces: one card per player on them (from mission 3 on), sorted by
// value, the other spaces empty (dashed). A card is locked until a pair of its number is cut,
// then "Ready" with its checkmark and the moment it may be used ("Any time", "Your turn"), and
// lies facedown once used, with who used it (the Stabilizer shows "On this turn" while it works).
// A card the player may use now is a button, for any seat: the Triple and Super Detectors and the
// X or Y Ray switch the Dual Cut panel to them, every other card opens its flow in the action
// panel. A card just unlocked glows for a moment. The latest General Radar answers sit next to
// the title.
import { EQUIPMENT, type BoardEquipment, type TableView } from '@bomb-busters/rules';
import type { SeatPresence } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';
import { cardUsable, isDualCutCard, newFlow } from '../lib/equipment';
import { useFeedbackOf } from '../lib/feedback';
import { detectorOf } from '../lib/picks';
import { seatName } from '../lib/text';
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
  if (flow?.card === card.id) return true;
  if (card.id === 'x-or-y-ray') return !!choices.ray;
  const detector = detectorOf(choices);
  return (
    (card.id === 'triple-detector' && detector === 'triple') ||
    (card.id === 'super-detector' && detector === 'super')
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
  const { value, moment } = EQUIPMENT[card.id];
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
            {armed ? t('equipment.armed') : t('equipment.used', { name: by })}
          </span>
        </span>
      </li>
    );
  }

  if (!card.unlocked) {
    return (
      <li
        {...data}
        aria-label={t('equipment.lockedLabel', { card: name, n: value, text })}
        title={text}
        className="flex h-20 min-w-0 items-center gap-2.5 rounded-lg border border-bb-border bg-[#eef1f4] px-2.5 text-bb-muted"
      >
        <span aria-hidden className="flex shrink-0 flex-col items-center gap-1">
          <Lock />
          <span className="font-bb-num text-2xl leading-none font-bold">{value}</span>
        </span>
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="line-clamp-2 text-[13px] font-semibold text-bb-ink">{name}</span>
          <span className="line-clamp-2 text-xs">{t('equipment.locked', { n: value })}</span>
        </span>
      </li>
    );
  }

  const usable = !!view.you && !busy && cardUsable(view, view.you, card.id);
  const pick = () => {
    if (isDualCutCard(card.id)) {
      setFlow(null);
      if (card.id === 'x-or-y-ray') toggleRay();
      else toggleDetector(card.id === 'triple-detector' ? 'triple' : 'super');
    } else {
      setFlow(selected ? null : newFlow(card.id));
    }
  };
  return (
    <li {...data} className="min-w-0">
      <button
        type="button"
        data-testid={`use-${card.id}`}
        aria-pressed={selected}
        aria-label={t('equipment.readyLabel', { card: name, moment: momentText, text })}
        title={text}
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

/** The latest General Radar's answers, next to the row's title. */
function RadarResult({ view, presence }: { view: TableView; presence: SeatPresence | null }) {
  const { t } = useTranslation('bomb-busters');
  const entry = [...view.equipmentLog].reverse().find((e) => e.card === 'general-radar');
  if (entry?.card !== 'general-radar') return null;
  const { yes, no } = radarAnswers(view, presence, entry.answers);
  const none = t('equipment.radarNobody');
  const line = `${t('equipment.radarTitle', { value: entry.value })} - ${t('equipment.radarYes', {
    list: yes.join(', ') || none,
  })}. ${t('equipment.radarNo', { list: no.join(', ') || none })}.`;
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
  const cards = view.equipment.slice(0, EQUIPMENT_SPACES);
  const empty = Math.max(EQUIPMENT_SPACES - cards.length, 0);
  const radar = view.equipmentLog.some((e) => e.card === 'general-radar');
  return (
    <div className="flex flex-col gap-1">
      <div className="flex min-w-0 items-baseline gap-2">
        <h3 className="shrink-0 text-sm font-semibold text-bb-ink">{t('equipment.title')}</h3>
        {radar ? (
          <RadarResult view={view} presence={presence} />
        ) : (
          legend && <p className="truncate text-xs text-bb-muted">{t('equipment.hint')}</p>
        )}
      </div>
      <ol
        aria-label={t('equipment.label')}
        data-testid="equipment-row"
        className="grid grid-cols-5 gap-2"
      >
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

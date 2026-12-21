// The board's five Equipment spaces: one card per player on them (from mission 3 on), each locked
// until a pair of its number is cut, then "Ready"; the other spaces empty (dashed). The view holds
// no Equipment yet (phase 05 deals the cards, `equipment.ts`), so the cards come in as a prop;
// with none (missions 1 and 2, and until phase 05) every space is empty.
import { useTranslation } from 'react-i18next';

/** The board's Equipment spaces. */
export const EQUIPMENT_SPACES = 5;

/**
 * An Equipment card on the board, as this component draws it. Display data only until phase 05
 * puts the cards in the view (with their names and powers).
 */
export interface EquipmentCardData {
  /** The card's number (1-12): a pair of wires of this value unlocks it. */
  number: number;
  /** A pair of its number is cut: the card can be used. */
  ready: boolean;
}

function Lock() {
  return (
    <svg aria-hidden viewBox="0 0 12 14" className="h-3.5 w-3 fill-current">
      <path d="M3 6V4a3 3 0 0 1 6 0v2h.5A1.5 1.5 0 0 1 11 7.5v5A1.5 1.5 0 0 1 9.5 14h-7A1.5 1.5 0 0 1 1 12.5v-5A1.5 1.5 0 0 1 2.5 6H3Zm1.5 0h3V4a1.5 1.5 0 0 0-3 0v2Z" />
    </svg>
  );
}

function Card({ card }: { card: EquipmentCardData }) {
  const { t } = useTranslation('bomb-busters');
  const name = t('equipment.card', { n: card.number });
  if (card.ready) {
    return (
      <li
        data-testid="equipment"
        data-number={card.number}
        data-ready="true"
        className="flex h-20 min-w-0 items-center gap-3 rounded-lg border-2 border-bb-good bg-bb-good-fill px-3 text-bb-good"
      >
        <span aria-hidden className="font-bb-num text-4xl leading-none font-bold">
          {card.number}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-sm font-semibold text-bb-ink">{name}</span>
          <span className="text-xs">{t('equipment.ready')}</span>
        </span>
      </li>
    );
  }
  return (
    <li
      data-testid="equipment"
      data-number={card.number}
      data-ready="false"
      className="flex h-20 min-w-0 items-center gap-3 rounded-lg border border-bb-border bg-[#eef1f4] px-3 text-bb-muted"
    >
      <span aria-hidden className="flex flex-col items-center gap-1">
        <Lock />
        <span className="font-bb-num text-2xl leading-none font-bold">{card.number}</span>
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-semibold text-bb-ink">{name}</span>
        <span className="text-xs">{t('equipment.locked', { n: card.number })}</span>
      </span>
    </li>
  );
}

export function EquipmentRow({
  cards,
  legend = true,
}: {
  /** The cards on the board, at most five, in board order (until phase 05: a prop, not the view). */
  cards: readonly EquipmentCardData[];
  /** Show the hint next to the title. */
  legend?: boolean;
}) {
  const { t } = useTranslation('bomb-busters');
  const empty = Math.max(EQUIPMENT_SPACES - cards.length, 0);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline gap-2">
        <h3 className="text-sm font-semibold text-bb-ink">{t('equipment.title')}</h3>
        {legend && <p className="text-xs text-bb-muted">{t('equipment.hint')}</p>}
      </div>
      <ol
        aria-label={t('equipment.label')}
        data-testid="equipment-row"
        className="grid grid-cols-5 gap-2"
      >
        {cards.slice(0, EQUIPMENT_SPACES).map((card, i) => (
          <Card key={`${card.number}-${i}`} card={card} />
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

// Character cards and the player badge: a round avatar in the seat's color (the player's initial),
// a hazard stripe on the card, a star for the Captain. The card shows a muted back once used
// (Bomb Busters 04, Double Detector; no logic here).
import type { SeatId } from '@bomb-busters/rules';
import { useTranslation } from 'react-i18next';
import { SEAT_COLORS } from '../lib/seatColors';

const initialOf = (name: string): string => Array.from(name.trim())[0]?.toUpperCase() ?? '?';

function Star() {
  return (
    <svg viewBox="0 0 24 24" className="size-2.5" aria-hidden="true">
      <path
        fill="#1b1b1f"
        d="m12 2.5 2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.4l6.6-.8z"
      />
    </svg>
  );
}

/** A round avatar: the player's initial on the seat's color, a gold star badge for the Captain. */
export function Avatar({
  seat,
  name,
  captain = false,
  size = 40,
}: {
  seat: SeatId;
  name: string;
  captain?: boolean;
  size?: number;
}) {
  const { t } = useTranslation('bomb-busters');
  return (
    <span
      data-testid={`avatar-${seat}`}
      className="relative inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white"
      style={{ width: size, height: size, background: SEAT_COLORS[seat], fontSize: size * 0.45 }}
    >
      {initialOf(name)}
      {captain && (
        <span
          role="img"
          aria-label={t('character.captain')}
          className="absolute -top-1 -right-1 flex items-center justify-center rounded-full border border-white bg-[#F5B800]"
          style={{ width: size * 0.4, height: size * 0.4 }}
        >
          <Star />
        </span>
      )}
    </span>
  );
}

/** A character card: hazard stripe, avatar, "Captain" or the player's name; `used` = facedown. */
export function CharacterCard({
  seat,
  name,
  captain = false,
  used = false,
}: {
  seat: SeatId;
  name: string;
  captain?: boolean;
  used?: boolean;
}) {
  const { t } = useTranslation('bomb-busters');
  const stripe = 'repeating-linear-gradient(135deg, #F5B800 0 6px, #1b1b1f 6px 12px)';
  if (used) {
    return (
      <div
        data-testid={`character-${seat}`}
        data-used="true"
        aria-label={t('character.used', { name })}
        className="flex h-24 w-24 flex-col overflow-hidden rounded-lg border border-slate-300 bg-slate-200 opacity-70"
      >
        <div className="h-2 shrink-0 opacity-40" style={{ background: stripe }} />
        <div
          className="flex-1"
          style={{
            background: 'repeating-linear-gradient(45deg, #475569 0 4px, #334155 4px 8px)',
          }}
        />
      </div>
    );
  }
  return (
    <div
      data-testid={`character-${seat}`}
      data-used="false"
      className="flex h-24 w-24 flex-col overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm"
    >
      <div className="h-2 shrink-0" style={{ background: stripe }} />
      <div className="flex flex-1 flex-col items-center justify-center gap-1.5 px-1">
        <Avatar seat={seat} name={name} captain={captain} />
        <span className="max-w-full truncate text-xs font-bold text-slate-900">
          {captain ? t('character.captain') : name}
        </span>
      </div>
    </div>
  );
}

/**
 * Compact badge for a stand header: avatar, name, "N wires, M cut" ("N wires on 2 stands, M
 * cut"), and an optional note after it; the counts wrap (never cut off) in a narrow column.
 */
export function PlayerBadge({
  seat,
  name,
  captain = false,
  wires,
  cut,
  stands = 1,
  note,
  title = name,
}: {
  seat: SeatId;
  name: string;
  captain?: boolean;
  wires: number;
  cut: number;
  stands?: number;
  note?: string;
  /** The name as shown ("You (Ana)"); the avatar keeps the player's initial. */
  title?: string;
}) {
  const { t } = useTranslation('bomb-busters');
  const count =
    stands > 1
      ? t('character.countStands', { count: wires, stands, cut })
      : t('character.count', { count: wires, cut });
  return (
    <div data-testid={`badge-${seat}`} className="flex min-w-0 items-center gap-2.5">
      <Avatar seat={seat} name={name} captain={captain} size={28} />
      <span className="shrink-0 text-[15px] font-bold text-bb-ink">{title}</span>
      <span className="min-w-0 text-[13px] leading-tight text-bb-muted">
        {note ? t('character.withNote', { count, note }) : count}
      </span>
    </div>
  );
}

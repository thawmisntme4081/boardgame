// Character cards and the player badge: a round avatar in the seat's color (the player's initial),
// a hazard stripe on the card, a star for the Captain. The card shows a muted back once used
// (Bomb Busters 04, Double Detector; no logic here): the player's own card is the Double
// Detector's toggle in the action panel, a teammate's used card a small facedown mark.
import type { CharacterRole, SeatId } from '@bomb-busters/rules';
import { useTranslation } from 'react-i18next';
import { SEAT_COLORS } from '../lib/seatColors';

const initialOf = (name: string): string => Array.from(name.trim())[0]?.toUpperCase() ?? '?';

const STRIPE = 'repeating-linear-gradient(135deg, #F5B800 0 6px, #1b1b1f 6px 12px)';
const BACK = 'repeating-linear-gradient(45deg, #475569 0 3px, #334155 3px 6px)';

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
          className="absolute -top-1 -right-1 flex items-center justify-center rounded-full border border-white bg-bb-wire-yellow"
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
  role,
}: {
  seat: SeatId;
  name: string;
  captain?: boolean;
  used?: boolean;
  /** The mission's role for this card's holder, written on the card in place of "Captain". */
  role?: CharacterRole;
}) {
  const { t } = useTranslation('bomb-busters');
  if (used) {
    return (
      <div
        data-testid={`character-${seat}`}
        data-used="true"
        aria-label={t('character.used', { name })}
        className="flex h-24 w-24 flex-col overflow-hidden rounded-lg border border-slate-300 bg-slate-200 opacity-70"
      >
        <div className="h-2 shrink-0 opacity-40" style={{ background: STRIPE }} />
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
      <div className="h-2 shrink-0" style={{ background: STRIPE }} />
      <div className="flex flex-1 flex-col items-center justify-center gap-1.5 px-1">
        <Avatar seat={seat} name={name} captain={captain} />
        <span className="max-w-full truncate text-xs font-bold text-slate-900">
          {role === 'careless'
            ? t('character.role.careless')
            : captain
              ? t('character.captain')
              : name}
        </span>
      </div>
    </div>
  );
}

/** A teammate's character card lying facedown: their Double Detector is used. */
export function DetectorMark({ seat, name }: { seat: SeatId; name: string }) {
  const { t } = useTranslation('bomb-busters');
  return (
    <span
      role="img"
      data-testid={`detector-used-${seat}`}
      aria-label={t('character.used', { name })}
      title={t('character.usedShort')}
      className="inline-block h-4.5 w-3.5 shrink-0 rounded-[3px] border border-slate-400 opacity-80"
      style={{ background: BACK }}
    />
  );
}

/**
 * The player's own character card, small, as the Double Detector's toggle: pressed, the Dual Cut
 * points at two wires of one teammate; facedown (and disabled) once used this mission.
 */
export function DetectorToggle({
  seat,
  captain,
  used,
  on,
  enabled,
  onToggle,
}: {
  seat: SeatId;
  captain: boolean;
  used: boolean;
  on: boolean;
  enabled: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation('bomb-busters');
  return (
    <button
      type="button"
      data-testid={`character-${seat}`}
      data-used={used}
      aria-pressed={used ? undefined : on}
      disabled={used || !enabled}
      onClick={onToggle}
      className={`flex min-h-10 shrink-0 items-stretch overflow-hidden rounded-lg border text-left disabled:cursor-default ${
        used
          ? 'border-slate-300 bg-slate-200 opacity-70'
          : on
            ? 'cursor-pointer border-bb-pointed bg-[#fff1eb] ring-1 ring-bb-pointed'
            : 'cursor-pointer border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60'
      }`}
    >
      <span
        aria-hidden="true"
        className={`w-2 shrink-0 ${used ? 'opacity-40' : ''}`}
        style={{ background: STRIPE }}
      />
      {used ? (
        <span className="flex items-center gap-2 px-2.5 py-1 whitespace-nowrap">
          <span
            aria-hidden="true"
            className="h-6 w-5 rounded-[3px] border border-slate-400"
            style={{ background: BACK }}
          />
          <span className="text-[13px] font-semibold text-bb-muted">
            {t('character.detectorUsed')}
          </span>
        </span>
      ) : (
        <span className="flex flex-col justify-center px-2.5 py-1 leading-tight whitespace-nowrap">
          <span className="text-[13px] font-bold text-bb-ink">{t('character.detector')}</span>
          <span className="text-[11px] text-bb-muted">
            {t(on ? 'character.detectorOn' : captain ? 'character.captainCard' : 'character.card')}
          </span>
        </span>
      )}
    </button>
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
  role,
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
  /** The mission's role for this card's holder (mission 14's rookie, mission 17's Rhett). */
  role?: CharacterRole;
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
      {role && (
        <span
          data-testid={`role-${seat}`}
          title={t(`character.roleHint.${role}`)}
          className="shrink-0 rounded-full border border-bb-pointed/60 bg-[#fff1eb] px-2 py-0.5 text-[11px] font-semibold text-[#b23a0b]"
        >
          {t(`character.role.${role}`)}
        </span>
      )}
      <span className="min-w-0 text-[13px] leading-tight text-bb-muted">
        {note ? t('character.withNote', { count, note }) : count}
      </span>
    </div>
  );
}

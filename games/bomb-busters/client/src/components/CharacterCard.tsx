// Character cards and the player badge: a round avatar in the seat's color (the player's initial),
// a hazard stripe on the card, a star for the Captain. The card shows a muted back once used
// (Bomb Busters 04, Double Detector; no logic here): the player's own card is the Double
// Detector's toggle in the action panel, a teammate's used card a small facedown mark. From mission
// 31 on an expert may hold a new character instead (`CharacterPowerCard` in the pick panel, with its
// power; the same toggle; a small icon on a teammate's stand while unused).
import type { Character, CharacterRole, NewCharacter, SeatId } from '@bomb-busters/rules';
import { Radar, Radio, ScanEye, ScanLine, type LucideIcon } from 'lucide-react';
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

const ICONS: Record<NewCharacter, LucideIcon> = {
  'triple-detector': ScanLine,
  'xy-ray': ScanEye,
  'general-radar': Radar,
  'walkie-talkies': Radio,
};

/**
 * A new character's card in the pick panel: its name and power; grayed with who took it once
 * taken. A button for the expert who picks, only to read for the others.
 */
export function CharacterPowerCard({
  character,
  takenBy,
  picked,
  enabled,
  onPick,
}: {
  character: NewCharacter;
  /** Who took it already, by name. */
  takenBy?: string;
  picked: boolean;
  enabled: boolean;
  onPick: () => void;
}) {
  const { t } = useTranslation('bomb-busters');
  const Icon = ICONS[character];
  const taken = takenBy !== undefined;
  return (
    <button
      type="button"
      data-testid={`pick-${character}`}
      data-taken={taken || undefined}
      aria-pressed={picked}
      disabled={taken || !enabled}
      onClick={onPick}
      className={`flex min-w-0 flex-col overflow-hidden rounded-lg border text-left disabled:cursor-default ${
        taken
          ? 'border-slate-300 bg-slate-200 opacity-60'
          : picked
            ? 'cursor-pointer border-bb-pointed bg-[#fff1eb] ring-1 ring-bb-pointed'
            : `border-slate-300 bg-white ${enabled ? 'cursor-pointer hover:bg-slate-50' : ''}`
      }`}
    >
      <span aria-hidden="true" className="h-1.5 w-full shrink-0" style={{ background: STRIPE }} />
      <span className="flex flex-col gap-0.5 px-2 py-1.5">
        <span className="flex items-center gap-1.5 text-[13px] leading-tight font-bold text-bb-ink">
          <Icon aria-hidden="true" className="size-4 shrink-0" />
          {t(`character.names.${character}`)}
        </span>
        {taken && (
          <span className="text-xs font-semibold text-bb-muted">
            {t('character.taken', { name: takenBy })}
          </span>
        )}
        <span className="text-xs leading-snug text-bb-muted">
          {t(`character.powers.${character}`)}
        </span>
      </span>
    </button>
  );
}

/**
 * A teammate's character card, small: facedown while nobody knows it (mission 34) and once used; before that, a new character's icon
 * (nothing for the Double Detector, which everyone starts with).
 */
export function CharacterMark({
  seat,
  name,
  character,
}: {
  seat: SeatId;
  name: string;
  character: Character | undefined;
}) {
  const { t } = useTranslation('bomb-busters');
  if (!character) return null;
  const { equipment, used, facedown } = character;
  if (facedown) {
    const label = t('character.facedown', { name });
    return (
      <span
        role="img"
        data-testid={`character-facedown-${seat}`}
        aria-label={label}
        title={label}
        className="inline-block h-4.5 w-3.5 shrink-0 rounded-[3px] border border-slate-400"
        style={{ background: BACK }}
      />
    );
  }
  if (!used) {
    if (equipment === 'none' || equipment === 'double-detector') return null;
    const Icon = ICONS[equipment];
    return (
      <span
        role="img"
        data-testid={`character-mark-${seat}`}
        data-character={equipment}
        aria-label={t('character.holds', { name, card: t(`character.names.${equipment}`) })}
        title={`${t(`character.names.${equipment}`)}: ${t(`character.powers.${equipment}`)}`}
        className="inline-flex size-6 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white text-bb-ink"
      >
        <Icon aria-hidden="true" className="size-4" />
      </span>
    );
  }
  return (
    <span
      role="img"
      data-testid={`detector-used-${seat}`}
      aria-label={t('character.used', { name })}
      title={
        equipment === 'none'
          ? t('character.detectorUsed')
          : t('character.usedShort', { card: t(`character.names.${equipment}`) })
      }
      className="inline-block h-4.5 w-3.5 shrink-0 rounded-[3px] border border-slate-400 opacity-80"
      style={{ background: BACK }}
    />
  );
}

/**
 * The player's own character card, small, as its power's toggle: the Double Detector (pressed, the
 * Dual Cut points at two wires of one teammate) or a new character (switched on in the Dual Cut, or
 * opening its flow); facedown (and disabled) once used this mission.
 */
export function CharacterToggle({
  seat,
  power,
  captain,
  used,
  on,
  enabled,
  onToggle,
}: {
  seat: SeatId;
  power: 'double-detector' | NewCharacter;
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
          <span className="text-[13px] font-bold text-bb-ink">{t(`character.names.${power}`)}</span>
          <span className="text-[11px] text-bb-muted">
            {on
              ? t(`character.on.${power}`)
              : t(captain ? 'character.captainCard' : 'character.card')}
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

// The mission picker shared by the lobby and the game-over dialog: the printed missions in
// recommended order, grouped Novice / Intermediate / Expert, then one group per box (9 to 19, 20 to 30, 31 to 42), none
// locked; a mission the table has too few players for (34 with 2) is off, with the reason.
// `won` marks the missions the player has won with a check (filled from the Mission record).
import {
  isMissionId,
  MAX_PLAYERS,
  minPlayersOf,
  MISSION_IDS,
  missionOf,
  type MissionId,
} from '@bomb-busters/rules';
import { useTranslation } from 'react-i18next';
import { missionTitle } from '../lib/text';

const GROUPS = [
  { id: 'novice', from: 1, to: 3 },
  { id: 'intermediate', from: 4, to: 7 },
  { id: 'expert', from: 8, to: 8 },
  { id: 'box1', from: 9, to: 19 },
  { id: 'box2', from: 20, to: 30 },
  { id: 'box3', from: 31, to: 42 },
] as const;

/** The missions a player may pick: the printed ones (not the development data). */
const MISSIONS = MISSION_IDS.map(missionOf).filter((m) => !m.development && m.card);

export function MissionPicker({
  id,
  value,
  players = MAX_PLAYERS,
  onChange,
  won,
}: {
  id: string;
  value: MissionId;
  /** How many players the table has: a mission for more of them cannot be picked. */
  players?: number;
  onChange(mission: MissionId): void;
  won?: ReadonlySet<MissionId>;
}) {
  const { t } = useTranslation('bomb-busters');
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {t('lobby.mission')}
      </label>
      <select
        id={id}
        className="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
        value={value}
        onChange={(e) => {
          if (isMissionId(e.target.value)) onChange(e.target.value);
        }}
      >
        {GROUPS.map((group) => {
          const missions = MISSIONS.filter(
            (m) => m.number !== null && m.number >= group.from && m.number <= group.to,
          );
          if (missions.length === 0) return null;
          return (
            <optgroup key={group.id} label={t(`lobby.group.${group.id}`)}>
              {missions.map((m) => {
                const needed = minPlayersOf(m.id);
                const name = t('lobby.missionOption', {
                  number: m.number,
                  title: missionTitle(m.id),
                });
                return (
                  <option key={m.id} value={m.id} disabled={players < needed}>
                    {won?.has(m.id) ? '✓ ' : ''}
                    {players < needed
                      ? t('lobby.missionNeeds', { mission: name, players: needed })
                      : name}
                  </option>
                );
              })}
            </optgroup>
          );
        })}
      </select>
      <p className="text-xs text-muted-foreground">{t('lobby.recommended')}</p>
    </div>
  );
}

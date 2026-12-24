// The mission picker shared by the lobby and the game-over dialog: the printed missions in
// recommended order, grouped Novice / Intermediate / Expert, Box (9 to 19) and Box 2 (20 to 30), none locked.
// `won` marks the missions the player has won with a check (filled from the Mission record).
import { isMissionId, MISSION_IDS, missionOf, type MissionId } from '@bomb-busters/rules';
import { useTranslation } from 'react-i18next';
import { missionTitle } from '../lib/text';

const GROUPS = [
  { id: 'novice', from: 1, to: 3 },
  { id: 'intermediate', from: 4, to: 7 },
  { id: 'expert', from: 8, to: 8 },
  { id: 'box1', from: 9, to: 19 },
  { id: 'box2', from: 20, to: 30 },
] as const;

/** The missions a player may pick: the printed ones (not the development data). */
const MISSIONS = MISSION_IDS.map(missionOf).filter((m) => !m.development && m.card);

export function MissionPicker({
  id,
  value,
  onChange,
  won,
}: {
  id: string;
  value: MissionId;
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
              {missions.map((m) => (
                <option key={m.id} value={m.id}>
                  {won?.has(m.id) ? '✓ ' : ''}
                  {t('lobby.missionOption', { number: m.number, title: missionTitle(m.id) })}
                </option>
              ))}
            </optgroup>
          );
        })}
      </select>
      <p className="text-xs text-muted-foreground">{t('lobby.recommended')}</p>
    </div>
  );
}

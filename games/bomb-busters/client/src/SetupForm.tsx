// The lobby's options: the number of players (2 to 5) and a plain select of the missions written
// so far. The platform page around it holds the name field and the "Create a game" button.
import { isMissionId, MAX_PLAYERS, MIN_PLAYERS, MISSION_IDS, missionOf } from '@bomb-busters/rules';
import { Button } from '@platform/ui/components/button';
import { ButtonGroup } from '@platform/ui/components/button-group';
import type { SetupFormProps } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';
import { DEFAULT_SETUP, type BombBustersLobby } from './setup';

const COUNTS = Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => MIN_PLAYERS + i);

/** The missions a player may pick: the printed ones (not the development data). */
const MISSIONS = MISSION_IDS.map(missionOf).filter((m) => !m.development && m.card);

export function SetupForm({ value, onChange }: SetupFormProps<BombBustersLobby>) {
  const { t } = useTranslation('bomb-busters');
  const players = value.players ?? DEFAULT_SETUP.players;
  const mission = value.mission ?? DEFAULT_SETUP.mission;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <p id="bomb-busters-players" className="text-sm font-medium">
          {t('lobby.players')}
        </p>
        <ButtonGroup role="radiogroup" aria-labelledby="bomb-busters-players">
          {COUNTS.map((count) => (
            <Button
              key={count}
              type="button"
              role="radio"
              aria-checked={players === count}
              variant={players === count ? 'default' : 'outline'}
              size="sm"
              className="min-w-12 px-4"
              onClick={() => onChange({ ...value, players: count })}
            >
              <span className="[text-box:trim-both_cap_alphabetic]">{count}</span>
            </Button>
          ))}
        </ButtonGroup>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="bomb-busters-mission" className="text-sm font-medium">
          {t('lobby.mission')}
        </label>
        <select
          id="bomb-busters-mission"
          className="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
          value={mission}
          onChange={(e) => {
            if (isMissionId(e.target.value)) onChange({ ...value, mission: e.target.value });
          }}
        >
          {MISSIONS.map((m) => (
            <option key={m.id} value={m.id}>
              {t('lobby.missionOption', { number: m.number, title: m.card?.title })}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

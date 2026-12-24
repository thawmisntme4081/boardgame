// The lobby's options: the number of players (2 to 5) and the mission picker (grouped, in the
// recommended order, nothing locked). The platform page around it holds the name field and the "Create a game" button.
import { MAX_PLAYERS, MIN_PLAYERS, minPlayersOf, type MissionId } from '@bomb-busters/rules';
import { Button } from '@platform/ui/components/button';
import { ButtonGroup } from '@platform/ui/components/button-group';
import type { SetupFormProps } from '@platform/ui/game';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { MissionPicker } from './components/MissionPicker';
import { wonMissions } from './lib/record';
import { DEFAULT_SETUP, type BombBustersLobby } from './setup';
import { useBombBusters } from './store';

const COUNTS = Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => MIN_PLAYERS + i);

/**
 * The check marks on won missions come from the player's Mission record, loaded when the lobby
 * opens (the account's when signed in, else this device's); `won` replaces it (tests).
 */
export function SetupForm({
  value,
  onChange,
  won,
}: SetupFormProps<BombBustersLobby> & { won?: ReadonlySet<MissionId> }) {
  const { t } = useTranslation('bomb-busters');
  const records = useBombBusters((s) => s.records);
  const syncRecords = useBombBusters((s) => s.syncRecords);
  useEffect(() => void syncRecords(), [syncRecords]);
  const recorded = useMemo(() => wonMissions(records), [records]);
  const players = value.players ?? DEFAULT_SETUP.players;
  const mission = value.mission ?? DEFAULT_SETUP.mission;
  // Too few players for the mission picked (34 with 2, Q129): the pick goes back to the first one.
  const setPlayers = (count: number) =>
    onChange({
      ...value,
      players: count,
      ...(count < minPlayersOf(mission) && { mission: DEFAULT_SETUP.mission }),
    });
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
              onClick={() => setPlayers(count)}
            >
              <span className="[text-box:trim-both_cap_alphabetic]">{count}</span>
            </Button>
          ))}
        </ButtonGroup>
      </div>
      <MissionPicker
        id="bomb-busters-mission"
        value={mission}
        players={players}
        won={won ?? recorded}
        onChange={(next) => onChange({ ...value, mission: next })}
      />
    </div>
  );
}

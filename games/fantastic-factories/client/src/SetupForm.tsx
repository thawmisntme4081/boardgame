// The lobby's options: the number of players only (more options come in Fantastic Factories 06).
// The platform page around it holds the name field and the "Create a game" button.
import { MAX_PLAYERS, MIN_PLAYERS } from '@factories/rules';
import type { FactoriesLobby } from '@factories/rules/definition';
import { Button } from '@platform/ui/components/button';
import { ButtonGroup } from '@platform/ui/components/button-group';
import type { SetupFormProps } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';
import { DEFAULT_SETUP } from './setup';

const COUNTS = Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => MIN_PLAYERS + i);

export function SetupForm({ value, onChange }: SetupFormProps<FactoriesLobby>) {
  const { t } = useTranslation('fantastic-factories');
  const players = value.players ?? DEFAULT_SETUP.players;
  return (
    <div className="flex flex-col gap-2">
      <p id="factories-players" className="text-sm font-medium">
        {t('lobby.players')}
      </p>
      <ButtonGroup role="radiogroup" aria-labelledby="factories-players">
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
  );
}

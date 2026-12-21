// The lobby's options: who the opponent is (other players, or The Machine alone) and then the
// number of players, or The Machine's difficulty. A solo game has one seat, so the number of
// players is hidden then. The platform page around it holds the name field and the "Create a
// game" button.
import { DIFFICULTIES, MAX_PLAYERS, MIN_PLAYERS, type Difficulty } from '@factories/rules';
import type { FactoriesLobby } from '@factories/rules/definition';
import { Button } from '@platform/ui/components/button';
import { ButtonGroup } from '@platform/ui/components/button-group';
import type { SetupFormProps } from '@platform/ui/game';
import { useTranslation } from 'react-i18next';
import { DEFAULT_SETUP } from './setup';

const COUNTS = Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => MIN_PLAYERS + i);
const DEFAULT_DIFFICULTY: Difficulty = 'easy';

function Choice({
  selected,
  onClick,
  className = 'min-w-12 px-4',
  children,
}: {
  selected: boolean;
  onClick: () => void;
  className?: string;
  children: string | number;
}) {
  return (
    <Button
      type="button"
      role="radio"
      aria-checked={selected}
      variant={selected ? 'default' : 'outline'}
      size="sm"
      className={className}
      onClick={onClick}
    >
      <span className="[text-box:trim-both_cap_alphabetic]">{children}</span>
    </Button>
  );
}

export function SetupForm({ value, onChange }: SetupFormProps<FactoriesLobby>) {
  const { t } = useTranslation('fantastic-factories');
  const players = value.players ?? DEFAULT_SETUP.players;
  const { solo } = value;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <p id="factories-mode" className="text-sm font-medium">
          {t('lobby.mode')}
        </p>
        <ButtonGroup role="radiogroup" aria-labelledby="factories-mode">
          <Choice selected={!solo} className="px-4" onClick={() => onChange({ players })}>
            {t('lobby.withPlayers')}
          </Choice>
          <Choice
            selected={!!solo}
            className="px-4"
            onClick={() => onChange({ solo: solo ?? DEFAULT_DIFFICULTY })}
          >
            {t('lobby.solo')}
          </Choice>
        </ButtonGroup>
      </div>
      {solo ? (
        <div className="flex flex-col gap-2">
          <p id="factories-difficulty" className="text-sm font-medium">
            {t('lobby.difficulty')}
          </p>
          <ButtonGroup role="radiogroup" aria-labelledby="factories-difficulty">
            {DIFFICULTIES.map((difficulty) => (
              <Choice
                key={difficulty}
                selected={solo === difficulty}
                className="px-4"
                onClick={() => onChange({ solo: difficulty })}
              >
                {t(`lobby.difficulties.${difficulty}`)}
              </Choice>
            ))}
          </ButtonGroup>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p id="factories-players" className="text-sm font-medium">
            {t('lobby.players')}
          </p>
          <ButtonGroup role="radiogroup" aria-labelledby="factories-players">
            {COUNTS.map((count) => (
              <Choice
                key={count}
                selected={players === count}
                onClick={() => onChange({ players: count })}
              >
                {count}
              </Choice>
            ))}
          </ButtonGroup>
        </div>
      )}
    </div>
  );
}

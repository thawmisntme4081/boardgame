import { MIN_PLAYERS } from '@factories/rules';
import type { FactoriesLobby } from '@factories/rules/definition';

/** The lobby's starting choice for a new game: the fewest players. */
export const DEFAULT_SETUP: FactoriesLobby = { players: MIN_PLAYERS };

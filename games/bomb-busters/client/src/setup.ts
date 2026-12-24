import { MIN_PLAYERS, type MissionId } from '@bomb-busters/rules';

/** What the lobby may choose (the shape of the server's lobby schema; both parts optional). */
export interface BombBustersLobby {
  players?: number;
  mission?: MissionId;
}

/**
 * The lobby's starting choice for a new game: the fewest players and mission 1, the first one
 * the lobby's select lists (the rules' `DEFAULT_MISSION` is the development mission, not listed).
 */
export const DEFAULT_SETUP: Required<BombBustersLobby> = { players: MIN_PLAYERS, mission: 'm1' };

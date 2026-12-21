// The platform shell's services (moves, rematch, leave), handed over when the game's module
// loads. The game never talks to the socket itself.
import type { BombBustersMove } from '@bomb-busters/rules';
import type { PlatformApi } from '@platform/ui/game';
import type { BombBustersLobby } from './setup';

let api: PlatformApi<BombBustersMove, BombBustersLobby> | null = null;

export function connectPlatform(platform: PlatformApi<BombBustersMove, BombBustersLobby>): void {
  api = platform;
}

export function platform(): PlatformApi<BombBustersMove, BombBustersLobby> {
  if (!api) throw new Error('Bomb Busters used before the platform connected it');
  return api;
}

/** Whether the player is signed in (false before the platform connected, as in unit tests). */
export const signedIn = (): boolean => api?.signedIn() ?? false;

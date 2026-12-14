// The platform shell's services (moves, rematch, leave), handed over when the game's module
// loads. The game never talks to the socket itself.
import type { FactoriesLobby, FactoriesMove } from '@factories/rules/definition';
import type { PlatformApi } from '@platform/ui/game';

let api: PlatformApi<FactoriesMove, FactoriesLobby> | null = null;

export function connectPlatform(platform: PlatformApi<FactoriesMove, FactoriesLobby>): void {
  api = platform;
}

export function platform(): PlatformApi<FactoriesMove, FactoriesLobby> {
  if (!api) throw new Error('Fantastic Factories used before the platform connected it');
  return api;
}

import type { FactoriesMove } from '@factories/rules/definition';
import type { FactoriesView } from '@factories/rules';
import { create } from 'zustand';
import { platform } from './platform';

/**
 * Fantastic Factories' own UI state, next to the platform's store (connection, session, the
 * latest view and presence). Nothing here decides a rule: moves are checked with the shared
 * `canActInView` and applied only by the server.
 */
export interface FactoriesStore {
  /** What the player picked in the board's selects, by field (`build:card`, `hire:2:discard`…). */
  choices: Record<string, string>;
  choose: (field: string, value: string) => void;
  /** A move is on its way: the board sends nothing else until the server answered. */
  busy: boolean;
  /** Sends a move through the platform, one at a time. */
  send: (move: FactoriesMove) => Promise<void>;
  /**
   * Follows the platform's view: the picks are forgotten once the player's own hand, resources,
   * dice or compound change (they may no longer fit), never because of another player's move.
   */
  onView: (view: FactoriesView, before: FactoriesView | null) => void;
  reset: () => void;
}

/** What the player's picks depend on: their own part of the table. */
function ownKey(view: FactoriesView | null): string | null {
  if (!view || view.phase === 'waiting' || !view.you) return null;
  return JSON.stringify([
    view.phase,
    view.round,
    view.market,
    view.marketplace,
    view.hands[view.you],
    view.players[view.you],
  ]);
}

export const useFactories = create<FactoriesStore>((set, get) => ({
  choices: {},
  choose: (field, value) => set((s) => ({ choices: { ...s.choices, [field]: value } })),
  busy: false,
  send: async (move) => {
    if (get().busy) return;
    set({ busy: true });
    try {
      await platform().send(move);
    } finally {
      set({ busy: false });
    }
  },
  onView: (view, before) => {
    if (ownKey(view) !== ownKey(before)) set({ choices: {} });
  },
  reset: () => set({ choices: {}, busy: false }),
}));

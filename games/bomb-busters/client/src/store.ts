import type { BombBustersMove, BombBustersView } from '@bomb-busters/rules';
import { create } from 'zustand';
import { platform } from './platform';

/**
 * Bomb Busters' own UI state, next to the platform's store (connection, session, the latest view
 * and presence). Nothing here decides a rule: moves are checked with the shared `canActInView`
 * and applied only by the server.
 */
export interface BombBustersStore {
  /** What the player picked on the board, by field (`target`, `value`, `own`, `info`). */
  choices: Record<string, string>;
  choose: (field: string, value: string | null) => void;
  /** A move is on its way: the board sends nothing else until the server answered. */
  busy: boolean;
  /** Sends a move through the platform, one at a time; the picks clear once it was accepted. */
  send: (move: BombBustersMove) => Promise<boolean>;
  /** Follows the platform's view: picks are forgotten when a new mission starts. */
  onView: (view: BombBustersView, before: BombBustersView | null) => void;
  reset: () => void;
}

export const useBombBusters = create<BombBustersStore>((set, get) => ({
  choices: {},
  choose: (field, value) =>
    set((s) => {
      const choices = { ...s.choices };
      if (value === null) delete choices[field];
      else choices[field] = value;
      return { choices };
    }),
  busy: false,
  send: async (move) => {
    if (get().busy) return false;
    set({ busy: true });
    try {
      const ok = await platform().send(move);
      if (ok) set({ choices: {} });
      return ok;
    } finally {
      set({ busy: false });
    }
  },
  onView: (view, before) => {
    // Another mission (or the first deal), another turn or phase: old picks no longer fit.
    if (
      view.phase === 'waiting' ||
      !before ||
      before.phase === 'waiting' ||
      before.phase !== view.phase ||
      before.turn !== view.turn
    ) {
      set({ choices: {} });
    }
  },
  reset: () => set({ choices: {}, busy: false }),
}));

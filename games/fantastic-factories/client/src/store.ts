import type { FactoriesMove } from '@factories/rules/definition';
import type { FactoriesView } from '@factories/rules';
import { create } from 'zustand';
import { platform } from './platform';

/**
 * Fantastic Factories' own UI state, next to the platform's store (connection, session, the
 * latest view and presence). Nothing here decides a rule: moves are checked with the shared
 * `canActInView` and applied only by the server.
 */
export type Gain = Record<'metal' | 'energy' | 'goods' | 'cards', number>;

/** What `view` holds that `before` did not, within one work phase; `null` when nothing. */
function gainOf(before: FactoriesView | null, view: FactoriesView): Gain | null {
  if (!before || before.phase !== 'work' || view.phase !== 'work' || !view.you) return null;
  if (before.round !== view.round || before.you !== view.you) return null;
  const was = before.players[view.you];
  const is = view.players[view.you];
  if (!was || !is) return null;
  const held = before.hands[view.you] ?? [];
  const gain: Gain = {
    metal: Math.max(0, is.metal - was.metal),
    energy: Math.max(0, is.energy - was.energy),
    goods: Math.max(0, is.goods - was.goods),
    cards: (view.hands[view.you] ?? []).filter((card) => !held.includes(card)).length,
  };
  return Object.values(gain).some((n) => n > 0) ? gain : null;
}

export interface FactoriesStore {
  /** What the player picked on the board, by field (`die`, `build:card`, `market:pick`…). */
  choices: Record<string, string>;
  choose: (field: string, value: string) => void;
  /** What the player's last change brought them in the work phase, for the message line. */
  lastGain: Gain | null;
  /** The marketplace is shown in the work phase (hidden unless asked for). */
  marketShown: boolean;
  toggleMarket: () => void;
  /** The Engineer hire whose box this player closed. */
  engineerClosed: string | null;
  closeEngineer: (hire: string) => void;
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
  lastGain: null,
  marketShown: false,
  toggleMarket: () => set((s) => ({ marketShown: !s.marketShown })),
  engineerClosed: null,
  closeEngineer: (hire) => set({ engineerClosed: hire }),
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
    // No hire this round (also a new game): forget the closed one.
    if (view.phase === 'waiting' || !view.engineer) set({ engineerClosed: null });
    if (ownKey(view) !== ownKey(before)) set({ choices: {}, lastGain: gainOf(before, view) });
  },
  reset: () =>
    set({ choices: {}, lastGain: null, marketShown: false, engineerClosed: null, busy: false }),
}));

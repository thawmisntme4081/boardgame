import type { BombBustersMove, BombBustersView } from '@bomb-busters/rules';
import type { SeatPresence } from '@platform/ui/game';
import { toast } from 'sonner';
import { create } from 'zustand';
import { t } from './i18n';
import { seatName } from './lib/text';
import { platform } from './platform';

/**
 * Bomb Busters' own UI state, next to the platform's store (connection, session, the latest view
 * and presence). Nothing here decides a rule: moves are checked with the shared `canActInView`
 * and applied only by the server.
 */
export interface BombBustersStore {
  /**
   * What the player picked on the board, by field (`target`, `value`, `own`, `info`; with the
   * Double Detector toggled on, `detector` and the `second` wire pointed at).
   */
  choices: Record<string, string>;
  choose: (field: string, value: string | null) => void;
  /** A move is on its way: the board sends nothing else until the server answered. */
  busy: boolean;
  /** Sends a move through the platform, one at a time; the picks clear once it was accepted. */
  send: (move: BombBustersMove) => Promise<boolean>;
  /**
   * Follows the platform's view: picks are forgotten when a new mission starts; a teammate's
   * Double Detector shows as a toast (asking the teammate whose wires it points at to answer).
   */
  onView: (
    view: BombBustersView,
    before: BombBustersView | null,
    presence?: SeatPresence | null,
  ) => void;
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
  onView: (view, before, presence = null) => {
    detectorToast(view, before, presence);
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

/** A toast for a Double Detector someone else just used (the card turned facedown). */
function detectorToast(
  view: BombBustersView,
  before: BombBustersView | null,
  presence: SeatPresence | null,
): void {
  if (view.phase === 'waiting' || !before || before.phase === 'waiting') return;
  if (before.mission !== view.mission || before.captain !== view.captain) return;
  for (const seat of view.seats) {
    if (seat === view.you || before.characters[seat]?.used !== false) continue;
    if (!view.characters[seat]?.used) continue;
    const name = seatName(presence, seat);
    toast.message(
      view.pending?.by === seat && view.pending.seat === view.you
        ? t('toast.detectorAsk', { name })
        : t('toast.detector', { name }),
    );
  }
}

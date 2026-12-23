import {
  EQUIPMENT,
  FALSE_BOTTOM,
  boardCardOf,
  isMissionRecord,
  type BombBustersMove,
  type BombBustersView,
  type DetectorKind,
  type EquipmentLogEntry,
  type SeatId,
  type TableView,
} from '@bomb-busters/rules';
import type { SeatPresence } from '@platform/ui/game';
import { toast } from 'sonner';
import { create } from 'zustand';
import { NS, t } from './i18n';
import type { Flow } from './lib/equipment';
import { clearRecords, loadRecords, recordFor, saveRecord, type MissionRecord } from './lib/record';
import { firstOwnOf } from './lib/picks';
import { seatName, wireLabel } from './lib/text';
import { platform, signedIn } from './platform';

/**
 * Bomb Busters' own UI state, next to the platform's store (connection, session, the latest view
 * and presence). Nothing here decides a rule: moves are checked with the shared `canActInView`
 * and applied only by the server.
 */
export interface BombBustersStore {
  /**
   * What the player picked on the board, by field (`target`, `value`, `own`, `info`; with a
   * detector on, `detector` and the `second` / `third` wires pointed at; with the X or Y Ray,
   * `ray`, `rayValue`, `rayOwn`; `swap` for the Walkie-Talkies' answer). See `lib/picks.ts`.
   */
  choices: Record<string, string>;
  choose: (field: string, value: string | null) => void;
  /**
   * Switches a detector on in the Dual Cut (the Double Detector of the character card, the Triple
   * or Super Detector), or off when it is on; the wires pointed at after the first are forgotten.
   */
  toggleDetector: (detector: DetectorKind) => void;
  /** Switches the X or Y Ray on or off in the Dual Cut. */
  toggleRay: () => void;
  /** An Equipment card being used (outside a Dual Cut), with its choices so far. */
  flow: Flow | null;
  setFlow: (flow: Flow | null) => void;
  /** A move is on its way: the board sends nothing else until the server answered. */
  busy: boolean;
  /** Sends a move through the platform, one at a time; the picks clear once it was accepted. */
  send: (move: BombBustersMove) => Promise<boolean>;
  /**
   * The connection dropped since the last view: the next view only catches up, so it shows no
   * toast (the board reports it, `setStale`).
   */
  stale: boolean;
  setStale: () => void;
  /**
   * When the mission timer runs out on this device's clock (the view's time left added to the
   * moment the view arrived), or `null` while it does not run: display only, the server decides.
   */
  timerDeadline: number | null;
  /**
   * Follows the platform's view: picks are forgotten when a new mission starts; what others did
   * shows as toasts (a teammate's Double Detector, the Equipment cards used and unlocked, a
   * Walkie-Talkies offer), never for the view a reconnect brings.
   */
  onView: (
    view: BombBustersView,
    before: BombBustersView | null,
    presence?: SeatPresence | null,
  ) => void;
  reset: () => void;
  /** The Mission record shown: the account's (from the server) when signed in, else the device's; newest first. */
  records: MissionRecord[];
  /**
   * Loads the right Mission record: signed in, the device's missions from before go to the
   * account first (the device's copy is cleared once the server has them), then the account's
   * record; signed out, the device's.
   */
  syncRecords: () => Promise<void>;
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
  toggleDetector: (detector) =>
    set((s) => {
      const choices = { ...s.choices };
      const on = choices.detector;
      for (const field of ['detector', 'second', 'third']) delete choices[field];
      return { choices: on === detector ? choices : { ...choices, detector } };
    }),
  toggleRay: () =>
    set((s) => {
      const choices = { ...s.choices };
      const on = !!choices.ray;
      for (const field of ['ray', 'rayValue', 'rayOwn']) delete choices[field];
      return { choices: on ? choices : { ...choices, ray: '1' } };
    }),
  flow: null,
  setFlow: (flow) => set({ flow }),
  busy: false,
  send: async (move) => {
    if (get().busy) return false;
    set({ busy: true });
    try {
      const ok = await platform().send(move);
      if (ok) set({ choices: {}, flow: null });
      return ok;
    } finally {
      set({ busy: false });
    }
  },
  stale: false,
  timerDeadline: null,
  setStale: () => {
    if (!get().stale) set({ stale: true });
  },
  onView: (view, before, presence = null) => {
    const live = !get().stale;
    const timer = view.phase === 'waiting' ? undefined : view.missionData.timer;
    set({ timerDeadline: timer?.running ? Date.now() + timer.leftMs : null });
    if (!live) set({ stale: false });
    // A mission that just ended goes into the Mission record (once): signed in, the server wrote
    // the account's entry before this view was sent; a guest keeps it on this device.
    const record = recordFor(before, view, presence, Date.now());
    if (record && signedIn()) void get().syncRecords();
    else if (record) set({ records: saveRecord(record) });
    const sameMission =
      view.phase !== 'waiting' &&
      !!before &&
      before.phase !== 'waiting' &&
      before.mission === view.mission &&
      before.captain === view.captain;
    if (live && sameMission) {
      detectorToast(view, before, presence);
      equipmentToasts(view, before, presence);
    }
    // Another mission (or the first deal), another turn or phase: old picks no longer fit.
    if (
      view.phase === 'waiting' ||
      !before ||
      before.phase === 'waiting' ||
      before.phase !== view.phase ||
      before.turn !== view.turn
    ) {
      const flow = get().flow;
      // An "any time" card may still be used whoever's turn it is, in the same mission.
      const keep =
        sameMission &&
        flow &&
        EQUIPMENT[flow.card].moment === 'any-time' &&
        view.phase === 'playing';
      set({ choices: {}, flow: keep ? flow : null });
    } else if (sameMission) {
      forgetMoved(view, before);
    }
    // Mission 18: the player indicated cuts the turn's value, so it is named for them.
    const radar = view.phase === 'waiting' ? undefined : view.missionData['bat-radar'];
    if (
      view.phase === 'playing' &&
      view.you &&
      view.turn === view.you &&
      radar?.indicated &&
      radar.card !== null &&
      !get().choices.value
    ) {
      const own = firstOwnOf(view, view.you, radar.card);
      if (own) set({ choices: { ...get().choices, value: String(radar.card), own } });
    }
    // A card used meanwhile (by anyone) ends its flow.
    const flow = get().flow;
    if (
      flow &&
      view.phase !== 'waiting' &&
      !view.equipment.some((card) => card.id === flow.card && !card.used)
    ) {
      set({ flow: null });
    }
  },
  reset: () => set({ choices: {}, flow: null, busy: false, stale: false, timerDeadline: null }),
  records: loadRecords(),
  syncRecords: async () => {
    if (!signedIn()) return void set({ records: loadRecords() });
    // First time signed in on this device: its missions go to the account, then the copy goes.
    const local = loadRecords();
    if (local.length > 0 && (await platform().importFlightLog(NS, local))) clearRecords();
    const records = await platform().flightLog(NS);
    if (records && signedIn()) set({ records: records.filter(isMissionRecord) });
  },
}));

/** The new entries of the Equipment log, when `view` follows `before`. */
const newEntries = (view: TableView, before: TableView): EquipmentLogEntry[] =>
  view.equipmentLog.length > before.equipmentLog.length
    ? view.equipmentLog.slice(before.equipmentLog.length)
    : [];

/**
 * After a Walkie-Talkies swap the wires of both stands moved: the picks that name a wire on
 * either stand (and the flow's wires) are forgotten.
 */
function forgetMoved(view: TableView, before: TableView): void {
  const stands = newEntries(view, before).flatMap((entry) =>
    entry.card === 'walkie-talkies'
      ? [entry.gave.from, entry.got.from].map((id) => id.slice(0, id.lastIndexOf(':') + 1))
      : [],
  );
  if (stands.length === 0) return;
  const moved = (value: string) => stands.some((prefix) => value.startsWith(prefix));
  const { choices, flow } = useBombBusters.getState();
  const kept = Object.fromEntries(Object.entries(choices).filter(([, value]) => !moved(value)));
  useBombBusters.setState({
    choices: kept,
    flow: flow && { ...flow, wires: flow.wires.filter((wire) => !moved(wire)) },
  });
}

/** A toast for a Double Detector someone else just used (the card turned facedown). */
function detectorToast(view: TableView, before: TableView, presence: SeatPresence | null): void {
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

/** The General Radar's answers in words: who said yes (by stand with 2), who said no. */
export function radarAnswers(
  view: TableView,
  presence: SeatPresence | null,
  answers: Partial<Record<SeatId, boolean[]>>,
): { yes: string[]; no: string[] } {
  const yes: string[] = [];
  const no: string[] = [];
  for (const seat of view.seats) {
    const stands = answers[seat] ?? [];
    const name = seatName(presence, seat);
    stands.forEach((answer, s) => {
      const who = stands.length > 1 ? t('equipment.radarStand', { name, stand: s + 1 }) : name;
      (answer ? yes : no).push(who);
    });
  }
  return { yes, no };
}

/** One Equipment log entry in words (the toast every other player sees). */
export function logLine(
  view: TableView,
  presence: SeatPresence | null,
  entry: EquipmentLogEntry,
): string {
  const name = seatName(presence, entry.seat);
  const wire = (id: string) => wireLabel(view, presence, id);
  switch (entry.card) {
    case 'label-not-equal':
    case 'label-equal':
      return t(`toast.log.${entry.card}`, {
        name,
        first: wire(entry.wires[0]),
        second: wire(entry.wires[1]),
      });
    case 'post-it':
      return t('toast.log.post-it', { name, wire: wire(entry.wire) });
    case 'emergency-batteries':
      return t('toast.log.emergency-batteries', {
        name,
        names: entry.characters.map((seat) => seatName(presence, seat)).join(t('actions.and')),
      });
    case 'coffee-mug':
      return t('toast.log.coffee-mug', { name, next: seatName(presence, entry.next) });
    case 'walkie-talkies':
      return t('toast.log.walkie-talkies', {
        name,
        with: seatName(presence, entry.with),
        gaveFrom: wire(entry.gave.from),
        gaveTo: wire(entry.gave.to),
        gotFrom: wire(entry.got.from),
        gotTo: wire(entry.got.to),
      });
    case 'general-radar': {
      const { yes, no } = radarAnswers(view, presence, entry.answers);
      const none = t('equipment.radarNobody');
      return t('toast.log.general-radar', {
        name,
        value: entry.value,
        answers: `${t('equipment.radarYes', { list: yes.join(', ') || none })}. ${t(
          'equipment.radarNo',
          { list: no.join(', ') || none },
        )}.`,
      });
    }
    case 'false-bottom':
      return t('toast.log.false-bottom', {
        name,
        cards: entry.added.map((id) => t(`equipment.names.${id}`)).join(t('actions.and')),
      });
    default:
      return t(`toast.log.${entry.card}`, { name });
  }
}

/**
 * Toasts for what the Equipment did since the last view: each card used by someone else (the
 * General Radar's answers for everyone), each card just unlocked, a Walkie-Talkies offer.
 */
function equipmentToasts(view: TableView, before: TableView, presence: SeatPresence | null): void {
  for (const entry of newEntries(view, before)) {
    if (entry.seat === view.you && entry.card !== 'general-radar' && entry.card !== 'false-bottom')
      continue;
    const pending = view.pending;
    const asked =
      (entry.card === 'triple-detector' || entry.card === 'super-detector') &&
      pending?.kind === 'detector' &&
      pending.by === entry.seat &&
      pending.seat === view.you;
    if (asked) {
      const detector = t(`detectors.${pending.detector ?? 'ray'}`);
      toast.message(t('toast.equipmentAsk', { name: seatName(presence, entry.seat), detector }));
    } else {
      toast.message(logLine(view, presence, entry), {
        duration: entry.card === 'general-radar' ? 10000 : undefined,
      });
    }
  }
  for (const card of view.equipment) {
    const was = before.equipment.find((other) => other.id === card.id);
    if (card.unlocked && was && !was.unlocked && card.id !== FALSE_BOTTOM) {
      toast.message(
        t('toast.unlocked', {
          n: boardCardOf(card.id).value,
          card: t(`equipment.names.${card.id}`),
        }),
      );
    }
  }
  for (const card of view.equipment) {
    const was = before.equipment.find((other) => other.id === card.id);
    if (card.number?.discarded && was?.number && !was.number.discarded) {
      toast.message(t('toast.numberDiscarded', { value: card.number.value }));
    }
  }
  const flips = view.missionData['facedown-equipment']?.log ?? [];
  const seenFlips = before.missionData['facedown-equipment']?.log.length ?? flips.length;
  for (const event of flips.slice(seenFlips)) {
    toast.message(
      event.kind === 'flip'
        ? t('toast.flip', {
            name: seatName(presence, event.seat),
            number: event.number,
            card: t(`equipment.names.${event.card}`),
          })
        : t('toast.discardNumber', { number: event.number }),
    );
  }
  const swap = view.pending?.kind === 'swap' ? view.pending : null;
  if (swap && before.pending?.kind !== 'swap' && swap.by !== view.you) {
    const name = seatName(presence, swap.by);
    toast.message(
      swap.seat === view.you
        ? t('toast.swapAsk', { name })
        : t('toast.swapOffer', { name, with: seatName(presence, swap.seat) }),
    );
  }
}

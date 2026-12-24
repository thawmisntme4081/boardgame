import {
  CIRCUS_CUES,
  FALSE_BOTTOM,
  boardCardOf,
  isMissionRecord,
  isSignalMove,
  speedValues,
  yellowShotDue,
  type BombBustersMove,
  type BombBustersView,
  type DetectorKind,
  type EquipmentLogEntry,
  type SeatId,
  type SpeedPing,
  type TableView,
} from '@bomb-busters/rules';
import type { SeatPresence } from '@platform/ui/game';
import { toast } from 'sonner';
import { create } from 'zustand';
import { NS, t } from './i18n';
import { newResults, resultLine } from './lib/circus';
import { foundLine } from './lib/weakestLink';
import { newReplacements, replacementLine } from './lib/constraints';
import { flowMoment, flowReady, type Flow } from './lib/equipment';
import { clearRecords, loadRecords, recordFor, saveRecord, type MissionRecord } from './lib/record';
import { firstOwnOf } from './lib/picks';
import { stopToast } from './lib/speed';
import { detectorLabel, namedLabel, seatName, wireLabel } from './lib/text';
import { platform, signedIn } from './platform';

/** How long the mute expert's signal stays on the board (ms). */
export const SIGNAL_MS = 3_000;

/**
 * Bomb Busters' own UI state, next to the platform's store (connection, session, the latest view
 * and presence). Nothing here decides a rule: moves are checked with the shared `canActInView`
 * and applied only by the server.
 */
export interface BombBustersStore {
  /**
   * What the player picked on the board, by field (`target`, `value`, `own`, `info`; with a
   * detector on, `detector` and the `second` / `third` wires pointed at; with the X or Y Ray,
   * `ray`, `rayValue`, `rayOwn`; `swap` for the Walkie-Talkies' answer; `signal` while the mute expert points). See `lib/picks.ts`.
   */
  choices: Record<string, string>;
  choose: (field: string, value: string | null) => void;
  /**
   * Switches a detector on in the Dual Cut (the Double Detector of the character card, the Triple
   * or Super Detector; `personal`: the player's own character card, missions 31 on), or off when it
   * is on; the wires pointed at after the first are forgotten.
   */
  toggleDetector: (detector: DetectorKind, personal?: boolean) => void;
  /** Switches the X or Y Ray (the Equipment card, or the player's own) on or off in the Dual Cut. */
  toggleRay: (personal?: boolean) => void;
  /** An Equipment card being used (outside a Dual Cut), with its choices so far. */
  flow: Flow | null;
  setFlow: (flow: Flow | null) => void;
  /** The mute expert's signal just made (mission 30), shown for `SIGNAL_MS`; never an old one. */
  signal: SpeedPing | null;
  /** A move is on its way: the board sends nothing else until the server answered. */
  busy: boolean;
  /** Sends a move through the platform, one at a time; the picks clear once it was accepted (a
   * signal or a report of mission 30 leaves them: it is no action). */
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
  /** The same for the next step of mission 30 ("Go", the next stop or the end). */
  speedDeadline: number | null;
  /**
   * Follows the platform's view: picks are forgotten when a new mission starts; what others did
   * shows as toasts (a teammate's Double Detector, the Equipment cards used and unlocked, a
   * Walkie-Talkies offer, mission 30's stops, a Constraint card replaced or turned facedown, the weakest link stuck, a turn skipped, mission 42's events), never for the view a reconnect brings.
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
  toggleDetector: (detector, personal = false) =>
    set((s) => {
      const choices = { ...s.choices };
      const on = choices.detector === detector && !!choices.personal === personal;
      for (const field of ['detector', 'personal', 'second', 'third']) delete choices[field];
      return {
        choices: on ? choices : { ...choices, detector, ...(personal && { personal: '1' }) },
      };
    }),
  toggleRay: (personal = false) =>
    set((s) => {
      const choices = { ...s.choices };
      const on = !!choices.ray && !!choices.rayPersonal === personal;
      for (const field of ['ray', 'rayPersonal', 'rayValue', 'rayOwn']) delete choices[field];
      return {
        choices: on ? choices : { ...choices, ray: '1', ...(personal && { rayPersonal: '1' }) },
      };
    }),
  flow: null,
  setFlow: (flow) => set({ flow }),
  signal: null,
  busy: false,
  send: async (move) => {
    if (get().busy) return false;
    set({ busy: true });
    try {
      const ok = await platform().send(move);
      if (ok && isSignalMove(move)) get().choose('signal', null);
      else if (ok) set({ choices: {}, flow: null });
      return ok;
    } finally {
      set({ busy: false });
    }
  },
  stale: false,
  timerDeadline: null,
  speedDeadline: null,
  setStale: () => {
    if (!get().stale) set({ stale: true });
  },
  onView: (view, before, presence = null) => {
    const live = !get().stale;
    const timer = view.phase === 'waiting' ? undefined : view.missionData.timer;
    const stepLeft = view.phase === 'waiting' ? undefined : view.missionData.speed?.leftMs;
    set({
      timerDeadline: timer?.running ? Date.now() + timer.leftMs : null,
      speedDeadline: timer?.running && stepLeft !== undefined ? Date.now() + stepLeft : null,
    });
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
      speedToasts(view, before, presence);
      constraintToasts(view, before, presence);
      stuckLinkToast(view, before, presence);
      skippedToasts(view, before, presence);
      circusToasts(view, before, presence);
      showSignal(view, before);
    } else if (!sameMission) {
      set({ signal: null });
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
        sameMission && flow && flowMoment(flow) === 'any-time' && view.phase === 'playing';
      set({ choices: {}, flow: keep ? flow : null });
    } else if (sameMission) {
      forgetMoved(view, before);
      forgetCanceled(view, before);
      forgetForbidden(view, before);
      forgetStaleClues(view);
    }
    if (sameMission) forgetAtEvent(view, before);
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
    if (flow && view.phase !== 'waiting' && !flowReady(view, flow)) set({ flow: null });
  },
  reset: () =>
    set({
      choices: {},
      flow: null,
      signal: null,
      busy: false,
      stale: false,
      timerDeadline: null,
      speedDeadline: null,
    }),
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

/**
 * Clue cards (mission 25) are offered anew each turn: a pick made with a clue that is no longer
 * offered is dropped with its value, so it can never turn into a number said aloud.
 */
function forgetStaleClues(view: TableView): void {
  const offered = view.missionData.clues?.offered ?? [];
  const { choices, flow } = useBombBusters.getState();
  const stale = (clue: string | undefined | null) => !!clue && !offered.includes(clue);
  const next = { ...choices };
  if (stale(choices.clue)) for (const field of ['clue', 'value', 'own']) delete next[field];
  if (stale(choices.rayClue))
    for (const field of ['rayClue', 'rayValue', 'rayOwn']) delete next[field];
  const flowStale = flow !== null && stale(flow.clue);
  if (Object.keys(next).length === Object.keys(choices).length && !flowStale) return;
  useBombBusters.setState({
    choices: next,
    flow: flowStale ? { ...flow, value: null, clue: null } : flow,
  });
}

/** An answer no longer awaited (mission 30's stops cancel it): the wire picked for it is forgotten. */
function forgetCanceled(view: TableView, before: TableView): void {
  if (!before.pending || view.pending) return;
  const next = { ...useBombBusters.getState().choices };
  delete next.answer;
  delete next.swap;
  useBombBusters.setState({ choices: next });
}

/**
 * Mission 30's stops may change what can be cut in the middle of a turn (the three Number cards, the
 * yellow shot): the picks made before no longer fit.
 */
function forgetForbidden(view: TableView, before: TableView): void {
  const bound = (table: TableView) => `${speedValues(table)?.join() ?? ''}:${yellowShotDue(table)}`;
  if (bound(view) !== bound(before)) useBombBusters.setState({ choices: {} });
}

/**
 * An event of mission 42 that stops the table may move the stands or change the cut wires: the picks and
 * an Equipment card's flow, which name wires by their places, are forgotten. A cue, or an event with
 * nothing to do, changes nothing.
 */
function forgetAtEvent(view: TableView, before: TableView): void {
  const stopped = newResults(view, before).some(
    ({ kind, passed }) => !passed && !CIRCUS_CUES.includes(kind),
  );
  if (stopped) useBombBusters.setState({ choices: {}, flow: null });
}

/** A toast for each event or cue of mission 42 since the last view. */
function circusToasts(view: TableView, before: TableView, presence: SeatPresence | null): void {
  for (const result of newResults(view, before)) {
    toast.message(resultLine(view, presence, result), { duration: 8000 });
  }
}

/** Shows the mute expert's new signal for a moment, on every board (mission 30). */
function showSignal(view: TableView, before: TableView): void {
  const signal = view.missionData.speed?.ping;
  if (!signal || signal.n === before.missionData.speed?.ping?.n) return;
  useBombBusters.setState({ signal });
  setTimeout(() => {
    // A newer signal has its own time.
    if (useBombBusters.getState().signal === signal) useBombBusters.setState({ signal: null });
  }, SIGNAL_MS);
}

/** A toast for each stop of mission 30 since the last view. */
function speedToasts(view: TableView, before: TableView, presence: SeatPresence | null): void {
  const seen = before.missionData.speed?.stops.length;
  if (seen === undefined) return;
  for (const stop of view.missionData.speed?.stops.slice(seen) ?? []) {
    toast.message(stopToast(view, presence, stop), { duration: 8000 });
  }
}

/**
 * A toast for each Constraint card that just turned facedown (mission 31), or was replaced but by the
 * Captain, whose choice is the last action (missions 32 and 37).
 */
function constraintToasts(view: TableView, before: TableView, presence: SeatPresence | null): void {
  const seen = before.missionData['constraint-choice']?.flipped ?? [];
  const data = view.missionData['constraint-choice'];
  for (const seat of data?.flipped.filter((s) => !seen.includes(s)) ?? []) {
    toast.message(
      t(seat === view.you ? 'toast.constraintFlippedYours' : 'toast.constraintFlipped', {
        name: seatName(presence, seat),
        card: data!.cards[seat]!,
      }),
      { duration: 8000 },
    );
  }
  for (const entry of newReplacements(view, before)) {
    toast.message(replacementLine(entry), { duration: 8000 });
  }
}

/** A toast when mission 34's weakest link is stuck (a right guess is the last action already). */
function stuckLinkToast(view: TableView, before: TableView, presence: SeatPresence | null): void {
  if (before.missionData['weakest-link']?.found) return;
  if (view.missionData['weakest-link']?.found?.reason !== 'stuck') return;
  toast.message(foundLine(view, presence), { duration: 10000 });
}

/** A toast for each turn skipped since the last view because of mission 38's flipped wire. */
function skippedToasts(view: TableView, before: TableView, presence: SeatPresence | null): void {
  const seen = before.missionData['flipped-wire']?.skipped.length ?? 0;
  const news = view.missionData['flipped-wire']?.skipped.slice(seen) ?? [];
  news.forEach((seat, i) => {
    // Only the last one can have brought the dial to the skull.
    const skull = i === news.length - 1 && view.ended?.reason === 'detonator';
    toast.message(
      t(skull ? 'toast.flippedSkipSkull' : 'toast.flippedSkip', { name: seatName(presence, seat) }),
      { duration: 8000 },
    );
  });
}

/**
 * A toast for a Double Detector someone else just used (the card turned facedown). A new character's
 * use is in the Equipment log, which has its own toast.
 */
function detectorToast(view: TableView, before: TableView, presence: SeatPresence | null): void {
  for (const seat of view.seats) {
    if (seat === view.you || before.characters[seat]?.used !== false) continue;
    if (!view.characters[seat]?.used) continue;
    if (view.characters[seat].equipment !== 'double-detector') continue;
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

/** One Equipment log entry in words (the toast every other player sees), a personal one said so. */
export function logLine(
  view: TableView,
  presence: SeatPresence | null,
  entry: EquipmentLogEntry,
): string {
  const line = entryLine(view, presence, entry);
  return 'personal' in entry && entry.personal ? t('toast.log.personal', { line }) : line;
}

function entryLine(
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
      if (entry.aloud === 'skull') {
        return t('last.aloudSkull', { name, value: namedLabel(entry.value, entry.clue) });
      }
      const { yes, no } = radarAnswers(view, presence, entry.answers);
      const none = t('equipment.radarNobody');
      return t('toast.log.general-radar', {
        name,
        value: namedLabel(entry.value, entry.clue),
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
      const detector = detectorLabel(pending);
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
  // Mission 23: a card discarded at the end of a round, then the deck turned faceup.
  const four = view.missionData['cut-four'];
  const fourBefore = before.missionData['cut-four'];
  if (four && fourBefore) {
    for (const card of four.discarded.slice(fourBefore.discarded.length)) {
      toast.message(t('toast.cutFourDiscard', { card: t(`equipment.names.${card}`) }));
    }
    if (four.done && !fourBefore.done && fourBefore.deck > 0) {
      toast.message(t('toast.cutFourDeck'));
    }
  }
  // Mission 39: a Number card discarded at the end of a round.
  const noble = view.missionData['noble-wires'];
  const nobleBefore = before.missionData['noble-wires'];
  if (noble && nobleBefore) {
    for (const value of noble.discarded.slice(nobleBefore.discarded.length)) {
      toast.message(t('toast.nobleDiscard', { value }));
    }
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

// Mission 30's timed steps (module `speed`; Q89, Q92-Q100), on the clock of the module `timer`: its
// opening popup, its stored deadline, its pause while a seat is held and its `time-up`. The steps
// are data (`SPEED_STAGES` in `speedStages.ts`).
//
// - `setup`: the 12 Number cards are shuffled into a hidden deck; the first stop reveals the first.
// - `schedule`: the next step only, `speed-stop` at each stop and `speed-go` at the "Go" that follows,
//   placed by the time left on the mission's clock, so a pause moves them with it. After a restart
//   every step that is due plays in order, each at its own time (`runDue`).
// - A stop closes the table (`open: false`), cancels a teammate's pending answer (Q99), checks the
//   Number card lying there ("cut": 2 or more of its wires are cut, by any means), plays the
//   stage's effect, then discards the card and reveals the next. Nothing here reads the time: "open"
//   and "closed" are state.
// - `checkAction`: while closed no wire may be cut nor revealed (`speed-stopped`). Equipment stays
//   usable: no card cuts a wire by itself.
// - The effects: the dial advances 1, whatever the Stabilizer (at the skull the bomb explodes,
//   `detonator`); the faceup numbered Equipment card with the smallest number is discarded, locked or
//   not (a used one lies facedown and does not count, False Bottom has no number); each seat's
//   count of uncut yellow wires is published; the active seat is mute until the end, whoever sits
//   there; the active seat draws a Number card, and only whether it has an uncut wire of its value is
//   published.
//   With the seventh card cut, its wires still uncut are cut at once (`cutWires`); a mission left without
//   wires is won.
// - The three cards (from the stop at 6:30, while they lie there; Q94): `checkAction` refuses any other
//   value, yellow and Reveal Your Red Wires included (`speed-values-only`); `cannotAct` skips an
//   expert with no wire of the three, also at the stop itself when it is their turn. The mission is
//   won as soon as their 12 wires are cut (`endAction`), at the stop itself if they already are.
// - The last stop asks the active expert for the yellow shot (`waitsFor`, `cut-yellows`):
//   `yellowShot.ts`.
// - The mute expert's signals and the reports of the others: `mute.ts`.
//
// Hidden information: the deck's order, the card drawn and when reports open again are only in
// `missionSecret`; the open data has the cards lying faceup, what each stop did, and in a view the
// time left before the next step. What is refused, listed (`moves`) or awaited reads only the open
// data and the seat's own faces, so it says nothing of a hidden wire.
import { cancelAnswer } from '../detector';
import { EQUIPMENT, cutWires, isEquipmentId, type EquipmentId } from '../equipment';
import { cutCount, endMission, handOf, valueOf } from '../hand';
import { statedIn } from '../naming';
import { defuseIfEmpty, nextInOrder, placeValidations, skipIfStuck } from '../turns';
import {
  SKULL,
  fail,
  ok,
  type Board,
  type GameState,
  type PerSeat,
  type SeatId,
  type WireId,
} from '../types';
import { BLUE_COPIES } from '../wires';
import type { MissionModule } from './modules';
import {
  REPORT_PAUSE_MS,
  checkPing,
  checkReportSpeech,
  muteMoves,
  ping,
  reportSpeech,
  type SpeedPing,
  type SpeedReports,
} from './mute';
import { shuffleNumberCards } from './numberCards';
import { SPEED_END_MS, SPEED_STAGES, speedGoAt, type SpeedEffect } from './speedStages';
import { timerLeft } from './timer';
import {
  askYellowShot,
  checkCutYellows,
  cutYellows,
  sampleCutYellows,
  yellowShotDue,
} from './yellowShot';

export * from './speedStages';

/** How many of its 4 wires must be cut for a Number card to count as cut (Q93). */
export const SPEED_CUTS = 2;

/** What a stop did, as everyone saw it (public). */
export interface SpeedStop {
  /** Which stop, from 1. */
  stop: number;
  /** The Number card checked; `null` when there is not exactly one (the first and last stops). */
  card: number | null;
  /** Whether it was cut; `null` without a card. */
  cut: boolean | null;
  /** The expert whose unfinished action was canceled: the card used is ready again (Q99). */
  canceled?: SeatId;
  /** The dial advanced 1. */
  dial?: true;
  /** The Equipment card discarded. */
  equipment?: EquipmentId;
  /** Each seat's count of uncut yellow wires, at that moment. */
  yellows?: PerSeat<number>;
  /** The expert who became mute. */
  mute?: SeatId;
  /** Who drew a Number card, and whether they have an uncut wire of its value (never the value). */
  drew?: { seat: SeatId; has: boolean };
  /** The wires of the card cut at once, safely (none left to cut: missing). */
  finished?: WireId[];
  /** The yellow shot: `due`, or `passed` by itself, no yellow wire being left. */
  shot?: 'due' | 'passed';
}

/** The experts skipped just before a turn, for the table to read. */
export interface SpeedSkip {
  /** Whose turn it is. */
  turn: SeatId;
  /** The experts with no wire of the three cards' values, in turn order. */
  seats: SeatId[];
}

/** The open data. */
export interface SpeedData {
  /** How many stops have come (0: free play before the first). */
  step: number;
  /** Whether wires may be cut: `false` between a stop and its "Go". */
  open: boolean;
  /** The Number cards lying faceup: none before the first stop, then 1, then 3. */
  cards: number[];
  /** What each stop did, in order (the list only grows). */
  stops: SpeedStop[];
  /** The mute expert, until the end of the mission. */
  mute: SeatId | null;
  /** Who was skipped just before this turn; missing when nobody was. */
  skipped?: SpeedSkip;
  /** The active expert owes the yellow shot; missing otherwise. */
  shot?: true;
  /** The mute expert's last signal; missing before the first. */
  ping?: SpeedPing;
  /** The reports of the mute expert speaking; missing before the first. */
  reports?: SpeedReports;
  /** Only in a view: the time left (ms) before the next step ("Go", the next stop, or the end). */
  leftMs?: number;
}

/** The hidden data. */
export interface SpeedSecret {
  /** The facedown Number deck, the top card first. */
  deck: number[];
  /** The Number card drawn by the active expert, kept for the replay only. */
  drawn?: number;
  /** While reports are closed: when they open again (ms since epoch). */
  reportsAt?: number;
}

/** Whether the Number card `value` counts as cut on `board` (a state or a view). */
export const speedCardCut = (board: Board, value: number): boolean =>
  cutCount(board, value) >= SPEED_CUTS;

/**
 * The only values that may be cut on `board` (a state or a view): the three Number cards', while they
 * lie there; `null` when any value may (a single card asks for its wires, it forbids no other).
 */
export function speedValues(board: Board): readonly number[] | null {
  const cards = board.missionData.speed?.cards ?? [];
  return cards.length > 1 ? cards : null;
}

/** Wins the mission once every wire of the three cards is cut, whatever is left (on a draft). */
function defuseIfCardsCut(state: GameState): void {
  if (speedValues(state)?.every((value) => cutCount(state, value) >= BLUE_COPIES)) {
    endMission(state, 'defused');
  }
}

/** The next step after `data` and its time in the recording (ms), or `null` after the last "Go". */
function nextStep(data: SpeedData): { type: 'speed-stop' | 'speed-go'; at: number } | null {
  if (!data.open) return { type: 'speed-go', at: speedGoAt(data.step - 1) };
  const stage = SPEED_STAGES[data.step];
  return stage ? { type: 'speed-stop', at: stage.at } : null;
}

/** The next step and when it is due (ms since epoch), or `null` while the clock is stopped. */
function dueStep(state: GameState): { type: 'speed-stop' | 'speed-go'; at: number } | null {
  const data = state.missionData.speed;
  const deadline = state.missionSecret.timer?.deadline ?? null;
  if (state.phase !== 'playing' || !data || deadline === null) return null;
  const next = nextStep(data);
  return next && { type: next.type, at: deadline - (SPEED_END_MS - next.at) };
}

/** When reports open again (ms since epoch), or `null` while they are open. */
const reportsDue = (state: GameState): number | null =>
  state.phase === 'playing' ? (state.missionSecret.speed?.reportsAt ?? null) : null;

/** Discards the faceup numbered Equipment card with the smallest number, if there is one. */
function discardEquipment(state: GameState): EquipmentId | null {
  const faceup = state.equipment.flatMap(({ id, used }) =>
    isEquipmentId(id) && !used ? [id] : [],
  );
  if (faceup.length === 0) return null;
  const smallest = faceup.reduce((a, b) => (EQUIPMENT[b].value < EQUIPMENT[a].value ? b : a));
  state.equipment = state.equipment.filter(({ id }) => id !== smallest);
  return smallest;
}

/** How many uncut wires of `value` `seat` has. */
const countOf = (state: GameState, seat: SeatId, value: number | 'yellow'): number =>
  handOf(state, seat).filter(({ slot }) => valueOf(slot) === value).length;

/** The uncut wires of `value`, on every stand. */
const uncutOf = (state: GameState, value: number | 'yellow'): WireId[] =>
  state.seats.flatMap((seat) =>
    handOf(state, seat)
      .filter(({ slot }) => valueOf(slot) === value)
      .map(({ id }) => id),
  );

/** Plays a stop's effect and writes what it did in `result` (on a draft). */
function playEffect(state: GameState, effect: SpeedEffect, result: SpeedStop): void {
  const data = state.missionData.speed!;
  const secret = state.missionSecret.speed!;
  switch (effect) {
    case 'dial':
      state.dial += 1;
      result.dial = true;
      if (state.dial >= SKULL) {
        state.stabilized = false;
        endMission(state, 'detonator');
      }
      return;
    case 'discard-equipment': {
      const discarded = discardEquipment(state);
      if (discarded) result.equipment = discarded;
      return;
    }
    case 'announce-yellows':
      result.yellows = Object.fromEntries(
        state.seats.map((seat) => [seat, countOf(state, seat, 'yellow')]),
      );
      return;
    case 'mute':
      if (state.turn === null) return;
      data.mute = state.turn;
      result.mute = state.turn;
      return;
    case 'draw': {
      const drawn = secret.deck.shift();
      if (state.turn === null || drawn === undefined) return;
      secret.drawn = drawn;
      result.drew = { seat: state.turn, has: countOf(state, state.turn, drawn) > 0 };
      return;
    }
    case 'finish-card': {
      const wires = result.card === null ? [] : uncutOf(state, result.card);
      if (wires.length === 0) return;
      cutWires(state, wires);
      result.finished = wires;
      placeValidations(state);
      defuseIfEmpty(state);
      return;
    }
    case 'yellow-shot':
      result.shot = askYellowShot(state) ? 'due' : 'passed';
      return;
  }
}

/** A stop (on a draft). */
function playStop(state: GameState): void {
  const data = state.missionData.speed!;
  const secret = state.missionSecret.speed!;
  const stage = SPEED_STAGES[data.step]!;
  const canceled = cancelAnswer(state);
  const card = data.cards.length === 1 ? data.cards[0]! : null;
  const cut = card === null ? null : speedCardCut(state, card);
  data.step += 1;
  data.open = false;
  const result: SpeedStop = { stop: data.step, card, cut, ...(canceled && { canceled }) };
  data.stops.push(result);
  const when = stage.effect?.when;
  if (stage.effect && (when === 'always' || (cut !== null && (when === 'cut') === cut))) {
    playEffect(state, stage.effect.does, result);
  }
  if (state.phase !== 'playing') return;
  if (stage.reveal > 0) data.cards = secret.deck.splice(0, stage.reveal);
  defuseIfCardsCut(state);
  // The active expert may hold no wire of the three cards: they say so and are skipped.
  skipIfStuck(state);
}

export const speedModule: MissionModule<'speed'> = {
  id: 'speed',
  setup(state) {
    state.missionSecret.speed = { deck: shuffleNumberCards(state) };
    state.missionData.speed = { step: 0, open: true, cards: [], stops: [], mute: null };
  },
  view(state, _viewer, now) {
    const data = state.missionData.speed;
    if (!data) return undefined;
    const next = nextStep(data)?.at ?? SPEED_END_MS;
    return { ...data, leftMs: Math.max(0, timerLeft(state, now) - (SPEED_END_MS - next)) };
  },
  schedule(state) {
    const due = dueStep(state);
    const reportsAt = reportsDue(state);
    return [
      ...(due ? [{ at: due.at, move: { type: due.type } }] : []),
      ...(reportsAt !== null ? [{ at: reportsAt, move: { type: 'speech-ready' as const } }] : []),
    ];
  },
  checkSystem(state, move, at) {
    if (move.type === 'speech-ready') {
      const reportsAt = reportsDue(state);
      if (reportsAt === null) return fail('no-timer');
      return at >= reportsAt ? ok : fail('time-left');
    }
    if (move.type !== 'speed-stop' && move.type !== 'speed-go') return null;
    const due = dueStep(state);
    if (!due) return fail('no-timer');
    return due.type === move.type && at >= due.at ? ok : fail('time-left');
  },
  playSystem(state, move) {
    const data = state.missionData.speed;
    if (!data) return;
    if (move.type === 'speech-ready') {
      if (data.reports) data.reports.closed = false;
      delete state.missionSecret.speed?.reportsAt;
    } else if (move.type === 'speed-stop') playStop(state);
    else data.open = true;
  },
  clock(state, at) {
    // A report was just made: reports open again after a pause, in real time (a held seat does not
    // stop it).
    const secret = state.missionSecret.speed;
    if (state.phase !== 'playing' || !secret || !state.missionData.speed?.reports?.closed) return;
    secret.reportsAt ??= at + REPORT_PAUSE_MS;
  },
  // A prepared position: the steps already follow the timer's new deadline (a position whose `step` is
  // behind its time left plays the stops it missed at once); a card lying on the table is no longer
  // in the deck, and a report's pause starts again.
  rebase(state, now) {
    const data = state.missionData.speed;
    const secret = state.missionSecret.speed;
    if (!data || !secret) return;
    secret.deck = secret.deck.filter((value) => !data.cards.includes(value));
    if (data.reports?.closed) secret.reportsAt = now + REPORT_PAUSE_MS;
    else delete secret.reportsAt;
  },
  checkAction(board, _seat, move) {
    if (board.missionData.speed?.open === false) return fail('speed-stopped');
    const values = speedValues(board);
    if (!values) return null;
    const allowed =
      move.type !== 'reveal-red' &&
      statedIn(move).every(({ value }) => typeof value === 'number' && values.includes(value));
    return allowed ? null : fail('speed-values-only');
  },
  cannotAct(board, seat) {
    const values = speedValues(board);
    if (!values) return false;
    // A teammate's face hidden in a view may be of one of the values: only the server knows.
    return !handOf(board, seat).some(({ slot }) => {
      const value = valueOf(slot);
      return value === null || (typeof value === 'number' && values.includes(value));
    });
  },
  nextTurn(state, played) {
    const data = state.missionData.speed;
    if (!data) return false;
    const next = speedValues(state) && nextInOrder(state, played);
    if (next && next.skipped.length > 0) data.skipped = { turn: next.turn, seats: next.skipped };
    else delete data.skipped;
    return false;
  },
  startTurn(state) {
    // The Coffee Mug gives the turn without `nextTurn`: what is said of the last one is over.
    const data = state.missionData.speed;
    if (data?.skipped && data.skipped.turn !== state.turn) delete data.skipped;
  },
  endAction: defuseIfCardsCut,
  waitsFor: (board) =>
    board.turn !== null && yellowShotDue(board)
      ? { seat: board.turn, prompt: 'cut-yellows' }
      : null,
  checkMove(board, seat, move) {
    if (move.type === 'cut-yellows') return checkCutYellows(board, seat, move.wires);
    if (move.type === 'ping') return checkPing(board, seat, move);
    return move.type === 'report-speech' ? checkReportSpeech(board, seat) : null;
  },
  playMove(state, seat, move) {
    if (move.type === 'ping') ping(state, move);
    if (move.type === 'report-speech') reportSpeech(state, seat);
    // Only the yellow shot is an action.
    if (move.type !== 'cut-yellows') return false;
    cutYellows(state, seat, move.wires);
    return true;
  },
  moves: (board, seat) => [...sampleCutYellows(board, seat), ...muteMoves(board, seat)],
};

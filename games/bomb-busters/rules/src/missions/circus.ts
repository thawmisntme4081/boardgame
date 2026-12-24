// Mission 42's show (module `circus`; Q143-Q154): a chain of circus events with free play between them,
// and no time limit. The events are data (`CIRCUS_EVENTS` in `circusEvents.ts`).
//
// - The opening popup tells the story; the event clock starts when every seat has closed it (`popup.ts`).
// - `schedule`: the next step only, `circus-event` (an event begins) or `circus-go` (its read pause
//   ends). The clock is one stored deadline (`nextAt`), never a live timer: it is stopped while the popup
//   is open, while a seat is held and while a move of the event is awaited. The next event is placed
//   from the end of the one before, by its gap, so after a restart every step that is due plays in order,
//   each at its own time (`runDue`).
// - An event that stops the table cancels a teammate's pending answer (Q99) and refuses the cuts
//   (`checkAction`, `circus-event-on`) until its read pause has ended and its move, if it has one, is
//   done. Equipment stays usable during the pause (Q152). The checks never read the time: "an event is on"
//   is state.
// - An event with a move nobody can make passes by itself and stops nothing, as the cues (Q151, Q152).
// - The moves the events ask for: `circusActs.ts`.
// - The "Ta-da!" rule (events 6 and 11; Q149, Q154): from event 6 on a Dual Cut or a Solo Cut may be
//   announced (`tada: true` on the move, `allowsTada`). The module keeps whether the latest one of the mission
//   was (`latestTada`, from the `named` hook: as the move is made, so an action the check cancels counts);
//   at the check, if it was not, or nothing was cut yet, the dial advances 1, whatever the Stabilizer (at the
//   skull the bomb explodes, `detonator`). Reveal Your Red Wires and the events' moves do not count.
// - The Clowns (Q150) take every Validation token away and none is placed again (`placesValidation`).
// - After the last event nothing more is scheduled: the mission goes on until it ends.
//
// - The Tamer and the Hop move the stands at once (`rotate.ts`), so each expert sees the faces of their new
//   stand and no longer the old one's.
//
// Hidden information: when the next step comes (`missionSecret`). No view carries a deadline nor a time
// left (Q152: the events come as surprises). Which wires the Magician brought back is said nowhere (the
// stored move only): not in `results`, not in the last action; the stands show the wires uncut again, their
// faces to their owner only. The open data are thus the same for every seat (no `view` hook), and what is
// refused, listed or awaited reads only them and the cut wires, so it tells nothing of a hidden face. After
// a rotation the views follow from the stands' new owners (`viewFor`).
import { cancelAnswer } from '../detector';
import { endMission } from '../hand';
import { endTurnEarly, plays } from '../turns';
import { SKULL, fail, ok, type GameState, type SeatId } from '../types';
import { CIRCUS_ACTS, actsOf, checkAct, isCircusAct, playAct, type CircusAct } from './circusActs';
import {
  CIRCUS_CUES,
  CIRCUS_EVENTS,
  CIRCUS_POPUP,
  CIRCUS_READ_MS,
  type CircusEvent,
  type CircusKind,
} from './circusEvents';
import type { MissionModule } from './modules';
import { ackPopup, checkAckPopup, popupWaits, type MissionPopup } from './popup';
import { rotateStands } from './rotate';

export * from './circusActs';
export * from './circusEvents';

/** What an event did, as everyone saw it (public). */
export interface CircusResult {
  kind: CircusKind;
  /** The active expert, whose turn it was (a trampoline's "Boing!" goes clockwise from them). */
  seat: SeatId;
  /** Where the stands moved (the Tamer and the Hop). */
  side?: 'left' | 'right';
  /** The expert whose unfinished action was canceled: the card used is ready again (Q99). */
  canceled?: SeatId;
  /** Nothing was possible: the event passed by itself. */
  passed?: true;
  /**
   * The "Ta-da!" check: `safe`, the latest cut was announced; `advanced`, it was not, the dial advanced 1;
   * `skull`, it reached the skull and the bomb exploded.
   */
  check?: 'safe' | 'advanced' | 'skull';
}

/** The event on now: no wire may be cut. */
export interface CircusOn {
  kind: CircusKind;
  /** The active expert as the event began. */
  seat: SeatId;
  /** Its read pause is still running. */
  reading: boolean;
  /** The move `seat` owes the event, before anything else; missing: none, or it is done. */
  awaits?: CircusAct['type'];
}

/** The open data. */
export interface CircusData {
  /** How many entries of `CIRCUS_EVENTS` have begun (0: free play before the first). */
  step: number;
  /** The opening message; `null` once closed (and before play begins). */
  popup: MissionPopup<typeof CIRCUS_POPUP> | null;
  /** The event on now; `null` during free play. */
  on: CircusOn | null;
  /** The "Ta-da!" rule is on (event 6). */
  tada: boolean;
  /** The latest Dual Cut or Solo Cut of the mission was announced with "Ta-da!" (`false` before any). */
  latestTada: boolean;
  /** The Clowns have come (event 9). */
  clowns: boolean;
  /** What each entry did, cues included, in order (one per step: the list only grows). */
  results: CircusResult[];
}

/** The hidden data. */
export interface CircusSecret {
  /** The opening popup is still to come (missing: no). */
  opening?: true;
  /** When the next step is due (ms since epoch); `null` while the clock is stopped. */
  nextAt: number | null;
  /** The time left (ms) before it, as of the last move: kept while the clock is stopped. */
  leftMs: number;
}

/** The next step the platform makes, or `null` when it waits for a move or the show is over. */
function nextStep(data: CircusData): 'circus-event' | 'circus-go' | null {
  if (data.on) return data.on.reading ? 'circus-go' : null;
  return data.step < CIRCUS_EVENTS.length ? 'circus-event' : null;
}

/** The next step and when it is due (ms since epoch), or `null` while the clock is stopped. */
function dueStep(state: GameState): { type: 'circus-event' | 'circus-go'; at: number } | null {
  const data = state.missionData.circus;
  const nextAt = state.missionSecret.circus?.nextAt ?? null;
  if (state.phase !== 'playing' || !data || nextAt === null) return null;
  const type = nextStep(data);
  return type && { type, at: nextAt };
}

/** The clock counts `ms` again, from the time of the move being played (`clock`; on a draft). */
function restartClock(state: GameState, ms: number): void {
  const secret = state.missionSecret.circus!;
  secret.nextAt = null;
  secret.leftMs = ms;
}

/** Free play goes on until the next event (on a draft). */
function freePlay(state: GameState): void {
  const data = state.missionData.circus!;
  data.on = null;
  restartClock(state, CIRCUS_EVENTS[data.step]?.gapMs ?? 0);
}

/**
 * After an event that leaves the active expert their turn (on a draft): it passes, with no penalty, when
 * they can no longer play (Q153: their new stand has no wire left, or no allowed action).
 */
function goOn(state: GameState): void {
  if (state.phase === 'playing' && state.turn && !plays(state, state.turn)) endTurnEarly(state);
}

/** The awaited expert has done what the event asked (on a draft): it ends with its read pause. */
function actDone(state: GameState): void {
  const on = state.missionData.circus!.on!;
  delete on.awaits;
  if (!on.reading) freePlay(state);
}

/** The "Ta-da!" check (on a draft). */
function checkTada(state: GameState): NonNullable<CircusResult['check']> {
  if (state.missionData.circus!.latestTada) return 'safe';
  state.dial = Math.min(SKULL, state.dial + 1);
  if (state.dial < SKULL) return 'advanced';
  endMission(state, 'detonator');
  return 'skull';
}

/** What an event does as it begins (on a draft); `result` is its entry in `results`. */
function playEffect(state: GameState, event: CircusEvent, result: CircusResult): void {
  const data = state.missionData.circus!;
  switch (event.kind) {
    case 'tamer':
    case 'hop':
      // The module's data is replaced by a relabeled copy: `data` is stale from here on.
      rotateStands(state, event.side);
      goOn(state);
      return;
    case 'tada':
      data.tada = true;
      return;
    case 'clowns':
      data.clowns = true;
      state.validated = [];
      return;
    case 'tada-check':
      result.check = checkTada(state);
      return;
  }
}

/** The next event begins (on a draft). */
function beginEvent(state: GameState): void {
  const data = state.missionData.circus!;
  const event = CIRCUS_EVENTS[data.step]!;
  const seat = state.turn ?? state.captain;
  const result: CircusResult = {
    kind: event.kind,
    seat,
    ...('side' in event && { side: event.side }),
  };
  data.step += 1;
  data.results.push(result);
  if (CIRCUS_CUES.includes(event.kind)) {
    freePlay(state);
    return;
  }
  const awaits = CIRCUS_ACTS[event.kind];
  if (awaits && actsOf(state, seat, awaits).length === 0) {
    result.passed = true;
    freePlay(state);
    return;
  }
  const canceled = cancelAnswer(state);
  if (canceled) result.canceled = canceled;
  data.on = { kind: event.kind, seat, reading: true, ...(awaits && { awaits }) };
  restartClock(state, CIRCUS_READ_MS);
  playEffect(state, event, result);
}

/**
 * The clock follows the state after a move made at `at` (on a draft): it runs during free play and an event's
 * read pause, and is stopped while the popup is open, while a seat is held and while a move is awaited.
 */
function followClock(state: GameState, at: number): void {
  const data = state.missionData.circus;
  const secret = state.missionSecret.circus;
  if (!data || !secret) return;
  if (state.phase === 'playing' && secret.opening) {
    delete secret.opening;
    data.popup = { id: CIRCUS_POPUP, acked: [] };
  }
  if (secret.nextAt !== null) secret.leftMs = Math.max(0, secret.nextAt - at);
  const runs =
    state.phase === 'playing' && state.held.length === 0 && !data.popup && nextStep(data) !== null;
  if (!runs) secret.nextAt = null;
  else secret.nextAt ??= at + secret.leftMs;
}

export const circusModule: MissionModule<'circus'> = {
  id: 'circus',
  setup(state) {
    state.missionData.circus = {
      step: 0,
      popup: null,
      on: null,
      tada: false,
      latestTada: false,
      clowns: false,
      results: [],
    };
    state.missionSecret.circus = {
      opening: true,
      nextAt: null,
      leftMs: CIRCUS_EVENTS[0]!.gapMs,
    };
  },
  schedule(state) {
    const due = dueStep(state);
    return due ? [{ at: due.at, move: { type: due.type } }] : [];
  },
  checkSystem(state, move, at) {
    if (move.type !== 'circus-event' && move.type !== 'circus-go') return null;
    const due = dueStep(state);
    if (!due) return fail('no-timer');
    return due.type === move.type && at >= due.at ? ok : fail('time-left');
  },
  playSystem(state, move) {
    const data = state.missionData.circus;
    if (!data) return;
    if (move.type === 'circus-event') beginEvent(state);
    else if (data.on?.awaits) data.on.reading = false;
    else freePlay(state);
  },
  clock: followClock,
  // A prepared position: the step it stands before is due after the time left its hidden data say (`leftMs`),
  // or that step's whole length when they say more, and the opening message is no longer to come once the
  // show has begun.
  rebase(state, now) {
    const data = state.missionData.circus;
    const secret = state.missionSecret.circus;
    if (!data || !secret) return;
    if (data.popup || data.on || data.step > 0) delete secret.opening;
    const length = data.on ? CIRCUS_READ_MS : (CIRCUS_EVENTS[data.step]?.gapMs ?? 0);
    secret.nextAt = null;
    secret.leftMs = Math.min(secret.leftMs, length);
    followClock(state, now);
  },
  popup(board) {
    const popup = board.phase === 'playing' ? board.missionData.circus?.popup : null;
    return popup ? popupWaits(board, popup) : null;
  },
  checkAction: (board) => (board.missionData.circus?.on ? fail('circus-event-on') : null),
  allowsTada: (board) => board.missionData.circus?.tada ?? false,
  placesValidation: (board) => !board.missionData.circus?.clowns,
  named(state, _seat, move) {
    const data = state.missionData.circus;
    // General Radar names a value too, but it is no cut.
    if (data && move.type !== 'use-equipment') data.latestTada = move.tada ?? false;
  },
  waitsFor(board) {
    const on = board.missionData.circus?.on;
    return on?.awaits ? { seat: on.seat, prompt: on.awaits } : null;
  },
  checkMove(board, seat, move) {
    const data = board.missionData.circus;
    if (move.type === 'ack-popup') return checkAckPopup(data?.popup ?? null, seat);
    if (!isCircusAct(move)) return null;
    // The core has already refused every seat and move but the awaited ones.
    if (data?.on?.awaits !== move.type || data.on.seat !== seat) return fail('no-circus-move');
    return checkAct(board, seat, move);
  },
  playMove(state, seat, move) {
    const data = state.missionData.circus;
    if (isCircusAct(move)) {
      playAct(state, seat, move);
      // The Knife Thrower goes on until none of the expert's cut wires is left.
      if (move.type === 'throw' && actsOf(state, seat, 'throw').length > 0) return false;
      actDone(state);
      // The Magician takes the place of the turn: the core passes it, as after an action.
      if (move.type === 'magic') return true;
      goOn(state);
      return false;
    }
    // The last OK: `clock` then starts the show from this move's time.
    if (move.type === 'ack-popup' && data?.popup && ackPopup(state, data.popup, seat)) {
      data.popup = null;
    }
    return false;
  },
  moves(board, seat) {
    const data = board.missionData.circus;
    if (data?.popup) return [{ type: 'ack-popup' }];
    const on = data?.on;
    return on?.awaits && on.seat === seat ? actsOf(board, seat, on.awaits) : [];
  },
};

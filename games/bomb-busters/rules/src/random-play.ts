// A random player for tests and the random-play script. It plays from its own view only (never
// the full state): a Solo Cut or Reveal Your Red Wires when allowed, else the Dual Cut its view
// makes most likely (Info tokens, and the range between the known wires around a hidden one on
// a sorted stand), and now and then a plain guess, so games reach success and both failures.
// Now and then it plays its likeliest cut with a detector or the X or Y Ray (the Double Detector,
// and the Triple and Super Detectors and the X or Y Ray once unlocked), and a teammate asked to
// answer one picks any legal wire (never a red one for the Info token). The Stabilizer and the
// Walkie-Talkies come with the other Equipment cards, now and then; the teammate asked for a
// swap gives back any of their uncut wires.
// A seat a mission module waits for (missions 22, 27 and 29) answers with any of its legal moves. In
// mission 23 it cuts the 4 wires together once its view knows them, in mission 25 it names numbers
// with the clues but for a slip now and then. In mission 30 it makes the yellow shot its view finds
// likeliest, and once an expert is mute that expert signals and a teammate reports them now and then.
//
// `agentMove` knows no time. A mission with a clock is played with `timedAgent`, which gives each move a
// time and plays the platform's scheduled moves when due (`time-up`, mission 30's stops).
import type { NextMove } from '@platform/engine/testing';
import { pointedWires } from './detector';
import { infoIsFake, inPlayCount, uncutElsewhere, valueOf } from './hand';
import { legalMoves } from './legal';
import { cutFourValue } from './missions/cutFour';
import { missionPopup, missionSchedule, missionWaitsFor } from './missions/modules';
import { lockedValues } from './missions/sequence';
import { redValueOf } from './missions/redValue';
import { standTokens } from './missions/standTokens';
import {
  checkMove,
  isSignalMove,
  type BombBustersMove,
  type BombBustersSystemMove,
  type CutFourMove,
  type CutRedsMove,
  type DualCutMove,
  type IndicateMove,
} from './moves';
import { statedIn, withClues, type NamingMove } from './naming';
import {
  parseWireId,
  slotAt,
  type Board,
  type BombBustersState,
  type GameState,
  type SeatId,
  type Slot,
  type WireId,
} from './types';
import { gameViewFor } from './views';
import { BLUE_VALUES, tileOf, type NamedValue } from './wires';

/** How often the agent guesses instead of playing its best Dual Cut. */
const GUESS_RATE = 0.1;
/**
 * How often the agent cuts with a detector or the X or Y Ray (each once per mission) while it
 * still can.
 */
const DETECTOR_RATE = 0.25;
/** How often a step is an Equipment card from a random seat, when one is usable. */
const EQUIPMENT_RATE = 0.2;
/**
 * How often the agent still names a locked value (missions 9, 16), the red value (mission 11) or
 * the value of the 4 wires to cut together (mission 23).
 */
const AVOID_SLIP = 0.03;
/** How often it tries "Cut the 3 red wires" (mission 13) with a wire it cannot know is red. */
const RED_GUESS_RATE = 0.03;
/** How often it tries "Cut the 4 wires" (mission 23) without knowing all of them. */
const FOUR_GUESS_RATE = 0.03;
/** How often it says a number aloud although a clue is offered for it (mission 25). */
const ALOUD_RATE = 0.05;
/** Once an expert is mute (mission 30): how often a step is their signal, or a report of them speaking. */
const PING_RATE = 0.08;
const REPORT_RATE = 0.02;
/** How long a move takes in a mission with a clock (ms): between these two, at random. */
const THINK_MS = { min: 5_000, max: 25_000 } as const;
/** A likelihood this high is a certainty (sums of shares are not exact). */
const CERTAIN = 1 - 1e-9;

const pick = <T>(items: readonly T[], random: () => number): T =>
  items[Math.floor(random() * items.length)] as T;

/**
 * A known sort key for a slot: its face if seen, else a blue Info token's number (not a fake
 * token: it only says what the wire is not).
 */
function knownKey(slot: Slot, fake: boolean): number | null {
  if (slot.face !== null) return tileOf(slot.face).sortKey;
  return typeof slot.info === 'number' && !fake ? slot.info : null;
}

/** Whether the Walkie-Talkies changed `seat`'s wires: what older tokens say of its stands may be stale. */
const swapped = (view: Board, seat: SeatId): boolean =>
  view.equipmentLog.some(
    (entry) => entry.card === 'walkie-talkies' && (entry.seat === seat || entry.with === seat),
  );

/** How many wires of its value an x1 / x2 / x3 token counts (mission 24), else `null`. */
function countOn(slot: Slot): number | null {
  const counts: Partial<Record<string, number>> = { x1: 1, x2: 2, x3: 3 };
  return counts[String(slot.info)] ?? null;
}

/**
 * Whether the tokens that do not name a wire's value allow the uncut wire `slot` of `stand` to be
 * `value`: its own even / odd token (mission 21), the x1 / x2 / x3 tokens on it and on the stand's cut
 * wires (mission 24), and the tokens beside `seat`'s stands (missions 22 and 27: no wire of the
 * value, or none without a token). A token is never on a red wire.
 */
function tokensAllow(
  view: Board,
  seat: SeatId,
  stand: readonly Slot[],
  slot: Slot,
  value: NamedValue | 'red',
): boolean {
  if (value === 'red') return slot.info === null;
  if (slot.info === 'even' || slot.info === 'odd') {
    return typeof value === 'number' && (value % 2 === 0) === (slot.info === 'even');
  }
  if (swapped(view, seat)) return true;
  const cut = stand.filter((other) => other.status === 'cut' && valueOf(other) === value);
  const counts = [slot, ...cut].map(countOn).filter((count) => count !== null);
  if (counts.some((count) => count <= cut.length)) return false;
  return !standTokens(view).some((token) => token.seat === seat && token.value === value);
}

/**
 * How likely a hidden wire is to be `value`, from the viewer's view: its Info token if it names a
 * value, else the wires still unseen that the other tokens allow (`tokensAllow`) and whose sort keys
 * fit between the known wires around it. Mission 20's X wires are out of order: the sort order says
 * nothing about them, nor they about the others.
 */
function likelihood(view: Board, seat: SeatId, target: string, value: NamedValue): number {
  const found = slotAt(view, target);
  const place = parseWireId(target);
  if (!found || !place) return 0;
  const { slot } = found;
  const fake = infoIsFake(view, found.seat);
  if ((typeof slot.info === 'number' || slot.info === 'yellow') && !fake) {
    return slot.info === value ? 1 : 0;
  }
  const stand = view.stands[found.seat]?.[place.stand - 1] ?? [];
  // An X wire stays the last of its stand, but loses its X token once cut: read the place.
  const sorted = view.missionData['x-wires'] ? stand.slice(0, -1) : stand;
  const at = place.position - 1;
  let lo = 0;
  let hi = 13;
  if (at < sorted.length) {
    for (let i = at - 1; i >= 0; i--) {
      const key = knownKey(sorted[i] as Slot, fake);
      if (key !== null) {
        lo = key;
        break;
      }
    }
    for (let i = at + 1; i < sorted.length; i++) {
      const key = knownKey(sorted[i] as Slot, fake);
      if (key !== null) {
        hi = key;
        break;
      }
    }
  }
  const fits = (key: number) => key >= lo && key <= hi;
  const markerShare = (color: 'red' | 'yellow') => {
    const markers = view.markers.filter((marker) => marker.color === color);
    if (markers.length === 0) return 0;
    return markers.filter((marker) => fits(tileOf(marker.face).sortKey)).length / markers.length;
  };
  const weights = new Map<NamedValue | 'red', number>();
  for (const blue of BLUE_VALUES) {
    if (inPlayCount(view, blue) > 0 && fits(blue)) {
      weights.set(blue, Math.max(0, uncutElsewhere(view, seat, blue)));
    }
  }
  weights.set('yellow', Math.max(0, uncutElsewhere(view, seat, 'yellow')) * markerShare('yellow'));
  const revealed = view.seats
    .flatMap((other) => (view.stands[other] ?? []).flat())
    .filter((other) => other.status === 'revealed').length;
  weights.set('red', Math.max(0, view.inPlay.red - revealed) * markerShare('red'));
  // A fake token says "not this value".
  if (fake && slot.info !== null) weights.set(slot.info as NamedValue, 0);
  else {
    for (const named of weights.keys()) {
      if (!tokensAllow(view, found.seat, stand, slot, named)) weights.set(named, 0);
    }
  }
  const total = [...weights.values()].reduce((sum, weight) => sum + weight, 0);
  return total > 0 ? (weights.get(value) ?? 0) / total : 0;
}

/** The moves of `moves` with the highest score (ties kept), and that score. */
function best<M>(moves: readonly M[], score: (move: M) => number): { moves: M[]; score: number } {
  let top: M[] = [];
  let topScore = -1;
  for (const move of moves) {
    const value = score(move);
    if (value > topScore + 1e-9) {
      top = [move];
      topScore = value;
    } else if (Math.abs(value - topScore) <= 1e-9) top.push(move);
  }
  return { moves: top, score: topScore };
}

/** `likelihood` from `seat`'s view, worked out once per wire and value. */
function chances(view: Board, seat: SeatId): (target: string, value: NamedValue) => number {
  const known = new Map<string, number>();
  return (target, value) => {
    const key = `${target}=${value}`;
    let score = known.get(key);
    if (score === undefined) {
      score = likelihood(view, seat, target, value);
      known.set(key, score);
    }
    return score;
  };
}

/**
 * The Dual Cut the view makes most likely to succeed (ties broken at random); with a detector it
 * succeeds when any wire pointed at matches, with the X or Y Ray when the wire is either value.
 */
function likelyDualCut(
  view: Board,
  seat: SeatId,
  cuts: readonly DualCutMove[],
  random: () => number,
): DualCutMove {
  const chance = chances(view, seat);
  const likeliest = best(cuts, (cut) => {
    const values = [cut.value, ...(cut.ray ? [cut.ray.value] : [])] as NamedValue[];
    const wires = cut.detector ? pointedWires(view, cut) : [cut.target];
    const miss = wires.reduce<number>((product, wire) => {
      const hit = values.reduce<number>((sum, value) => sum + chance(wire, value), 0);
      return product * (1 - Math.min(1, hit));
    }, 1);
    return 1 - miss;
  });
  return pick(likeliest.moves, random);
}

/**
 * The moves naming wires that are all of `value` (mission 23's "Cut the 4 wires", mission 30's yellow
 * shot) the view makes most likely to be right, and how likely.
 */
function likelySets<M extends { wires: readonly WireId[] }>(
  view: Board,
  seat: SeatId,
  sets: readonly M[],
  value: NamedValue,
): { moves: M[]; score: number } {
  const chance = chances(view, seat);
  return best(sets, (move) =>
    move.wires.reduce((product, wire) => {
      const slot = slotAt(view, wire)?.slot;
      const own = slot && slot.face !== null;
      return product * (own ? Number(valueOf(slot) === value) : chance(wire, value));
    }, 1),
  );
}

const isNaming = (move: BombBustersMove): move is NamingMove =>
  move.type === 'dual-cut' ||
  move.type === 'solo-cut' ||
  (move.type === 'use-equipment' && move.card === 'general-radar');

/**
 * The moves the agent chooses from: `seat`'s legal ones, from its own view. A value is listed once,
 * said aloud (`worded` puts the clue in), and a Coffee Mug for an expert the server would refuse is
 * left out (mission 26: only the server knows a teammate holds no wire of a faceup value), as a player
 * who is refused and picks again.
 */
const choicesOf = (table: GameState, seat: SeatId, view: Board): BombBustersMove[] =>
  legalMoves(view, seat).filter(
    (move) =>
      !isSignalMove(move) &&
      !(isNaming(move) && statedIn(move).some(({ clue }) => clue !== undefined)) &&
      !(
        move.type === 'use-equipment' &&
        move.card === 'coffee-mug' &&
        !checkMove(table, seat, move).ok
      ),
  );

/** `move` with its values named by the clues offered (mission 25), said aloud only now and then. */
function worded(view: Board, move: BombBustersMove, random: () => number): BombBustersMove {
  const clued = isNaming(move) ? withClues(view, move) : null;
  return clued && random() >= ALOUD_RATE ? clued : move;
}

/** What `seat` may answer a module or a teammate with, from its own view (its signals left out). */
const answersOf = (table: GameState, seat: SeatId): BombBustersMove[] =>
  legalMoves(gameViewFor(table, seat), seat).filter((move) => !isSignalMove(move));

/** Mission 30, now and then: the mute expert's signal, or a teammate's report; else `null`. */
function signalMove(table: GameState, random: () => number): NextMove<BombBustersMove> | null {
  const mute = table.missionData.speed?.mute;
  if (!mute) return null;
  const roll = random();
  if (roll >= PING_RATE + REPORT_RATE) return null;
  const by =
    roll < PING_RATE
      ? mute
      : pick(
          table.seats.filter((seat) => seat !== mute),
          random,
        );
  const signals = legalMoves(gameViewFor(table, by), by).filter(isSignalMove);
  return signals.length > 0 ? { by, move: pick(signals, random) } : null;
}

/**
 * The next move of a random game: the seat a mission module waits for, the teammate answering a
 * detector or the Walkie-Talkies, or the seat whose turn it is; now and then an Equipment card from
 * any seat.
 */
export function agentMove(
  table: BombBustersState,
  random: () => number,
): NextMove<BombBustersMove> {
  if (table.phase === 'waiting') throw new Error('random play needs every seat taken');
  if (table.phase === 'over') throw new Error('the mission is over');
  // A popup waits for every seat's OK, in any order, before anything else (mission 19).
  const popup = missionPopup(table);
  if (popup) return { by: pick(popup, random), move: { type: 'ack-popup' } };
  const signal = signalMove(table, random);
  if (signal) return signal;
  // The tokens after the second yellow cut (missions 22 and 27), the guess (mission 29), the yellow
  // shot (mission 30).
  const awaited = missionWaitsFor(table);
  if (awaited) {
    const by = awaited.seat;
    const answers = answersOf(table, by);
    if (answers.length === 0) throw new Error(`no ${awaited.prompt} for ${by}`);
    const shots = answers.filter((move) => move.type === 'cut-yellows');
    if (shots.length > 0) {
      const view = gameViewFor(table, by);
      return { by, move: pick(likelySets(view, by, shots, 'yellow').moves, random) };
    }
    return { by, move: pick(answers, random) };
  }
  if (table.pending) {
    const by = table.pending.seat;
    const answers = answersOf(table, by);
    if (answers.length === 0) throw new Error(`no answer for ${by}`);
    return { by, move: pick(answers, random) };
  }
  // Equipment from any seat, whoever's turn it is (the cards allowed at any time, and the turn's
  // seat's own).
  if (random() < EQUIPMENT_RATE) {
    const user = pick(table.seats, random);
    const seen = gameViewFor(table, user);
    const uses = choicesOf(table, user, seen).filter((move) => move.type === 'use-equipment');
    // A card first, then one of its choices, so a card with many (the Walkie-Talkies, the Labels)
    // is not picked more often than the others.
    const cards = [...new Set(uses.map((move) => move.card))];
    if (cards.length > 0) {
      const card = pick(cards, random);
      const use = pick(
        uses.filter((move) => move.card === card),
        random,
      );
      return { by: user, move: worded(seen, use, random) };
    }
  }
  // Nobody is active: a random expert who may claim the turn does (mission 10), or one who chooses
  // the stand of their red wire before the deal (mission 13).
  if (table.turn === null) {
    const claims = table.seats.flatMap((seat) =>
      legalMoves(gameViewFor(table, seat), seat)
        .filter((move) => move.type === 'snip' || move.type === 'choose-red-stand')
        .map((move) => ({ by: seat, move })),
    );
    if (claims.length === 0) throw new Error('nobody may claim the turn');
    return pick(claims, random);
  }
  const by = table.turn;
  const view = gameViewFor(table, by);
  const allMoves = choicesOf(table, by, view);
  if (allMoves.length === 0) throw new Error(`no legal move for ${by}`);
  // Setup tokens: Rhett's fake ones, mission 13's drawn token, mission 22's values not held, the
  // usual true ones.
  if (view.phase === 'info') return { by, move: pick(allMoves, random) };
  // Mission 18: indicate a seat the radar says can cut the card's value, more likely the ones
  // with several stands or the partner holding it; the seat's own answer counts too.
  const indicates = allMoves.filter((move): move is IndicateMove => move.type === 'indicate');
  if (indicates.length > 0) {
    const answers = view.missionData['bat-radar']?.answers ?? {};
    const weight = (move: IndicateMove) =>
      (answers[move.seat] ?? []).filter(Boolean).length + (move.seat === by ? 0 : 1);
    let roll = random() * indicates.reduce((sum, move) => sum + weight(move), 0);
    for (const move of indicates) {
      roll -= weight(move);
      if (roll < 0) return { by, move };
    }
    return { by, move: indicates[0]! };
  }
  // Mission 13: "Cut the 3 red wires" with wires known to be red (the seat's own, faces seen),
  // or the last three uncut wires; a blind try only now and then.
  const reds = allMoves.filter((move): move is CutRedsMove => move.type === 'cut-reds');
  const fours = allMoves.filter((move): move is CutFourMove => move.type === 'cut-four');
  const rest = allMoves.filter((move) => move.type !== 'cut-reds' && move.type !== 'cut-four');
  if (reds.length > 0) {
    const uncut = view.seats
      .flatMap((seat) => (view.stands[seat] ?? []).flat())
      .filter((slot) => slot.status === 'uncut').length;
    const known = reds.filter((move) =>
      move.wires.every((wire) => {
        const slot = slotAt(view, wire)?.slot;
        return slot !== undefined && slot.face !== null && tileOf(slot.face).value === 'red';
      }),
    );
    if (known.length > 0 && (rest.length === 0 || random() < 0.5)) {
      return { by, move: pick(known, random) };
    }
    if (uncut === 3 || rest.every((move) => move.type === 'use-equipment')) {
      return { by, move: pick(reds, random) };
    }
    if (random() < RED_GUESS_RATE) return { by, move: pick(reds, random) };
  }
  // Mostly leave out the values that explode the bomb or cannot be cut: the Sequence card's locked
  // values (missions 9, 16), the red value (mission 11) and the 4 wires' value (mission 23).
  const avoid = new Set<number>(lockedValues(view));
  const redValue = redValueOf(view);
  if (redValue !== null) avoid.add(redValue);
  const fourValue = cutFourValue(view);
  if (fourValue !== null) avoid.add(fourValue);
  const named = (move: BombBustersMove): boolean =>
    (move.type === 'solo-cut' || move.type === 'dual-cut') &&
    (avoid.has(Number(move.value)) ||
      (move.type === 'dual-cut' && move.ray !== undefined && avoid.has(Number(move.ray.value))));
  const careful = rest.filter((move) => !named(move));
  // Mission 23: "Cut the 4 wires" once the view knows them, or with no other action left; a blind
  // try only now and then.
  if (fours.length > 0) {
    const likeliest = likelySets(view, by, fours, fourValue!);
    if (
      likeliest.score >= CERTAIN ||
      careful.every((move) => move.type === 'use-equipment') ||
      random() < FOUR_GUESS_RATE
    ) {
      return { by, move: pick(likeliest.moves, random) };
    }
  }
  const moves = avoid.size > 0 && careful.length > 0 && random() >= AVOID_SLIP ? careful : rest;
  if (moves.length === 0) return { by, move: pick(allMoves, random) };
  // A Solo Cut is sure, but not of a value that explodes (mission 11's red value, Q62).
  const sure = moves.filter(
    (move) => (move.type === 'solo-cut' && !named(move)) || move.type === 'reveal-red',
  );
  if (sure.length > 0) return { by, move: worded(view, pick(sure, random), random) };
  const all = moves.filter((move): move is DualCutMove => move.type === 'dual-cut');
  const special = all.filter((move) => move.detector !== undefined || move.ray !== undefined);
  const cuts = all.filter((move) => move.detector === undefined && move.ray === undefined);
  if (special.length > 0 && random() < DETECTOR_RATE) {
    return { by, move: worded(view, likelyDualCut(view, by, special, random), random) };
  }
  if (cuts.length === 0) return { by, move: worded(view, pick(moves, random), random) };
  const cut = random() < GUESS_RATE ? pick(cuts, random) : likelyDualCut(view, by, cuts, random);
  return { by, move: worded(view, cut, random) };
}

/**
 * `agentMove` with a clock, for one game: each move takes a few seconds, and the platform's
 * scheduled moves come at their own times, as `runDue` plays them. Between a stop and its "Go"
 * (mission 30), where no action is allowed, the clock moves to "Go" but for a signal now and then. In
 * a mission that schedules nothing it plays as `agentMove` does.
 */
export function timedAgent(): (
  table: BombBustersState,
  random: () => number,
) => NextMove<BombBustersMove | BombBustersSystemMove> {
  let now = 0;
  return (table, random) => {
    const due =
      table.phase === 'playing' ? missionSchedule(table).sort((a, b) => a.at - b.at)[0] : undefined;
    if (!due || table.phase === 'waiting') return { ...agentMove(table, random), at: now };
    const at = now + THINK_MS.min + random() * (THINK_MS.max - THINK_MS.min);
    if (due.at > at) {
      const closed = table.missionData.speed?.open === false && !missionWaitsFor(table);
      const next = closed ? signalMove(table, random) : agentMove(table, random);
      if (next) {
        now = Math.round(at);
        return { ...next, at: now };
      }
    }
    now = Math.max(now, due.at);
    return { by: 'system', move: due.move, at: now };
  };
}

// A random player for tests and the random-play script. It plays from its own view only (never
// the full state): a Solo Cut or Reveal Your Red Wires when allowed, else the Dual Cut its view
// makes most likely (Info tokens, and the range between the known wires around a hidden one on
// a sorted stand), and now and then a plain guess, so games reach success and both failures.
// Now and then it uses its Double Detector on the likeliest pair, and a teammate asked to answer
// one picks either legal wire (never the red one for the Info token).
import type { NextMove } from '@platform/engine/testing';
import { inPlayCount, uncutElsewhere } from './hand';
import { legalMoves } from './legal';
import type { BombBustersMove, DualCutMove } from './moves';
import { slotAt, type Board, type BombBustersState, type SeatId, type Slot } from './types';
import { gameViewFor } from './views';
import { BLUE_VALUES, tileOf, type NamedValue } from './wires';

/** How often the agent guesses instead of playing its best Dual Cut. */
const GUESS_RATE = 0.1;
/** How often the agent uses its Double Detector (once per mission) while it still can. */
const DETECTOR_RATE = 0.25;

const pick = <T>(items: readonly T[], random: () => number): T =>
  items[Math.floor(random() * items.length)] as T;

/** A known sort key for a slot: its face if seen, else a blue Info token's number. */
function knownKey(slot: Slot): number | null {
  if (slot.face !== null) return tileOf(slot.face).sortKey;
  return typeof slot.info === 'number' ? slot.info : null;
}

/**
 * How likely a hidden wire is to be `value`, from the viewer's view: its Info token if it has
 * one, else the wires still unseen whose sort keys fit between the known wires around it.
 */
function likelihood(view: Board, seat: SeatId, target: string, value: NamedValue): number {
  const found = slotAt(view, target);
  if (!found) return 0;
  if (found.slot.info !== null) return found.slot.info === value ? 1 : 0;
  const [, standNo, positionNo] = target.split(':').map(Number) as [number, number, number];
  const stand = view.stands[found.seat]?.[standNo - 1] ?? [];
  let lo = 0;
  let hi = 13;
  for (let i = positionNo - 2; i >= 0; i--) {
    const key = knownKey(stand[i] as Slot);
    if (key !== null) {
      lo = key;
      break;
    }
  }
  for (let i = positionNo; i < stand.length; i++) {
    const key = knownKey(stand[i] as Slot);
    if (key !== null) {
      hi = key;
      break;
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
    .filter((slot) => slot.status === 'revealed').length;
  weights.set('red', Math.max(0, view.inPlay.red - revealed) * markerShare('red'));
  const total = [...weights.values()].reduce((sum, weight) => sum + weight, 0);
  return total > 0 ? (weights.get(value) ?? 0) / total : 0;
}

/**
 * The Dual Cut the view makes most likely to succeed (ties broken at random); a Double Detector
 * succeeds when either wire matches. Each wire's likelihood is worked out once per value.
 */
function likelyDualCut(
  view: Board,
  seat: SeatId,
  cuts: readonly DualCutMove[],
  random: () => number,
): DualCutMove {
  const known = new Map<string, number>();
  const chance = (target: string, value: NamedValue) => {
    const key = `${target}=${value}`;
    let score = known.get(key);
    if (score === undefined) {
      score = likelihood(view, seat, target, value);
      known.set(key, score);
    }
    return score;
  };
  let best: DualCutMove[] = [];
  let bestScore = -1;
  for (const cut of cuts) {
    const value = cut.value as NamedValue;
    const first = chance(cut.target, value);
    const score = cut.second ? 1 - (1 - first) * (1 - chance(cut.second, value)) : first;
    if (score > bestScore + 1e-9) {
      best = [cut];
      bestScore = score;
    } else if (Math.abs(score - bestScore) <= 1e-9) {
      best.push(cut);
    }
  }
  return pick(best, random);
}

/**
 * The next move of a random game: the seat whose turn it is, or the teammate answering its
 * Double Detector.
 */
export function agentMove(
  table: BombBustersState,
  random: () => number,
): NextMove<BombBustersMove> {
  if (table.phase === 'waiting') throw new Error('random play needs every seat taken');
  if (table.phase === 'over') throw new Error('the mission is over');
  if (table.pending) {
    const by = table.pending.seat;
    const answers = legalMoves(gameViewFor(table, by), by);
    if (answers.length === 0) throw new Error(`no answer for ${by}`);
    return { by, move: pick(answers, random) };
  }
  const by = table.turn;
  const view = gameViewFor(table, by);
  const moves = legalMoves(view, by);
  if (moves.length === 0) throw new Error(`no legal move for ${by}`);
  if (view.phase === 'info') return { by, move: pick(moves, random) };
  const sure = moves.filter((move) => move.type === 'solo-cut' || move.type === 'reveal-red');
  if (sure.length > 0) return { by, move: pick(sure, random) };
  const all = moves.filter((move): move is DualCutMove => move.type === 'dual-cut');
  const doubles = all.filter((move) => move.detector === 'double');
  const cuts = all.filter((move) => move.detector === undefined);
  if (doubles.length > 0 && random() < DETECTOR_RATE) {
    return { by, move: likelyDualCut(view, by, doubles, random) };
  }
  if (cuts.length === 0) return { by, move: pick(moves, random) };
  if (random() < GUESS_RATE) return { by, move: pick(cuts, random) };
  return { by, move: likelyDualCut(view, by, cuts, random) };
}

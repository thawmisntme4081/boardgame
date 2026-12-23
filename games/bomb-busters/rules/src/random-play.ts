// A random player for tests and the random-play script. It plays from its own view only (never
// the full state): a Solo Cut or Reveal Your Red Wires when allowed, else the Dual Cut its view
// makes most likely (Info tokens, and the range between the known wires around a hidden one on
// a sorted stand), and now and then a plain guess, so games reach success and both failures.
// Now and then it plays its likeliest cut with a detector or the X or Y Ray (the Double Detector,
// and the Triple and Super Detectors and the X or Y Ray once unlocked), and a teammate asked to
// answer one picks any legal wire (never a red one for the Info token). The Stabilizer and the
// Walkie-Talkies come with the other Equipment cards, now and then; the teammate asked for a
// swap gives back any of their uncut wires.
import type { NextMove } from '@platform/engine/testing';
import { pointedWires } from './detector';
import { infoIsFake, inPlayCount, uncutElsewhere } from './hand';
import { legalMoves } from './legal';
import { missionPopup } from './missions/modules';
import { lockedValues } from './missions/sequence';
import { redValueOf } from './missions/redValue';
import type { BombBustersMove, CutRedsMove, DualCutMove, IndicateMove } from './moves';
import { slotAt, type Board, type BombBustersState, type SeatId, type Slot } from './types';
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
/** How often the agent still names a locked value (mission 9, 16) or the red value (mission 11). */
const AVOID_SLIP = 0.03;
/** How often it tries "Cut the 3 red wires" (mission 13) with a wire it cannot know is red. */
const RED_GUESS_RATE = 0.03;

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

/**
 * How likely a hidden wire is to be `value`, from the viewer's view: its Info token if it has
 * one, else the wires still unseen whose sort keys fit between the known wires around it.
 */
function likelihood(view: Board, seat: SeatId, target: string, value: NamedValue): number {
  const found = slotAt(view, target);
  if (!found) return 0;
  const fake = infoIsFake(view, found.seat);
  if (found.slot.info !== null && !fake) return found.slot.info === value ? 1 : 0;
  const [, standNo, positionNo] = target.split(':').map(Number) as [number, number, number];
  const stand = view.stands[found.seat]?.[standNo - 1] ?? [];
  let lo = 0;
  let hi = 13;
  for (let i = positionNo - 2; i >= 0; i--) {
    const key = knownKey(stand[i] as Slot, fake);
    if (key !== null) {
      lo = key;
      break;
    }
  }
  for (let i = positionNo; i < stand.length; i++) {
    const key = knownKey(stand[i] as Slot, fake);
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
  // A fake token says "not this value".
  if (fake && found.slot.info !== null) weights.set(found.slot.info as NamedValue, 0);
  const total = [...weights.values()].reduce((sum, weight) => sum + weight, 0);
  return total > 0 ? (weights.get(value) ?? 0) / total : 0;
}

/**
 * The Dual Cut the view makes most likely to succeed (ties broken at random); with a detector it
 * succeeds when any wire pointed at matches, with the X or Y Ray when the wire is either value.
 * Each wire's likelihood is worked out once per value.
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
    const values = [cut.value, ...(cut.ray ? [cut.ray.value] : [])] as NamedValue[];
    const wires = cut.detector ? pointedWires(view, cut) : [cut.target];
    const miss = wires.reduce<number>((product, wire) => {
      const hit = values.reduce<number>((sum, value) => sum + chance(wire, value), 0);
      return product * (1 - Math.min(1, hit));
    }, 1);
    const score = 1 - miss;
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
 * The next move of a random game: the seat whose turn it is, or the teammate answering a
 * detector or the Walkie-Talkies; now and then an Equipment card from any seat.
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
  if (table.pending) {
    const by = table.pending.seat;
    const answers = legalMoves(gameViewFor(table, by), by);
    if (answers.length === 0) throw new Error(`no answer for ${by}`);
    return { by, move: pick(answers, random) };
  }
  // Equipment from any seat, whoever's turn it is (the cards allowed at any time, and the turn's
  // seat's own).
  if (random() < EQUIPMENT_RATE) {
    const user = pick(table.seats, random);
    const uses = legalMoves(gameViewFor(table, user), user).filter(
      (move) => move.type === 'use-equipment',
    );
    // A card first, then one of its choices, so a card with many (the Walkie-Talkies, the Labels)
    // is not picked more often than the others.
    const cards = [...new Set(uses.map((move) => move.card))];
    if (cards.length > 0) {
      const card = pick(cards, random);
      return {
        by: user,
        move: pick(
          uses.filter((move) => move.card === card),
          random,
        ),
      };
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
  const allMoves = legalMoves(view, by);
  if (allMoves.length === 0) throw new Error(`no legal move for ${by}`);
  // Setup tokens: Rhett's fake ones, mission 13's drawn token, the usual true ones.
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
  const rest = allMoves.filter((move) => move.type !== 'cut-reds');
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
  // values (missions 9, 16) and the red value (mission 11).
  const avoid = new Set<number>(lockedValues(view));
  const redValue = redValueOf(view);
  if (redValue !== null) avoid.add(redValue);
  const named = (move: BombBustersMove): boolean =>
    (move.type === 'solo-cut' || move.type === 'dual-cut') &&
    (avoid.has(Number(move.value)) ||
      (move.type === 'dual-cut' && move.ray !== undefined && avoid.has(Number(move.ray.value))));
  const careful = rest.filter((move) => !named(move));
  const moves = avoid.size > 0 && careful.length > 0 && random() >= AVOID_SLIP ? careful : rest;
  if (moves.length === 0) return { by, move: pick(allMoves, random) };
  // A Solo Cut is sure, but not of a value that explodes (mission 11's red value, Q62).
  const sure = moves.filter(
    (move) => (move.type === 'solo-cut' && !named(move)) || move.type === 'reveal-red',
  );
  if (sure.length > 0) return { by, move: pick(sure, random) };
  const all = moves.filter((move): move is DualCutMove => move.type === 'dual-cut');
  const special = all.filter((move) => move.detector !== undefined || move.ray !== undefined);
  const cuts = all.filter((move) => move.detector === undefined && move.ray === undefined);
  if (special.length > 0 && random() < DETECTOR_RATE) {
    return { by, move: likelyDualCut(view, by, special, random) };
  }
  if (cuts.length === 0) return { by, move: pick(moves, random) };
  if (random() < GUESS_RATE) return { by, move: pick(cuts, random) };
  return { by, move: likelyDualCut(view, by, cuts, random) };
}

// The moves a seat could make now (for random play, tests and the client's highlights), on the
// state or on the seat's own view. Every move listed passes `checkMove`. A Dual Cut is listed
// once per wire pointed at and value named, with the player's first wire of that value as the
// one to cut: the player's other wires of the same value give the same cut. The Double Detector's
// cuts come next, once per pair of one teammate's wires (left to right) and value named. Then the
// cuts with the Equipment cards that change a Dual Cut, a sample (every choice would be thousands):
// the Triple Detector on 3 wires next to each other in a teammate's hand, the Super Detector on
// each teammate's stand, the X or Y Ray on every wire with every pair of values, and with each
// detector on those same wires (the Double Detector on 2 wires next to each other). The Equipment
// cards a seat may use come last: any seat's `any-time` cards, and the turn's seat's others too; a
// card whose effect is not written is left out. While a teammate's answer is pending, only that
// teammate has moves: the answers that pass (a matching wire to cut, a wire that is not red
// for the Info token, or any uncut wire of theirs to give back for the Walkie-Talkies).
import { checkCardReady } from './equipment';
import { equipmentCandidates } from './equipmentUse';
import { handOf, heldOf, namedValuesIn, valueOf } from './hand';
import { checkMove, type BombBustersMove, type DualCutMove } from './moves';
import type { Board, DetectorKind, SeatId, WireId } from './types';
import type { NamedValue } from './wires';

export function legalMoves(board: Board, seat: SeatId): BombBustersMove[] {
  if (!board.seats.includes(seat)) return [];
  const pending = board.pending;
  if (pending) {
    if (pending.seat !== seat || !pending.prompt || board.phase !== 'playing') return [];
    // The Walkie-Talkies: any of the teammate's uncut wires goes back.
    if (pending.kind === 'swap') {
      return handOf(board, seat).map(({ id }): BombBustersMove => ({
        type: 'choose-swap',
        wire: id,
      }));
    }
    const prompt = pending.prompt;
    // The red wire of a `choose-info` is not a legal answer (`info-on-red`).
    return pending.wires
      .map((wire): BombBustersMove => ({ type: prompt, wire }))
      .filter((move) => checkMove(board, seat, move).ok);
  }
  const equipment = equipmentCandidates(board, seat).filter(
    (move) => checkMove(board, seat, move).ok,
  );
  if (board.turn !== seat) return equipment;
  const moves: BombBustersMove[] = [];
  if (board.phase === 'info') {
    for (const { id, slot } of handOf(board, seat)) {
      if (typeof valueOf(slot) === 'number') moves.push({ type: 'place-info', wire: id });
    }
  } else if (board.phase === 'playing') {
    moves.push({ type: 'reveal-red' });
    const values = namedValuesIn(board, seat);
    for (const value of values) moves.push({ type: 'solo-cut', value });
    const targets = board.seats
      .filter((other) => other !== seat)
      .flatMap((other) => handOf(board, other));
    for (const value of values) {
      const own = heldOf(board, seat, value)[0];
      if (!own) continue;
      for (const target of targets) {
        moves.push({ type: 'dual-cut', target: target.id, value, own: own.id });
      }
    }
  }
  const legal = moves.filter((move) => checkMove(board, seat, move).ok);
  return [
    ...legal,
    ...doubleDetectorCuts(board, seat, legal),
    ...equipmentCuts(board, seat, legal),
    ...equipment,
  ];
}

/**
 * The Double Detector's cuts, built from the plain Dual Cuts already found legal: each value
 * named and each pair of one teammate's wires in hand. With the card unused they pass
 * `checkMove` by construction (two different uncut wires of one teammate, a value and own wire
 * already accepted), so they are not checked one by one: a hand gives hundreds of pairs.
 */
function doubleDetectorCuts(
  board: Board,
  seat: SeatId,
  legal: readonly BombBustersMove[],
): DualCutMove[] {
  const character = board.characters[seat];
  if (board.phase !== 'playing' || !character || character.used) return [];
  const cuts: DualCutMove[] = [];
  const named = new Map<string, DualCutMove>();
  for (const move of legal) {
    if (move.type === 'dual-cut' && !named.has(String(move.value))) {
      named.set(String(move.value), move);
    }
  }
  for (const plain of named.values()) {
    for (const other of board.seats) {
      if (other === seat) continue;
      const hand = handOf(board, other);
      for (let i = 0; i < hand.length; i++) {
        for (let j = i + 1; j < hand.length; j++) {
          const cut: DualCutMove = {
            type: 'dual-cut',
            target: hand[i]!.id,
            value: plain.value,
            own: plain.own,
            detector: 'double',
            second: hand[j]!.id,
          };
          cuts.push(cut);
        }
      }
    }
  }
  return cuts;
}

/** Where a sampled Dual Cut points: a detector (or none) and its wires. */
interface Pointing {
  detector?: DetectorKind;
  target: WireId;
  second?: WireId;
  third?: WireId;
}

/**
 * The sampled cuts with the Triple and Super Detectors and the X or Y Ray (see the top of the
 * file), built from the plain Dual Cuts already found legal (a value held and its own wire). Legal
 * by construction while their cards are ready: wires in a teammate's hand, all different, no
 * yellow with the Triple or Super Detector, two different values held with the X or Y Ray.
 */
function equipmentCuts(
  board: Board,
  seat: SeatId,
  legal: readonly BombBustersMove[],
): DualCutMove[] {
  if (board.phase !== 'playing') return [];
  const owns = new Map<NamedValue, WireId>();
  for (const move of legal) {
    if (move.type === 'dual-cut' && !owns.has(move.value as NamedValue)) {
      owns.set(move.value as NamedValue, move.own);
    }
  }
  const triple = checkCardReady(board, 'triple-detector').ok;
  const superDetector = checkCardReady(board, 'super-detector').ok;
  const ray = checkCardReady(board, 'x-or-y-ray').ok;
  const double = board.characters[seat]?.used === false;
  if (owns.size === 0 || !(triple || superDetector || ray)) return [];
  const pointings: Pointing[] = [];
  for (const other of board.seats) {
    if (other === seat) continue;
    const hand = handOf(board, other).map(({ id }) => id);
    hand.forEach((target, i) => {
      const [second, third] = [hand[i + 1], hand[i + 2]];
      if (ray) pointings.push({ target });
      if (ray && double && second) pointings.push({ detector: 'double', target, second });
      if (triple && second && third) pointings.push({ detector: 'triple', target, second, third });
    });
    if (superDetector) {
      const stands = new Set<string>();
      for (const target of hand) {
        const stand = target.slice(0, target.lastIndexOf(':'));
        if (!stands.has(stand)) pointings.push({ detector: 'super', target });
        stands.add(stand);
      }
    }
  }
  const values = [...owns.entries()];
  const cuts: DualCutMove[] = [];
  for (const pointing of pointings) {
    const noYellow = pointing.detector === 'triple' || pointing.detector === 'super';
    const allowed = values.filter(([value]) => !noYellow || value !== 'yellow');
    // A detector alone (the plain cut and the Double Detector alone are listed already).
    if (noYellow) {
      for (const [value, own] of allowed) cuts.push({ type: 'dual-cut', ...pointing, value, own });
    }
    if (!ray) continue;
    for (let i = 0; i < allowed.length; i++) {
      for (let j = i + 1; j < allowed.length; j++) {
        const [[value, own], [second, secondOwn]] = [allowed[i]!, allowed[j]!];
        cuts.push({
          type: 'dual-cut',
          ...pointing,
          value,
          own,
          ray: { value: second, own: secondOwn },
        });
      }
    }
  }
  return cuts;
}

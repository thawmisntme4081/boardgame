// The moves a seat could make now (for random play, tests and the client's highlights), on the
// state or on the seat's own view. Every move listed passes `checkMove`. A Dual Cut is listed
// once per wire pointed at and value named, with the player's first wire of that value as the
// one to cut: the player's other wires of the same value give the same cut. The Double Detector's
// cuts come last, once per pair of one teammate's wires (left to right) and value named. While a
// teammate's answer is pending, only that teammate has moves: the two answers (one when a
// `choose-info` pointed at a red wire).
import { handOf, heldOf, namedValuesIn, valueOf } from './hand';
import { checkMove, type BombBustersMove, type DualCutMove } from './moves';
import type { Board, SeatId } from './types';

export function legalMoves(board: Board, seat: SeatId): BombBustersMove[] {
  if (!board.seats.includes(seat)) return [];
  const pending = board.pending;
  if (pending) {
    const prompt = pending.prompt;
    if (pending.seat !== seat || !prompt || board.phase !== 'playing') return [];
    // The red wire of a `choose-info` is not a legal answer (`info-on-red`).
    return pending.wires
      .map((wire): BombBustersMove => ({ type: prompt, wire }))
      .filter((move) => checkMove(board, seat, move).ok);
  }
  if (board.turn !== seat) return [];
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
  return [...legal, ...doubleDetectorCuts(board, seat, legal)];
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

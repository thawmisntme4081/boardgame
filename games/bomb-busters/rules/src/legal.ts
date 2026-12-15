// The moves a seat could make now (for random play, tests and the client's highlights), on the
// state or on the seat's own view. Every move listed passes `checkMove`. A Dual Cut is listed
// once per wire pointed at and value named, with the player's first wire of that value as the
// one to cut: the player's other wires of the same value give the same cut.
import { handOf, heldOf, namedValuesIn, valueOf } from './hand';
import { checkMove, type BombBustersMove } from './moves';
import type { Board, SeatId } from './types';

export function legalMoves(board: Board, seat: SeatId): BombBustersMove[] {
  if (board.turn !== seat || !board.seats.includes(seat)) return [];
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
  return moves.filter((move) => checkMove(board, seat, move).ok);
}

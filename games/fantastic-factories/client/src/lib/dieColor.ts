// Which color a die is drawn in: each seat has its own, extra dice are white, and so are all
// the dice of a solo game's player (The Machine has the colored ones).
import type { SeatId } from '@factories/rules';

export type DieColor = 'red' | 'blue' | 'green' | 'purple' | 'yellow' | 'white';

const SEAT_COLORS: Record<SeatId, DieColor> = {
  p1: 'red',
  p2: 'blue',
  p3: 'green',
  p4: 'purple',
  p5: 'yellow',
};

/** The color of a seat's dice; its extra dice are white, and all of them in a solo game. */
export const dieColor = (seat: SeatId, extra = false, solo = false): DieColor =>
  extra || solo ? 'white' : SEAT_COLORS[seat];

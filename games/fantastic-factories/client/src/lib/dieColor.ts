// Which color a die is drawn in: each seat has its own, extra dice are white.
import type { SeatId } from '@factories/rules';

export type DieColor = 'red' | 'blue' | 'green' | 'purple' | 'yellow' | 'white';

const SEAT_COLORS: Record<SeatId, DieColor> = {
  p1: 'red',
  p2: 'blue',
  p3: 'green',
  p4: 'purple',
  p5: 'yellow',
};

/** The color of a seat's dice; its extra dice are white. */
export const dieColor = (seat: SeatId, extra = false): DieColor =>
  extra ? 'white' : SEAT_COLORS[seat];

// A message every seat must close before anything else (`ack-popup`), shared by the modules that open
// one: the mission timer's (missions 19 and 30, `timer.ts`) and the circus's opening (mission 42,
// `circus.ts`). The module keeps the popup in its open data and answers the `popup` hook with
// `popupWaits`; the core then refuses every other move (`popup-open`).
import { fail, ok, type Board, type Check, type SeatId } from '../types';

/** "OK" on the open popup: the last seat's closes it and the module's clock runs from that moment. */
export interface AckPopupMove {
  type: 'ack-popup';
}

/** An open popup: the clock is stopped until every seat is in `acked`. */
export interface MissionPopup<Id extends string = string> {
  id: Id;
  /** The seats that have pressed OK (an OK stays the seat's when its player leaves, Q70). */
  acked: SeatId[];
}

/**
 * Whether `seat` may press OK on `popup` now (`null`: none is open). A held seat's OK is waited for, so
 * whoever takes the seat over presses it.
 */
export function checkAckPopup(popup: MissionPopup | null, seat: SeatId): Check {
  if (!popup) return fail('no-popup');
  return popup.acked.includes(seat) ? fail('already-acked') : ok;
}

/** The seats that have still to press OK on `popup`. */
export const popupWaits = (board: Board, popup: MissionPopup): SeatId[] =>
  board.seats.filter((seat) => !popup.acked.includes(seat));

/** `seat` presses OK on `popup` (on a draft): whether it was the last one, so the popup closes. */
export function ackPopup(board: Board, popup: MissionPopup, seat: SeatId): boolean {
  popup.acked.push(seat);
  return popupWaits(board, popup).length === 0;
}

// The character roles of missions 14 and 17: the holder of the Captain card plays a role for the
// whole mission (the rookie, Rhett). The character cards are dealt at random and the Captain card's
// holder is the Captain, as in every mission (Q47), so the role goes to the Captain's seat. The
// role is public: it is written on the character card (`Character.role`), which every view shows.
import type { Board, CharacterRole, GameState, SeatId } from '../types';

/** Gives the Captain's character card `role` (a module's `setup`, on a draft). */
export function giveCaptainRole(state: GameState, role: CharacterRole): void {
  const card = state.characters[state.captain];
  if (card) card.role = role;
}

/** Whether `seat`'s character card carries `role` on `board` (a state or a view). */
export const hasRole = (board: Board, seat: SeatId, role: CharacterRole): boolean =>
  board.characters[seat]?.role === role;

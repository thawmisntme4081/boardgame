// Mission 10's "Snip!" (module `snip`; Q31, Q32, Q34): the experts do not play in clockwise
// order. After the setup tokens and after each turn nobody is active (`turn` is `null`, `nextTurn`)
// and the timer keeps running; an expert claims the next turn with the `snip` move and becomes the
// active player (the Captain does not play first). Snip! is allowed for a seated expert (a held
// seat cannot) who still has wires and an allowed action, while nobody is active and no answer is
// pending; the expert who just played may not take 2 turns in a row, except with 2 players or when
// nobody else can play (Q32: "the only expert still in the game"; an expert with wires but no
// allowed action cannot play either, so the turn never gets stuck).
//
// First press wins: the server applies moves one at a time, so the first `snip` it receives makes
// its sender active and every later one is refused (`turn-taken`), with no change. Once a player
// has snipped, the turn's Equipment works as on any turn (`your-turn` cards, the Stabilizer before
// the action).
//
// All of it is open: who is active (`turn`) and who played last (`missionData.snip.last`).
import { hasWires } from '../hand';
import { canAct, plays } from '../turns';
import { fail, ok, type Board, type Check, type SeatId } from '../types';
import { missionStartTurn, type MissionModule } from './modules';

/** "Snip!": the sender claims the next turn and becomes the active player. */
export interface SnipMove {
  type: 'snip';
}

/** The open data: who played the last turn (`null` before the first one). */
export interface SnipData {
  last: SeatId | null;
}

/** Whether `seat` may press Snip! now (on a state or a view: open data only). */
export function checkSnip(board: Board, seat: SeatId): Check {
  if (board.phase !== 'playing') return fail('not-playing');
  if (board.turn !== null) return fail('turn-taken');
  if (board.held.includes(seat)) return fail('seat-held');
  if (!hasWires(board, seat)) return fail('no-wires');
  if (!canAct(board, seat)) return fail('no-action');
  const last = board.missionData.snip?.last ?? null;
  if (last === seat && board.seats.length > 2) {
    const othersPlay = board.seats.some((other) => other !== seat && plays(board, other));
    if (othersPlay) return fail('just-played');
  }
  return ok;
}

export const snipModule: MissionModule<'snip'> = {
  id: 'snip',
  setup(state) {
    state.missionData.snip = { last: null };
  },
  // Nobody is active until someone presses Snip!; the one who just played is remembered.
  nextTurn(state, played) {
    state.turn = null;
    state.missionData.snip = { last: played };
    return true;
  },
  checkMove: (board, seat, move) => (move.type === 'snip' ? checkSnip(board, seat) : null),
  playMove(state, seat, move) {
    if (move.type !== 'snip') return;
    state.turn = seat;
    missionStartTurn(state);
  },
  moves: (): SnipMove[] => [{ type: 'snip' }],
};

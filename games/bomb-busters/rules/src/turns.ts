// After each action (rulebook pages 6-7): a Validation token once the 4th wire of a blue number
// is cut, success once every stand is empty, then the next turn clockwise, skipping players whose
// stands are empty (page 7) and players with no allowed action (Q13). Failures (a red wire, the
// skull) end the mission inside the Dual Cut itself.
import { cutCount, endMission, handOf, hasWires, namedValuesIn, valueOf } from './hand';
import { checkRevealRedRule } from './revealRed';
import { checkSoloCutRule } from './soloCut';
import { clockwiseFrom, type Board, type GameState, type SeatId } from './types';
import { BLUE_COPIES } from './wires';

/**
 * Whether `seat` has an allowed action, whoever's turn it is: Reveal Your Red Wires, a Solo Cut,
 * or a Dual Cut (a wire it may name, and a teammate with a wire in hand to point at).
 */
export function canAct(board: Board, seat: SeatId): boolean {
  if (checkRevealRedRule(board, seat).ok) return true;
  const values = namedValuesIn(board, seat);
  if (values.some((value) => checkSoloCutRule(board, seat, { type: 'solo-cut', value }).ok)) {
    return true;
  }
  const canName = handOf(board, seat).some(({ slot }) => valueOf(slot) !== 'red');
  return canName && board.seats.some((other) => other !== seat && hasWires(board, other));
}

/** Whether `seat` takes a turn now: it has wires and an allowed action. */
export const plays = (board: Board, seat: SeatId) => hasWires(board, seat) && canAct(board, seat);

/**
 * The seat that plays from `first` on, clockwise (`first` itself included), or `null` when no
 * seat can play.
 */
function playingFrom(board: Board, first: SeatId): SeatId | null {
  return clockwiseFrom(board.seats, first).find((seat) => plays(board, seat)) ?? null;
}

/** The seat after `seat`, clockwise. */
const after = (board: Board, seat: SeatId): SeatId =>
  board.seats[(board.seats.indexOf(seat) + 1) % board.seats.length] as SeatId;

/** Play begins with the Captain, or the first seat after it that can play (on a draft). */
export function beginPlay(state: GameState): GameState {
  state.phase = 'playing';
  state.turn = playingFrom(state, state.captain) ?? state.captain;
  return state;
}

/**
 * Ends an action (on a draft): Validation tokens, success, then the next turn. The active player
 * plays again only when nobody else can.
 */
export function afterAction(state: GameState): void {
  // The Stabilizer's effect ends with the turn.
  state.stabilized = false;
  for (const value of state.inPlay.blue) {
    if (!state.validated.includes(value) && cutCount(state, value) === BLUE_COPIES) {
      state.validated.push(value);
    }
  }
  if (state.phase === 'over') return;
  if (state.seats.every((seat) => !hasWires(state, seat))) {
    endMission(state, 'defused');
    return;
  }
  // Someone always has an action while wires remain (a Dual Cut, else every non-red wire is in
  // one hand and Solo Cuts it, else only red wires remain and are revealed), so `null` would be
  // a bug; the turn then stays on the next seat with wires.
  const next = after(state, state.turn);
  state.turn =
    playingFrom(state, next) ??
    clockwiseFrom(state.seats, next).find((seat) => hasWires(state, seat)) ??
    next;
}

/**
 * The active player skips their turn and `next` plays instead (Coffee Mug; on a draft): the turns
 * then go on clockwise from `next` as after any action. No Validation or success check is needed
 * (nothing was cut). A Stabilizer flipped this turn lapses with it.
 */
export function skipTurnTo(state: GameState, next: SeatId): void {
  state.stabilized = false;
  state.turn = next;
}

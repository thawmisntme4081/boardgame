// After each action (rulebook pages 6-7): a Validation token once the 4th wire of a blue number
// is cut, success once every stand is empty, then the next turn clockwise, skipping players whose
// stands are empty (page 7) and players with no allowed action (Q13). Failures (a red wire, the
// skull) end the mission inside the Dual Cut itself. The mission modules' `endAction` hooks run after
// the Validation tokens, before the success check (mission 29's guess is revealed). Each time a turn begins (play begins, the
// turn passes, the Coffee Mug) the mission modules' `startTurn` hooks run: one may end the
// mission (missions 9 and 16: a player holding only wires they cannot cut, Q60). A mission module
// may choose who plays next instead of the clockwise order (`nextTurn`: mission 10 leaves nobody
// active until someone presses Snip!); `startTurn` then runs once someone is active.
import { checkConstrainedTarget, checkConstrainedValue, constraintsOf } from './constraints';
import {
  actsAsRed,
  blindWireOf,
  cutCount,
  endMission,
  handOf,
  hasWires,
  isBlind,
  namedValuesIn,
  seenHandOf,
  valueOf,
} from './hand';
import {
  missionCanAct,
  missionCannotAct,
  missionEndAction,
  missionMidTurn,
  missionNextTurn,
  missionPlacesValidation,
  missionStartTurn,
} from './missions/modules';
import { checkRevealRedRule } from './revealRed';
import { checkSoloCutRule } from './soloCut';
import { clockwiseFrom, type Board, type GameState, type SeatId } from './types';
import { BLUE_COPIES, type NamedValue } from './wires';

/**
 * Whether `seat` has an allowed action, whoever's turn it is: Reveal Your Red Wires, a Solo Cut,
 * a Dual Cut (a wire it may name, and a teammate with a wire in hand to point at), or an action of
 * the mission's own (mission 13's "cut the 3 red wires", the module's `canAct`). A mission may leave a seat without one (`cannotAct`: mission 26),
 * and so may its Constraint cards (missions 31 on, Q114): the Dual Cut needs a value and a wire they allow.
 */
export function canAct(board: Board, seat: SeatId): boolean {
  if (missionCannotAct(board, seat)) return false;
  return missionCanAct(board, seat) || hasUsualAction(board, seat);
}

/**
 * Whether `seat` has one of the rulebook's actions, its Constraint cards applied, whatever the mission's
 * own hooks (`canAct`, `cannotAct`) say. A wire the seat does not see (mission 38) may be named for some
 * value or added to a Solo Cut; a teammate's is no target. Its face is never read.
 */
export function hasUsualAction(board: Board, seat: SeatId): boolean {
  if (checkRevealRedRule(board, seat).ok) return true;
  const values = namedValuesIn(board, seat);
  const blind = blindWireOf(board, seat) !== null;
  const solos = blind ? [{}, { blind: true as const }] : [{}];
  if (
    values.some((value) =>
      solos.some((solo) => checkSoloCutRule(board, seat, { type: 'solo-cut', value, ...solo }).ok),
    )
  ) {
    return true;
  }
  // A wire that acts as red (mission 11) is never cut by a Dual Cut, so it does not count here.
  // Nor does a value the seat's Constraint cards forbid (another seat's face hidden in a view may be
  // an allowed one: only the server knows).
  const canName = seenHandOf(board, seat).some(({ slot }) => {
    if (actsAsRed(board, slot)) return false;
    const value = valueOf(slot);
    return value === null || checkConstrainedValue(board, seat, value as NamedValue).ok;
  });
  return (
    (canName || blind) &&
    board.seats.some(
      (other) =>
        other !== seat &&
        handOf(board, other).some(
          ({ id }) => !isBlind(board, id) && checkConstrainedTarget(board, seat, id).ok,
        ),
    )
  );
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

/**
 * Who the usual clockwise order gives the turn to after `played` (`null`: play begins, from the
 * Captain on), and the seats with wires it skips on the way (no allowed action), in turn order;
 * `null` when nobody can play. For the modules that tell the table who was skipped.
 */
export function nextInOrder(
  board: Board,
  played: SeatId | null,
): { turn: SeatId; skipped: SeatId[] } | null {
  const circle = clockwiseFrom(board.seats, played ?? board.captain);
  const order = played === null ? circle : [...circle.slice(1), played];
  const next = order.findIndex((seat) => plays(board, seat));
  if (next < 0) return null;
  return {
    turn: order[next]!,
    skipped: order.slice(0, next).filter((seat) => hasWires(board, seat)),
  };
}

/** A turn begins (on a draft): the modules' `startTurn` hooks, once someone is active. */
function startTurn(state: GameState): void {
  if (state.turn !== null) missionStartTurn(state);
}

/**
 * Play begins with the Captain, or the first seat after it that can play, unless the mission
 * chooses otherwise (`nextTurn`) (on a draft).
 */
export function beginPlay(state: GameState): GameState {
  state.phase = 'playing';
  if (!missionNextTurn(state, null)) {
    state.turn = playingFrom(state, state.captain) ?? state.captain;
  }
  startTurn(state);
  return state;
}

/**
 * Puts a Validation token on each blue number whose 4 wires are now cut (on a draft), unless the mission
 * places none any more (mission 42's Clowns).
 */
export function placeValidations(state: GameState): void {
  if (!missionPlacesValidation(state)) return;
  for (const value of state.inPlay.blue) {
    if (!state.validated.includes(value) && cutCount(state, value) === BLUE_COPIES) {
      state.validated.push(value);
    }
  }
}

/** Ends the mission, defused, when every stand is empty (on a draft). */
export function defuseIfEmpty(state: GameState): void {
  if (state.seats.every((seat) => !hasWires(state, seat))) endMission(state, 'defused');
}

/**
 * Ends an action (on a draft): Validation tokens, the mission's own step (`endAction`), success, then
 * the next turn. The active player plays again only when nobody else can.
 */
export function afterAction(state: GameState): void {
  // The Stabilizer's effect ends with the turn.
  state.stabilized = false;
  placeValidations(state);
  if (state.phase === 'over' || missionEndAction(state)) return;
  defuseIfEmpty(state);
  if (state.phase === 'playing') passTurn(state, state.turn);
}

/** The turn passes on after `played` (on a draft), who plays again only when nobody else can. */
function passTurn(state: GameState, played: SeatId | null): void {
  if (!missionNextTurn(state, played)) {
    // Someone always has an action while wires remain (a Dual Cut, else every non-red wire is in
    // one hand and Solo Cuts it, else only red wires remain and are revealed), so `null` would be
    // a bug; the turn then stays on the next seat with wires.
    const next = after(state, played ?? state.captain);
    state.turn =
      playingFrom(state, next) ??
      clockwiseFrom(state.seats, next).find((seat) => hasWires(state, seat)) ??
      next;
  }
  startTurn(state);
}

/**
 * The Walkie-Talkies' swap may take the active player's last wire they may name (missions 26 and 30,
 * `cannotAct`; missions 31 on, a Constraint card), and so may mission 30's stop that reveals its three
 * cards: they are skipped as if their turn had not begun (on a draft), unless the mission's `midTurn`
 * hook lifts what holds them back (mission 31) or ends the turn itself (mission 34). Nothing happens otherwise.
 */
export function skipIfStuck(state: GameState): void {
  if (state.phase !== 'playing' || state.turn === null) return;
  missionMidTurn(state);
  const constrained = constraintsOf(state, state.turn).length > 0 && !canAct(state, state.turn);
  if (!constrained && !missionCannotAct(state, state.turn)) return;
  state.stabilized = false;
  const before = state.seats.indexOf(state.turn) + state.seats.length - 1;
  passTurn(state, state.seats[before % state.seats.length]!);
}

/**
 * The active player's turn ends before their action, by a mission's rule (on a draft; mission 34: the
 * weakest link is stuck): the next player's begins. A Stabilizer flipped this turn lapses with it.
 */
export function endTurnEarly(state: GameState): void {
  state.stabilized = false;
  passTurn(state, state.turn);
}

/**
 * The active player skips their turn and `next` plays instead (Coffee Mug; on a draft): the turns
 * then go on clockwise from `next` as after any action. No Validation or success check is needed
 * (nothing was cut). A Stabilizer flipped this turn lapses with it.
 */
export function skipTurnTo(state: GameState, next: SeatId): void {
  state.stabilized = false;
  state.turn = next;
  startTurn(state);
}

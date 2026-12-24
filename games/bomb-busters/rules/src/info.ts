// The setup Info tokens (rulebook page 4): starting with the Captain and going clockwise, each
// player puts one Info token in front of one of their own blue wires, showing its value. One
// token per player even with two stands; never a yellow token; a player with no blue wire
// places none (Q15). Play starts with the Captain after the last token (`beginPlay`).
//
// Mission rules through the modules' `infoStep` hook: a seat may place no token at all (`skips`:
// the 2-player Captain of mission 11); a wire that acts as red (mission 11, `actsAsRed`) never
// gets a setup token (`info-on-red`, Q38); a module may refuse a wire (`check`: mission 13's
// drawn token goes only on a wire of its value, `wrong-info-value`; mission 20: not on an X wire,
// `x-wire`), and a seat with no wire it
// accepts places none. A seat may place fake tokens instead of its true one (`fakes`: mission 17's
// Rhett places 2): each in the move's `value`, a blue value 1-12 that is not the wire's
// (`not-fake`), on another of its wires (`has-info`), never one that acts as red (`info-on-red`);
// the seat keeps the turn until it has placed them all (or has no wire left for one). A `value`
// from any other seat is refused (`no-fake-info`). What a true token shows, and whether one may go on
// the wire (`no-count-token`), is `infoTokenOf`'s answer (missions 21 and 24 replace the tokens). A
// seat's step may also be a mission move of a module's own (`ownMove`: mission 22's
// `place-negatives`): `place-info` is then refused (`other-setup-step`) and the module ends the step
// with `endInfoStep`. The tokens begin only once no module awaits a setup step of its own
// (`setupStep`: the character pick, missions 31 on). No token goes on a wire its owner does not see (mission
// 38, `flipped-wire`), whatever its color.
import { actsAsRed, handOf, infoTokenOf, isBlind, seenHandOf, valueOf } from './hand';
import {
  missionInfoCheck,
  missionInfoFakes,
  missionInfoOwnMove,
  missionInfoSkips,
  missionWaitsFor,
} from './missions/modules';
import { beginPlay } from './turns';
import {
  clockwiseFrom,
  fail,
  ok,
  slotAt,
  type Board,
  type Check,
  type GameState,
  type SeatId,
  type Slot,
  type WireId,
} from './types';
import { BLUE_VALUES } from './wires';

export interface PlaceInfoMove {
  type: 'place-info';
  /** One of the player's own uncut blue wires (for a fake token, any that does not act as red). */
  wire: WireId;
  /**
   * A fake token's value (only from a seat whose tokens the mission makes fake, mission 17's
   * Rhett): 1-12, not the wire's. A true token shows the wire's value, so it is never sent.
   */
  value?: number;
}

/** Whether a setup token may go in front of this wire: a blue one that does not act as red. */
const takesToken = (board: Board, slot: Slot) =>
  typeof valueOf(slot) === 'number' && !actsAsRed(board, slot);

/** Whether a fake setup token may go in front of this wire: not one that acts as red, no token yet. */
const takesFake = (board: Board, slot: Slot) => !actsAsRed(board, slot) && slot.info === null;

/** How many fake tokens `seat` has still to place (0 for a seat that places a true one). */
function fakesLeft(board: Board, seat: SeatId): number {
  const placed = handOf(board, seat).filter(({ slot }) => slot.info !== null).length;
  return Math.max(0, missionInfoFakes(board, seat) - placed);
}

/**
 * Whether `seat` has a setup step: the mission does not skip it, and its step is the mission's own
 * move or it has a wire to place a token on (a blue wire that does not act as red, and that the
 * mission accepts; for a fake token, a wire that does not act as red and has no token yet).
 */
function placesToken(board: Board, seat: SeatId): boolean {
  if (missionInfoSkips(board, seat)) return false;
  if (missionInfoOwnMove(board, seat)) return true;
  const fake = missionInfoFakes(board, seat) > 0;
  return seenHandOf(board, seat).some(
    ({ id, slot }) =>
      (fake
        ? takesFake(board, slot)
        : takesToken(board, slot) && infoTokenOf(board, id) !== null) &&
      missionInfoCheck(board, seat, slot, id).ok,
  );
}

/**
 * The first seat to place a token after `after` (or from the Captain when `after` is not
 * given), in clockwise order from the Captain; `null` once every seat has had its chance.
 */
function nextInfoSeat(board: Board, after?: SeatId): SeatId | null {
  const order = clockwiseFrom(board.seats, board.captain);
  const from = after === undefined ? 0 : order.indexOf(after) + 1;
  return order.slice(from).find((seat) => placesToken(board, seat)) ?? null;
}

/**
 * The setup tokens begin, with the Captain or the first seat after it with a blue wire (on a draft).
 * While a module awaits a setup step (`setupStep`) nobody is active; called again after each step.
 */
export function startInfo(state: GameState): GameState {
  if (missionWaitsFor(state)) {
    state.turn = null;
    return state;
  }
  const first = nextInfoSeat(state);
  if (first === null) return beginPlay(state);
  state.phase = 'info';
  state.turn = first;
  return state;
}

export function checkPlaceInfo(board: Board, seat: SeatId, move: PlaceInfoMove): Check {
  if (board.phase !== 'info') return fail('not-info-phase');
  if (board.turn !== seat) return fail('not-your-turn');
  if (missionInfoOwnMove(board, seat)) return fail('other-setup-step');
  const found = slotAt(board, move.wire);
  if (!found) return fail('no-such-wire');
  if (found.seat !== seat) return fail('not-your-wire');
  if (found.slot.status !== 'uncut') return fail('already-cut');
  if (isBlind(board, move.wire)) return fail('flipped-wire');
  if (missionInfoFakes(board, seat) > 0) return checkFake(board, seat, found.slot, move);
  if (move.value !== undefined) return fail('no-fake-info');
  if (typeof valueOf(found.slot) !== 'number') return fail('not-blue');
  if (!takesToken(board, found.slot)) return fail('info-on-red');
  if (infoTokenOf(board, move.wire) === null) return fail('no-count-token');
  return missionInfoCheck(board, seat, found.slot, move.wire);
}

/** A fake setup token's own rules (the seat's own uncut wire is checked already). */
function checkFake(board: Board, seat: SeatId, slot: Slot, move: PlaceInfoMove): Check {
  const { value, wire } = move;
  if (value === undefined) return fail('not-fake');
  if (!BLUE_VALUES.includes(value)) return fail('bad-value');
  if (actsAsRed(board, slot)) return fail('info-on-red');
  if (slot.info !== null) return fail('has-info');
  if (valueOf(slot) === value) return fail('not-fake');
  const mission = missionInfoCheck(board, seat, slot, wire);
  return mission.ok ? ok : mission;
}

/**
 * The setup tokens `seat` could place now, before the checks (for `legalMoves`): a true token on
 * each of its blue wires, or a fake one with every value but the wire's on each of its wires.
 */
export function infoMoves(board: Board, seat: SeatId): PlaceInfoMove[] {
  const fake = missionInfoFakes(board, seat) > 0;
  return seenHandOf(board, seat).flatMap(({ id, slot }): PlaceInfoMove[] => {
    const own = valueOf(slot);
    if (!fake) return typeof own === 'number' ? [{ type: 'place-info', wire: id }] : [];
    return BLUE_VALUES.filter((value) => value !== own).map((value) => ({
      type: 'place-info',
      wire: id,
      value,
    }));
  });
}

/**
 * Places the token (on a draft; the move must be legal): what a true token shows on the wire
 * (`infoTokenOf`), or the fake value the move gives. The seat keeps the turn while it has fake
 * tokens left to place, else it passes to the next seat.
 */
export function placeInfo(state: GameState, seat: SeatId, move: PlaceInfoMove): void {
  const found = slotAt(state, move.wire)!;
  const value = move.value ?? infoTokenOf(state, move.wire)!;
  found.slot.info = value;
  state.lastAction = {
    type: 'place-info',
    seat,
    wire: move.wire,
    value,
  };
  if (fakesLeft(state, seat) > 0 && placesToken(state, seat)) return;
  endInfoStep(state, seat);
}

/**
 * `seat`'s setup step is over (on a draft; also called by a module whose own move is the step,
 * `ownMove`): the next seat's, or play begins.
 */
export function endInfoStep(state: GameState, seat: SeatId): void {
  const next = nextInfoSeat(state, seat);
  if (next === null) beginPlay(state);
  else state.turn = next;
}

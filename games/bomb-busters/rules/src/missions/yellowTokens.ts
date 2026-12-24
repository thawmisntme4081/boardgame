// The token round of missions 22 and 27 (Q77, Q86): as soon as the first 2 yellow wires are cut, by
// any cut, each expert from the Captain clockwise chooses a token and an expert places it, one at a
// time, before the turn passes. Once per mission, and not when that cut took the last wires of the
// mission. Shared by the modules `token-gift` (mission 22: any token, placed by the player on the
// left) and `token-line` (mission 27: a token of the line, placed by the expert who took it), which
// keep a `TokenRoundData` in their open data and differ only in the choice.
//
// The round starts in `afterCut` (`roundBegins`) and its first answer comes in a later move, so
// False Bottom, unlocked by the same cut, has resolved by then. While a seat is awaited (`waitsFor`)
// everything else is refused; the action ends after the last token (`moves.ts`). Experts with no wire
// left take part.
//
// Placing (`place-token`): in front of one of the expert's uncut wires of the token's value that has
// no token yet, their choice when several fit; a wire never takes a second token (Q86 d). Only when
// no wire fits, beside the stand of their choice.
//
// All of it is public: the token, who chose it, who places it and where.
import { cutCount, hasWires, heldOf } from '../hand';
import {
  clockwiseFrom,
  fail,
  ok,
  slotAt,
  type Board,
  type Check,
  type GameState,
  type SeatId,
  type WireId,
} from '../types';
import type { NamedValue } from '../wires';
import type { AwaitedMove } from './modules';
import type { StandToken } from './standTokens';

/** The yellow wires cut that start the round. */
export const ROUND_YELLOW_CUTS = 2;

/** Placing the token received or taken: exactly one of `wire` and `stand`. */
export interface PlaceTokenMove {
  type: 'place-token';
  /** One of the expert's uncut wires of the token's value, without a token. */
  wire?: WireId;
  /** The stand it goes beside (1 or 2), only when no wire fits. */
  stand?: number;
}

/** The round's open data. */
export interface TokenRoundData {
  /** The round has begun (it never begins again). */
  started: boolean;
  /** The experts who have still to choose a token, the next one first; empty before the round. */
  choosing: SeatId[];
  /** The token chosen and not placed yet: `seat` places it, `by` chose it (mission 27: the same). */
  placing: { seat: SeatId; by: SeatId; value: NamedValue } | null;
  /** The tokens that found no wire, beside the stands. */
  beside: StandToken[];
}

/** A round still to come. */
export const newTokenRound = (): TokenRoundData => ({
  started: false,
  choosing: [],
  placing: null,
  beside: [],
});

/**
 * After a cut (on a draft): begins the round when it is due (2 yellow wires cut, not begun yet, a
 * wire left in the mission) and says whether it did.
 */
export function roundBegins(state: GameState, data: TokenRoundData): boolean {
  if (data.started || cutCount(state, 'yellow') < ROUND_YELLOW_CUTS) return false;
  if (!state.seats.some((seat) => hasWires(state, seat))) return false;
  data.started = true;
  data.choosing = clockwiseFrom(state.seats, state.captain);
  return true;
}

/** Who must answer the round now, and with which move; `null` outside the round. */
export function roundWaitsFor(
  data: TokenRoundData | undefined,
  choose: 'give-token' | 'take-token',
): AwaitedMove | null {
  if (data?.placing) return { seat: data.placing.seat, prompt: 'place-token' };
  const next = data?.choosing[0];
  return next ? { seat: next, prompt: choose } : null;
}

/** Whether `seat` is the expert who chooses a token now. */
export const choosesNow = (data: TokenRoundData | undefined, seat: SeatId): boolean =>
  data !== undefined && data.placing === null && data.choosing[0] === seat;

/** The expert whose turn it is to choose has chosen `value` (on a draft): `seat` places it next. */
export function tokenChosen(data: TokenRoundData, seat: SeatId, value: NamedValue): void {
  const by = data.choosing.shift()!;
  data.placing = { seat, by, value };
}

/**
 * The wires a token of `value` may go in front of: `seat`'s uncut ones of that value without a token
 * (on the state or on the seat's own view).
 */
export const wiresForToken = (board: Board, seat: SeatId, value: NamedValue): WireId[] =>
  heldOf(board, seat, value).flatMap(({ id, slot }) => (slot.info === null ? [id] : []));

/** Whether `seat` may place the round's token there now (on the state or on the seat's own view). */
export function checkPlaceToken(
  board: Board,
  data: TokenRoundData | undefined,
  seat: SeatId,
  move: PlaceTokenMove,
): Check {
  const token = data?.placing;
  if (!token || token.seat !== seat) return fail('no-token-due');
  const { wire, stand } = move;
  if ((wire === undefined) === (stand === undefined)) return fail('wire-or-stand');
  const fitting = wiresForToken(board, seat, token.value);
  if (wire === undefined) {
    if (!board.stands[seat]?.[stand! - 1]) return fail('no-such-stand');
    return fitting.length === 0 ? ok : fail('must-use-wire');
  }
  if (fitting.includes(wire)) return ok;
  const found = slotAt(board, wire);
  if (!found) return fail('no-such-wire');
  if (found.seat !== seat) return fail('not-your-wire');
  if (found.slot.status !== 'uncut') return fail('already-cut');
  // Of the value but not fitting: it has a token already.
  const matches = heldOf(board, seat, token.value).some(({ id }) => id === wire);
  return fail(matches ? 'has-info' : 'wrong-info-value');
}

/** Places the round's token (on a draft; the move must be legal). */
export function placeToken(state: GameState, data: TokenRoundData, move: PlaceTokenMove): void {
  const { seat, value } = data.placing!;
  const { wire, stand } = move;
  data.placing = null;
  if (wire !== undefined) slotAt(state, wire)!.slot.info = value;
  else data.beside.push({ seat, stand: stand!, value, kind: 'received' });
  state.lastAction = {
    type: 'place-token',
    seat,
    value,
    ...(wire !== undefined ? { wire } : { stand: stand! }),
  };
}

/** Where `seat` may place the round's token: each wire that fits, or each stand when none does. */
export function placeTokenMoves(
  board: Board,
  data: TokenRoundData | undefined,
  seat: SeatId,
): PlaceTokenMove[] {
  const token = data?.placing;
  if (!token || token.seat !== seat) return [];
  const fitting = wiresForToken(board, seat, token.value);
  if (fitting.length > 0) return fitting.map((wire) => ({ type: 'place-token', wire }));
  return (board.stands[seat] ?? []).map((_, i) => ({ type: 'place-token', stand: i + 1 }));
}

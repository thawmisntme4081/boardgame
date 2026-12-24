// A player's hand (both stands together, page 3), the counts the rules read and the helpers the
// actions share. The reads use only what a player's view holds too: the player's own faces, the
// cut wires (faceup) and the public setup counts, so the checks give the same answer on the state
// and on a view.
import {
  missionActsAsRed,
  missionFakeInfo,
  missionIgnoresEquipment,
  missionTokenOf,
} from './missions/modules';
import { BLUE_COPIES, tileOf, type NamedValue, type PlayValue } from './wires';
import {
  fail,
  ok,
  slotAt,
  wiresOf,
  type Board,
  type Check,
  type EndReason,
  type GameState,
  type InfoValue,
  type PerSeat,
  type SeatId,
  type Slot,
  type WireId,
} from './types';

/** Whether a wire is still in a hand (not cut, not a revealed red wire). */
export const isInHand = (slot: Slot): boolean => slot.status === 'uncut';

/** What a slot's tile counts as in play, or `null` when its face is hidden. */
export const valueOf = (slot: Slot): PlayValue | null =>
  slot.face === null ? null : tileOf(slot.face).value;

/**
 * Whether a wire acts as a red wire on `board` (a state or a view): a red wire, or a blue wire
 * whose value a mission module treats as red (mission 11's Number card, `actsAsRed`). Such a wire
 * leaves a hand only through Reveal Your Red Wires, explodes the bomb when a Dual Cut points at it
 * and never gets an Info token. `false` when the face is hidden.
 */
export function actsAsRed(board: Board, slot: Slot): boolean {
  const value = valueOf(slot);
  return value === 'red' || (typeof value === 'number' && missionActsAsRed(board, value));
}

/**
 * Whether the Info tokens in front of `seat`'s wires are fake on `board` (a state or a view): each
 * means "this wire is NOT this value" (mission 17: every token on Rhett's stand). The tokens are
 * public as any; only their meaning differs.
 */
export const infoIsFake = (board: Board, seat: SeatId): boolean => missionFakeInfo(board, seat);

/**
 * What a wire counts as under the mission's rules: `'red'` for a wire that acts as red, else its
 * play value (`null` when hidden).
 */
export const valueAsPlayed = (board: Board, slot: Slot): PlayValue | null =>
  actsAsRed(board, slot) ? 'red' : valueOf(slot);

/**
 * What a true Info token shows on `wire` (on the state, or on the view of the wire's owner): its
 * value, unless a mission replaces the tokens (`tokenOf`: missions 21 and 24). `null` when no token
 * may go there: a wire that acts as red, a hidden face, or the mission's own reason.
 */
export function infoTokenOf(board: Board, wire: WireId): InfoValue | null {
  const found = slotAt(board, wire);
  if (!found) return null;
  const value = valueAsPlayed(board, found.slot);
  if (value === null || value === 'red') return null;
  const token = missionTokenOf(board, wire);
  return token === undefined ? value : token;
}

/**
 * Whether no Equipment card, personal ones included, can use `wire` on `board` (a state or a view;
 * mission 20's X wires, Q73): the cards that point at, count or mark wires all ask it here. The
 * plain actions do not.
 */
export const ignoresEquipment = (board: Board, wire: WireId): boolean =>
  missionIgnoresEquipment(board, wire);

/** The wires still in `seat`'s hand, both stands, left to right. */
export function handOf<S extends Slot>(
  board: { stands: PerSeat<S[][]> },
  seat: SeatId,
): { id: WireId; slot: S }[] {
  return wiresOf(board, seat).filter(({ slot }) => isInHand(slot));
}

/** Whether `seat` still has a wire in hand. */
export const hasWires = (board: Board, seat: SeatId): boolean => handOf(board, seat).length > 0;

/** The wires of `value` in `seat`'s hand (the seat's own faces must be known). */
export const heldOf = (board: Board, seat: SeatId, value: PlayValue) =>
  handOf(board, seat).filter(({ slot }) => valueOf(slot) === value);

/** The values `seat` could name from its hand: its blue numbers and yellow, each once. */
export function namedValuesIn(board: Board, seat: SeatId): NamedValue[] {
  const values = new Set<NamedValue>();
  for (const { slot } of handOf(board, seat)) {
    const value = valueOf(slot);
    if (value !== null && value !== 'red') values.add(value);
  }
  return [...values];
}

/** How many wires of `value` are cut, on every stand (cut wires are faceup for everyone). */
export function cutCount(board: Board, value: PlayValue): number {
  let count = 0;
  for (const seat of board.seats) {
    for (const { slot } of wiresOf(board, seat)) {
      if (slot.status === 'cut' && valueOf(slot) === value) count += 1;
    }
  }
  return count;
}

/** How many wires of a value the mission dealt: 4 per blue number in play, the yellow count. */
export function inPlayCount(board: Board, value: NamedValue): number {
  if (value === 'yellow') return board.inPlay.yellow;
  return board.inPlay.blue.includes(value) ? BLUE_COPIES : 0;
}

/**
 * How many wires of `value` are still uncut outside `seat`'s hand: the dealt count, less the
 * cut ones and the seat's own. Read from public counts, so a view gives the same answer.
 */
export const uncutElsewhere = (board: Board, seat: SeatId, value: NamedValue): number =>
  inPlayCount(board, value) - cutCount(board, value) - heldOf(board, seat, value).length;

/**
 * Whether it is `seat`'s turn to play an action (Dual Cut, Solo Cut, Reveal Your Red Wires);
 * `no-active-player` while nobody is active (mission 10, before someone presses Snip!).
 */
export function checkActionTurn(board: Board, seat: SeatId): Check {
  if (board.phase === 'over') return fail('game-over');
  if (board.phase !== 'playing') return fail('not-playing');
  // Nobody is active until someone claims the turn (mission 10's Snip!).
  if (board.turn === null) return fail('no-active-player');
  if (board.turn !== seat) return fail('not-your-turn');
  return ok;
}

/**
 * Whether `wires` are different uncut wires, on any stands (a special action naming a set of wires:
 * missions 13, 23 and 30). Reads only their places, never their faces.
 */
export function checkUncutWires(board: Board, wires: readonly WireId[]): Check {
  if (new Set(wires).size !== wires.length) return fail('same-wire');
  for (const id of wires) {
    const found = slotAt(board, id);
    if (!found) return fail('no-such-wire');
    if (found.slot.status !== 'uncut') return fail('already-cut');
  }
  return ok;
}

/** Ends the mission (on a draft). */
export function endMission(state: GameState, reason: EndReason): void {
  state.phase = 'over';
  state.ended = { won: reason === 'defused', reason };
}

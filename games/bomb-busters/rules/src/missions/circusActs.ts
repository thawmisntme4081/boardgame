// The moves of mission 42's events (module `circus`), each asked of the active expert as its event begins
// and awaited before anything else (`waitsFor`). `checkAct` and `actsOf` read only cut wires, which lie
// faceup for everyone, so a refusal, the moves listed and "nothing possible" are the same on the state and
// on any view.
//
// - The Magician (Q145): `magic { wires }`, 2 cut wires of one value (yellow wires are all "yellow"), on
//   any stands, go back uncut at their places, their Info tokens staying (Q154); the value's Validation token
//   goes, Equipment stays unlocked. It takes the place of the turn. Which wires came back is in the stored
//   move only: the last action names the expert, not the wires.
// - The Juggler (Q147): `juggle { a, b }`, 2 cut wires of different values on the expert's own stands
//   change places. Info and Label tokens stay with the places.
// - The Knife Thrower (Q148): `throw { wire }`, one by one, until none of the expert's cut wires is left.
//   A thrown wire (`Slot.thrown`) still counts as cut everywhere; its place stays empty, and neither the
//   Magician nor the Juggler can take it.
import { valueOf } from '../hand';
import {
  fail,
  ok,
  slotAt,
  wiresOf,
  type Board,
  type Check,
  type GameState,
  type SeatId,
  type Slot,
  type WireId,
} from '../types';
import type { CircusKind } from './circusEvents';

/** The Magician: 2 cut wires of the same value come back. */
export interface MagicMove {
  type: 'magic';
  wires: [WireId, WireId];
}

/** The Juggler: 2 of the active expert's own cut wires, of different values, change places. */
export interface JuggleMove {
  type: 'juggle';
  a: WireId;
  b: WireId;
}

/** The Knife Thrower: the active expert throws one of their own cut wires. */
export interface ThrowMove {
  type: 'throw';
  wire: WireId;
}

/** A move an event asks for. */
export type CircusAct = MagicMove | JuggleMove | ThrowMove;

/** The move each event asks of the active expert; the other events ask for none. */
export const CIRCUS_ACTS: Partial<Record<CircusKind, CircusAct['type']>> = {
  magician: 'magic',
  juggler: 'juggle',
  'knife-thrower': 'throw',
};

export const isCircusAct = (move: { type: string }): move is CircusAct =>
  Object.values(CIRCUS_ACTS).some((type) => type === move.type);

/** Whether a wire is cut and still on its stand (a thrown one is gone). */
export const isOnStand = (slot: Slot): boolean => slot.status === 'cut' && !slot.thrown;

/** The cut wires still on `seat`'s stands. */
const cutWiresOf = (board: Board, seat: SeatId): WireId[] =>
  wiresOf(board, seat)
    .filter(({ slot }) => isOnStand(slot))
    .map(({ id }) => id);

function checkMagic(board: Board, [a, b]: readonly [WireId, WireId]): Check {
  if (a === b) return fail('same-wire');
  const [first, second] = [slotAt(board, a)?.slot, slotAt(board, b)?.slot];
  if (!first || !second) return fail('no-such-wire');
  const pair = isOnStand(first) && isOnStand(second) && valueOf(first) === valueOf(second);
  return pair ? ok : fail('magic-pair');
}

function checkJuggle(board: Board, seat: SeatId, { a, b }: JuggleMove): Check {
  if (a === b) return fail('same-wire');
  const [first, second] = [slotAt(board, a), slotAt(board, b)];
  if (!first || !second) return fail('no-such-wire');
  if (first.seat !== seat || second.seat !== seat) return fail('not-your-wire');
  const pair =
    isOnStand(first.slot) && isOnStand(second.slot) && valueOf(first.slot) !== valueOf(second.slot);
  return pair ? ok : fail('juggle-pair');
}

function checkThrow(board: Board, seat: SeatId, { wire }: ThrowMove): Check {
  const found = slotAt(board, wire);
  if (!found) return fail('no-such-wire');
  if (found.seat !== seat) return fail('not-your-wire');
  return isOnStand(found.slot) ? ok : fail('throw-wire');
}

/** Whether `seat`, the expert awaited, may make `move` (the caller checks that its event is on). */
export function checkAct(board: Board, seat: SeatId, move: CircusAct): Check {
  switch (move.type) {
    case 'magic':
      return checkMagic(board, move.wires);
    case 'juggle':
      return checkJuggle(board, seat, move);
    case 'throw':
      return checkThrow(board, seat, move);
  }
}

/** Every 2 wires of `wires`, once. */
const pairsOf = (wires: readonly WireId[]): [WireId, WireId][] =>
  wires.flatMap((a, i) => wires.slice(i + 1).map((b): [WireId, WireId] => [a, b]));

/** Every move of `type` that `seat` could make now; none: the event passes by itself, or is over. */
export function actsOf(board: Board, seat: SeatId, type: CircusAct['type']): CircusAct[] {
  const own = cutWiresOf(board, seat);
  switch (type) {
    case 'magic': {
      const all = board.seats.flatMap((other) => cutWiresOf(board, other));
      return pairsOf(all)
        .map((wires): MagicMove => ({ type: 'magic', wires }))
        .filter((move) => checkAct(board, seat, move).ok);
    }
    case 'juggle':
      return pairsOf(own)
        .map(([a, b]): JuggleMove => ({ type: 'juggle', a, b }))
        .filter((move) => checkAct(board, seat, move).ok);
    case 'throw':
      return own.map((wire): ThrowMove => ({ type: 'throw', wire }));
  }
}

/** Plays `move` (on a draft; it must be legal). */
export function playAct(state: GameState, seat: SeatId, move: CircusAct): void {
  const slot = (id: WireId) => slotAt(state, id)!.slot;
  switch (move.type) {
    case 'magic': {
      const value = valueOf(slot(move.wires[0]));
      for (const id of move.wires) slot(id).status = 'uncut';
      state.validated = state.validated.filter((validated) => validated !== value);
      state.lastAction = { type: 'magic', seat };
      return;
    }
    case 'juggle': {
      const [a, b] = [slot(move.a), slot(move.b)];
      [a.face, b.face] = [b.face, a.face];
      state.lastAction = { type: 'juggle', seat, wires: [move.a, move.b] };
      return;
    }
    case 'throw':
      slot(move.wire).thrown = true;
      state.lastAction = { type: 'throw', seat, wire: move.wire };
      return;
  }
}

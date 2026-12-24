// Mission 38's flipped wire (module `flipped-wire`; Q131-Q133, Q159): at setup a random wire of the
// Captain's stands, of any color, is turned around without the Captain looking at it and stands at the far
// right of its stand, out of order (`standsApart`). The teammates see its face, the Captain does not until
// it is cut or the mission is over (`blindWire`: the views, and what the core lets its owner do with it).
//
// - Only the Captain may cut it: as their own wire of a Dual Cut, for any value it may still have, or
//   added to a Solo Cut (`blind: true`); never with a detector, the X or Y Ray or a character card. If a
//   wire of that cut is not of the value named, the bomb explodes at once (`flipped`).
// - The Stabilizer is Equipment too, so it is never on in the turn the Captain cuts that wire
//   (`flipped-no-stabilizer`): once flipped, the cuts with the flipped wire are refused (`checkAction`), and it
//   cannot be flipped when the Captain has no other cut left (`checkEquipment`), which would leave them stuck.
//   If a Walkie-Talkies swap takes their last other cut afterwards, its effect lapses (`midTurn`).
// - No Equipment, personal included, can use it (`ignoresEquipment`), and no Info token goes on it.
// - An expert who has no other possibility (the teammates' only uncut wire is the flipped one, and they
//   have no Solo Cut nor Reveal Your Red Wires) skips their turn and the dial advances 1. The turn order
//   comes to them all the same (`canAct`), so the dial moves as their turn begins (`startTurn`), and a
//   Coffee Mug offered to them is never refused, which would tell the Captain something.
//
// Its place is open, its face lies in the stands only: no open data, last action or log carries it.
import { nextRandom } from '@platform/engine';
import { blindWireOf, endMission, handOf, hasWires, namedValuesIn } from '../hand';
import { checkSoloCutRule } from '../soloCut';
import { endTurnEarly, hasUsualAction } from '../turns';
import {
  SKULL,
  fail,
  parseWireId,
  slotAt,
  wireId,
  wiresOf,
  type Board,
  type GameState,
  type SeatId,
  type WireId,
} from '../types';
import type { MissionModule } from './modules';

/** The open data. */
export interface FlippedWireData {
  /** Where the flipped wire stands (it never moves), cut or not. */
  wire: WireId;
  /** The experts whose turn was skipped because of it, in order (the list only grows). */
  skipped: SeatId[];
}

/** The flipped wire while it is uncut, on a state or a view (open data only), else `null`. */
export function flippedWireOf(board: Board): WireId | null {
  const wire = board.missionData['flipped-wire']?.wire;
  return wire && slotAt(board, wire)?.slot.status === 'uncut' ? wire : null;
}

/** Whether the flipped wire is the only uncut wire of `seat`'s teammates (open data only). */
function onlyFlippedLeft(board: Board, seat: SeatId): boolean {
  const flipped = flippedWireOf(board);
  if (!flipped || parseWireId(flipped)!.seat === seat || !hasWires(board, seat)) return false;
  return board.seats
    .filter((other) => other !== seat)
    .flatMap((other) => handOf(board, other))
    .every(({ id }) => id === flipped);
}

/**
 * Whether `seat` has a cut that leaves its own flipped wire alone: a Dual Cut with a wire it sees, or a Solo Cut
 * without `blind` (Reveal Your Red Wires always takes the flipped wire too). Reads what the seat sees only.
 */
function hasOtherCut(board: Board, seat: SeatId): boolean {
  const values = namedValuesIn(board, seat);
  if (values.length === 0) return false;
  return (
    board.seats.some((other) => other !== seat && hasWires(board, other)) ||
    values.some((value) => checkSoloCutRule(board, seat, { type: 'solo-cut', value }).ok)
  );
}

/** Turns a random wire of the Captain's around, at the far right of its stand (on a draft). */
function flipWire(state: GameState): WireId {
  const wires = wiresOf(state, state.captain);
  const next = nextRandom(state.rngState);
  state.rngState = next.rngState;
  const { seat, stand, position } = parseWireId(wires[Math.floor(next.value * wires.length)]!.id)!;
  const slots = state.stands[seat]![stand - 1]!;
  slots.push(...slots.splice(position - 1, 1));
  return wireId(seat, stand, slots.length);
}

export const flippedWireModule: MissionModule<'flipped-wire'> = {
  id: 'flipped-wire',
  setup(state) {
    state.missionData['flipped-wire'] = { wire: flipWire(state), skipped: [] };
  },
  blindWire(board) {
    const wire = flippedWireOf(board);
    return wire && { wire, reason: 'flipped' };
  },
  standsApart: (board, wire) => board.missionData['flipped-wire']?.wire === wire,
  ignoresEquipment: (board, wire) => flippedWireOf(board) === wire,
  checkAction(board, seat, move) {
    const wire = board.stabilized ? blindWireOf(board, seat)?.wire : undefined;
    if (!wire) return null;
    const cutsIt =
      (move.type === 'dual-cut' && move.own === wire) || (move.type === 'solo-cut' && move.blind);
    return cutsIt ? fail('flipped-no-stabilizer') : null;
  },
  checkEquipment(board, seat, move) {
    if (move.card !== 'stabilizer' || board.turn !== seat || !blindWireOf(board, seat)) return null;
    return hasOtherCut(board, seat) ? null : fail('flipped-no-stabilizer');
  },
  midTurn(state) {
    const seat = state.turn;
    if (!state.stabilized || !seat || !blindWireOf(state, seat)) return;
    if (!hasOtherCut(state, seat)) state.stabilized = false;
  },
  canAct: onlyFlippedLeft,
  startTurn(state) {
    const seat = state.turn;
    if (!seat || !onlyFlippedLeft(state, seat) || hasUsualAction(state, seat)) return;
    state.missionData['flipped-wire']!.skipped.push(seat);
    state.dial = Math.min(SKULL, state.dial + 1);
    if (state.dial >= SKULL) endMission(state, 'detonator');
    else endTurnEarly(state);
  },
};

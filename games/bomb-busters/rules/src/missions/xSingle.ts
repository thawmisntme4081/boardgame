// Mission 35's X wires (module `x-single`; Q120, Q121), on the helpers of mission 20's (`xWires.ts`):
// before the red and yellow wires join the others, each stand gets one random blue wire (`predeal`; an
// expert with 2 stands has 2), which stands at its far right with an X token in front of it, whatever
// its value. As in mission 20, no setup Info token goes on it, no Equipment (the new characters
// included) uses it, and its X token goes away once it is cut. The Walkie-Talkies of a new character
// stay in play: they neither give nor take an X wire (`ignoresEquipment`), and the wires they bring are
// sorted among the others, left of its place (`standsApart`).
//
// An X wire may be cut only once the 4 yellow wires are cut: before that, naming it as a Dual Cut's
// wire (the teammate's, or the player's own, the X or Y Ray's included) or in a Solo Cut is refused,
// never an explosion (`x-wire-locked`); the Solo Cut that would take one is refused as a whole. An
// expert those refusals leave without an action is skipped, as any expert without one (`cannotAct`).
import { cutCount, handOf, heldOf, uncutElsewhere, valueOf } from '../hand';
import { shuffle } from '../shuffle';
import { fail, type Board, type SeatId, type WireId } from '../types';
import { sortFaces } from '../wires';
import type { MissionModule } from './modules';
import {
  atFarRight,
  dropXTokens,
  isXWire,
  lastOfEachStand,
  xWireInfoCheck,
  type XWiresData,
} from './xWires';

/** Mission 35's X wires still uncut. */
export type XSingleData = XWiresData;

/** Whether the X wires may not be cut yet: a yellow wire is still uncut. */
export const xWiresLocked = (board: Board): boolean =>
  board.missionData['x-single'] !== undefined && cutCount(board, 'yellow') < board.inPlay.yellow;

/** Whether `wire` may not be cut yet on `board` (a state or a view: open data only). */
export const xWireLocked = (board: Board, wire: WireId): boolean =>
  xWiresLocked(board) && isXWire(board, wire);

/** Whether a Solo Cut of `value` by `seat` would take a wire that may not be cut yet. */
const soloTakesLocked = (board: Board, seat: SeatId, value: Parameters<typeof heldOf>[2]) =>
  heldOf(board, seat, value).some(({ id }) => xWireLocked(board, id));

/**
 * Whether the X wires leave `seat` without an action: every Dual Cut or Solo Cut it could make takes one
 * (`false` when that depends on faces the board does not show).
 */
function heldBack(board: Board, seat: SeatId): boolean {
  if (!xWiresLocked(board)) return false;
  const hand = handOf(board, seat);
  const free = hand.filter(({ id }) => !xWireLocked(board, id)).map(({ slot }) => valueOf(slot));
  if (free.includes(null)) return false;
  const values = [...new Set(free)].filter((value) => value !== null && value !== 'red');
  // Only red wires: they are revealed (an X wire is blue, so none is held).
  if (values.length === 0) return free.length < hand.length;
  const target = board.seats.some(
    (other) => other !== seat && handOf(board, other).some(({ id }) => !xWireLocked(board, id)),
  );
  if (target) return false;
  return !values.some(
    (value) => !soloTakesLocked(board, seat, value) && uncutElsewhere(board, seat, value) === 0,
  );
}

export const xSingleModule: MissionModule<'x-single'> = {
  id: 'x-single',
  predeal({ order, blue, rng }) {
    const deck = shuffle(blue, rng.state);
    rng.state = deck.rngState;
    return order.map((_, i) => [deck.items[i]!]);
  },
  // The wire dealt first is the predealt one.
  layStand: (dealt) => [...sortFaces(dealt.slice(1)), ...dealt.slice(0, 1)],
  standsApart: atFarRight,
  setup(state) {
    state.missionData['x-single'] = { wires: lastOfEachStand(state) };
  },
  infoStep: { check: xWireInfoCheck },
  ignoresEquipment: isXWire,
  checkAction(board, seat, move) {
    if (move.type === 'reveal-red') return null;
    const locked =
      move.type === 'solo-cut'
        ? soloTakesLocked(board, seat, move.value)
        : [move.target, move.own, ...(move.ray ? [move.ray.own] : [])].some((wire) =>
            xWireLocked(board, wire),
          );
    return locked ? fail('x-wire-locked') : null;
  },
  cannotAct: heldBack,
  afterCut: (state, cut) => dropXTokens(state.missionData['x-single'], cut),
};

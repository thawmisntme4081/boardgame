// Mission 41's tripwires (module `tripwires`; Q139-Q141): the yellow wires are dealt apart, one per expert
// (none to the Captain with 5 players), and are cut one by one.
//
// - `predeal`: a yellow wire per expert, on a random one of their stands when they have 2; the others are
//   shuffled and dealt as usual, so a stand has its usual length.
// - Naming yellow in a Dual Cut (the X or Y Ray's value included) or a Solo Cut is refused, never an
//   explosion (`tripwire-not-cut`).
// - The special action `point-tripwire { wire }`, as the turn's action: a teammate's uncut wire, with no
//   detector. Yellow: it is cut and the dial moves back 1 (not past its first section). Red: the bomb
//   explodes. Another: the dial advances 1 (at the skull the bomb explodes, with no token) and the wire
//   gets its Info token. Refused once no teammate has a tripwire left (`no-tripwire-left`: public counts
//   and the player's own hand). The Stabilizer, whose card speaks of a Dual Cut only, changes nothing.
// - The Walkie-Talkies neither give nor take a tripwire (`cannotMove`).
// - An expert holding only their own tripwire, or it and red wires, has no action: they are skipped, with no
//   penalty (`cannotAct`). When nobody else can play either, no tripwire can be cut any more, so the bomb
//   explodes (`tripwires`).
//
// The dial starts on its last section before the skull: that is the mission's data (`dialStart`).
import { cutWires } from '../equipment';
import {
  checkActionTurn,
  cutCount,
  endMission,
  handOf,
  hasWires,
  infoTokenOf,
  uncutElsewhere,
  valueOf,
} from '../hand';
import { shuffle } from '../shuffle';
import { nextInOrder } from '../turns';
import {
  SKULL,
  fail,
  ok,
  slotAt,
  wiresOf,
  type Board,
  type Check,
  type GameState,
  type SeatId,
  type WireId,
} from '../types';
import type { Face } from '../wires';
import { missionOf, type MissionId } from './index';
import type { MissionModule } from './modules';

/** The special action: the wire of a teammate the player says is their tripwire. */
export interface PointTripwireMove {
  type: 'point-tripwire';
  wire: WireId;
}

/** Whether the mission's yellow wires are tripwires. */
export const hasTripwires = (board: { mission: MissionId }): boolean =>
  missionOf(board.mission).rules.includes('tripwires');

/** How many tripwires are still uncut. */
export const tripwiresLeft = (board: Board): number =>
  board.inPlay.yellow - cutCount(board, 'yellow');

/** Whether `seat`'s tripwire is still in their hand, read from what everyone sees. */
export const holdsTripwire = (board: Board, seat: SeatId): boolean =>
  (board.inPlay.yellow >= board.seats.length || seat !== board.captain) &&
  !wiresOf(board, seat).some(({ slot }) => slot.status === 'cut' && valueOf(slot) === 'yellow');

/**
 * Whether `wire` is a tripwire as far as the board shows: its face, or the last wire in a hand that still
 * has one. So a view answers as the state does for its own seat's wires, and says as much as the state of a
 * teammate none of whose wires could move.
 */
function isTripwire(board: Board, wire: WireId): boolean {
  const found = slotAt(board, wire);
  if (!found || found.slot.status !== 'uncut') return false;
  if (found.slot.face !== null) return valueOf(found.slot) === 'yellow';
  return handOf(board, found.seat).length === 1 && holdsTripwire(board, found.seat);
}

/** Whether `seat` may point at `wire` now (on a state or a view: never its value). */
export function checkPointTripwire(board: Board, seat: SeatId, wire: WireId): Check {
  const turn = checkActionTurn(board, seat);
  if (!turn.ok) return turn;
  if (uncutElsewhere(board, seat, 'yellow') === 0) return fail('no-tripwire-left');
  const found = slotAt(board, wire);
  if (!found) return fail('no-such-wire');
  if (found.seat === seat) return fail('not-a-teammate');
  return found.slot.status === 'uncut' ? ok : fail('already-cut');
}

/** Plays the special action (on a draft; it must be legal). */
function pointTripwire(state: GameState, seat: SeatId, wire: WireId): void {
  const { slot } = slotAt(state, wire)!;
  const action = { type: 'point-tripwire' as const, seat, wire };
  const value = valueOf(slot);
  if (value === 'yellow') {
    cutWires(state, [wire]);
    state.dial = Math.max(0, state.dial - 1);
    state.lastAction = { ...action, result: 'cut' };
  } else if (value === 'red') {
    state.lastAction = { ...action, result: 'red-wire' };
    endMission(state, 'red-wire');
  } else {
    state.dial = Math.min(SKULL, state.dial + 1);
    if (state.dial >= SKULL) {
      state.lastAction = { ...action, result: 'detonator' };
      endMission(state, 'detonator');
      return;
    }
    slot.info = infoTokenOf(state, wire);
    state.lastAction = { ...action, result: 'info' };
  }
}

/**
 * Whether `seat` holds nothing but their tripwire and red wires (`false` when that depends on faces the
 * board does not show).
 */
function onlyTripwire(board: Board, seat: SeatId): boolean {
  const hand = handOf(board, seat);
  if (hand.length === 1) return isTripwire(board, hand[0]!.id);
  const values = hand.map(({ slot }) => valueOf(slot));
  return (
    values.includes('yellow') && values.every((value) => value === 'yellow' || value === 'red')
  );
}

export const tripwiresModule: MissionModule<'tripwires'> = {
  id: 'tripwires',
  predeal({ order, yellow, rng }) {
    const preset: Face[][] = order.map(() => []);
    const experts = [...new Set(order.map(({ seat }) => seat))];
    // One short: the Captain, dealt first, gets none.
    const getting = experts.slice(Math.max(0, experts.length - yellow.length));
    getting.forEach((seat, i) => {
      const stands = order.flatMap((stand, at) => (stand.seat === seat ? [at] : []));
      const drawn = shuffle(stands, rng.state);
      rng.state = drawn.rngState;
      preset[drawn.items[0]!]!.push(yellow[i]!);
    });
    return preset;
  },
  nextTurn(state, played) {
    if (!state.seats.some((seat) => hasWires(state, seat))) return false;
    if (nextInOrder(state, played) !== null) return false;
    endMission(state, 'tripwires');
    return true;
  },
  checkAction(_board, _seat, move) {
    if (move.type === 'reveal-red') return null;
    const yellow =
      move.value === 'yellow' || (move.type === 'dual-cut' && move.ray?.value === 'yellow');
    return yellow ? fail('tripwire-not-cut') : null;
  },
  cannotAct: (board, seat) => onlyTripwire(board, seat),
  cannotMove: (board, wire) => isTripwire(board, wire),
  checkMove: (board, seat, move) =>
    move.type === 'point-tripwire' ? checkPointTripwire(board, seat, move.wire) : null,
  playMove(state, seat, move) {
    if (move.type !== 'point-tripwire') return false;
    pointTripwire(state, seat, move.wire);
    return true;
  },
  moves(board, seat) {
    if (board.phase !== 'playing' || board.turn !== seat) return [];
    return board.seats
      .filter((other) => other !== seat)
      .flatMap((other) => handOf(board, other))
      .map(({ id }) => ({ type: 'point-tripwire', wire: id }));
  },
};

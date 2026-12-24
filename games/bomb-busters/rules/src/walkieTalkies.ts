// The Walkie-Talkies (Equipment 2, "any time", by anyone; Bomb Busters 05): swap 2 wires. The
// user puts 1 of their uncut wires facedown in front of a teammate
// (`use-equipment { card: 'walkie-talkies', params: { give, with } }`), that teammate does the same
// (the answer `choose-swap { wire }`, asked like a detector's: everything else waits, Q12), then
// each player places the new wire on their stand: at its sorted place (Q25), in the stand the
// wire they gave came from (an expert with 2 stands). Any uncut wire may be swapped, red and
// yellow too; a cut or revealed wire may not. Nothing is cut, so the dial, the turn, the
// Validation tokens and the Equipment unlocking do not change, and the turn does not pass.
//
// Everyone sees where the swapped wires come from and go (the pending offer and `equipmentLog`
// name places only), never their values: each of the two players sees the wire they received as
// any wire of their own stand.
//
// Assumptions (the card does not say; to confirm with the user):
// - a wire that moves carries no Info token: the token in front of the place it left is removed
//   (left where it lay, it would point at another wire once the stand is sorted again); confirmed
//   for mission 24's x1 / x2 / x3 tokens (Q81), the other tokens staying as placed;
// - a Label token (≠ or =) one of whose wires moves is removed; the others follow their wires,
//   and one whose 2 wires are no longer adjacent (the new wire was placed between them) is
//   removed too;
// - among identical wires the new one goes right of them (so it never splits a "=" pair);
// - `lastAction` and the older `equipmentLog` entries keep the places as they were when played.
import type { EquipmentLogEntry } from './equipment';
import type { EquipmentEffect } from './equipmentUse';
import { handOf } from './hand';
import {
  fail,
  ok,
  parseWireId,
  slotAt,
  wireId,
  type Board,
  type Check,
  type GameState,
  type SeatId,
  type StatePendingSwap,
  type StateSlot,
  type WireId,
} from './types';
import { tileOf, type Face } from './wires';

/** The asked teammate's answer: the uncut wire of theirs they give back. */
export interface ChooseSwapMove {
  type: 'choose-swap';
  wire: WireId;
}

/** Whether `wire` is one of `seat`'s uncut wires (read from public data and own faces). */
function checkOwnUncut(board: Board, seat: SeatId, wire: WireId): Check {
  const found = slotAt(board, wire);
  if (!found) return fail('no-such-wire');
  if (found.seat !== seat) return fail('not-your-wire');
  if (found.slot.status !== 'uncut') return fail('already-cut');
  return ok;
}

export const walkieTalkies: EquipmentEffect<'walkie-talkies'> = {
  check(board, seat, move) {
    const { give, with: teammate } = move.params;
    if (!board.seats.includes(teammate)) return fail('bad-seat');
    if (teammate === seat) return fail('not-another-expert');
    const own = checkOwnUncut(board, seat, give);
    if (!own.ok) return own;
    return handOf(board, teammate).length > 0 ? ok : fail('no-uncut-wires');
  },
  apply(state, seat, move) {
    state.pending = {
      kind: 'swap',
      seat: move.params.with,
      by: seat,
      give: move.params.give,
      prompt: 'choose-swap',
    };
  },
  moves(board, seat) {
    const teammates = board.seats.filter((other) => other !== seat);
    return handOf(board, seat).flatMap(({ id }) =>
      teammates.map((teammate) => ({
        type: 'use-equipment' as const,
        card: 'walkie-talkies' as const,
        params: { give: id, with: teammate },
      })),
    );
  },
};

/** The answer's own rules (the caller checks that a swap is pending). */
export function checkSwapAnswer(board: Board, seat: SeatId, move: { type: string }): Check {
  const pending = board.pending;
  if (!pending || pending.kind !== 'swap') return fail('no-answer-pending');
  const answers = ['choose-cut', 'choose-info', 'choose-swap'];
  if (seat !== pending.seat || !answers.includes(move.type)) return fail('answer-first');
  if (move.type !== 'choose-swap') return fail('wrong-answer');
  return checkOwnUncut(board, seat, (move as ChooseSwapMove).wire);
}

/** Where a wire of `face` goes on a sorted stand: right of every wire that sorts before or with it. */
function sortedIndex(stand: readonly StateSlot[], face: Face): number {
  const key = tileOf(face).sortKey;
  const after = stand.findIndex((slot) => tileOf(slot.face).sortKey > key);
  return after === -1 ? stand.length : after;
}

/**
 * Takes the wire at `from` (0-based) out of `stand` and places `incoming` at its sorted place;
 * returns where every other wire of the stand went (old index to new index) and where `incoming`
 * landed.
 */
function exchange(
  stand: StateSlot[],
  from: number,
  incoming: StateSlot,
): { moved: Map<number, number>; at: number } {
  const length = stand.length;
  stand.splice(from, 1);
  const at = sortedIndex(stand, incoming.face);
  stand.splice(at, 0, incoming);
  const moved = new Map<number, number>();
  for (let i = 0; i < length; i++) {
    if (i === from) continue;
    const left = i < from ? i : i - 1;
    moved.set(i, left < at ? left : left + 1);
  }
  return { moved, at };
}

/**
 * Plays the teammate's answer (on a draft; it must be legal): both wires change stands at once,
 * each to its sorted place in the stand the other one left, without its Info token; the Label
 * tokens follow their wires (see the top of the file); the swap is logged by places. The turn
 * does not pass.
 */
export function swapWires(state: GameState, move: ChooseSwapMove): void {
  const pending = state.pending as StatePendingSwap;
  state.pending = null;
  const a = parseWireId(pending.give)!;
  const b = parseWireId(move.wire)!;
  const standA = state.stands[a.seat]![a.stand - 1]!;
  const standB = state.stands[b.seat]![b.stand - 1]!;
  const wireA = standA[a.position - 1]!;
  const wireB = standB[b.position - 1]!;
  const intoB = exchange(standB, b.position - 1, { face: wireA.face, status: 'uncut', info: null });
  const intoA = exchange(standA, a.position - 1, { face: wireB.face, status: 'uncut', info: null });
  const gaveTo = wireId(b.seat, b.stand, intoB.at + 1);
  const gotTo = wireId(a.seat, a.stand, intoA.at + 1);

  // Every wire that stayed, from its old place to its new one.
  const places = new Map<WireId, WireId>();
  for (const [place, { moved }] of [
    [a, intoA],
    [b, intoB],
  ] as const) {
    for (const [from, to] of moved) {
      places.set(
        wireId(place.seat, place.stand, from + 1),
        wireId(place.seat, place.stand, to + 1),
      );
    }
  }
  state.labels = state.labels.flatMap((label) => {
    if (label.wires.some((id) => id === pending.give || id === move.wire)) return [];
    const wires = label.wires.map((id) => places.get(id) ?? id) as [WireId, WireId];
    const [first, second] = wires.map((id) => parseWireId(id)!.position) as [number, number];
    if (Math.abs(first - second) !== 1) return [];
    return [{ ...label, wires: first < second ? wires : [wires[1], wires[0]] }];
  });

  const entry: EquipmentLogEntry = {
    card: 'walkie-talkies',
    seat: pending.by,
    with: pending.seat,
    gave: { from: pending.give, to: gaveTo },
    got: { from: move.wire, to: gotTo },
  };
  state.equipmentLog.push(entry);
}

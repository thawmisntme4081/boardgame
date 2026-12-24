// Mission 20's X wires (module `x-wires`; Q71, Q72): the last tile dealt to each stand is not
// sorted: it stands at the far right with an X token in front of it (`layStand`), whatever its
// value; the other tiles are sorted as usual. An expert with two stands has one on each. Which
// wires they are is public. They never move (the Walkie-Talkies are discarded and replaced), so
// the open data keeps their ids; an X token goes away when its wire is cut (`afterCut`), and stays
// in front of a red wire that is revealed. No setup Info token goes in front of an X wire
// (`x-wire`); a failed plain Dual Cut on one gives it the usual Info token.
// An X wire ignores every Equipment card, personal ones included (Q73, `ignoresEquipment`): no
// detector nor the X or Y Ray points at one (the Super Detector skips it), General Radar does not
// count it, Post-It and the Labels refuse it. Plain Dual Cut, Solo Cut and the unlocking of the
// Equipment treat it as any wire.
// The helpers are shared with mission 35, whose X wires have a cutting rule of their own (`xSingle.ts`).
import {
  fail,
  parseWireId,
  wireId,
  type Board,
  type Check,
  type GameState,
  type SeatId,
  type Slot,
  type WireId,
} from '../types';
import { sortFaces } from '../wires';
import type { MissionModule } from './modules';

/** The wires with an X token in front of them, stand after stand in table order. */
export interface XWiresData {
  wires: WireId[];
}

/** The wires with an X token in front of them on `board` (a state or a view), missions 20 and 35. */
export const xWiresOn = (board: Board): readonly WireId[] =>
  (board.missionData['x-wires'] ?? board.missionData['x-single'])?.wires ?? [];

/** Whether the last wire of each stand is an X wire, cut or not (missions 20 and 35). */
export const hasXWires = (board: Board): boolean =>
  (board.missionData['x-wires'] ?? board.missionData['x-single']) !== undefined;

/** Whether `wire` has an X token in front of it on `board` (a state or a view). */
export const isXWire = (board: Board, wire: WireId): boolean => xWiresOn(board).includes(wire);

/** The far-right place of each stand, stand after stand in table order. */
export const lastOfEachStand = (board: Board): WireId[] =>
  board.seats.flatMap((seat) =>
    (board.stands[seat] ?? []).flatMap((stand, s) =>
      stand.length > 0 ? [wireId(seat, s + 1, stand.length)] : [],
    ),
  );

/** Whether `wire` is the last place of its stand (an X wire's, its token gone or not). */
export function atFarRight(board: Board, wire: WireId): boolean {
  const place = parseWireId(wire);
  return !!place && board.stands[place.seat]?.[place.stand - 1]?.length === place.position;
}

/** The setup token's check: none goes in front of an X wire. */
export const xWireInfoCheck = (
  board: Board,
  _seat: SeatId,
  _slot: Slot,
  wire: WireId,
): Check | null => (isXWire(board, wire) ? fail('x-wire') : null);

/** The X tokens in front of the wires just cut go away (on a draft). */
export function dropXTokens(data: XWiresData | undefined, cut: readonly WireId[]): void {
  if (data) data.wires = data.wires.filter((wire) => !cut.includes(wire));
}

export const xWiresModule: MissionModule<'x-wires'> = {
  id: 'x-wires',
  layStand: (dealt) => [...sortFaces(dealt.slice(0, -1)), ...dealt.slice(-1)],
  standsApart: atFarRight,
  setup(state: GameState) {
    state.missionData['x-wires'] = { wires: lastOfEachStand(state) };
  },
  infoStep: { check: xWireInfoCheck },
  ignoresEquipment: isXWire,
  afterCut: (state, cut) => dropXTokens(state.missionData['x-wires'], cut),
};

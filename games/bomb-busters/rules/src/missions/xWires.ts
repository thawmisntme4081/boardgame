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
import { fail, wireId, type Board, type WireId } from '../types';
import { sortFaces } from '../wires';
import type { MissionModule } from './modules';

/** The wires with an X token in front of them, stand after stand in table order. */
export interface XWiresData {
  wires: WireId[];
}

/** Whether `wire` has an X token in front of it on `board` (a state or a view). */
export const isXWire = (board: Board, wire: WireId): boolean =>
  board.missionData['x-wires']?.wires.includes(wire) ?? false;

export const xWiresModule: MissionModule<'x-wires'> = {
  id: 'x-wires',
  layStand: (dealt) => [...sortFaces(dealt.slice(0, -1)), ...dealt.slice(-1)],
  setup(state) {
    const wires = state.seats.flatMap((seat) =>
      (state.stands[seat] ?? []).flatMap((stand, s) =>
        stand.length > 0 ? [wireId(seat, s + 1, stand.length)] : [],
      ),
    );
    state.missionData['x-wires'] = { wires };
  },
  infoStep: {
    check: (board, _seat, _slot, wire) => (isXWire(board, wire) ? fail('x-wire') : null),
  },
  ignoresEquipment: isXWire,
  afterCut(state, cut) {
    const data = state.missionData['x-wires'];
    if (data) data.wires = data.wires.filter((wire) => !cut.includes(wire));
  },
};

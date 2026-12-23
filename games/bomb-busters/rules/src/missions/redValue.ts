// Mission 11's red value (module `red-value`; Q37-Q40): one Number card is drawn faceup at setup
// and the 4 blue wires of its value are treated as red wires for the whole mission.
//
// - `actsAsRed`: the core rules read it through `actsAsRed` (`hand.ts`): Reveal Your Red Wires
//   takes them (Q39), a Dual Cut pointing at one explodes the bomb as a red wire does, whatever the
//   value named (Q37), the detectors' red rules apply, no Info token ever goes in front of one,
//   Label = / Label ≠ count 2 of them as identical (as 2 red wires), General Radar refuses the
//   value (Q40); a Solo Cut of it is accepted and explodes the bomb (Q62, `soloCut.ts`).
// - Naming the value stays allowed (Q37): a miss is an ordinary failed cut.
// - `infoStep`: no setup Info token in front of one (Q38, the core's rule through `actsAsRed`) and,
//   with 2 players, no setup token for the Captain (the card's "2 players" line).
//
// All of it is open: the value is on the table; the 11 Number cards left are never used.
import type { Board, SeatId } from '../types';
import type { MissionModule } from './modules';
import { shuffleNumberCards } from './numberCards';

/** The Number card drawn at setup: its value's wires act as red wires. */
export interface RedValueData {
  value: number;
}

/** The value treated as red on `board` (a state or a view), or `null` without the module. */
export const redValueOf = (board: Board): number | null =>
  board.missionData['red-value']?.value ?? null;

/** The 2-player line of missions 11 and 13: the Captain places no setup Info token. */
export const captainSkipsWithTwo = (board: Board, seat: SeatId): boolean =>
  board.seats.length === 2 && seat === board.captain;

export const redValueModule: MissionModule<'red-value'> = {
  id: 'red-value',
  setup(state) {
    const deck = shuffleNumberCards(state);
    state.missionData['red-value'] = { value: deck[0]! };
  },
  actsAsRed: (board, value) => redValueOf(board) === value,
  infoStep: { skips: captainSkipsWithTwo },
};

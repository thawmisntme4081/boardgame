// The "2 players" line of several cards: the Captain places no setup Info token. Missions 11, 13, 27
// and 29 read `captainSkipsWithTwo` in their own modules; mission 40, whose tokens are `count-tokens`,
// lists it as a rule of its own (module `captain-skips-two`, Q138).
import type { Board, SeatId } from '../types';
import type { MissionModule } from './modules';

/** Whether `seat` is the Captain of a 2-player mission. */
export const captainSkipsWithTwo = (board: Board, seat: SeatId): boolean =>
  board.seats.length === 2 && seat === board.captain;

export const captainSkipsTwoModule: MissionModule<'captain-skips-two'> = {
  id: 'captain-skips-two',
  infoStep: { skips: captainSkipsWithTwo },
};

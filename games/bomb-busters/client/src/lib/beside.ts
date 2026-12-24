// Where the tokens beside the stands (missions 22, 27, 39 and 41) are read from the view.
import { standTokens, type SeatId, type StandToken, type TableView } from '@bomb-busters/rules';

/** The width kept free right of a stand while the mission has tokens beside stands. */
export const BESIDE_WIDTH = 34;

/** Whether the mission keeps tokens beside the stands (the column is reserved from the start). */
export const hasBesideTokens = (view: TableView): boolean =>
  view.missionData['negative-tokens'] !== undefined ||
  view.missionData['random-info'] !== undefined ||
  view.missionData['token-gift'] !== undefined ||
  view.missionData['token-line'] !== undefined;

/** The tokens beside `seat`'s stand `stand` (from 1). */
export const besideStand = (view: TableView, seat: SeatId, stand: number): StandToken[] =>
  standTokens(view).filter((token) => token.seat === seat && token.stand === stand);

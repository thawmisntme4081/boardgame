// Mission 36's line of Number cards (module `moving-sequence`; Q122, Q123), on the helpers of missions 9
// and 16 (`sequence.ts`): 5 Number cards drawn faceup in a line, not reordered, and the Sequence card
// (side A) at one end of it, its arrow toward the line. After the character pick, before the setup Info
// tokens, the Captain chooses the end (`place-sequence { end }`, `setupStep`).
//
// The values of the line are locked but the card's next to the Sequence card (`lockedValues`): naming a
// locked one explodes the bomb at once (`onNamed`, reason `locked`), and so does an expert who holds
// only locked or red wires as their turn begins (`startTurn`, Q60). The other values are free.
//
// Once 2 wires of the card next to the Sequence card are cut, by any cut (a Solo Cut of 4 counts once),
// that card leaves the line (its wires left are free) and the expert who cut chooses the end again, the
// same one or the other, before anything else (`waitsFor`), unless no card is left. The choice belongs
// to the cut's action, which ends with it.
//
// All of it is open; the 7 Number cards left are never used.
import { cutCount, endMission } from '../hand';
import { fail, ok, type Board, type Check, type SeatId } from '../types';
import type { AwaitedMove, MissionModule } from './modules';
import { shuffleNumberCards } from './numberCards';
import { SEQUENCE_CUTS, holdsOnlyLocked, namesLocked, nextInLine, type LineEnd } from './sequence';

/** How many Number cards the line begins with. */
export const LINE_CARDS = 5;

/** Both ends of the line. */
export const LINE_ENDS: readonly LineEnd[] = ['left', 'right'];

/** Putting the Sequence card at one end of the line. */
export interface PlaceSequenceMove {
  type: 'place-sequence';
  end: LineEnd;
}

/** The open data. */
export interface MovingSequenceData {
  /** The values of the cards still in the line, left to right. */
  line: number[];
  /** Where the Sequence card lies; `null` until the Captain has chosen. */
  end: LineEnd | null;
  /** The cards taken off the line, in order. */
  removed: number[];
  /** The expert who just took a card off the line and must choose the end now, or `null`. */
  placing: SeatId | null;
}

/** The expert who puts the Sequence card at an end now (on a state or a view), or `null`. */
export function sequencePlacer(board: Board): SeatId | null {
  const data = board.missionData['moving-sequence'];
  if (!data || board.phase === 'over') return null;
  return board.phase === 'info' ? (data.end === null ? board.captain : null) : data.placing;
}

/** Whether `seat` may put the Sequence card at an end now (either one; open data only). */
export function checkPlaceSequence(board: Board, seat: SeatId): Check {
  const placer = sequencePlacer(board);
  if (placer === null) return fail('no-sequence-due');
  return placer === seat ? ok : fail('not-your-turn');
}

const awaited = (board: Board): AwaitedMove | null => {
  const seat = sequencePlacer(board);
  return seat && { seat, prompt: 'place-sequence' };
};

export const movingSequenceModule: MissionModule<'moving-sequence'> = {
  id: 'moving-sequence',
  setup(state) {
    const line = shuffleNumberCards(state).slice(0, LINE_CARDS);
    state.missionData['moving-sequence'] = { line, end: null, removed: [], placing: null };
  },
  setupStep: awaited,
  waitsFor: awaited,
  checkMove: (board, seat, move) =>
    move.type === 'place-sequence' ? checkPlaceSequence(board, seat) : null,
  playMove(state, seat, move) {
    if (move.type !== 'place-sequence') return false;
    const data = state.missionData['moving-sequence']!;
    const afterCut = data.placing !== null;
    data.end = move.end;
    data.placing = null;
    state.lastAction = {
      type: 'place-sequence',
      seat,
      end: move.end,
      next: nextInLine(data)!,
      ...(afterCut && { removed: data.removed.at(-1)! }),
    };
    return afterCut;
  },
  moves: (board, seat) =>
    sequencePlacer(board) === seat ? LINE_ENDS.map((end) => ({ type: 'place-sequence', end })) : [],
  onNamed: (board, values) => (namesLocked(board, values) ? 'locked' : null),
  // Only the card next to the Sequence card can have wires cut: the other values explode the bomb.
  afterCut(state) {
    const data = state.missionData['moving-sequence'];
    const value = data && nextInLine(data);
    if (!data || value == null || cutCount(state, value) < SEQUENCE_CUTS.A) return;
    data.line = data.line.filter((card) => card !== value);
    data.removed.push(value);
    if (data.line.length > 0) data.placing = state.turn;
  },
  startTurn(state) {
    if (state.turn !== null && holdsOnlyLocked(state, state.turn)) endMission(state, 'locked');
  },
};

// Mission 26's Number cards (module `flip-numbers`; Q85): the 12 cards lie on the table, faceup at
// first, all of them public.
//
// - Flipping and cutting are one move: the value named in a Dual Cut (with any detector; the X or Y
//   Ray's second one too) or a Solo Cut turns its card facedown (`named`), whether or not the cut
//   succeeds. General Radar's question flips nothing. A value whose card is facedown may not be
//   named (`checkAction`, `number-facedown`).
// - A card whose 4 wires are cut leaves the game, faceup or facedown (`afterCut`).
// - When no card is faceup as a turn begins, every card left turns faceup, before the next expert is
//   looked for (`nextTurn`, which then leaves the usual order).
// - An expert with a wire that is not red but none of a faceup value is skipped (`cannotAct`): no card
//   is flipped and the dial does not move. One who holds only red wires reveals them as usual.
//   A faceup value always has uncut wires, so while a card is faceup somebody can play.
import { actsAsRed, cutCount, handOf, inPlayCount, valueOf } from '../hand';
import { statedIn } from '../naming';
import { nextInOrder } from '../turns';
import { fail, type GameState, type SeatId } from '../types';
import type { MissionModule } from './modules';
import { NUMBER_CARDS } from './numberCards';

/** How a turn began, for the table to read. */
export interface FlipNumbersOpening {
  /** The seat whose turn it is. */
  turn: SeatId;
  /** Whether no card was faceup, so every card left was turned faceup just before this turn. */
  returned: boolean;
  /** The experts skipped just before this turn (no wire of a faceup value), in turn order. */
  skipped: SeatId[];
}

/** The open data (nothing is hidden): each value 1-12 is in exactly one list, sorted. */
export interface FlipNumbersData {
  faceup: number[];
  facedown: number[];
  /** The cards whose 4 wires are cut: out of the game. */
  removed: number[];
  /** `null` before play, and in a turn given by the Coffee Mug. */
  opening: FlipNumbersOpening | null;
}

const sorted = (values: readonly number[]): number[] => [...values].sort((a, b) => a - b);

/** Whether every dealt wire of `value` is cut. */
const allCut = (state: GameState, value: number): boolean =>
  cutCount(state, value) >= inPlayCount(state, value);

export const flipNumbersModule: MissionModule<'flip-numbers'> = {
  id: 'flip-numbers',
  setup(state) {
    state.missionData['flip-numbers'] = {
      faceup: [...NUMBER_CARDS],
      facedown: [],
      removed: [],
      opening: null,
    };
  },
  checkAction(board, _seat, move) {
    const data = board.missionData['flip-numbers'];
    if (!data || move.type === 'reveal-red') return null;
    const facedown = statedIn(move).some(
      ({ value }) => typeof value === 'number' && data.facedown.includes(value),
    );
    return facedown ? fail('number-facedown') : null;
  },
  named(state, _seat, move) {
    const data = state.missionData['flip-numbers'];
    // General Radar asks about a number: it is not a cut.
    if (!data || move.type === 'use-equipment') return;
    const values = statedIn(move).map(({ value }) => value);
    const flipped = data.faceup.filter((value) => values.includes(value));
    data.faceup = data.faceup.filter((value) => !flipped.includes(value));
    data.facedown = sorted([...data.facedown, ...flipped]);
  },
  afterCut(state) {
    const data = state.missionData['flip-numbers'];
    if (!data) return;
    const gone = [...data.faceup, ...data.facedown].filter((value) => allCut(state, value));
    data.faceup = data.faceup.filter((value) => !gone.includes(value));
    data.facedown = data.facedown.filter((value) => !gone.includes(value));
    data.removed = sorted([...data.removed, ...gone]);
  },
  nextTurn(state, played) {
    const data = state.missionData['flip-numbers'];
    if (!data) return false;
    const returned = data.faceup.length === 0 && data.facedown.length > 0;
    if (returned) {
      data.faceup = data.facedown;
      data.facedown = [];
    }
    // The usual order (`turns.ts`), read here only to say who it skips.
    const next = nextInOrder(state, played);
    data.opening = next && { ...next, returned };
    return false;
  },
  startTurn(state) {
    // The Coffee Mug gives the turn without `nextTurn`: what is said of the last one is over.
    const data = state.missionData['flip-numbers'];
    if (data && data.opening?.turn !== state.turn) data.opening = null;
  },
  cannotAct(board, seat) {
    const data = board.missionData['flip-numbers'];
    if (!data) return false;
    const hand = handOf(board, seat);
    if (hand.every(({ slot }) => actsAsRed(board, slot))) return false;
    // A teammate's face hidden in a view may be of a faceup value: only the server knows.
    return !hand.some(({ slot }) => {
      const value = valueOf(slot);
      return value === null || (typeof value === 'number' && data.faceup.includes(value));
    });
  },
};

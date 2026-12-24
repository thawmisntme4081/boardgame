// Mission 31's Constraint cards (module `constraint-choice`; Q124, Q125): after the character pick,
// before the setup Info tokens, each expert chooses one of the cards A to E, from the Captain
// clockwise (`pick-constraint { card }`, `constraint-taken`). With 2 players, A with B and C with D are
// refused (`constraint-pair`, the user's rule). The cards nobody chose leave the game. All in the open.
//
// The card binds its holder (`constraintsOn`; what it forbids: `constraints.ts`) until they cannot apply
// it: with no allowed action under it as their turn begins, the card turns facedown for good, with no
// penalty, and the turn goes on as usual (`startTurn`). An Equipment card that does it later in the turn,
// before the action, does the same (`midTurn`). So the turn order never skips a holder for their card
// (`canAct`), and a card still faceup is checked again each turn.
import { hasWires } from '../hand';
import { hasUsualAction } from '../turns';
import {
  clockwiseFrom,
  fail,
  ok,
  type Board,
  type Check,
  type GameState,
  type PerSeat,
  type SeatId,
} from '../types';
import type { MissionModule } from './modules';

/** The cards on the table. */
export const CONSTRAINT_CHOICES = ['A', 'B', 'C', 'D', 'E'] as const;
export type ConstraintChoice = (typeof CONSTRAINT_CHOICES)[number];

/** The cards that 2 players may not hold together (Q124). */
const PAIRS: Partial<Record<ConstraintChoice, ConstraintChoice>> = {
  A: 'B',
  B: 'A',
  C: 'D',
  D: 'C',
};

export interface PickConstraintMove {
  type: 'pick-constraint';
  card: ConstraintChoice;
}

/** The open data. */
export interface ConstraintChoiceData {
  /** The experts in the order they choose, the Captain first. */
  order: SeatId[];
  /** The card each expert who has chosen holds. */
  cards: PerSeat<ConstraintChoice>;
  /** The experts whose card is facedown for good, in the order they turned them. */
  flipped: SeatId[];
}

/** The expert who chooses a Constraint card now (on a state or a view; after the character pick). */
export function choosingSeat(board: Board): SeatId | null {
  const data = board.missionData['constraint-choice'];
  if (board.phase !== 'info' || !data) return null;
  return data.order.find((seat) => data.cards[seat] === undefined) ?? null;
}

/** Who holds the Constraint card `card`, or `null` while it is on the table. */
export const constraintHolder = (board: Board, card: ConstraintChoice): SeatId | null =>
  board.seats.find((seat) => board.missionData['constraint-choice']?.cards[seat] === card) ?? null;

/** Whether `card` is refused because the other of 2 players holds its partner. */
export function constraintPaired(board: Board, card: ConstraintChoice): boolean {
  const partner = PAIRS[card];
  return board.seats.length === 2 && !!partner && constraintHolder(board, partner) !== null;
}

/** Whether `seat` may choose `card` now (on a state or a view: open data only). */
export function checkPickConstraint(board: Board, seat: SeatId, card: ConstraintChoice): Check {
  const choosing = choosingSeat(board);
  if (choosing === null) return fail('no-constraint-pick-due');
  if (choosing !== seat) return fail('not-your-turn');
  if (constraintHolder(board, card) !== null) return fail('constraint-taken');
  return constraintPaired(board, card) ? fail('constraint-pair') : ok;
}

/** The faceup card `seat` holds, or `null`. */
function faceupCard(board: Board, seat: SeatId): ConstraintChoice | null {
  const data = board.missionData['constraint-choice'];
  return data && !data.flipped.includes(seat) ? (data.cards[seat] ?? null) : null;
}

/** The turn's expert cannot apply their card: it turns facedown for good (on a draft). */
function flipIfStuck(state: GameState): void {
  const seat = state.turn;
  if (seat === null || !faceupCard(state, seat) || hasUsualAction(state, seat)) return;
  state.missionData['constraint-choice']!.flipped.push(seat);
}

export const constraintChoiceModule: MissionModule<'constraint-choice'> = {
  id: 'constraint-choice',
  setup(state) {
    const order = clockwiseFrom(state.seats, state.captain);
    state.missionData['constraint-choice'] = { order, cards: {}, flipped: [] };
  },
  setupStep(board) {
    const seat = choosingSeat(board);
    return seat && { seat, prompt: 'pick-constraint' };
  },
  checkMove: (board, seat, move) =>
    move.type === 'pick-constraint' ? checkPickConstraint(board, seat, move.card) : null,
  playMove(state, seat, move) {
    if (move.type !== 'pick-constraint') return;
    state.missionData['constraint-choice']!.cards[seat] = move.card;
    state.lastAction = { type: 'pick-constraint', seat, card: move.card };
  },
  moves: (board, seat) =>
    choosingSeat(board) === seat
      ? CONSTRAINT_CHOICES.map((card) => ({ type: 'pick-constraint', card }))
      : [],
  constraintsOn(board, seat) {
    const card = faceupCard(board, seat);
    return card ? [card] : [];
  },
  // A holder always has a turn: under their card, or without it once it is turned facedown.
  canAct: (board, seat) => faceupCard(board, seat) !== null && hasWires(board, seat),
  startTurn: flipIfStuck,
  midTurn: flipIfStuck,
};

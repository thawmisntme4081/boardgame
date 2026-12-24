// Mission 32's Constraint card for everyone (module `constraint-shared` on `sharedConstraint.ts`; Q126,
// Q157): the Captain may replace the visible card with the next one of the deck (`swap-constraint`), on
// their own turn before their action, once per turn. It is not an action: their turn goes on, unless the
// new card leaves them no allowed action, and then it passes.
//
// An expert with no allowed action under the card is skipped, with no penalty. The Captain is not while
// they may replace the card (`canAct`): they must then do it. When no expert can play (the deck is empty,
// or the Captain has no wire left and so no turn), the card is replaced by itself, or removed with the
// deck empty, until someone can: the mission never stalls.
import { hasWires } from '../hand';
import { skipIfStuck } from '../turns';
import { fail, ok, type Board, type Check, type GameState, type SeatId } from '../types';
import type { MissionModule } from './modules';
import {
  dealSharedConstraint,
  forgetSkipped,
  passSharedTurn,
  replaceConstraint,
  sharedConstraintsOn,
  type SharedConstraintData,
} from './sharedConstraint';

export interface SwapConstraintMove {
  type: 'swap-constraint';
}

/** The open data. */
export interface ConstraintSharedData extends SharedConstraintData {
  /** The Captain replaced the card this turn. */
  swapped: boolean;
}

/** Whether `seat` may replace the visible card now (on a state or a view: open data only). */
export function checkSwapConstraint(board: Board, seat: SeatId): Check {
  const data = board.missionData['constraint-shared'];
  if (!data) return fail('not-in-mission');
  if (board.phase !== 'playing') return fail('not-playing');
  if (seat !== board.captain) return fail('not-captain');
  if (board.turn !== seat) return fail('not-your-turn');
  if (data.swapped) return fail('already-swapped');
  return data.deck > 0 ? ok : fail('deck-empty');
}

/** The Captain replaces the card (on a draft; it must be legal). */
function swapConstraint(state: GameState, seat: SeatId): void {
  const data = state.missionData['constraint-shared']!;
  const from = data.card!;
  replaceConstraint(data, state.missionSecret['constraint-shared']!, { reason: 'captain' });
  data.swapped = true;
  state.lastAction = { type: 'swap-constraint', seat, from, to: data.card! };
  skipIfStuck(state);
}

export const constraintSharedModule: MissionModule<'constraint-shared'> = {
  id: 'constraint-shared',
  setup(state) {
    const { data, secret } = dealSharedConstraint(state);
    state.missionData['constraint-shared'] = { ...data, swapped: false };
    state.missionSecret['constraint-shared'] = secret;
  },
  constraintsOn: sharedConstraintsOn,
  // The Captain's turn may begin with the replacement; once made, it does not count until their next one.
  canAct(board, seat) {
    const data = board.missionData['constraint-shared'];
    if (!data || seat !== board.captain || !hasWires(board, seat)) return false;
    return data.deck > 0 && !(data.swapped && board.turn === seat);
  },
  nextTurn(state, played) {
    const data = state.missionData['constraint-shared'];
    const secret = state.missionSecret['constraint-shared'];
    if (!data || !secret) return false;
    data.swapped = false;
    return passSharedTurn(state, data, played, () =>
      replaceConstraint(data, secret, { reason: 'stuck' }),
    );
  },
  startTurn(state) {
    // The Coffee Mug gives the turn without `nextTurn`.
    const data = state.missionData['constraint-shared'];
    if (data) data.swapped = false;
    forgetSkipped(state);
  },
  checkMove: (board, seat, move) =>
    move.type === 'swap-constraint' ? checkSwapConstraint(board, seat) : null,
  // Not an action: the Captain's turn goes on.
  playMove(state, seat, move) {
    if (move.type === 'swap-constraint') swapConstraint(state, seat);
  },
  moves: (board, seat) =>
    checkSwapConstraint(board, seat).ok ? [{ type: 'swap-constraint' }] : [],
};

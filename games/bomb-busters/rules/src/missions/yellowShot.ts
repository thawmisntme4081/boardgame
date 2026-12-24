// Mission 30's yellow shot (Q95, Q100), part of the module `speed`: at the last stop, unless the three
// cards' wires are all cut, the active expert must cut all the yellow wires left in one shot, before
// anything else (`waitsFor`), while the clock runs and before "Go" too.
//
// - `cut-yellows { wires }`: 1 to 4 different uncut wires on any stands, their own included. Exactly
//   all the uncut yellow wires: they are cut (`cutWires`), the three cards are discarded, so any value
//   may be cut again, and the action ends as usual (the turn passes). Any other set, a wrong number of
//   wires included: the bomb explodes (`yellow-shot`), nothing is cut and nothing says which wires
//   were wrong.
// - With no yellow wire left the step is passed by itself: the three cards are discarded.
//
// Hidden information: how many yellow wires are left is public (the setup's count less the cut ones),
// never where they are: the checks read only the wires' places.
import { cutWires } from '../equipment';
import {
  checkActionTurn,
  checkUncutWires,
  cutCount,
  endMission,
  handOf,
  inPlayCount,
  valueOf,
} from '../hand';
import {
  fail,
  slotAt,
  type Board,
  type Check,
  type GameState,
  type SeatId,
  type WireId,
} from '../types';
import { sampleWireSets } from './wireSamples';

/** The yellow shot: every yellow wire still uncut (any stands, your own included). */
export interface CutYellowsMove {
  type: 'cut-yellows';
  wires: WireId[];
}

/** Whether the active expert owes the yellow shot on `board` (a state or a view). */
export const yellowShotDue = (board: Board): boolean => board.missionData.speed?.shot === true;

/** How many yellow wires are still uncut (public counts, so a view gives the same answer). */
export const yellowsLeft = (board: Board): number =>
  inPlayCount(board, 'yellow') - cutCount(board, 'yellow');

/**
 * Whether `seat` may make the shot on `wires` now (on a state or a view: only the wires' places are
 * checked, never their colors).
 */
export function checkCutYellows(board: Board, seat: SeatId, wires: readonly WireId[]): Check {
  const turn = checkActionTurn(board, seat);
  if (!turn.ok) return turn;
  if (!yellowShotDue(board)) return fail('no-yellow-shot');
  if (wires.length < 1 || wires.length > board.inPlay.yellow) return fail('yellow-wires');
  return checkUncutWires(board, wires);
}

/** The last stop asks for the shot, or passes it by itself (on a draft): whether it is asked. */
export function askYellowShot(state: GameState): boolean {
  const data = state.missionData.speed!;
  if (yellowsLeft(state) > 0) data.shot = true;
  else data.cards = [];
  return data.shot === true;
}

/** Plays the shot (on a draft; it must be legal). */
export function cutYellows(state: GameState, seat: SeatId, wires: readonly WireId[]): void {
  const data = state.missionData.speed!;
  delete data.shot;
  const right =
    wires.length === yellowsLeft(state) &&
    wires.every((id) => valueOf(slotAt(state, id)!.slot) === 'yellow');
  state.lastAction = {
    type: 'cut-yellows',
    seat,
    wires: [...wires],
    result: right ? 'cut' : 'yellow-shot',
  };
  if (!right) {
    endMission(state, 'yellow-shot');
    return;
  }
  cutWires(state, wires);
  data.cards = [];
}

/**
 * A sample of the shot for `legalMoves`: the seat's own yellow wires and the teammates' with a yellow
 * token, completed with teammates' wires without a token up to the number of yellow wires left.
 */
export function sampleCutYellows(board: Board, seat: SeatId): CutYellowsMove[] {
  if (board.phase !== 'playing' || board.turn !== seat || !yellowShotDue(board)) return [];
  const own = handOf(board, seat).filter(({ slot }) => valueOf(slot) === 'yellow');
  const others = board.seats
    .filter((other) => other !== seat)
    .flatMap((other) => handOf(board, other));
  const known = [...own, ...others.filter(({ slot }) => slot.info === 'yellow')];
  const unknown = others.filter(({ slot }) => slot.info === null);
  return sampleWireSets(
    known.map(({ id }) => id),
    unknown.map(({ id }) => id),
    yellowsLeft(board),
  ).map((wires) => ({ type: 'cut-yellows', wires }));
}

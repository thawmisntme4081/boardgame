// Mission 25's clue cards (module `clues`; Q83, Q84): nobody may say a wire number aloud.
//
// - `startTurn`: when each turn begins, one clue per value 1-12 (`clueList.ts`) is picked and the 12
//   are shuffled with the seed. The offer is public and the same for every player, so it says nothing
//   about a hand, and it holds the clues' ids only, in an order that says nothing about the numbers.
// - `checkClue`: a value may be named with a clue (`clue` in the move, next to the value) only when
//   the clue is offered now (`clue-not-offered`) and means that value (`wrong-clue`).
// - `named`: a number named without a clue was said aloud: the dial advances 1, at most once per move,
//   whatever the Stabilizer, before the move resolves. At the skull the bomb explodes (`detonator`)
//   and nothing is cut or answered. It covers every number a player states: a Dual Cut's, with any
//   detector, the X or Y Ray's second one, a Solo Cut's and General Radar's.
//
// The state keeps the value next to the clue; a view gets the clue without it (`viewFor`,
// `naming.ts`), so the table reads the clue as it would have seen the gesture.
import { endMission } from '../hand';
import { statedIn } from '../naming';
import { shuffle } from '../shuffle';
import { SKULL, fail, ok, type GameState } from '../types';
import { BLUE_VALUES } from '../wires';
import { CLUES, clueById } from './clueList';
import type { MissionModule } from './modules';

/** The open data. */
export interface CluesData {
  /**
   * The ids of the clues offered this turn (`clueById` gives each one's kind), one per value 1-12, in
   * the order to show them; empty until the first turn begins.
   */
  offered: string[];
}

/** One clue per value, drawn and put in a random order (on a draft: the RNG moves on). */
function offerClues(state: GameState): string[] {
  const drawn = shuffle(CLUES, state.rngState);
  const picked = BLUE_VALUES.map((value) => drawn.items.find((clue) => clue.value === value)!.id);
  const offer = shuffle(picked, drawn.rngState);
  state.rngState = offer.rngState;
  return offer.items;
}

export const cluesModule: MissionModule<'clues'> = {
  id: 'clues',
  setup(state) {
    state.missionData.clues = { offered: [] };
  },
  startTurn(state) {
    state.missionData.clues = { offered: offerClues(state) };
  },
  checkClue(board, clue, value) {
    if (!board.missionData.clues?.offered.includes(clue)) return fail('clue-not-offered');
    return clueById(clue)?.value === value ? ok : fail('wrong-clue');
  },
  clueOf: (board, value) =>
    board.missionData.clues?.offered.find((id) => clueById(id)?.value === value) ?? null,
  named(state, _seat, move) {
    const aloud = statedIn(move).some(
      ({ value, clue }) => typeof value === 'number' && clue === undefined,
    );
    if (!aloud) return null;
    state.dial += 1;
    if (state.dial < SKULL) return 'advanced';
    endMission(state, 'detonator');
    return 'skull';
  },
};

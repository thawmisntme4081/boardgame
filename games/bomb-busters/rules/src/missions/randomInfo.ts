// The random setup tokens of missions 39 and 41 (module `random-info`; Q136, Q141): nobody chooses their
// Info token (`infoStep.skips`). At setup the seed draws one token per expert, from the Captain
// clockwise, among the 24 numbered ones (two of each value 1-12; a yellow one drawn goes back and is
// drawn again, so mission 41's tripwires never get one). It goes in front of the expert's first wire of
// that value, or beside their first stand when they have none (`missing`, `standTokens.ts`). All of it is
// public, and says nothing of the wires but what the token says.
//
// The tokens are on the table before the characters are picked (module `character-pick`): they come with
// the deal, not with a step of the experts'.
import { heldOf } from '../hand';
import { shuffle } from '../shuffle';
import { clockwiseFrom } from '../types';
import type { MissionModule } from './modules';
import type { StandToken } from './standTokens';
import { INFO_TOKEN_SET } from './tokenLine';

/** The open data. */
export interface RandomInfoData {
  /** The tokens of a value their expert has no wire of, beside their first stand. */
  tokens: StandToken[];
}

export const randomInfoModule: MissionModule<'random-info'> = {
  id: 'random-info',
  setup(state) {
    const numbered = INFO_TOKEN_SET.filter((value) => value !== 'yellow');
    const drawn = shuffle(numbered, state.rngState);
    state.rngState = drawn.rngState;
    const tokens: StandToken[] = [];
    clockwiseFrom(state.seats, state.captain).forEach((seat, i) => {
      const value = drawn.items[i]!;
      const first = heldOf(state, seat, value)[0];
      if (first) first.slot.info = value;
      else tokens.push({ seat, stand: 1, value, kind: 'missing' });
    });
    state.missionData['random-info'] = { tokens };
  },
  infoStep: { skips: () => true },
};

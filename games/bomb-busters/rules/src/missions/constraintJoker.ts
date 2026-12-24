// Mission 37's Constraint card for everyone (module `constraint-joker` on `sharedConstraint.ts`; Q130):
//
// - Each time the 4th wire of a value is cut, by any cut, the visible card is replaced with the next one of
//   the deck (`afterCut`), before the next expert is looked for.
// - An expert with no allowed action under the card is skipped, the dial does not move. When nobody can
//   play for a whole round (every expert skipped), the dial advances 1, whatever the Stabilizer (at the
//   skull the bomb explodes, `detonator`), and the card is replaced; again if nobody can play under the
//   new one either.
// - With the deck empty the replacement only removes the card: no constraint binds any more.
import { cutCount, endMission, hasWires, valueOf } from '../hand';
import { SKULL, slotAt, type GameState } from '../types';
import { BLUE_COPIES } from '../wires';
import type { MissionModule } from './modules';
import {
  dealSharedConstraint,
  forgetSkipped,
  passSharedTurn,
  replaceConstraint,
  sharedConstraintsOn,
} from './sharedConstraint';

/** Nobody could play for a whole round (on a draft). */
function stuckRound(state: GameState): void {
  const data = state.missionData['constraint-joker']!;
  state.dial = Math.min(SKULL, state.dial + 1);
  if (state.dial >= SKULL) {
    const card = data.card!;
    data.replaced.push({ reason: 'round', from: card, to: card, skull: true });
    endMission(state, 'detonator');
    return;
  }
  replaceConstraint(data, state.missionSecret['constraint-joker']!, { reason: 'round' });
}

export const constraintJokerModule: MissionModule<'constraint-joker'> = {
  id: 'constraint-joker',
  setup(state) {
    const { data, secret } = dealSharedConstraint(state);
    state.missionData['constraint-joker'] = data;
    state.missionSecret['constraint-joker'] = secret;
  },
  constraintsOn: sharedConstraintsOn,
  afterCut(state, wires) {
    const data = state.missionData['constraint-joker'];
    const secret = state.missionSecret['constraint-joker'];
    // The last wires defuse the bomb: no card is needed any more.
    if (!data || !secret || !state.seats.some((seat) => hasWires(state, seat))) return;
    const values = new Set(wires.map((wire) => valueOf(slotAt(state, wire)!.slot)));
    for (const value of values) {
      if (typeof value === 'number' && cutCount(state, value) === BLUE_COPIES) {
        replaceConstraint(data, secret, { reason: 'cut', value });
      }
    }
  },
  nextTurn(state, played) {
    const data = state.missionData['constraint-joker'];
    return data ? passSharedTurn(state, data, played, () => stuckRound(state)) : false;
  },
  startTurn: forgetSkipped,
};

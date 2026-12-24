// The x1 / x2 / x3 tokens of missions 24 and 40 (module `count-tokens`; Q81, Q82, Q138): they replace the Info tokens
// for the whole mission (setup, failed cuts, Post-It). A token in front of a wire says how many
// wires of that wire's value its own stand holds, cut ones included (yellow wires count as one
// value). There is no x4: a wire whose value has 4 wires on its stand takes no token, so setup and
// Post-It refuse it (`no-count-token`) and a failed cut on it only advances the dial (`noToken` in
// the last action). Post-It may also go in front of one of the user's own cut blue wires
// (`postItOnCut`). A token says what was true when it was placed: after a Walkie-Talkies swap the
// swapped wires have lost theirs, and the others stay as they are.
import { valueOf } from '../hand';
import { parseWireId, slotAt } from '../types';
import type { MissionModule } from './modules';

const COUNT_TOKENS = { 1: 'x1', 2: 'x2', 3: 'x3' } as const;

export const countTokensModule: MissionModule<'count-tokens'> = {
  id: 'count-tokens',
  tokenOf(board, wire) {
    const place = parseWireId(wire);
    const found = slotAt(board, wire);
    if (!place || !found) return null;
    const value = valueOf(found.slot);
    const stand = board.stands[place.seat]?.[place.stand - 1] ?? [];
    const count = stand.filter((slot) => valueOf(slot) === value).length;
    return COUNT_TOKENS[count as keyof typeof COUNT_TOKENS] ?? null;
  },
  postItOnCut: true,
};

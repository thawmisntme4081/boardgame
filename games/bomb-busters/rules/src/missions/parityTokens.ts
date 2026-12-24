// The even / odd tokens of missions 21 and 33 (module `parity-tokens`; Q74, Q75, Q127): they replace the Info tokens
// 1-12 for the whole mission (setup, failed cuts, Post-It). A blue wire's token says whether its
// value is even or odd; a yellow wire keeps the usual yellow token (mission 33 has none). Where a token may go does not
// change: setup and Post-It on a blue wire only, a failed cut on the wire pointed at (with a
// detector, the one the teammate chooses). General Radar and the Labels are unchanged.
import { valueOf } from '../hand';
import { slotAt } from '../types';
import type { MissionModule } from './modules';

export const parityTokensModule: MissionModule<'parity-tokens'> = {
  id: 'parity-tokens',
  tokenOf(board, wire) {
    const found = slotAt(board, wire);
    const value = found && valueOf(found.slot);
    if (typeof value === 'number') return value % 2 === 0 ? 'even' : 'odd';
    return value === 'yellow' ? 'yellow' : null;
  },
};

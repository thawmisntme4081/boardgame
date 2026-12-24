// Mission 17's Rhett Herrings (module `rhett`; Q51-Q54, Q65-Q67): the holder of the Captain card,
// the Captain's seat, is Rhett for the whole mission (`role` on the character card, public).
//
// - `infoStep.fakes`: instead of 1 true setup token, Rhett places 2 fake ones, `place-info { wire,
//   value }`: on 2 different wires of theirs (either stand), never a red one (`info-on-red`), each
//   with a value 1-12 that is not the wire's (`not-fake`; Q67, settled: several on the same value
//   allowed). The others place their 1 true token as usual (a `value` from them is refused).
// - `fakeInfo`: every Info token on Rhett's stand is fake, it means "this wire is NOT this value"
//   (Rhett's setup tokens and the tokens of failed cuts on Rhett's wires; no other token can land
//   there, Q52). The token itself is public as any Info token; only its meaning differs, read from
//   the role (`infoIsFake` in `hand.ts`), so the client can mark it.
// - `onFailedCut`: a teammate's failed Dual Cut on Rhett's wires puts a token with the value stated
//   (a lie) instead of the wire's real one (Q51); with a detector Rhett, the owner, still chooses
//   the wire as usual (Q53); with the X or Y Ray Rhett chooses which of the two values stated the
//   token shows (Q66, settled with the user: the `choose-info` answer carries the `value`, asked
//   even when the X or Y Ray points at a single wire). Rhett's own failed cuts on a teammate's wire
//   give the true token as usual.
// - `checkEquipment` / `checkAction`: Rhett may use no Equipment card, neither `use-equipment` nor a
//   Dual Cut card (the Triple or Super Detector, the X or Y Ray) in a Dual Cut
//   (`rhett-no-equipment`); the Double Detector of Rhett's own character card is allowed (Q65,
//   settled). Rhett still takes part in the Walkie-Talkies (asked for a wire as any teammate) and
//   in General Radar (whose answers are true: only Info tokens are fake, Q54).
import { fail } from '../types';
import type { MissionModule } from './modules';
import { giveCaptainRole, hasRole } from './roles';

/** How many fake setup tokens Rhett places. */
export const RHETT_FAKE_TOKENS = 2;

export const rhettModule: MissionModule<'rhett'> = {
  id: 'rhett',
  setup(state) {
    giveCaptainRole(state, 'rhett');
  },
  infoStep: {
    fakes: (board, seat) => (hasRole(board, seat, 'rhett') ? RHETT_FAKE_TOKENS : 0),
  },
  fakeInfo: (board, seat) => hasRole(board, seat, 'rhett'),
  onFailedCut(board, { owner, values }) {
    if (!hasRole(board, owner, 'rhett') || values[0] === undefined) return null;
    return values.length > 1 ? { choose: [...values] } : { info: values[0] };
  },
  checkEquipment: (board, seat) =>
    hasRole(board, seat, 'rhett') ? fail('rhett-no-equipment') : null,
  checkAction(board, seat, move) {
    if (move.type !== 'dual-cut' || !hasRole(board, seat, 'rhett')) return null;
    const card = (move.detector !== undefined && move.detector !== 'double') || move.ray;
    return card ? fail('rhett-no-equipment') : null;
  },
};

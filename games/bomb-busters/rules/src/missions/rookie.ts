// Mission 14's rookie (module `rookie`; Q47, Q48): the holder of the Captain card, the Captain's
// seat, is "the rookie" for the whole mission (`role` on the character card, public).
//
// - `onFailedCut`: any Dual Cut of the rookie that fails (no wire pointed at matches, with the
//   Double, Triple or Super Detector or the X or Y Ray too) explodes the bomb at once (reason
//   `rookie`): no Info token, no teammate prompt, the Stabilizer does not stop it. Every wire
//   pointed at red stays a `red-wire` explosion (the core's rule, before this hook). A Dual Cut that
//   succeeds, a Solo Cut and Reveal Your Red Wires are unaffected.
// - `checkEquipment`: the rookie may not use the Stabilizer (`rookie-no-stabilizer`); the
//   teammates may.
import { fail } from '../types';
import type { MissionModule } from './modules';
import { giveCaptainRole, hasRole } from './roles';

export const rookieModule: MissionModule<'rookie'> = {
  id: 'rookie',
  setup(state) {
    giveCaptainRole(state, 'rookie');
  },
  onFailedCut: (board, { by }) => (hasRole(board, by, 'rookie') ? { explode: 'rookie' } : null),
  checkEquipment: (board, seat, move) =>
    move.card === 'stabilizer' && hasRole(board, seat, 'rookie')
      ? fail('rookie-no-stabilizer')
      : null,
};

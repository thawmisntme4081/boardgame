// Mission 28's Captain Careless (module `careless`; Q87): the holder of the Captain card, the
// Captain's seat, is "Captain Careless" for the whole mission (`role` on the character card,
// public) and returned their card to the box: no personal equipment (`none`).
//
// - `onFailedCut`: any Dual Cut of Captain Careless that fails, a wrong "yellow" included, explodes
//   the bomb at once (reason `careless`). Pointing only at red stays a `red-wire` explosion (the
//   core's rule, before this hook).
// - `checkEquipment` / `checkAction`: no Equipment card at all, neither `use-equipment` (the
//   Stabilizer included) nor a Dual Cut card (the Triple or Super Detector, the X or Y Ray, any
//   detector) (`careless-no-equipment`). Teammates may still involve them (Walkie-Talkies, General
//   Radar, pointing a detector at their wires, the Coffee Mug); False Bottom plays itself.
import { fail } from '../types';
import type { MissionModule } from './modules';
import { giveCaptainRole, hasRole } from './roles';

export const carelessModule: MissionModule<'careless'> = {
  id: 'careless',
  setup(state) {
    giveCaptainRole(state, 'careless');
    state.characters[state.captain]!.equipment = 'none';
  },
  onFailedCut: (board, { by }) => (hasRole(board, by, 'careless') ? { explode: 'careless' } : null),
  checkEquipment: (board, seat) =>
    hasRole(board, seat, 'careless') ? fail('careless-no-equipment') : null,
  checkAction(board, seat, move) {
    if (move.type !== 'dual-cut' || !hasRole(board, seat, 'careless')) return null;
    const card = move.detector !== undefined || move.ray;
    return card ? fail('careless-no-equipment') : null;
  },
};

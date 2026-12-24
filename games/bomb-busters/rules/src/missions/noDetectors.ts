// Mission 27's "no Double Detectors" (module `no-detectors`): every character card is turned over,
// so no seat has personal equipment (`none`). With 2 players the Captain places no setup Info
// token. (The token line is module `token-line`.)
import type { MissionModule } from './modules';
import { captainSkipsWithTwo } from './captainSkips';

export const noDetectorsModule: MissionModule<'no-detectors'> = {
  id: 'no-detectors',
  setup(state) {
    for (const seat of state.seats) state.characters[seat]!.equipment = 'none';
  },
  infoStep: { skips: captainSkipsWithTwo },
};

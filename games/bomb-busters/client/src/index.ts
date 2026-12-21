// Bomb Busters' client module: what the platform shell loads (lazily) to show its rooms.
import type { BombBustersMove, BombBustersView } from '@bomb-busters/rules';
import type { GameClientModule } from '@platform/ui/game';
import { Board } from './Board';
import { MissionRecordHistory } from './components/MissionRecord';
import './fonts.css';
import { errorText } from './messages';
import { locales, NS } from './i18n';
import { connectPlatform } from './platform';
import { DEFAULT_SETUP, type BombBustersLobby } from './setup';
import { SetupForm } from './SetupForm';
import { useBombBusters } from './store';
import { WaitingInfo } from './WaitingInfo';

export const bombBustersClient: GameClientModule<
  BombBustersView,
  BombBustersMove,
  BombBustersLobby
> = {
  id: NS,
  locales,
  defaultSetup: DEFAULT_SETUP,
  SetupForm,
  Board,
  WaitingInfo,
  connect: connectPlatform,
  onView: (view, before, presence) => useBombBusters.getState().onView(view, before, presence),
  // The Mission record on `/history` (the platform's account log, under the game's own name).
  History: MissionRecordHistory,
  reset: () => useBombBusters.getState().reset(),
  errorText,
};

export default bombBustersClient;

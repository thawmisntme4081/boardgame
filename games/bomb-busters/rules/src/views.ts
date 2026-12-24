// What a player may see (rulebook pages 3-5, "Hidden and open information" in the reference).
// Open: every stand's length and positions, the cut and revealed wires with their faces, every
// Info token, the markers, the Validation tokens, the dial, the turn and the last action. Hidden:
// every uncut wire but the viewer's own (all are shown once the mission is over), the tiles set
// aside by an "x out of y" setup and the RNG. Mission 38's flipped wire is the other way round (`blindWire`):
// its owner's teammates see its face, its owner does not until it is cut. Someone watching sees no hand. Every character
// card and whether it is used are open, and so is every Equipment card on the board (unlocked,
// used and by whom; a used card is drawn facedown), and whether the Stabilizer is on this turn.
// While a detector waits for the teammate's answer, everyone sees the detector, the wires pointed
// at, the value or values named and who answers; only that teammate sees why there is a choice
// (`prompt`: 2 or more match, or none does, red wires being no legal answer), and the active
// player's own wires are never shown (one is cut only on success, and named then). While the
// Walkie-Talkies wait for the teammate's wire, everyone sees who swaps with whom and the place of
// the wire offered facedown, never its value; only the asked teammate gets the prompt. After the
// swap each of the two sees the wire received as any own wire, the others see only the places
// (`equipmentLog`). The mission modules' open data is copied through each module's `view` hook
// (`missionDataFor`); their hidden data (`missionSecret`: decks and their order, mission 10's
// deadline) never is: a mission timer shows only its time left at the view's `now`, and mission 29's
// hands show each player their own Number cards (and the card they put down) only, mission 39's the same, and mission 34 each
// player their own facedown character and Constraint cards only (`Character.facedown` is the same for all). Which seats
// are held (a player left mid-mission) is open.
// A value named with a clue (mission 25) stays in the state only: in the last action, a pending
// detector (`value` and `ray`) and General Radar's log entry every player, the one who named it
// included, gets the clue without the number (`withoutClued`); a number said aloud is shown. What the
// base rules open anyway (the wires a cut turns faceup, a failed cut's Info token) stays open.
import type { Viewer } from '@platform/engine';
import type { MissionId } from './missions';
import { missionBlindWire, missionDataFor } from './missions/modules';
import { withoutClued } from './naming';
import {
  wireId,
  type Board,
  type BombBustersState,
  type GameState,
  type LastAction,
  type PendingAnswer,
  type PerSeat,
  type SeatId,
  type Slot,
  type StatePendingAnswer,
  type WireId,
} from './types';

/** A wire as a viewer sees it: its place, and its face only when the viewer may see it. */
export interface WireView extends Slot {
  id: WireId;
}

/** A dealt mission seen by one player. */
export interface TableView extends Board {
  /** The viewer's seat; `null` for someone watching. */
  you: SeatId | null;
  stands: PerSeat<WireView[][]>;
}

/** Before the mission: who is seated, how many players it waits for, and the mission. */
export interface WaitingView {
  phase: 'waiting';
  you: SeatId | null;
  seated: SeatId[];
  players: number;
  mission: MissionId;
}

export type BombBustersView = WaitingView | TableView;

/**
 * The view of a dealt mission for `viewer` at `now` (ms since epoch, for the modules that show a
 * time left; 0 where no clock matters); every field is copied by name, never spread.
 */
export function gameViewFor(state: GameState, viewer: Viewer, now = 0): TableView {
  const you = state.seats.includes(viewer as SeatId) ? (viewer as SeatId) : null;
  const over = state.phase === 'over';
  const blind = missionBlindWire(state)?.wire;
  /** Whether the viewer sees the face of `seat`'s uncut wire `id`. */
  const sees = (seat: SeatId, id: WireId) =>
    id === blind ? you !== null && seat !== you : seat === you;
  const stands: PerSeat<WireView[][]> = {};
  for (const seat of state.seats) {
    stands[seat] = (state.stands[seat] ?? []).map((stand, s) =>
      stand.map((slot, p) => {
        const id = wireId(seat, s + 1, p + 1);
        return {
          id,
          face: over || slot.status !== 'uncut' || sees(seat, id) ? slot.face : null,
          status: slot.status,
          info: slot.info,
          ...(slot.thrown && { thrown: slot.thrown }),
        };
      }),
    );
  }
  return structuredClone({
    you,
    phase: state.phase,
    mission: state.mission,
    seats: state.seats,
    held: state.held,
    captain: state.captain,
    turn: state.turn,
    stands,
    markers: state.markers,
    inPlay: state.inPlay,
    validated: state.validated,
    dial: state.dial,
    lastAction: state.lastAction && actionFor(state.lastAction),
    ended: state.ended,
    characters: state.characters,
    pending: state.pending && pendingFor(state.pending, you),
    stabilized: state.stabilized,
    equipment: state.equipment,
    labels: state.labels,
    equipmentLog: state.equipmentLog.map((entry) =>
      entry.card === 'general-radar' ? withoutClued(entry) : entry,
    ),
    missionData: missionDataFor(state, you, now),
  });
}

/** The last action as every player sees it: the clue, not the value, where a clue named it. */
const actionFor = (action: LastAction): LastAction =>
  action.type === 'dual-cut' || action.type === 'solo-cut' ? withoutClued(action) : action;

/**
 * A pending answer as `you` see it: why there is a choice only for the teammate answering; for a
 * swap, the place of the wire offered, never its value; a value named with a clue is left out.
 */
function pendingFor(pending: StatePendingAnswer, you: SeatId | null): PendingAnswer {
  if (pending.kind === 'swap') {
    return {
      kind: 'swap',
      seat: pending.seat,
      by: pending.by,
      give: pending.give,
      ...(pending.personal && { personal: pending.personal }),
      ...(you === pending.seat && { prompt: pending.prompt }),
    };
  }
  return withoutClued<PendingAnswer & { kind: 'detector' }>({
    kind: 'detector',
    seat: pending.seat,
    by: pending.by,
    ...(pending.detector && { detector: pending.detector }),
    ...(pending.personal && { personal: pending.personal }),
    ...(pending.rayPersonal && { rayPersonal: pending.rayPersonal }),
    wires: pending.wires,
    value: pending.value,
    ...(pending.ray !== undefined && { ray: pending.ray }),
    ...(pending.clue !== undefined && { clue: pending.clue }),
    ...(pending.rayClue !== undefined && { rayClue: pending.rayClue }),
    ...(pending.aloud && { aloud: pending.aloud }),
    ...(pending.tada && { tada: pending.tada }),
    ...(you === pending.seat && { prompt: pending.prompt }),
  });
}

/** What `viewer` sees of the table at `now`, before or during the mission. */
export function viewFor(state: BombBustersState, viewer: Viewer, now = 0): BombBustersView {
  if (state.phase === 'waiting') {
    return {
      phase: 'waiting',
      you: state.seated.includes(viewer as SeatId) ? (viewer as SeatId) : null,
      seated: [...state.seated],
      players: state.players,
      mission: state.mission,
    };
  }
  return gameViewFor(state, viewer, now);
}

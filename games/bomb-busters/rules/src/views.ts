// What a player may see (rulebook pages 3-5, "Hidden and open information" in the reference).
// Open: every stand's length and positions, the cut and revealed wires with their faces, every
// Info token, the markers, the Validation tokens, the dial, the turn and the last action. Hidden:
// every uncut wire but the viewer's own (all are shown once the mission is over), the tiles set
// aside by an "x out of y" setup and the RNG. Someone watching sees no hand. Every character
// card and whether it is used are open. While a Double Detector waits for the teammate's answer,
// everyone sees the two wires pointed at, the value named and who answers; only that teammate
// sees why there is a choice (`prompt`: both match, or neither does, one red wire leaving a
// single legal answer), and the active player's own wire is never shown (it is cut only on
// success, and named then).
import type { Viewer } from '@platform/engine';
import type { MissionId } from './missions';
import {
  wireId,
  type Board,
  type BombBustersState,
  type GameState,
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

/** The view of a dealt mission for `viewer`; every field is copied by name, never spread. */
export function gameViewFor(state: GameState, viewer: Viewer): TableView {
  const you = state.seats.includes(viewer as SeatId) ? (viewer as SeatId) : null;
  const over = state.phase === 'over';
  const stands: PerSeat<WireView[][]> = {};
  for (const seat of state.seats) {
    stands[seat] = (state.stands[seat] ?? []).map((stand, s) =>
      stand.map((slot, p) => ({
        id: wireId(seat, s + 1, p + 1),
        face: over || seat === you || slot.status !== 'uncut' ? slot.face : null,
        status: slot.status,
        info: slot.info,
      })),
    );
  }
  return structuredClone({
    you,
    phase: state.phase,
    mission: state.mission,
    seats: state.seats,
    captain: state.captain,
    turn: state.turn,
    stands,
    markers: state.markers,
    inPlay: state.inPlay,
    validated: state.validated,
    dial: state.dial,
    lastAction: state.lastAction,
    ended: state.ended,
    characters: state.characters,
    pending: state.pending && pendingFor(state.pending, you),
  });
}

/** A pending answer as `you` see it: why there is a choice only for the teammate answering. */
function pendingFor(pending: StatePendingAnswer, you: SeatId | null): PendingAnswer {
  return {
    seat: pending.seat,
    by: pending.by,
    wires: pending.wires,
    value: pending.value,
    ...(you === pending.seat && { prompt: pending.prompt }),
  };
}

/** What `viewer` sees of the table, before or during the mission. */
export function viewFor(state: BombBustersState, viewer: Viewer): BombBustersView {
  if (state.phase === 'waiting') {
    return {
      phase: 'waiting',
      you: state.seated.includes(viewer as SeatId) ? (viewer as SeatId) : null,
      seated: [...state.seated],
      players: state.players,
      mission: state.mission,
    };
  }
  return gameViewFor(state, viewer);
}

// One finished mission from a player's point of view: the Mission record's entry (the platform
// keeps it in its account log, `flight_log`, under its internal names `flightRecord` and
// `importRecord`). The client keeps it on the device (a guest) and the server per account; both
// build it here.
import { MISSION_IDS, type MissionId } from './missions';
import { END_REASONS, SEATS, type EndReason, type SeatId } from './types';
import type { BombBustersView } from './views';

export interface MissionRecord {
  /** Format version, so an import can read old records. */
  v: 1;
  mission: MissionId;
  /** The player's own seat. */
  seat: SeatId;
  result: 'won' | 'lost';
  /** How it ended: `defused` for a win, the failure (`red-wire`, `detonator`, `locked`, `rookie`, `careless`, `flipped`, `yellow-shot`, `tripwires`, `time`) for a loss. */
  reason: EndReason;
  /**
   * Only for a loss by `red-wire` through a special action that names wires (mission 13's `cut-reds`,
   * the `cut-four` of missions 23 and 39): no red wire was cut, the wires named were just wrong. The stored
   * `reason` stays `red-wire`; older records have no `detail`.
   */
  detail?: 'cut-reds' | 'cut-four';
  /** How many players took part (stands dealt to seats). */
  players: number;
  /** The other players' names, in seat order (a player who left before the end is not named). */
  others: string[];
  /** The Captain's name; `null` when the player was the Captain, `''` when nobody was seen there. */
  captain: string | null;
  /** When it ended (ms since epoch). */
  at: number;
}

/**
 * The record of a finished mission for the view's own seat, or `null` while it goes on (or for
 * someone watching). `names` are the seated players' names by seat.
 */
export function missionRecord(
  view: BombBustersView,
  names: Partial<Record<string, string>>,
  at: number,
): MissionRecord | null {
  if (view.phase !== 'over' || !view.ended || !view.you) return null;
  const you = view.you;
  const last = view.lastAction;
  const detail =
    view.ended.reason === 'red-wire' &&
    (last?.type === 'cut-reds' || last?.type === 'cut-four') &&
    last.result === 'red-wire'
      ? last.type
      : undefined;
  return {
    v: 1,
    mission: view.mission,
    seat: you,
    result: view.ended.won ? 'won' : 'lost',
    reason: view.ended.reason,
    ...(detail ? { detail } : {}),
    players: view.seats.length,
    others: view.seats.flatMap((seat) => {
      const name = seat === you ? undefined : names[seat];
      return name ? [name] : [];
    }),
    captain: view.captain === you ? null : (names[view.captain] ?? ''),
    at,
  };
}

const REASONS: readonly EndReason[] = END_REASONS;

/** A loose check of a record read back from storage (the server checks imports with Zod). */
export const isMissionRecord = (r: unknown): r is MissionRecord => {
  const x = r as Partial<MissionRecord> | null;
  return (
    !!x &&
    x.v === 1 &&
    MISSION_IDS.includes(x.mission as MissionId) &&
    SEATS.includes(x.seat as SeatId) &&
    (x.result === 'won' || x.result === 'lost') &&
    REASONS.includes(x.reason as EndReason) &&
    (x.detail === undefined || x.detail === 'cut-reds' || x.detail === 'cut-four') &&
    typeof x.players === 'number' &&
    Array.isArray(x.others) &&
    (x.captain === null || typeof x.captain === 'string') &&
    typeof x.at === 'number'
  );
};

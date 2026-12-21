// The Mission record kept on this device (guests; an account's record is on the server, in the
// platform's account log): the finished missions, and the wins and losses per mission.
import {
  isMissionRecord,
  missionRecord,
  type BombBustersView,
  type MissionId,
  type MissionRecord,
} from '@bomb-busters/rules';
import { playerName, type SeatPresence } from '@platform/ui/game';

export type { MissionRecord };

export type WinLoss = { won: number; lost: number };

const RECORD_KEY = 'bomb-busters:mission-record';
/** Oldest missions are dropped beyond this, so storage stays small. */
export const MAX_RECORDS = 500;

/** Saved missions, newest first. Missing or unreadable storage gives an empty list. */
export function loadRecords(): MissionRecord[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(RECORD_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isMissionRecord) : [];
  } catch {
    return [];
  }
}

/** Forgets the missions on this device (the account holds them now). */
export function clearRecords(): void {
  try {
    localStorage.removeItem(RECORD_KEY);
  } catch {
    // Nothing to clear.
  }
}

/** Adds a mission at the front; storage errors are ignored (the mission is simply not kept). */
export function saveRecord(record: MissionRecord): MissionRecord[] {
  const records = [record, ...loadRecords()].slice(0, MAX_RECORDS);
  try {
    localStorage.setItem(RECORD_KEY, JSON.stringify(records));
  } catch {
    // Private mode or full storage: play goes on without a record.
  }
  return records;
}

/**
 * The record of a mission that just ended: only on the change from playing to over, so a view
 * sent again (presence, reconnect, reload on the result screen) is not counted twice.
 */
export function recordFor(
  before: BombBustersView | null,
  view: BombBustersView,
  presence: SeatPresence | null,
  now: number,
): MissionRecord | null {
  if (!before || before.phase === 'waiting' || before.phase === 'over') return null;
  if (view.phase === 'waiting') return null;
  const names: Partial<Record<string, string>> = {};
  for (const seat of view.seats) {
    const name = playerName(presence, seat);
    if (name) names[seat] = name;
  }
  return missionRecord(view, names, now);
}

/** Wins and losses per mission. */
export function missionStats(
  records: readonly MissionRecord[],
): Partial<Record<MissionId, WinLoss>> {
  const stats: Partial<Record<MissionId, WinLoss>> = {};
  for (const r of records) (stats[r.mission] ??= { won: 0, lost: 0 })[r.result]++;
  return stats;
}

/** Missions won at least once. */
export const wonMissions = (records: readonly MissionRecord[]): Set<MissionId> =>
  new Set(records.filter((r) => r.result === 'won').map((r) => r.mission));

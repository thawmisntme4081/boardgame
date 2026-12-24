// The Mission record on the device (guests) and in the store: the guest copy, its import on
// sign-in, and the numbers drawn from it.
import type { PlatformApi } from '@platform/ui/game';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { connectPlatform } from '../platform';
import { useBombBusters } from '../store';
import { overView, playingView, presence, record } from '../test/fixtures';
import {
  clearRecords,
  loadRecords,
  MAX_RECORDS,
  missionStats,
  recordFor,
  saveRecord,
  wonMissions,
} from './record';
import { nextMission } from './text';

const KEY = 'bomb-busters:mission-record';

beforeEach(() => {
  localStorage.clear();
  useBombBusters.setState({ records: [] });
});

/** The platform as the game sees it: signed in or not, with the account's log. */
function connect(
  signedIn: boolean,
  account: unknown[] | null = [],
  accepted = true,
): { imported: ReturnType<typeof vi.fn> } {
  const imported = vi.fn().mockResolvedValue(accepted);
  const api: PlatformApi<never, never> = {
    send: vi.fn().mockResolvedValue(true),
    chooseSeat: vi.fn().mockResolvedValue(true),
    rematch: vi.fn().mockResolvedValue(true),
    declineRematch: vi.fn().mockResolvedValue(true),
    leave: vi.fn().mockResolvedValue(undefined),
    signedIn: () => signedIn,
    flightLog: vi.fn().mockResolvedValue(account),
    importFlightLog: imported,
  };
  connectPlatform(api as never);
  return { imported };
}

describe('the guest copy on the device', () => {
  it('keeps the newest first and at most 500 missions', () => {
    for (let at = 1; at <= MAX_RECORDS + 20; at++) saveRecord(record({ at }));
    const kept = loadRecords();
    expect(kept).toHaveLength(MAX_RECORDS);
    expect(kept[0]!.at).toBe(MAX_RECORDS + 20);
    expect(kept.at(-1)!.at).toBe(21);
  });

  it('forgets unreadable or invalid entries and clears on demand', () => {
    localStorage.setItem(KEY, 'not json');
    expect(loadRecords()).toEqual([]);
    localStorage.setItem(KEY, JSON.stringify({ a: 1 }));
    expect(loadRecords()).toEqual([]);
    localStorage.setItem(KEY, JSON.stringify([record(), { junk: true }, record({ at: 5 })]));
    expect(loadRecords().map((r) => r.at)).toEqual([1_700_000_000_000, 5]);
    clearRecords();
    expect(localStorage.getItem(KEY)).toBeNull();
  });
});

describe('recordFor: a mission that just ended', () => {
  it('records the change from playing to over, once', () => {
    const before = playingView();
    const over = overView(true);
    const made = recordFor(before, over, presence, 77);
    expect(made).toMatchObject({
      mission: 'm1',
      seat: 'p1',
      result: 'won',
      reason: 'defused',
      at: 77,
    });
    // A view sent again (presence, reconnect, reload on the result screen) is not counted twice.
    expect(recordFor(over, over, presence, 78)).toBeNull();
    expect(recordFor(null, over, presence, 78)).toBeNull();
    expect(recordFor(before, playingView(), presence, 78)).toBeNull();
  });

  it('is null for a table that waits', () => {
    const waiting = { ...playingView(), phase: 'waiting' } as never;
    expect(recordFor(waiting, overView(true), presence, 1)).toBeNull();
    expect(recordFor(playingView(), waiting, presence, 1)).toBeNull();
  });

  it('says lost with the reason', () => {
    const made = recordFor(playingView(), overView(false), presence, 5)!;
    expect(made.result).toBe('lost');
    expect(['red-wire', 'detonator']).toContain(made.reason);
  });
});

describe('the numbers', () => {
  const all = [
    record({ mission: 'm1', result: 'won' }),
    record({ mission: 'm1', result: 'lost', reason: 'red-wire' }),
    record({ mission: 'm1', result: 'lost', reason: 'detonator' }),
    record({ mission: 'm3', result: 'lost', reason: 'red-wire' }),
    record({ mission: 'm8', result: 'won' }),
  ];
  it('counts wins and losses per mission', () => {
    expect(missionStats(all)).toEqual({
      m1: { won: 1, lost: 2 },
      m3: { won: 0, lost: 1 },
      m8: { won: 1, lost: 0 },
    });
    expect(missionStats([])).toEqual({});
  });
  it('lists the missions won at least once', () => {
    expect([...wonMissions(all)].sort()).toEqual(['m1', 'm8']);
    expect(wonMissions([]).size).toBe(0);
  });
});

describe('nextMission', () => {
  it('goes from each printed mission to the next, none after mission 42 or for dev', () => {
    expect(nextMission('m1')).toBe('m2');
    expect(nextMission('m3')).toBe('m4');
    expect(nextMission('m7')).toBe('m8');
    expect(nextMission('m8')).toBe('m9');
    expect(nextMission('m17')).toBe('m18');
    expect(nextMission('m18')).toBe('m19');
    expect(nextMission('m19')).toBe('m20');
    expect(nextMission('m28')).toBe('m29');
    expect(nextMission('m29')).toBe('m30');
    expect(nextMission('m30')).toBe('m31');
    expect(nextMission('m41')).toBe('m42');
    expect(nextMission('m42')).toBeNull();
    // Mission 34 needs 3 players (Q129, Q181): a table of 2 goes from 33 to 35.
    expect(nextMission('m33')).toBe('m34');
    expect(nextMission('m33', 3)).toBe('m34');
    expect(nextMission('m33', 2)).toBe('m35');
    expect(nextMission('dev')).toBeNull();
  });
});

describe('the store keeps the Mission record', () => {
  it('saves a finished mission on the device for a guest', () => {
    connect(false);
    useBombBusters.getState().onView(overView(true), playingView(), presence);
    expect(loadRecords()).toHaveLength(1);
    expect(useBombBusters.getState().records).toHaveLength(1);
    // The same view again changes nothing.
    useBombBusters.getState().onView(overView(true), overView(true), presence);
    expect(loadRecords()).toHaveLength(1);
  });

  it('keeps no device copy when signed in, and asks the account instead', async () => {
    const accountRecords = [record({ at: 9 })];
    connect(true, accountRecords);
    useBombBusters.getState().onView(overView(true), playingView(), presence);
    await vi.waitFor(() => expect(useBombBusters.getState().records).toEqual(accountRecords));
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('sends the device copy on the first sync when signed in, clears it once accepted', async () => {
    const local = [record({ at: 3 }), record({ at: 2, result: 'lost', reason: 'red-wire' })];
    localStorage.setItem(KEY, JSON.stringify(local));
    const { imported } = connect(true, [record({ at: 3 })]);
    await useBombBusters.getState().syncRecords();
    expect(imported).toHaveBeenCalledWith('bomb-busters', local);
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(useBombBusters.getState().records).toEqual([record({ at: 3 })]);
  });

  it('keeps the device copy when the server did not accept it', async () => {
    const local = [record({ at: 3 })];
    localStorage.setItem(KEY, JSON.stringify(local));
    const { imported } = connect(true, [], false);
    await useBombBusters.getState().syncRecords();
    expect(imported).toHaveBeenCalledTimes(1);
    expect(loadRecords()).toEqual(local);
  });

  it('shows the device copy when signed out and sends nothing', async () => {
    localStorage.setItem(KEY, JSON.stringify([record({ at: 4 })]));
    const { imported } = connect(false);
    await useBombBusters.getState().syncRecords();
    expect(imported).not.toHaveBeenCalled();
    expect(useBombBusters.getState().records.map((r) => r.at)).toEqual([4]);
  });

  it('sends nothing when the device has no missions', async () => {
    const { imported } = connect(true, [record()]);
    await useBombBusters.getState().syncRecords();
    expect(imported).not.toHaveBeenCalled();
    expect(useBombBusters.getState().records).toHaveLength(1);
  });

  it('keeps the previous record when the account cannot be reached', async () => {
    useBombBusters.setState({ records: [record({ at: 8 })] });
    connect(true, null);
    await useBombBusters.getState().syncRecords();
    expect(useBombBusters.getState().records.map((r) => r.at)).toEqual([8]);
  });
});

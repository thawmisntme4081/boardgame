import type { SeatPresence as Presence } from '@platform/ui/game';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPartnerNotifier, partnerChange, partnerChanges } from './presence';

const both = (copilotOnline = true): Presence => ({
  pilot: { name: 'Ana', online: true, creator: false },
  copilot: { name: 'Ben', online: copilotOnline, creator: false },
});
const pilotOnly: Presence = { pilot: both().pilot!, copilot: null };

describe('partnerChange', () => {
  it('spots the partner dropping and coming back', () => {
    expect(partnerChange(both(), both(false), 'pilot')?.kind).toBe('offline');
    expect(partnerChange(both(false), both(), 'pilot')).toEqual({
      seat: 'copilot',
      kind: 'back',
      text: 'Ben is back.',
    });
  });

  it('spots the partner leaving or joining', () => {
    expect(partnerChange(both(), pilotOnly, 'pilot')?.text).toMatch(/^Ben left the game/);
    expect(partnerChange(pilotOnly, both(), 'pilot')?.text).toBe('Ben joined the game.');
  });

  it('does not ask to invite anyone when a finished game drops the seat', () => {
    const gone: Presence = { pilot: both().pilot! };
    expect(partnerChange(both(), gone, 'pilot')).toEqual({
      seat: 'copilot',
      kind: 'left',
      text: 'Ben left the game.',
    });
    // Taken again later (with the code): a join.
    expect(partnerChange(gone, both(), 'pilot')?.text).toBe('Ben joined the game.');
  });

  it('ignores the first presence, no change, and your own seat', () => {
    expect(partnerChange(null, both(false), 'pilot')).toBeNull();
    expect(partnerChange(both(), both(), 'pilot')).toBeNull();
    expect(partnerChange(both(), both(false), 'copilot')).toBeNull();
  });
});

describe('createPartnerNotifier', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('says nothing when the partner just refreshes', () => {
    const notify = vi.fn();
    const onPresence = createPartnerNotifier(notify, 3000);
    onPresence(both(), both(false), 'pilot');
    vi.advanceTimersByTime(1000);
    onPresence(both(false), both(), 'pilot');
    vi.advanceTimersByTime(5000);
    expect(notify).not.toHaveBeenCalled();
  });

  it('announces a real drop after the grace period, then the return', () => {
    const notify = vi.fn();
    const onPresence = createPartnerNotifier(notify, 3000);
    onPresence(both(), both(false), 'pilot');
    vi.advanceTimersByTime(2999);
    expect(notify).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(notify).toHaveBeenLastCalledWith(expect.stringMatching(/Ben lost connection/));
    onPresence(both(false), both(), 'pilot');
    expect(notify).toHaveBeenLastCalledWith('Ben is back.');
    expect(notify).toHaveBeenCalledTimes(2);
  });

  it('announces leaving at once and cancels a pending drop', () => {
    const notify = vi.fn();
    const onPresence = createPartnerNotifier(notify, 3000);
    onPresence(both(), both(false), 'pilot');
    onPresence(both(false), pilotOnly, 'pilot');
    vi.advanceTimersByTime(5000);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(expect.stringMatching(/^Ben left the game/));
  });
});

describe('with five seats', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const seat = (name: string, online = true) => ({ name, online, creator: false });
  const table: Presence = {
    you: 'p1',
    p1: seat('Ana'),
    p2: seat('Ben'),
    p3: seat('Cy'),
    p4: null,
    p5: seat('Eli', false),
  };
  const after: Presence = {
    you: 'p1',
    p1: seat('Ana', false),
    p2: null,
    p3: seat('Cy', false),
    p4: seat('Di'),
    p5: seat('Eli'),
  };

  it('lists every other seat that changed in one update', () => {
    expect(partnerChanges(table, after, 'p1').map((c) => [c.seat, c.kind])).toEqual([
      ['p2', 'left'],
      ['p3', 'offline'],
      ['p4', 'joined'],
      ['p5', 'back'],
    ]);
    expect(partnerChanges(null, after, 'p1')).toEqual([]);
    expect(partnerChanges(table, table, 'p1')).toEqual([]);
  });

  it('gives a toast for each of them', () => {
    const notify = vi.fn();
    createPartnerNotifier(notify, 3000)(table, after, 'p1');
    expect(notify.mock.calls.map(([text]) => text)).toEqual([
      expect.stringMatching(/^Ben left the game/),
      'Di joined the game.',
    ]);
    vi.advanceTimersByTime(3000);
    expect(notify).toHaveBeenCalledTimes(3);
    expect(notify).toHaveBeenLastCalledWith(expect.stringMatching(/Cy lost connection/));
  });
});

import { describe, expect, it } from 'vitest';
import { applyMove, checkMove } from './moves';
import { board } from './test-utils';

const reveal = { type: 'reveal-red' } as const;

describe('Reveal Your Red Wires', () => {
  it('reveals every red wire of a hand holding only red wires, without exploding', () => {
    const state = board(
      { p1: [['2.5'], ['7.5']], p2: [['3']] },
      { inPlay: { blue: [3], red: 2, yellow: 0 } },
    );
    expect(checkMove(state, 'p1', reveal).ok).toBe(true);
    const next = applyMove(state, 'p1', reveal);
    expect(next.stands.p1!.flat().map((s) => s.status)).toEqual(['revealed', 'revealed']);
    expect(next.phase).toBe('playing');
    expect(next.dial).toBe(state.dial);
    expect(next.lastAction).toEqual({
      type: 'reveal-red',
      seat: 'p1',
      wires: ['p1:1:1', 'p1:2:1'],
    });
    expect(next.turn).toBe('p2');
  });

  it("removes only the revealed wires' red markers from the board", () => {
    const state = board(
      { p1: [['2.5']], p2: [['3']] },
      {
        inPlay: { blue: [3], red: 1, yellow: 0 },
        markers: [
          { face: '2.5', color: 'red', side: '?' },
          { face: '7.5', color: 'red', side: '?' },
        ],
      },
    );
    const next = applyMove(state, 'p1', reveal);
    expect(next.markers).toEqual([{ face: '7.5', color: 'red', side: '?' }]);
  });

  it('is refused while any non-red wire is left, or no wire at all, or out of turn', () => {
    const mixed = board({ p1: [['2.5', '4']], p2: [['3']] });
    expect(checkMove(mixed, 'p1', reveal)).toEqual({ ok: false, reason: 'not-all-red' });
    const yellow = board({ p1: [['2.5', '4.1']], p2: [['3']] });
    expect(checkMove(yellow, 'p1', reveal)).toEqual({ ok: false, reason: 'not-all-red' });
    const empty = board({ p1: [['4x']], p2: [['3']] });
    expect(checkMove(empty, 'p1', reveal)).toEqual({ ok: false, reason: 'no-wires' });
    const state = board({ p1: [['2.5']], p2: [['3.5']] });
    expect(checkMove(state, 'p2', reveal)).toEqual({ ok: false, reason: 'not-your-turn' });
  });

  it('counts revealed wires as out of the hand, so the mission can be won', () => {
    const state = board({ p1: [['2.5']], p2: [['3x']] });
    const next = applyMove(state, 'p1', reveal);
    expect(next.phase).toBe('over');
    expect(next.ended).toEqual({ won: true, reason: 'defused' });
  });
});

// The 12 Constraint cards, A to L (Bomb Busters 09; Q109-Q115, Q156): each one on a Dual Cut, a Solo Cut,
// the detectors, the X or Y Ray and Equipment, checked through the engine of `constraints.ts` with a
// card shown to everyone (mission 32's visible card, set by hand), and the turn skipped when the card
// leaves no allowed action. The same checks on a seat's own view give the same answer.
import { describe, expect, it } from 'vitest';
import { CONSTRAINTS, CONSTRAINT_IDS, constraintsOf, type ConstraintId } from './constraints';
import { legalMoves } from './legal';
import { applyMove, canActInView, type BombBustersMove } from './moves';
import { cut, prepared, solo, use, card } from './box2.helpers.test';
import { why } from './test-utils';
import { SKULL, type GameState } from './types';
import { gameViewFor } from './views';

const HANDS = {
  // p1 holds low and high, even and odd, a yellow and a red wire.
  p1: [['2', '3', '4', '7', '9', '12', '3.1', '5.5']],
  // p2's stand: the ends are 1 (left) and 12 (right).
  p2: [['1', '2', '3', '5', '8', '12']],
  p3: [['2', '4', '6', '7', '9', '12']],
};

/** Mission 32 (a visible card for everyone) with `id` shown. */
function under(id: ConstraintId | null, hands = HANDS): GameState {
  const state = prepared('m32', hands);
  state.missionData['constraint-shared']!.card = id;
  return state;
}

describe('the cards as data', () => {
  it('has the 12 cards A to L', () => {
    expect([...CONSTRAINT_IDS]).toEqual([
      'A',
      'B',
      'C',
      'D',
      'E',
      'F',
      'G',
      'H',
      'I',
      'J',
      'K',
      'L',
    ]);
    expect(Object.keys(CONSTRAINTS)).toHaveLength(12);
  });

  it('gives the values each of A to F allows (yellow only to F)', () => {
    const allowed = (id: ConstraintId) => {
      const rule = CONSTRAINTS[id];
      return rule.kind === 'values' ? rule.allowed : [];
    };
    expect(allowed('A')).toEqual([2, 4, 6, 8, 10, 12]);
    expect(allowed('B')).toEqual([1, 3, 5, 7, 9, 11]);
    expect(allowed('C')).toEqual([1, 2, 3, 4, 5, 6]);
    expect(allowed('D')).toEqual([7, 8, 9, 10, 11, 12]);
    expect(allowed('E')).toEqual([4, 5, 6, 7, 8, 9]);
    expect(allowed('F')).toEqual([1, 2, 3, 10, 11, 12, 'yellow']);
    for (const id of ['A', 'B', 'C', 'D', 'E'] as const)
      expect(allowed(id)).not.toContain('yellow');
  });

  it('reads the cards binding a seat through the hook', () => {
    expect(constraintsOf(under('C'), 'p2')).toEqual(['C']);
    expect(constraintsOf(under(null), 'p2')).toEqual([]);
  });
});

describe('A to F limit the values named (Q109)', () => {
  // value, own wire: p1:1:1 = 2, :2 = 3, :3 = 4, :4 = 7, :5 = 9, :6 = 12, :7 = yellow.
  const OWN: Record<string, string> = {
    '2': 'p1:1:1',
    '3': 'p1:1:2',
    '4': 'p1:1:3',
    '7': 'p1:1:4',
    '9': 'p1:1:5',
    '12': 'p1:1:6',
  };
  const table: [ConstraintId, number[], number[]][] = [
    ['A', [2, 4, 12], [3, 7, 9]],
    ['B', [3, 7, 9], [2, 4, 12]],
    ['C', [2, 3, 4], [7, 9, 12]],
    ['D', [7, 9, 12], [2, 3, 4]],
    ['E', [4, 7, 9], [2, 3, 12]],
    ['F', [2, 3, 12], [4, 7, 9]],
  ];

  it.each(table)('card %s: a Dual Cut allows %j and refuses %j', (id, yes, no) => {
    const state = under(id);
    for (const value of yes) {
      expect(why(state, 'p1', cut('p2:1:1', value, OWN[value]!)), `${id} ${value}`).toBe('ok');
    }
    for (const value of no) {
      expect(why(state, 'p1', cut('p2:1:1', value, OWN[value]!)), `${id} ${value}`).toBe(
        'constraint-value',
      );
    }
  });

  it.each(['A', 'B', 'C', 'D', 'E'] as const)('card %s refuses yellow, F allows it', (id) => {
    expect(why(under(id), 'p1', cut('p2:1:1', 'yellow', 'p1:1:7'))).toBe('constraint-value');
    expect(why(under('F'), 'p1', cut('p2:1:1', 'yellow', 'p1:1:7'))).toBe('ok');
  });

  it('checks a Solo Cut`s value (the wires are all in the holder`s hand)', () => {
    // p1 holds all 4 of nothing here: build a hand where a Solo Cut is possible.
    const hands = {
      p1: [['4', '4', '4', '4', '3', '5.5']],
      p2: [['1', '2', '3', '5', '8', '12']],
      p3: [['2', '6', '7', '9', '12', '12']],
    };
    expect(why(under('A', hands), 'p1', solo(4))).toBe('ok');
    expect(why(under('B', hands), 'p1', solo(4))).toBe('constraint-value');
    expect(why(under('F', hands), 'p1', solo(4))).toBe('constraint-value');
    expect(why(under('E', hands), 'p1', solo(4))).toBe('ok');
  });

  it('checks both values of the X or Y Ray (Q156) and every detector', () => {
    const ray = (value: number, own: string, second: number, secondOwn: string) =>
      cut('p2:1:1', value, own, { ray: { value: second, own: secondOwn } });
    const state = under('A');
    state.equipment = [card('x-or-y-ray')];
    expect(why(state, 'p1', ray(2, 'p1:1:1', 4, 'p1:1:3'))).toBe('ok');
    expect(why(state, 'p1', ray(2, 'p1:1:1', 3, 'p1:1:2'))).toBe('constraint-value');
    expect(why(state, 'p1', ray(3, 'p1:1:2', 2, 'p1:1:1'))).toBe('constraint-value');
    // The Double Detector (the character card) names one value: checked as well.
    expect(
      why(state, 'p1', cut('p2:1:1', 3, 'p1:1:2', { detector: 'double', second: 'p2:1:2' })),
    ).toBe('constraint-value');
    expect(
      why(state, 'p1', cut('p2:1:1', 2, 'p1:1:1', { detector: 'double', second: 'p2:1:2' })),
    ).toBe('ok');
  });

  it('never refuses Reveal Your Red Wires, and never explodes: a refusal only', () => {
    const hands = { p1: [['5.5', '6.5']], p2: [['1', '2', '3']], p3: [['1', '2', '3']] };
    const state = under('B', hands);
    expect(why(state, 'p1', { type: 'reveal-red' } as BombBustersMove)).toBe('ok');
    const refused = under('A');
    const before = JSON.stringify(refused);
    why(refused, 'p1', cut('p2:1:1', 3, 'p1:1:2'));
    expect(JSON.stringify(refused)).toBe(before);
    expect(refused.phase).toBe('playing');
  });

  it('answers the same from the seat`s own view', () => {
    const state = under('A');
    const view = gameViewFor(state, 'p1');
    expect(canActInView(view, 'p1', cut('p2:1:1', 2, 'p1:1:1'))).toBe(true);
    expect(canActInView(view, 'p1', cut('p2:1:1', 3, 'p1:1:2'))).toBe(false);
    // `legalMoves` offers no refused value.
    const values = legalMoves(view, 'p1').flatMap((move) =>
      move.type === 'dual-cut' ? [move.value] : [],
    );
    expect(values.length).toBeGreaterThan(0);
    for (const value of values) expect([2, 4, 6, 8, 10, 12]).toContain(value);
  });
});

describe('G: no Equipment card and no character card (Q111)', () => {
  it('refuses every Equipment card and the Double Detector', () => {
    const state = under('G');
    state.equipment = [card('rewinder'), card('post-it'), card('emergency-batteries')];
    expect(why(state, 'p1', use('rewinder'))).toBe('constraint-equipment');
    expect(why(state, 'p1', use('post-it', { wire: 'p2:1:1' }))).toBe('constraint-equipment');
    expect(
      why(state, 'p1', cut('p2:1:1', 2, 'p1:1:1', { detector: 'double', second: 'p2:1:2' })),
    ).toBe('constraint-equipment');
    // A plain cut is allowed.
    expect(why(state, 'p1', cut('p2:1:1', 2, 'p1:1:1'))).toBe('ok');
  });

  it('is on every seat: also out of turn, and the Triple Detector card', () => {
    const state = under('G');
    state.equipment = [card('rewinder')];
    state.dial = 2;
    expect(why(state, 'p2', use('rewinder'))).toBe('constraint-equipment');
    state.equipment = [card('triple-detector')];
    expect(
      why(
        state,
        'p1',
        cut('p2:1:1', 2, 'p1:1:1', { detector: 'triple', second: 'p2:1:2', third: 'p2:1:3' }),
      ),
    ).toBe('constraint-equipment');
  });
});

describe('H: no Info token, no Info-token wire, no Post-It (Q110)', () => {
  it('refuses to point at a wire that has an Info token, on any stand', () => {
    const state = under('H');
    state.stands.p2![0]![1]!.info = 2;
    state.stands.p3![0]![4]!.info = 9;
    expect(why(state, 'p1', cut('p2:1:2', 2, 'p1:1:1'))).toBe('constraint-info');
    expect(why(state, 'p1', cut('p3:1:5', 2, 'p1:1:1'))).toBe('constraint-info');
    expect(why(state, 'p1', cut('p2:1:1', 2, 'p1:1:1'))).toBe('ok');
  });

  it('refuses the Post-It, and does not bind anyone else', () => {
    const state = under('H');
    state.equipment = [card('post-it')];
    expect(why(state, 'p1', use('post-it', { wire: 'p2:1:1' }))).toBe('constraint-equipment');
    // H is on every seat in mission 32, but a teammate-only card is `no-info`: the Post-It is the
    // only Equipment it forbids.
    const other = under('H');
    other.equipment = [card('rewinder')];
    other.dial = 2;
    expect(why(other, 'p1', use('rewinder'))).not.toBe('constraint-equipment');
  });

  it('places no Info token on a failed cut (the dial still advances) and asks nothing', () => {
    const state = under('H');
    // p2:1:1 is a 1; naming 2 fails.
    const after = applyMove(state, 'p1', cut('p2:1:1', 2, 'p1:1:1'));
    expect(after.dial).toBe(state.dial + 1);
    expect(after.stands.p2![0]![0]!.info).toBeNull();
    expect(after.pending).toBeNull();
    expect(after.lastAction).toMatchObject({ result: 'info', noToken: true });
  });

  it('places the token as usual under another card', () => {
    const after = applyMove(under('C'), 'p1', cut('p2:1:1', 2, 'p1:1:1'));
    expect(after.stands.p2![0]![0]!.info).toBe(1);
  });

  it('asks no choose-info after a failed detector cut either (Q156)', () => {
    const move = cut('p2:1:1', 4, 'p1:1:3', { detector: 'double', second: 'p2:1:4' });
    // Without H the cutter is asked where the token goes; with H nothing is asked.
    const plain = applyMove(under('C'), 'p1', move);
    expect(plain.pending).not.toBeNull();
    const after = applyMove(under('H'), 'p1', move);
    expect(after.pending).toBeNull();
    expect(after.dial).toBe(under('H').dial + 1);
    expect(after.stands.p2![0]![0]!.info).toBeNull();
    expect(after.stands.p2![0]![3]!.info).toBeNull();
    expect(after.lastAction).toMatchObject({ noToken: true });
  });
});

describe('I and J: not the end wire of a teammate`s stand (Q112, Q156)', () => {
  it('I refuses the highest uncut wire of each stand, J the lowest', () => {
    const right = under('I');
    expect(why(right, 'p1', cut('p2:1:6', 2, 'p1:1:1'))).toBe('constraint-end');
    expect(why(right, 'p1', cut('p3:1:6', 2, 'p1:1:1'))).toBe('constraint-end');
    expect(why(right, 'p1', cut('p2:1:1', 2, 'p1:1:1'))).toBe('ok');
    const left = under('J');
    expect(why(left, 'p1', cut('p2:1:1', 2, 'p1:1:1'))).toBe('constraint-end');
    expect(why(left, 'p1', cut('p3:1:1', 2, 'p1:1:1'))).toBe('constraint-end');
    expect(why(left, 'p1', cut('p2:1:6', 2, 'p1:1:1'))).toBe('ok');
  });

  it('moves the end once the end wire is cut', () => {
    const hands = {
      ...HANDS,
      p2: [['1', '2', '3', '5', '8', '12x']],
    };
    const state = under('I', hands);
    expect(why(state, 'p1', cut('p2:1:6', 2, 'p1:1:1'))).not.toBe('ok');
    expect(why(state, 'p1', cut('p2:1:5', 2, 'p1:1:1'))).toBe('constraint-end');
    expect(why(state, 'p1', cut('p2:1:4', 2, 'p1:1:1'))).toBe('ok');
  });

  it('applies to each of a Captain`s two stands', () => {
    const hands = {
      p1: [
        ['2', '3'],
        ['4', '5'],
      ],
      p2: [
        ['1', '2', '3'],
        ['4', '5', '6'],
      ],
      p3: [['2', '4', '6', '7']],
    };
    const state = under('I', hands);
    // p2 is not the Captain: only the Captain may have 2 stands in the real game; the rule is per stand.
    expect(why(state, 'p1', cut('p2:1:3', 2, 'p1:1:1'))).toBe('constraint-end');
    expect(why(state, 'p1', cut('p2:2:3', 2, 'p1:1:1'))).toBe('constraint-end');
    expect(why(state, 'p1', cut('p2:2:2', 2, 'p1:1:1'))).toBe('ok');
  });

  it('does not bind a detector`s other wires out of its target line, but refuses a pointed end', () => {
    const state = under('I');
    // The Double Detector points at 2 wires: one of them is the stand's end.
    expect(
      why(state, 'p1', cut('p2:1:5', 2, 'p1:1:1', { detector: 'double', second: 'p2:1:6' })),
    ).toBe('constraint-end');
    expect(
      why(state, 'p1', cut('p2:1:4', 2, 'p1:1:1', { detector: 'double', second: 'p2:1:5' })),
    ).toBe('ok');
  });

  it('refuses the Super Detector on a stand whose end it would point at (Q156)', () => {
    const state = under('I');
    state.equipment = [card('super-detector')];
    expect(why(state, 'p1', cut('p2:1:1', 2, 'p1:1:1', { detector: 'super' }))).toBe(
      'constraint-end',
    );
  });
});

describe('K: no Solo Cut', () => {
  it('refuses it whatever the value, and leaves the Dual Cut', () => {
    const hands = {
      p1: [['4', '4', '4', '4', '3', '5.5']],
      p2: [['1', '2', '3', '5', '8', '12']],
      p3: [['2', '6', '7', '9', '12', '12']],
    };
    const state = under('K', hands);
    expect(why(state, 'p1', solo(4))).toBe('constraint-solo');
    expect(why(state, 'p1', cut('p2:1:1', 3, 'p1:1:5'))).toBe('ok');
    expect(why(under('A', hands), 'p1', solo(4))).toBe('ok');
  });
});

describe('L: a failed cut advances the dial 2 (Q113)', () => {
  it('advances 2, and the Info token still goes on the wire', () => {
    const state = under('L');
    const after = applyMove(state, 'p1', cut('p2:1:1', 2, 'p1:1:1'));
    expect(after.dial).toBe(state.dial + 2);
    expect(after.stands.p2![0]![0]!.info).toBe(1);
  });

  it('is stopped by the Stabilizer as the base rule says', () => {
    const state = under('L');
    state.equipment = [card('stabilizer')];
    const stable = applyMove(state, 'p1', use('stabilizer'));
    const after = applyMove(stable, 'p1', cut('p2:1:1', 2, 'p1:1:1'));
    expect(after.dial).toBe(state.dial);
  });

  it('explodes the bomb at the skull (detonator)', () => {
    const state = under('L');
    state.dial = SKULL - 1;
    const after = applyMove(state, 'p1', cut('p2:1:1', 2, 'p1:1:1'));
    expect(after.phase).toBe('over');
    expect(after.ended).toMatchObject({ won: false, reason: 'detonator' });
  });

  it('advances 1 under the other cards', () => {
    const after = applyMove(under('A'), 'p1', cut('p2:1:1', 2, 'p1:1:1'));
    expect(after.dial).toBe(under('A').dial + 1);
  });
});

describe('a holder with no allowed action is skipped (Q114)', () => {
  it('passes over an expert whose only wires the card forbids, with no penalty', () => {
    // Only even values are allowed (A): p2 holds odd wires only, p3 has even ones.
    const hands = {
      p1: [['2', '4', '6']],
      p2: [['1', '3', '5']],
      p3: [['2', '4', '8']],
    };
    const state = under('A', hands);
    const after = applyMove(state, 'p1', cut('p3:1:1', 2, 'p1:1:1'));
    expect(after.turn).toBe('p3');
    expect(after.dial).toBe(state.dial);
    expect(after.missionData['constraint-shared']!.skipped).toEqual({ turn: 'p3', seats: ['p2'] });
  });

  it('still lets a holder play Reveal Your Red Wires when only red is left', () => {
    const hands = {
      p1: [['2', '4', '6']],
      p2: [['5.5', '6.5']],
      p3: [['2', '4', '8']],
    };
    const state = under('A', hands);
    const after = applyMove(state, 'p1', cut('p3:1:1', 2, 'p1:1:1'));
    expect(after.turn).toBe('p2');
  });
});

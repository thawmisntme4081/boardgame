// Missions 20, 21 and 24 (Bomb Busters 08; Q71-Q75, Q81, Q82, Q91): the X wires that ignore every
// Equipment card and take no setup token, the even / odd tokens that replace the Info tokens, and the
// x1 / x2 / x3 tokens that count a value on its own stand. Each rule legal and illegal, hand-built.
import { describe, expect, it } from 'vitest';
import { radarAnswers } from './equipmentEffects';
import { infoTokenOf } from './hand';
import { startInfo } from './info';
import { legalMoves } from './legal';
import { checkMove } from './moves';
import { card, cut, prepared, solo, use } from './box2.helpers.test';
import { play, why } from './test-utils';
import type { GameState, WireId } from './types';
import { gameViewFor } from './views';

const infoOf = (state: GameState, wire: string) => {
  const [, stand, position] = wire.split(':').map(Number) as [string, number, number];
  return state.stands[wire.slice(0, 2) as 'p1']![stand - 1]![position - 1]!.info;
};

describe('mission 20: the X wires and the Equipment (Q72, Q73)', () => {
  // p1: stand 1 = 2 5 9, the X wire is the 9 (p1:1:3); p2: 3 5 7, the X wire is the 7 (p2:1:3).
  const hands = { p1: [['2', '5', '9']], p2: [['3', '5', '7']] };

  it('has the X tokens on the last wire of each stand, one per stand', () => {
    const state = prepared('m20', { ...hands, p3: [['1', '4'], ['6']] });
    expect(state.missionData['x-wires']!.wires).toEqual(['p1:1:3', 'p2:1:3', 'p3:1:2', 'p3:2:1']);
  });

  describe('the setup token (Q72)', () => {
    const info = () => prepared('m20', hands, { phase: 'info', turn: 'p1' });

    it('refuses an X wire, with its reason, and takes any other blue wire', () => {
      const state = info();
      expect(why(state, 'p1', { type: 'place-info', wire: 'p1:1:3' })).toBe('x-wire');
      expect(why(state, 'p1', { type: 'place-info', wire: 'p1:1:1' })).toBe('ok');
      expect(why(state, 'p1', { type: 'place-info', wire: 'p1:1:2' })).toBe('ok');
      // The X wire is not even listed.
      const wires = legalMoves(state, 'p1').map((m) => (m as { wire?: string }).wire);
      expect(wires).toEqual(['p1:1:1', 'p1:1:2']);
    });

    it('puts a true token on the other wire, the 1-12 value as in the base game', () => {
      const state = play(info(), 'p1', { type: 'place-info', wire: 'p1:1:2' });
      expect(infoOf(state, 'p1:1:2')).toBe(5);
      expect(state.stands.p1![0]![2]!.info).toBeNull();
    });

    it('skips an expert whose only blue wire is the X wire', () => {
      // p1 holds a red wire and the X wire: it places nothing, p2 starts.
      const state = prepared(
        'm20',
        { p1: [['3.5', '9']], p2: [['3', '5', '7']] },
        { phase: 'info', turn: 'p1' },
      );
      expect(startInfo(state).turn).toBe('p2');
    });

    it('lets an X wire that is red or yellow be refused as any non-blue wire', () => {
      const state = prepared(
        'm20',
        { p1: [['2', '4.1']], p2: [['3', '5']] },
        { phase: 'info', turn: 'p1' },
      );
      expect(why(state, 'p1', { type: 'place-info', wire: 'p1:1:2' })).toBe('not-blue');
    });
  });

  describe('cuts (Dual Cut, Solo Cut) treat an X wire as any wire', () => {
    it('cuts the X wires with a plain Dual Cut, and the X token goes away', () => {
      const state = play(
        prepared('m20', { p1: [['2', '5', '7']], p2: [['3', '5', '7']] }),
        'p1',
        cut('p2:1:3', 7, 'p1:1:3'),
      );
      expect(state.stands.p2![0]![2]!.status).toBe('cut');
      expect(state.stands.p1![0]![2]!.status).toBe('cut');
      expect(state.missionData['x-wires']!.wires).toEqual([]);
    });

    it('keeps the other X wires when one is cut', () => {
      const state = play(
        prepared('m20', { p1: [['2', '5', '7']], p2: [['3', '5', '8']] }),
        'p1',
        cut('p2:1:2', 5, 'p1:1:2'),
      );
      expect(state.missionData['x-wires']!.wires).toEqual(['p1:1:3', 'p2:1:3']);
    });

    it('gives a failed plain Dual Cut on an X wire the usual Info token', () => {
      const state = play(prepared('m20', hands), 'p1', cut('p2:1:3', 2, 'p1:1:1'));
      expect(state.dial).toBe(prepared('m20', hands).dial + 1);
      expect(infoOf(state, 'p2:1:3')).toBe(7);
      expect(state.lastAction).toMatchObject({ result: 'info' });
    });

    it('lets the X wire be the cutter`s own wire of the value named', () => {
      const state = prepared('m20', { p1: [['2', '5', '7']], p2: [['3', '7', '9']] });
      expect(why(state, 'p1', cut('p2:1:2', 7, 'p1:1:3'))).toBe('ok');
    });

    it('lets a Solo Cut take the X wire with the others of the value (all remaining wires)', () => {
      // One 7 is still with p2: p1 does not hold all the remaining wires of the value.
      const some = prepared('m20', { p1: [['2', '7', '7']], p2: [['3', '5', '7', '7x']] });
      expect(why(some, 'p1', solo(7))).toBe('not-all-in-hand');
      // p1 holds the last 2 of the value, one of them its X wire (the last of its stand).
      const full = prepared('m20', { p1: [['2', '7x', '7', '7']], p2: [['3', '5', '9', '7x']] });
      const done = play(full, 'p1', solo(7));
      expect(done.stands.p1![0]!.map((slot) => slot.status)).toEqual([
        'uncut',
        'cut',
        'cut',
        'cut',
      ]);
      expect(done.missionData['x-wires']!.wires).toEqual(['p2:1:4']);
      expect(done.lastAction).toMatchObject({ type: 'solo-cut', wires: ['p1:1:3', 'p1:1:4'] });
    });

    it('counts a cut X wire toward the unlocking of the Equipment card', () => {
      // Two cut 6s unlock the Rewinder (6): both are X wires here.
      const state = prepared(
        'm20',
        { p1: [['2', '6']], p2: [['3', '6']] },
        { equipment: [{ ...card('rewinder'), unlocked: false }] },
      );
      expect(state.missionData['x-wires']!.wires).toEqual(['p1:1:2', 'p2:1:2']);
      const after = play(state, 'p1', cut('p2:1:2', 6, 'p1:1:2'));
      expect(after.equipment[0]!.unlocked).toBe(true);
    });

    it('leaves a revealed red X wire with its token', () => {
      const state = prepared('m20', { p1: [['3.5']], p2: [['3', '5']] });
      expect(state.missionData['x-wires']!.wires).toContain('p1:1:1');
      const after = play(state, 'p1', { type: 'reveal-red' });
      expect(after.stands.p1![0]![0]!.status).toBe('revealed');
      expect(after.missionData['x-wires']!.wires).toContain('p1:1:1');
    });
  });

  describe('every Equipment card ignores an X wire (Q73)', () => {
    const rich = () =>
      prepared(
        'm20',
        {
          p1: [['2', '5', '9']],
          p2: [
            ['2', '5', '7'],
            ['5', '9', '9'],
          ],
          p3: [['4', '8', '1']],
        },
        {
          equipment: [
            card('triple-detector'),
            card('post-it'),
            card('super-detector'),
            card('general-radar'),
            card('x-or-y-ray'),
            card('label-not-equal'),
            card('label-equal'),
          ],
        },
      );
    // p2 stand 1: 2 5 [7]; stand 2: 5 9 [9]; p3: 4 8 [1]; p1: 2 5 [9]

    it('refuses the Double Detector pointing at an X wire, as target or as second', () => {
      const state = rich();
      const double = (target: string, second: string) =>
        why(state, 'p1', cut(target, 2, 'p1:1:1', { detector: 'double', second }));
      expect(double('p2:1:3', 'p2:1:1')).toBe('ignores-equipment');
      expect(double('p2:1:1', 'p2:1:3')).toBe('ignores-equipment');
      expect(double('p2:1:1', 'p2:1:2')).toBe('ok');
    });

    it('refuses the Triple Detector on a trio that holds an X wire', () => {
      const state = rich();
      const triple = (a: string, b: string, c: string) =>
        why(state, 'p1', cut(a, 2, 'p1:1:1', { detector: 'triple', second: b, third: c }));
      expect(triple('p2:2:1', 'p2:2:2', 'p2:2:3')).toBe('ignores-equipment');
      expect(triple('p2:1:1', 'p2:1:2', 'p2:1:3')).toBe('ignores-equipment');
      expect(triple('p3:1:1', 'p3:1:2', 'p3:1:3')).toBe('ignores-equipment');
    });

    it('refuses the X or Y Ray pointing at an X wire alone, and allows the others', () => {
      const state = rich();
      const ray = (target: string) =>
        why(state, 'p1', cut(target, 2, 'p1:1:1', { ray: { value: 5, own: 'p1:1:2' } }));
      expect(ray('p2:1:3')).toBe('ignores-equipment');
      expect(ray('p2:1:1')).toBe('ok');
    });

    it('refuses the Ray with the Double Detector when either wire is an X wire', () => {
      const state = rich();
      const both = (target: string, second: string) =>
        why(
          state,
          'p1',
          cut(target, 2, 'p1:1:1', {
            detector: 'double',
            second,
            ray: { value: 5, own: 'p1:1:2' },
          }),
        );
      expect(both('p2:1:1', 'p2:1:3')).toBe('ignores-equipment');
      expect(both('p2:1:1', 'p2:1:2')).toBe('ok');
    });

    it('lets the Super Detector skip the X wire among the stand`s wires', () => {
      const state = rich();
      const move = cut('p2:1:1', 2, 'p1:1:1', { detector: 'super' });
      expect(why(state, 'p1', move)).toBe('ok');
      // 2 5 [7]: pointing at 2 and 5 only; a match on the 2 cuts it (the 7 was not looked at).
      const after = play(state, 'p1', move);
      expect(after.lastAction).toMatchObject({ pointed: ['p2:1:1', 'p2:1:2'], result: 'cut' });
    });

    it('does not count the X wire when the Super Detector looks for a value', () => {
      // p2 holds a 7 only as its X wire: naming 7 with the Super Detector finds no match.
      const state = prepared(
        'm20',
        { p1: [['7', '2', '9']], p2: [['2', '5', '7']] },
        { equipment: [card('super-detector')] },
      );
      const after = play(state, 'p1', cut('p2:1:1', 7, 'p1:1:1', { detector: 'super' }));
      // No match: the teammate chooses the Info token among the 2 wires pointed at, the X wire left out.
      expect(after.pending).toMatchObject({
        seat: 'p2',
        prompt: 'choose-info',
        wires: ['p2:1:1', 'p2:1:2'],
      });
    });

    it('refuses the Super Detector on a stand whose only uncut wire is the X wire', () => {
      const state = prepared(
        'm20',
        { p1: [['2', '5', '9']], p2: [['3x', '5x', '7']], p3: [['4', '8']] },
        { equipment: [card('super-detector')] },
      );
      expect(why(state, 'p1', cut('p2:1:3', 2, 'p1:1:1', { detector: 'super' }))).toBe(
        'ignores-equipment',
      );
      expect(why(state, 'p1', cut('p3:1:1', 2, 'p1:1:1', { detector: 'super' }))).toBe('ok');
    });

    it('does not count the X wire in General Radar`s answer', () => {
      const state = rich();
      // p2 stand 1 holds a 7 only as its X wire; p2 stand 2 holds 9 and the X 9.
      expect(radarAnswers(state, 7).p2).toEqual([false, false]);
      expect(radarAnswers(state, 9).p2).toEqual([false, true]);
      expect(radarAnswers(state, 5).p2).toEqual([true, true]);
      expect(radarAnswers(state, 1).p3).toEqual([false]);
      const after = play(state, 'p1', use('general-radar', { value: 7 }));
      expect(after.equipmentLog.at(-1)).toMatchObject({ card: 'general-radar', value: 7 });
    });

    it('refuses Post-It on the X wire and takes another blue wire', () => {
      const state = rich();
      expect(why(state, 'p1', use('post-it', { wire: 'p1:1:3' }))).toBe('ignores-equipment');
      expect(why(state, 'p1', use('post-it', { wire: 'p1:1:2' }))).toBe('ok');
    });

    it('refuses both Labels on a pair that includes the X wire', () => {
      const state = rich();
      expect(why(state, 'p1', use('label-not-equal', { wires: ['p1:1:2', 'p1:1:3'] }))).toBe(
        'ignores-equipment',
      );
      expect(why(state, 'p1', use('label-equal', { wires: ['p1:1:2', 'p1:1:3'] }))).toBe(
        'ignores-equipment',
      );
      expect(why(state, 'p1', use('label-not-equal', { wires: ['p1:1:1', 'p1:1:2'] }))).toBe('ok');
    });

    it('refuses the Double Detector of a character card too (personal equipment)', () => {
      const state = prepared('m20', { p1: [['2', '5', '9']], p2: [['3', '5', '7']] });
      expect(state.characters.p1!.equipment).toBe('double-detector');
      expect(
        why(state, 'p1', cut('p2:1:3', 2, 'p1:1:1', { detector: 'double', second: 'p2:1:1' })),
      ).toBe('ignores-equipment');
    });

    it('never lists a move that points at an X wire (the sampled cuts included)', () => {
      const state = rich();
      for (const seat of ['p1', 'p2', 'p3'] as const) {
        const turn = { ...state, turn: seat };
        for (const move of legalMoves(turn, seat)) {
          const result = checkMove(turn, seat, move);
          expect(result, `${seat} ${JSON.stringify(move)}`).toEqual({ ok: true });
        }
      }
      const moves = legalMoves(state, 'p1').filter(
        (m) => m.type === 'dual-cut' && (m.detector !== undefined || m.ray !== undefined),
      );
      expect(moves.length).toBeGreaterThan(5);
      const pointed = moves.flatMap((m) =>
        m.type === 'dual-cut' ? [m.target, m.second, m.third] : [],
      );
      expect(pointed).not.toContain('p2:1:3');
      expect(pointed).not.toContain('p2:2:3');
      expect(pointed).not.toContain('p3:1:3');
    });
  });

  it('lets a plain Dual Cut point at an X wire in a view too (same check on the view)', () => {
    const state = prepared('m20', hands, { equipment: [card('x-or-y-ray')] });
    const view = gameViewFor(state, 'p1');
    expect(checkMove(view, 'p1', cut('p2:1:3', 2, 'p1:1:1'))).toEqual({ ok: true });
    expect(
      checkMove(view, 'p1', cut('p2:1:3', 2, 'p1:1:1', { ray: { value: 5, own: 'p1:1:2' } })),
    ).toEqual({ ok: false, reason: 'ignores-equipment' });
  });
});

describe('mission 21: even and odd tokens (Q74, Q75)', () => {
  const hands = { p1: [['3', '8', '11', '2.1']], p2: [['4', '5', '12', '4.1']] };
  const setup = () => prepared('m21', hands, { phase: 'info', turn: 'p1' });

  it('puts the parity of a blue wire at setup: odd for 3 and 11, even for 8', () => {
    for (const [wire, token] of [
      ['p1:1:1', 'odd'],
      ['p1:1:2', 'even'],
      ['p1:1:3', 'odd'],
    ] as const) {
      const state = play(setup(), 'p1', { type: 'place-info', wire });
      expect(infoOf(state, wire)).toBe(token);
      expect(state.lastAction).toEqual({ type: 'place-info', seat: 'p1', wire, value: token });
    }
  });

  it('refuses a yellow wire at setup, as in the base game (blue wires only)', () => {
    expect(why(setup(), 'p1', { type: 'place-info', wire: 'p1:1:4' })).toBe('not-blue');
  });

  it('shows the parity from `infoTokenOf` and none on a yellow or red wire', () => {
    const state = prepared('m21', { ...hands, p3: [['3.5', '9']] });
    expect(infoTokenOf(state, 'p1:1:1')).toBe('odd');
    expect(infoTokenOf(state, 'p2:1:3')).toBe('even');
    // The yellow wire keeps its usual yellow token (Q74).
    expect(infoTokenOf(state, 'p1:1:4')).toBe('yellow');
    expect(infoTokenOf(state, 'p3:1:1')).toBeNull();
  });

  it('places the parity of the wire pointed at after a failed Dual Cut', () => {
    const odd = play(prepared('m21', hands), 'p1', cut('p2:1:2', 3, 'p1:1:1'));
    expect(infoOf(odd, 'p2:1:2')).toBe('odd');
    const even = play(prepared('m21', hands), 'p1', cut('p2:1:3', 3, 'p1:1:1'));
    expect(infoOf(even, 'p2:1:3')).toBe('even');
    expect(even.lastAction).toMatchObject({ result: 'info' });
    expect(even.dial).toBe(prepared('m21', hands).dial + 1);
  });

  it('uses the yellow token when the failed cut points at a yellow wire', () => {
    const state = play(prepared('m21', hands), 'p1', cut('p2:1:4', 3, 'p1:1:1'));
    expect(infoOf(state, 'p2:1:4')).toBe('yellow');
  });

  it('still explodes on a red wire', () => {
    const state = play(
      prepared('m21', { p1: [['3']], p2: [['4', '3.5']] }),
      'p1',
      cut('p2:1:2', 3, 'p1:1:1'),
    );
    expect(state.ended).toEqual({ won: false, reason: 'red-wire' });
  });

  it('lets the teammate choose the wire after a detector, the token being its parity (Q75)', () => {
    const state = prepared('m21', hands);
    const asked = play(
      state,
      'p1',
      cut('p2:1:1', 3, 'p1:1:1', { detector: 'double', second: 'p2:1:2' }),
    );
    expect(asked.pending).toMatchObject({ seat: 'p2', prompt: 'choose-info' });
    const done = play(asked, 'p2', { type: 'choose-info', wire: 'p2:1:2' });
    // The 5 is odd.
    expect(infoOf(done, 'p2:1:2')).toBe('odd');
    expect(done.dial).toBe(state.dial + 1);
    const other = play(asked, 'p2', { type: 'choose-info', wire: 'p2:1:1' });
    expect(infoOf(other, 'p2:1:1')).toBe('even');
  });

  it('puts the parity with Post-It, on a blue wire only', () => {
    const state = prepared('m21', hands, { equipment: [card('post-it')] });
    const done = play(state, 'p1', use('post-it', { wire: 'p1:1:2' }));
    expect(infoOf(done, 'p1:1:2')).toBe('even');
    expect(why(state, 'p1', use('post-it', { wire: 'p1:1:4' }))).toBe('not-blue');
    // A cut wire is still refused here (only mission 24 allows it).
    const cutOne = prepared(
      'm21',
      { p1: [['3x', '8']], p2: [['4']] },
      { equipment: [card('post-it')] },
    );
    expect(why(cutOne, 'p1', use('post-it', { wire: 'p1:1:1' }))).toBe('already-cut');
  });

  it('leaves General Radar and the Labels unchanged (by value, not parity)', () => {
    const state = prepared('m21', hands, {
      equipment: [card('general-radar'), card('label-not-equal'), card('label-equal')],
    });
    expect(radarAnswers(state, 5).p2).toEqual([true]);
    expect(radarAnswers(state, 3).p2).toEqual([false]);
    // 3 and 11 are both odd, 8 and 11 differ: the Labels read the values.
    const pair = prepared(
      'm21',
      { p1: [['3', '3', '8', '8']], p2: [['4']] },
      { equipment: [card('label-not-equal'), card('label-equal')] },
    );
    expect(why(pair, 'p1', use('label-equal', { wires: ['p1:1:1', 'p1:1:2'] }))).toBe('ok');
    expect(why(pair, 'p1', use('label-not-equal', { wires: ['p1:1:2', 'p1:1:3'] }))).toBe('ok');
    expect(why(pair, 'p1', use('label-not-equal', { wires: ['p1:1:1', 'p1:1:2'] }))).toBe(
      'not-different',
    );
  });

  it('sends no 1-12 number token in any state of the mission', () => {
    // Over a random-like walk of tokens: every info of mission 21 is even, odd or yellow.
    let state = prepared('m21', { p1: [['3', '8', '11', '2.1']], p2: [['4', '5', '12', '4.1']] });
    state = play(state, 'p1', cut('p2:1:3', 3, 'p1:1:1'));
    for (const seat of ['p1', 'p2'] as const) {
      for (const slot of state.stands[seat]![0]!) {
        expect([null, 'even', 'odd', 'yellow']).toContain(slot.info);
      }
    }
  });
});

describe('mission 24: x1, x2 and x3 tokens (Q81, Q82, Q91)', () => {
  // p1: 3 3 3 7 2.1 4.1 ; p2: 2 2 5 5 5 5 6 ; one stand each.
  const hands = {
    p1: [['3', '3', '3', '7', '2.1', '4.1']],
    p2: [['2', '2', '5', '5', '5', '5', '6']],
  };
  const setup = (h = hands) => prepared('m24', h, { phase: 'info', turn: 'p1' });

  it('counts the wires of the value on the wire`s own stand: x1, x2, x3', () => {
    const state = prepared('m24', hands);
    expect(infoTokenOf(state, 'p1:1:4')).toBe('x1');
    expect(infoTokenOf(state, 'p1:1:1')).toBe('x3');
    expect(infoTokenOf(state, 'p1:1:3')).toBe('x3');
    expect(infoTokenOf(state, 'p2:1:1')).toBe('x2');
    expect(infoTokenOf(state, 'p2:1:7')).toBe('x1');
    // The yellow wires count as one value: 2 on this stand.
    expect(infoTokenOf(state, 'p1:1:5')).toBe('x2');
    expect(infoTokenOf(state, 'p1:1:6')).toBe('x2');
  });

  it('offers no token for a value that has 4 wires on its stand', () => {
    const state = prepared('m24', hands);
    for (const wire of ['p2:1:3', 'p2:1:4', 'p2:1:5', 'p2:1:6']) {
      expect(infoTokenOf(state, wire as WireId), wire).toBeNull();
    }
  });

  it('counts the wires of the value on that stand only, with 2 stands (a value may be 1 + 3)', () => {
    const state = prepared('m24', {
      p1: [
        ['3', '6'],
        ['3', '3', '8'],
      ],
      p2: [['4']],
    });
    expect(infoTokenOf(state, 'p1:1:1')).toBe('x1');
    expect(infoTokenOf(state, 'p1:2:1')).toBe('x2');
  });

  it('counts the cut wires of the value too', () => {
    const state = prepared('m24', { p1: [['3x', '3', '5', '7x']], p2: [['4']] });
    expect(infoTokenOf(state, 'p1:1:2')).toBe('x2');
    expect(infoTokenOf(state, 'p1:1:3')).toBe('x1');
    // A cut wire's own token (Post-It on a cut wire) counts as well: 3 and 3.
    expect(infoTokenOf(state, 'p1:1:1')).toBe('x2');
  });

  describe('setup', () => {
    it('puts the count of the wire on a blue wire and records it as the last action', () => {
      const state = play(setup(), 'p1', { type: 'place-info', wire: 'p1:1:1' });
      expect(infoOf(state, 'p1:1:1')).toBe('x3');
      expect(state.lastAction).toEqual({
        type: 'place-info',
        seat: 'p1',
        wire: 'p1:1:1',
        value: 'x3',
      });
      const single = play(setup(), 'p1', { type: 'place-info', wire: 'p1:1:4' });
      expect(infoOf(single, 'p1:1:4')).toBe('x1');
    });

    it('refuses a value with 4 wires on the stand (no x4)', () => {
      const state = prepared('m24', hands, { phase: 'info', turn: 'p2' });
      expect(why(state, 'p2', { type: 'place-info', wire: 'p2:1:4' })).toBe('no-count-token');
      expect(why(state, 'p2', { type: 'place-info', wire: 'p2:1:1' })).toBe('ok');
    });

    it('refuses a yellow wire at setup, though yellow wires are valid targets in play', () => {
      expect(why(setup(), 'p1', { type: 'place-info', wire: 'p1:1:5' })).toBe('not-blue');
    });

    it('skips an expert whose blue wires are all 4 of one value', () => {
      const state = prepared(
        'm24',
        { p1: [['5', '5', '5', '5']], p2: [['3', '5']] },
        { phase: 'info', turn: 'p1' },
      );
      expect(startInfo(state).turn).toBe('p2');
    });

    it('lists no 4-count wire among the legal setup tokens', () => {
      const state = prepared('m24', hands, { phase: 'info', turn: 'p2' });
      const wires = legalMoves(state, 'p2').map((m) => (m as { wire: string }).wire);
      expect(wires).toEqual(['p2:1:1', 'p2:1:2', 'p2:1:7']);
    });
  });

  describe('a failed Dual Cut', () => {
    it('puts the count of the stand on the pointed wire, the dial advancing', () => {
      const state = prepared('m24', hands);
      const after = play(state, 'p1', cut('p2:1:7', 3, 'p1:1:1'));
      expect(infoOf(after, 'p2:1:7')).toBe('x1');
      expect(after.dial).toBe(state.dial + 1);
      expect(after.lastAction).toMatchObject({ result: 'info' });
      expect(after.lastAction).not.toHaveProperty('noToken');
      const two = play(prepared('m24', hands), 'p1', cut('p2:1:1', 3, 'p1:1:1'));
      expect(infoOf(two, 'p2:1:1')).toBe('x2');
    });

    it('advances the dial and places nothing on a value with 4 wires on the stand (Q82)', () => {
      const state = prepared('m24', hands);
      const after = play(state, 'p1', cut('p2:1:4', 3, 'p1:1:1'));
      expect(infoOf(after, 'p2:1:4')).toBeNull();
      expect(after.dial).toBe(state.dial + 1);
      expect(after.lastAction).toMatchObject({ result: 'info', noToken: true });
      expect(after.phase).toBe('playing');
    });

    it('uses the yellow count for a yellow wire pointed at', () => {
      const after = play(
        prepared('m24', { p1: [['3', '5']], p2: [['2.1', '4.1', '6']] }),
        'p1',
        cut('p2:1:1', 3, 'p1:1:1'),
      );
      expect(infoOf(after, 'p2:1:1')).toBe('x2');
    });

    it('lets the teammate choose after a detector, a 4-count wire included, then nothing is placed', () => {
      const state = prepared('m24', hands);
      const asked = play(
        state,
        'p1',
        cut('p2:1:3', 3, 'p1:1:1', { detector: 'double', second: 'p2:1:7' }),
      );
      expect(asked.pending).toMatchObject({ seat: 'p2', prompt: 'choose-info' });
      const four = play(asked, 'p2', { type: 'choose-info', wire: 'p2:1:3' });
      expect(infoOf(four, 'p2:1:3')).toBeNull();
      expect(four.lastAction).toMatchObject({ result: 'info', noToken: true, wire: 'p2:1:3' });
      expect(four.dial).toBe(state.dial + 1);
      const one = play(asked, 'p2', { type: 'choose-info', wire: 'p2:1:7' });
      expect(infoOf(one, 'p2:1:7')).toBe('x1');
    });
  });

  describe('Post-It (Q81)', () => {
    const withPostIt = (h = hands) => prepared('m24', h, { equipment: [card('post-it')] });

    it('puts the count on one of its own uncut blue wires', () => {
      const done = play(withPostIt(), 'p1', use('post-it', { wire: 'p1:1:1' }));
      expect(infoOf(done, 'p1:1:1')).toBe('x3');
    });

    it('may go in front of an own cut blue wire (postItOnCut)', () => {
      const state = withPostIt({ p1: [['3x', '3', '5']], p2: [['4']] });
      expect(why(state, 'p1', use('post-it', { wire: 'p1:1:1' }))).toBe('ok');
      const done = play(state, 'p1', use('post-it', { wire: 'p1:1:1' }));
      // The cut 3 and the uncut 3 are 2 wires of that value on the stand.
      expect(infoOf(done, 'p1:1:1')).toBe('x2');
      expect(done.stands.p1![0]![0]!.status).toBe('cut');
    });

    it('lists the cut wire among the Post-It moves', () => {
      const state = withPostIt({ p1: [['3x', '3', '5']], p2: [['4']] });
      const wires = legalMoves(state, 'p1').flatMap((m) =>
        m.type === 'use-equipment' && m.card === 'post-it' ? [m.params.wire] : [],
      );
      expect(wires).toEqual(['p1:1:1', 'p1:1:2', 'p1:1:3']);
    });

    it('refuses a teammate`s wire, a yellow wire, a wire with a token and a 4-count wire', () => {
      const state = withPostIt();
      expect(why(state, 'p1', use('post-it', { wire: 'p2:1:1' }))).toBe('not-your-wire');
      expect(why(state, 'p1', use('post-it', { wire: 'p1:1:5' }))).toBe('not-blue');
      const four = withPostIt({ p1: [['5', '5', '5', '5', '2']], p2: [['4']] });
      expect(why(four, 'p1', use('post-it', { wire: 'p1:1:2' }))).toBe('no-count-token');
      const marked = withPostIt();
      marked.stands.p1![0]![0]!.info = 'x3';
      expect(why(marked, 'p1', use('post-it', { wire: 'p1:1:1' }))).toBe('has-info');
    });

    it('refuses a 4-count wire even when it is cut', () => {
      const four = withPostIt({ p1: [['5x', '5', '5', '5', '2']], p2: [['4']] });
      expect(why(four, 'p1', use('post-it', { wire: 'p1:1:1' }))).toBe('no-count-token');
    });

    it('refuses a cut yellow wire (blue wires only) and a cut red wire', () => {
      const state = withPostIt({ p1: [['2.1x', '3.5x', '3', '3']], p2: [['4']] });
      expect(why(state, 'p1', use('post-it', { wire: 'p1:1:1' }))).toBe('not-blue');
      expect(why(state, 'p1', use('post-it', { wire: 'p1:1:2' }))).toBe('not-blue');
    });
  });

  describe('Walkie-Talkies: a swapped wire loses its token, the others stay as placed (Q81, Q91)', () => {
    it('removes the token of both wires swapped and leaves the other tokens alone', () => {
      const state = prepared(
        'm24',
        { p1: [['3', '3', '8']], p2: [['5', '9', '9']] },
        {
          equipment: [card('walkie-talkies')],
        },
      );
      // Tokens as placed before: x2 on both 3s, x1 on the 8, x1 on the 5, x2 on the 9s.
      const tokens = [
        ['p1:1:1', 'x2'],
        ['p1:1:2', 'x2'],
        ['p1:1:3', 'x1'],
        ['p2:1:1', 'x1'],
        ['p2:1:2', 'x2'],
        ['p2:1:3', 'x2'],
      ] as const;
      for (const [wire, token] of tokens) {
        const [seat, stand, position] = wire.split(':');
        state.stands[seat as 'p1']![Number(stand) - 1]![Number(position) - 1]!.info = token;
      }
      // p1 gives the 3 at p1:1:2 and p2 gives its 5 (p2:1:1).
      const asked = play(state, 'p1', use('walkie-talkies', { give: 'p1:1:2', with: 'p2' }));
      const done = play(asked, 'p2', { type: 'choose-swap', wire: 'p2:1:1' });
      // p1: 3 5 8 ... the 5 sorts between 3 and 8, with no token; the 3 and the 8 keep theirs
      // (the 3 now says x2 though it stands alone: not corrected).
      expect(done.stands.p1![0]!.map((slot) => [slot.face, slot.info])).toEqual([
        ['3', 'x2'],
        ['5', null],
        ['8', 'x1'],
      ]);
      // p2: 3 9 9, the 3 without a token; the 9s keep their x2.
      expect(done.stands.p2![0]!.map((slot) => [slot.face, slot.info])).toEqual([
        ['3', null],
        ['9', 'x2'],
        ['9', 'x2'],
      ]);
    });
  });

  it('lets the other missions keep the value tokens: no x token without the module', () => {
    const plain = prepared('m25', { p1: [['3', '3', '8']], p2: [['5']] });
    expect(infoTokenOf(plain, 'p1:1:1')).toBe(3);
  });
});

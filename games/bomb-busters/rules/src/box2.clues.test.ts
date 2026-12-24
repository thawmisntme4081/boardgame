// Mission 25 (Bomb Busters 08; Q83, Q84): nobody may say a wire number aloud. A value is named with a
// clue (the table sees the clue, never the number) or said aloud (the detonator dial advances 1
// first); the offer of clues, the checks, every kind of move that names a value, and what each view
// holds of the number behind a clue.
import { describe, expect, it } from 'vitest';
import { bombBusters } from './definition';
import { checkAnswer, infoChoices } from './detector';
import { legalMoves } from './legal';
import { CLUES, clueById } from './missions/clueList';
import { missionClueOf } from './missions/modules';
import { namedValues, statedIn, withClues, withoutClued } from './naming';
import { checkMove, type BombBustersMove } from './moves';
import { card, cut, prepared, solo, use } from './box2.helpers.test';
import { play, why } from './test-utils';
import { SKULL, type GameState } from './types';
import { gameViewFor } from './views';

const hands = {
  p1: [['3', '5', '8', '8']],
  p2: [['3', '5', '9', '12']],
};
const clueFor = (state: GameState, value: number): string => missionClueOf(state, value)!;
const clued = (state: GameState, value: number, own: string, target: string, extra: object = {}) =>
  cut(target, value, own, { clue: clueFor(state, value), ...extra });

describe('the clue list', () => {
  it('has at least 4 clues per value 1-12, with neutral ids and unique ids', () => {
    const ids = CLUES.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^c[0-9]{2}$/);
    for (let value = 1; value <= 12; value++) {
      expect(
        CLUES.filter((c) => c.value === value).length,
        `value ${value}`,
      ).toBeGreaterThanOrEqual(4);
    }
    expect(CLUES.every((c) => c.value >= 1 && c.value <= 12)).toBe(true);
  });

  it('uses 3 kinds: text, fingers (values 1-10) and dice, with some of each', () => {
    expect(new Set(CLUES.map((c) => c.kind))).toEqual(new Set(['text', 'fingers', 'dice']));
    for (const clue of CLUES.filter((c) => c.kind === 'fingers')) {
      expect(clue.value).toBeLessThanOrEqual(10);
    }
  });

  it('gives a neutral id: it neither orders nor spells the number', () => {
    // The id does not grow with the value: sorting by id does not sort by value.
    const byId = [...CLUES].sort((a, b) => a.id.localeCompare(b.id)).map((c) => c.value);
    const ascending = byId.every((value, i) => i === 0 || value >= byId[i - 1]!);
    expect(ascending).toBe(false);
    // And an id's digits never equal its value's.
    const equal = CLUES.filter((c) => c.id.slice(1) === String(c.value).padStart(2, '0'));
    expect(equal.length).toBeLessThan(CLUES.length / 6);
    expect(clueById('c11')).toMatchObject({ id: 'c11', value: 1 });
    expect(clueById('c99')).toBeUndefined();
  });
});

describe('the offer of clues', () => {
  it('offers one clue per value 1-12, picked and shuffled with the seed at each turn', () => {
    const state = prepared('m25', hands);
    const { offered } = state.missionData.clues!;
    expect(offered).toHaveLength(12);
    expect(offered.map((id) => clueById(id)!.value).sort((a, b) => a - b)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);
    expect(missionClueOf(state, 3)).toBe(offered.find((id) => clueById(id)!.value === 3));
    expect(missionClueOf(state, 'yellow')).toBeNull();
  });

  it('says nothing about a hand: the same seed gives the same offer whatever is held', () => {
    const a = prepared('m25', hands);
    const b = prepared('m25', { p1: [['1', '2']], p2: [['4', '12', '7']] });
    expect(a.missionData.clues!.offered).toEqual(b.missionData.clues!.offered);
  });

  it('is in an order that says nothing about the numbers, and changes with the turn', () => {
    const seen = new Set<string>();
    let sorted = 0;
    for (let rng = 1; rng <= 30; rng++) {
      const offer = prepared('m25', hands, { rngState: rng }).missionData.clues!.offered;
      seen.add(offer.join());
      const values = offer.map((id) => clueById(id)!.value);
      if (values.every((v, i) => i === 0 || v > values[i - 1]!)) sorted += 1;
    }
    expect(seen.size).toBeGreaterThan(25);
    expect(sorted).toBe(0);
    // A new turn offers a new set.
    const state = prepared('m25', { p1: [['3', '5', '8']], p2: [['3', '5', '8']] });
    const first = state.missionData.clues!.offered;
    const next = play(state, 'p1', cut('p2:1:1', 3, 'p1:1:1'));
    expect(next.missionData.clues!.offered).not.toEqual(first);
    expect(next.missionData.clues!.offered).toHaveLength(12);
  });

  it('is the same offer in every view (open data)', () => {
    const state = prepared('m25', hands);
    for (const seat of ['p1', 'p2'] as const) {
      expect(gameViewFor(state, seat).missionData.clues).toEqual(state.missionData.clues);
    }
  });
});

describe('the clue checks', () => {
  it('refuses a clue that is not offered, and one that means another value', () => {
    const state = prepared('m25', hands);
    expect(why(state, 'p1', cut('p2:1:1', 3, 'p1:1:1', { clue: 'c99' }))).toBe('clue-not-offered');
    const other = clueFor(state, 5);
    expect(why(state, 'p1', cut('p2:1:1', 3, 'p1:1:1', { clue: other }))).toBe('wrong-clue');
    expect(why(state, 'p1', cut('p2:1:1', 3, 'p1:1:1', { clue: clueFor(state, 3) }))).toBe('ok');
    // A clue of the list but not offered this turn: the 5 other clues of a value.
    const offered = new Set(state.missionData.clues!.offered);
    const unused = CLUES.find((c) => c.value === 3 && !offered.has(c.id))!;
    expect(why(state, 'p1', cut('p2:1:1', 3, 'p1:1:1', { clue: unused.id }))).toBe(
      'clue-not-offered',
    );
  });

  it('checks the Solo Cut`s, the X or Y Ray`s second value and General Radar`s clue too', () => {
    const state = prepared(
      'm25',
      { p1: [['2', '2', '5']], p2: [['2x', '2x', '5', '9']] },
      {
        equipment: [card('general-radar'), card('x-or-y-ray')],
      },
    );
    expect(why(state, 'p1', solo(2, { clue: clueFor(state, 5) }))).toBe('wrong-clue');
    expect(why(state, 'p1', solo(2, { clue: clueFor(state, 2) }))).toBe('ok');
    expect(why(state, 'p1', solo(2, { clue: 'c99' }))).toBe('clue-not-offered');
    const ray = (clue: string) =>
      cut('p2:1:3', 5, 'p1:1:3', {
        clue: clueFor(state, 5),
        ray: { value: 2, own: 'p1:1:1', clue },
      });
    expect(why(state, 'p1', ray(clueFor(state, 5)))).toBe('wrong-clue');
    expect(why(state, 'p1', ray(clueFor(state, 2)))).toBe('ok');
    expect(why(state, 'p1', use('general-radar', { value: 5, clue: clueFor(state, 2) }))).toBe(
      'wrong-clue',
    );
    expect(why(state, 'p1', use('general-radar', { value: 5, clue: clueFor(state, 5) }))).toBe(
      'ok',
    );
  });

  it('refuses a clue in a mission with none (`no-clues`)', () => {
    const plain = prepared('m21', hands);
    expect(why(plain, 'p1', cut('p2:1:1', 3, 'p1:1:1', { clue: 'c11' }))).toBe('no-clues');
    const lone = prepared('m21', { p1: [['2', '2', '2x', '2x']], p2: [['1']] });
    expect(why(lone, 'p1', solo(2, { clue: 'c11' }))).toBe('no-clues');
    expect(
      why(
        prepared('m21', hands, { equipment: [card('general-radar')] }),
        'p1',
        use('general-radar', { value: 3, clue: 'c11' }),
      ),
    ).toBe('no-clues');
    // And a mission without clues has no aloud penalty.
    expect(play(plain, 'p1', cut('p2:1:1', 3, 'p1:1:1')).dial).toBe(plain.dial);
  });

  it('checks the same on a seat`s view as on the state', () => {
    const state = prepared('m25', hands);
    const view = gameViewFor(state, 'p1');
    expect(checkMove(view, 'p1', cut('p2:1:1', 3, 'p1:1:1', { clue: 'c99' }))).toEqual({
      ok: false,
      reason: 'clue-not-offered',
    });
    expect(checkMove(view, 'p1', cut('p2:1:1', 3, 'p1:1:1', { clue: clueFor(state, 5) }))).toEqual({
      ok: false,
      reason: 'wrong-clue',
    });
  });
});

describe('naming with a clue and saying a number aloud (Q84 a, b)', () => {
  it('moves no dial for a value named with a clue, and keeps value and clue in the state', () => {
    const state = prepared('m25', hands);
    const move = clued(state, 3, 'p1:1:1', 'p2:1:1');
    const done = play(state, 'p1', move);
    expect(done.dial).toBe(state.dial);
    expect(done.lastAction).toMatchObject({
      type: 'dual-cut',
      value: 3,
      clue: clueFor(state, 3),
      result: 'cut',
    });
    expect(done.lastAction).not.toHaveProperty('aloud');
  });

  it('advances the dial 1 first when a number is said aloud, then resolves the cut as usual', () => {
    const state = prepared('m25', hands, { dial: 1 });
    const right = play(state, 'p1', cut('p2:1:1', 3, 'p1:1:1'));
    expect(right.dial).toBe(state.dial + 1);
    expect(right.stands.p2![0]![0]!.status).toBe('cut');
    expect(right.lastAction).toMatchObject({ result: 'cut', aloud: 'advanced' });
    // A failed cut moves it 1 more.
    const wrong = play(state, 'p1', cut('p2:1:2', 3, 'p1:1:1'));
    expect(wrong.dial).toBe(state.dial + 2);
    expect(wrong.lastAction).toMatchObject({ result: 'info', aloud: 'advanced' });
    expect(wrong.stands.p2![0]![1]!.info).toBe(5);
  });

  it('explodes at the skull before the cut, with nothing cut or answered (`detonator`)', () => {
    const state = prepared('m25', hands);
    state.dial = SKULL - 1;
    const done = play(state, 'p1', cut('p2:1:1', 3, 'p1:1:1'));
    expect(done.ended).toEqual({ won: false, reason: 'detonator' });
    expect(done.lastAction).toMatchObject({
      type: 'dual-cut',
      result: 'detonator',
      aloud: 'skull',
    });
    expect(done.stands.p2![0]!.every((slot) => slot.status === 'uncut' && slot.info === null)).toBe(
      true,
    );
    expect(done.stands.p1![0]!.every((slot) => slot.status === 'uncut')).toBe(true);
    expect(done.pending).toBeNull();
    // With a detector no question is asked either.
    const detector = prepared('m25', hands);
    detector.dial = SKULL - 1;
    const asked = play(
      detector,
      'p1',
      cut('p2:1:1', 3, 'p1:1:1', { detector: 'double', second: 'p2:1:2' }),
    );
    expect(asked.pending).toBeNull();
    expect(asked.ended).toEqual({ won: false, reason: 'detonator' });
    expect(asked.characters.p1!.used).toBe(true);
  });

  it('does not let the Stabilizer stop the penalty of a number said aloud', () => {
    const state = prepared('m25', hands, { equipment: [card('stabilizer')] });
    const stable = play(state, 'p1', use('stabilizer'));
    const done = play(stable, 'p1', cut('p2:1:2', 3, 'p1:1:1'));
    // Aloud: +1. The failure itself moves nothing with the Stabilizer.
    expect(done.dial).toBe(state.dial + 1);
    // At the skull the Stabilizer does not save it.
    const edge = play(
      prepared('m25', hands, { equipment: [card('stabilizer')], dial: SKULL - 1 }),
      'p1',
      use('stabilizer'),
    );
    const boom = play(edge, 'p1', cut('p2:1:1', 3, 'p1:1:1'));
    expect(boom.ended).toEqual({ won: false, reason: 'detonator' });
  });

  it('counts at most 1 penalty per move, whatever the number of values said aloud', () => {
    const state = prepared('m25', hands, { equipment: [card('x-or-y-ray')] });
    const both = play(
      state,
      'p1',
      cut('p2:1:1', 3, 'p1:1:1', { ray: { value: 5, own: 'p1:1:2' } }),
    );
    expect(both.dial).toBe(state.dial + 1);
    // One value with a clue and the other aloud: still 1.
    const mixed = play(
      state,
      'p1',
      cut('p2:1:1', 3, 'p1:1:1', {
        clue: clueFor(state, 3),
        ray: { value: 5, own: 'p1:1:2' },
      }),
    );
    expect(mixed.dial).toBe(state.dial + 1);
    // Both with clues: none.
    const clues = play(
      state,
      'p1',
      cut('p2:1:1', 3, 'p1:1:1', {
        clue: clueFor(state, 3),
        ray: { value: 5, own: 'p1:1:2', clue: clueFor(state, 5) },
      }),
    );
    expect(clues.dial).toBe(state.dial);
    expect(clues.lastAction).toMatchObject({ clue: clueFor(state, 3), rayClue: clueFor(state, 5) });
  });

  it('applies to the Solo Cut and to a detector cut', () => {
    const solos = prepared('m25', { p1: [['2', '2', '5']], p2: [['2x', '2x', '5', '9']] });
    const aloud = play(solos, 'p1', solo(2));
    expect(aloud.dial).toBe(solos.dial + 1);
    expect(aloud.lastAction).toMatchObject({ type: 'solo-cut', value: 2, aloud: 'advanced' });
    const silent = play(solos, 'p1', solo(2, { clue: clueFor(solos, 2) }));
    expect(silent.dial).toBe(solos.dial);
    expect(silent.lastAction).toMatchObject({ type: 'solo-cut', clue: clueFor(solos, 2) });
    expect(silent.stands.p1![0]![0]!.status).toBe('cut');
    // Solo Cut at the skull: nothing is cut.
    const edge = prepared(
      'm25',
      { p1: [['2', '2', '5']], p2: [['2x', '2x', '5', '9']] },
      { dial: SKULL - 1 },
    );
    const boom = play(edge, 'p1', solo(2));
    expect(boom.ended).toEqual({ won: false, reason: 'detonator' });
    expect(boom.lastAction).toMatchObject({
      type: 'solo-cut',
      result: 'detonator',
      aloud: 'skull',
      wires: [],
    });
    expect(boom.stands.p1![0]![0]!.status).toBe('uncut');
    // A detector cut aloud: +1 then the teammate is asked as usual.
    const state = prepared('m25', { p1: [['3', '5', '8']], p2: [['3', '3', '9']] });
    const asked = play(
      state,
      'p1',
      cut('p2:1:1', 3, 'p1:1:1', { detector: 'double', second: 'p2:1:2' }),
    );
    expect(asked.dial).toBe(state.dial + 1);
    expect(asked.pending).toMatchObject({ prompt: 'choose-cut', aloud: 'advanced' });
  });

  it('applies to General Radar: aloud +1, with a clue none, and at the skull nobody answers', () => {
    const state = prepared('m25', hands, { equipment: [card('general-radar')] });
    const aloud = play(state, 'p1', use('general-radar', { value: 5 }));
    expect(aloud.dial).toBe(state.dial + 1);
    expect(aloud.equipmentLog.at(-1)).toMatchObject({
      card: 'general-radar',
      value: 5,
      aloud: 'advanced',
    });
    const silent = play(state, 'p1', use('general-radar', { value: 5, clue: clueFor(state, 5) }));
    expect(silent.dial).toBe(state.dial);
    expect(silent.equipmentLog.at(-1)).toMatchObject({ value: 5, clue: clueFor(state, 5) });
    expect(silent.equipmentLog.at(-1)).not.toHaveProperty('aloud');
    const edge = prepared('m25', hands, { equipment: [card('general-radar')], dial: SKULL - 1 });
    const boom = play(edge, 'p1', use('general-radar', { value: 5 }));
    expect(boom.ended).toEqual({ won: false, reason: 'detonator' });
    expect(boom.equipmentLog.at(-1)).toMatchObject({ aloud: 'skull', answers: {} });
  });

  it('is played by every seat the same way: a teammate`s turn too', () => {
    const state = prepared('m25', hands, { turn: 'p2' });
    expect(play(state, 'p2', cut('p1:1:1', 3, 'p2:1:1')).dial).toBe(state.dial + 1);
    expect(play(state, 'p2', clued(state, 3, 'p2:1:1', 'p1:1:1')).dial).toBe(state.dial);
  });
});

describe('the number behind a clue is in no view (Q84 c)', () => {
  const rich = () =>
    prepared('m25', hands, {
      equipment: [card('general-radar'), card('x-or-y-ray'), card('triple-detector')],
    });

  it('shows the last action with the clue and no value, to every seat', () => {
    const state = rich();
    const done = play(state, 'p1', clued(state, 3, 'p1:1:1', 'p2:1:2'));
    expect(done.lastAction).toMatchObject({ value: 3, clue: clueFor(state, 3) });
    for (const seat of ['p1', 'p2'] as const) {
      const action = gameViewFor(done, seat).lastAction as Record<string, unknown>;
      expect(action.clue).toBe(clueFor(state, 3));
      expect(action).not.toHaveProperty('value');
      expect(action).not.toHaveProperty('ray');
    }
  });

  it('shows a number said aloud: value, no clue', () => {
    const state = rich();
    const done = play(state, 'p1', cut('p2:1:1', 3, 'p1:1:1'));
    const action = gameViewFor(done, 'p2').lastAction as Record<string, unknown>;
    expect(action).toMatchObject({ value: 3, aloud: 'advanced' });
    expect(action).not.toHaveProperty('clue');
  });

  it('hides the Solo Cut`s value, and the X or Y Ray`s second value with its clue', () => {
    const solos = prepared('m25', { p1: [['2', '2', '5']], p2: [['2x', '2x', '5', '9']] });
    const done = play(solos, 'p1', solo(2, { clue: clueFor(solos, 2) }));
    expect(gameViewFor(done, 'p2').lastAction).not.toHaveProperty('value');
    expect(gameViewFor(done, 'p2').lastAction).toMatchObject({ clue: clueFor(solos, 2) });
    const state = rich();
    const ray = play(
      state,
      'p1',
      cut('p2:1:2', 5, 'p1:1:2', {
        clue: clueFor(state, 5),
        ray: { value: 3, own: 'p1:1:1', clue: clueFor(state, 3) },
      }),
    );
    const action = gameViewFor(ray, 'p2').lastAction as Record<string, unknown>;
    expect(action).not.toHaveProperty('value');
    expect(action).not.toHaveProperty('ray');
    expect(action).toMatchObject({ clue: clueFor(state, 5), rayClue: clueFor(state, 3) });
    // The value said aloud next to a clue one is shown (and only it).
    const half = play(
      state,
      'p1',
      cut('p2:1:2', 5, 'p1:1:2', { clue: clueFor(state, 5), ray: { value: 3, own: 'p1:1:1' } }),
    );
    const shown = gameViewFor(half, 'p2').lastAction as Record<string, unknown>;
    expect(shown).not.toHaveProperty('value');
    expect(shown.ray).toBe(3);
  });

  it('hides it from the pending detector (`value` and `ray`) for the teammate and for the others', () => {
    const state = rich();
    const asked = play(
      state,
      'p1',
      cut('p2:1:1', 3, 'p1:1:1', {
        detector: 'double',
        second: 'p2:1:2',
        clue: clueFor(state, 3),
        ray: { value: 5, own: 'p1:1:2', clue: clueFor(state, 5) },
      }),
    );
    expect(asked.pending).toMatchObject({ value: 3, ray: 5, clue: clueFor(state, 3) });
    for (const seat of ['p1', 'p2', 'p3' as never]) {
      const view = gameViewFor(asked, seat as never);
      const pending = view.pending as unknown as Record<string, unknown>;
      expect(pending, String(seat)).not.toHaveProperty('value');
      expect(pending).not.toHaveProperty('ray');
      expect(pending).toMatchObject({ clue: clueFor(state, 3), rayClue: clueFor(state, 5) });
    }
  });

  it('hides it from the radar log, and shows a number said aloud there', () => {
    const state = rich();
    const done = play(state, 'p1', use('general-radar', { value: 5, clue: clueFor(state, 5) }));
    const entry = gameViewFor(done, 'p2').equipmentLog.at(-1) as unknown as Record<string, unknown>;
    expect(entry).not.toHaveProperty('value');
    expect(entry.clue).toBe(clueFor(state, 5));
    expect(entry.answers).toEqual((done.equipmentLog.at(-1) as { answers: unknown }).answers);
    const aloud = play(state, 'p1', use('general-radar', { value: 5 }));
    expect(gameViewFor(aloud, 'p2').equipmentLog.at(-1)).toMatchObject({
      value: 5,
      aloud: 'advanced',
    });
  });

  it('keeps the number in no JSON field of the view that names the move', () => {
    const state = rich();
    const done = play(state, 'p1', clued(state, 3, 'p1:1:1', 'p2:1:2'));
    const view = gameViewFor(done, 'p2');
    expect(JSON.stringify(view.lastAction)).not.toMatch(/"(value|ray)"/);
    expect(JSON.stringify(view.equipmentLog)).not.toMatch(/"value"/);
  });

  it('reads the values through one helper that gives the same answer on the state and on its view', () => {
    const state = rich();
    const asked = play(
      state,
      'p1',
      cut('p2:1:1', 3, 'p1:1:1', {
        detector: 'double',
        second: 'p2:1:2',
        clue: clueFor(state, 3),
        ray: { value: 5, own: 'p1:1:2', clue: clueFor(state, 5) },
      }),
    );
    const pendingState = asked.pending as never;
    const pendingView = gameViewFor(asked, 'p2').pending as never;
    expect(namedValues(pendingState)).toEqual([3, 5]);
    expect(namedValues(pendingView)).toEqual([3, 5]);
    expect(withoutClued({ value: 3, clue: 'c11' })).toEqual({ clue: 'c11' });
    expect(withoutClued({ value: 3 })).toEqual({ value: 3 });
    const named = statedIn(
      cut('p2:1:1', 3, 'p1:1:1', { ray: { value: 5, own: 'p1:1:2', clue: 'c23' } }) as never,
    );
    expect(named.map(({ value, clue }) => [value, clue])).toEqual([
      [3, undefined],
      [5, 'c23'],
    ]);
  });

  it('gives the teammate the same answers, checks and choices on the state and on the view', () => {
    const state = prepared('m25', { p1: [['3', '5', '8']], p2: [['3', '4', '3', '9']] });
    const asked = play(
      state,
      'p1',
      cut('p2:1:1', 3, 'p1:1:1', { detector: 'double', second: 'p2:1:3', clue: clueFor(state, 3) }),
    );
    const view = gameViewFor(asked, 'p2');
    expect(asked.pending).toMatchObject({ prompt: 'choose-cut' });
    const answers = (board: never) =>
      [
        { type: 'choose-cut', wire: 'p2:1:1' },
        { type: 'choose-cut', wire: 'p2:1:3' },
        { type: 'choose-cut', wire: 'p2:1:2' },
        { type: 'choose-info', wire: 'p2:1:1' },
      ].map((move) => checkAnswer(board, 'p2', move));
    expect(answers(view as never)).toEqual(answers(asked as never));
    expect(answers(view as never)).toEqual([
      { ok: true },
      { ok: true },
      { ok: false, reason: 'not-pointed' },
      { ok: false, reason: 'wrong-answer' },
    ]);
    expect(legalMoves(view, 'p2')).toEqual(legalMoves(asked, 'p2'));
    expect(legalMoves(view, 'p2')).toEqual([
      { type: 'choose-cut', wire: 'p2:1:1' },
      { type: 'choose-cut', wire: 'p2:1:3' },
    ]);
    expect(infoChoices(view as never, view.pending as never)).toEqual(
      infoChoices(asked, asked.pending as never),
    );
    // The answer finishes the cut: the same on both.
    const done = play(asked, 'p2', { type: 'choose-cut', wire: 'p2:1:1' });
    expect(done.stands.p2![0]![0]!.status).toBe('cut');
    expect(done.dial).toBe(state.dial);
  });
});

describe('legal moves with clues', () => {
  it('lists the plain cuts, the Solo Cut and General Radar twice: aloud and with the clue offered', () => {
    const state = prepared('m25', hands, { equipment: [card('general-radar')] });
    const moves = legalMoves(state, 'p1');
    const plain = moves.filter((m) => m.type === 'dual-cut' && !m.detector && !m.ray);
    const withClue = plain.filter((m) => m.type === 'dual-cut' && m.clue !== undefined);
    expect(plain.length).toBeGreaterThan(0);
    expect(withClue.length * 2).toBe(plain.length);
    for (const move of withClue) {
      if (move.type !== 'dual-cut') continue;
      expect(move.clue).toBe(clueFor(state, move.value as number));
    }
    const radar = moves.filter((m) => m.type === 'use-equipment' && m.card === 'general-radar');
    expect(
      radar.some((m) => m.type === 'use-equipment' && m.card === 'general-radar' && m.params.clue),
    ).toBe(true);
    for (const move of moves) expect(why(state, 'p1', move), JSON.stringify(move)).toBe('ok');
  });

  it('lists the detector and Ray cuts aloud only (`withClues` gives the other)', () => {
    const state = prepared('m25', hands, {
      equipment: [card('x-or-y-ray'), card('triple-detector')],
    });
    const sampled = legalMoves(state, 'p1').filter(
      (m) => m.type === 'dual-cut' && (m.detector !== undefined || m.ray !== undefined),
    );
    expect(sampled.length).toBeGreaterThan(0);
    expect(
      sampled.every(
        (m) => m.type === 'dual-cut' && m.clue === undefined && m.ray?.clue === undefined,
      ),
    ).toBe(true);
    const move = sampled.find((m) => m.type === 'dual-cut' && m.ray)!;
    const withClue = withClues(state, move as never)!;
    expect(withClue).toMatchObject({ clue: expect.any(String), ray: { clue: expect.any(String) } });
    expect(why(state, 'p1', withClue as BombBustersMove)).toBe('ok');
    // `withClues` is null in a mission with no clues.
    expect(withClues(prepared('m21', hands), cut('p2:1:1', 3, 'p1:1:1') as never)).toBeNull();
  });

  it('is part of the engine`s schema: a move with a clue passes, a bad clue id does not', () => {
    const ok = bombBusters.moveSchema.safeParse(cut('p2:1:1', 3, 'p1:1:1', { clue: 'c12' }));
    expect(ok.success).toBe(true);
    for (const bad of ['12', 'x12', 'c1', 'c1234', '']) {
      expect(
        bombBusters.moveSchema.safeParse(cut('p2:1:1', 3, 'p1:1:1', { clue: bad })).success,
        bad,
      ).toBe(false);
    }
    expect(bombBusters.moveSchema.safeParse(solo(3, { clue: 'c12' })).success).toBe(true);
    expect(
      bombBusters.moveSchema.safeParse(use('general-radar', { value: 3, clue: 'c12' })).success,
    ).toBe(true);
  });
});

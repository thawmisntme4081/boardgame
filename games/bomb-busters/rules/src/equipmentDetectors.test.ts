// The Equipment cards that change a Dual Cut (Bomb Busters 05): the Triple Detector, the Super
// Detector and the X or Y Ray, alone and combined with each other and with the Double Detector:
// every refusal, the outcomes, the teammate's pending answer and what the views show.
import { describe, expect, it } from 'vitest';
import type { BoardEquipment, EquipmentId } from './equipment';
import { legalMoves } from './legal';
import { applyMove, checkMove, type BombBustersMove, type DualCutMove } from './moves';
import { board, type Hands } from './test-utils';
import { SKULL, type GameState, type SeatId, type WireId } from './types';
import { gameViewFor, type TableView } from './views';

const table = (hands: Hands, ids: EquipmentId[], patch: Partial<GameState> = {}) =>
  board(hands, {
    equipment: ids.map((id): BoardEquipment => ({ id, unlocked: true, used: false, usedBy: null })),
    ...patch,
  });
const why = (state: GameState, seat: SeatId, move: BombBustersMove) => {
  const result = checkMove(state, seat, move);
  return result.ok ? 'ok' : result.reason;
};
const w = (id: string) => id as WireId;
const status = (state: GameState, id: string) => {
  const [seat, stand, position] = id.split(':');
  return state.stands[seat as SeatId]![Number(stand) - 1]![Number(position) - 1]!.status;
};
const infoOf = (state: GameState, id: string) => {
  const [seat, stand, position] = id.split(':');
  return state.stands[seat as SeatId]![Number(stand) - 1]![Number(position) - 1]!.info;
};
const triple = (
  target: string,
  second: string,
  third: string,
  value: DualCutMove['value'],
  own: string,
  extra: Partial<DualCutMove> = {},
): DualCutMove => ({
  type: 'dual-cut',
  target: w(target),
  value,
  own: w(own),
  detector: 'triple',
  second: w(second),
  third: w(third),
  ...extra,
});
const sup = (
  target: string,
  value: DualCutMove['value'],
  own: string,
  extra: Partial<DualCutMove> = {},
): DualCutMove => ({
  type: 'dual-cut',
  target: w(target),
  value,
  own: w(own),
  detector: 'super',
  ...extra,
});
const ray = (
  target: string,
  value: DualCutMove['value'],
  own: string,
  rayValue: DualCutMove['value'],
  rayOwn: string,
  extra: Partial<DualCutMove> = {},
): DualCutMove => ({
  type: 'dual-cut',
  target: w(target),
  value,
  own: w(own),
  ray: { value: rayValue, own: w(rayOwn) },
  ...extra,
});

/** p1 holds a 3, an 8 and a yellow; p2 holds `pair` plus; p3 holds a 7. */
const mine: string[][] = [['3', '8', '9.1']];

describe('Triple Detector (3)', () => {
  const tableOf = (p2: string[], patch: Partial<GameState> = {}) =>
    table({ p1: mine, p2: [p2], p3: [['7']] }, ['triple-detector'], patch);

  it('one wire of the three matches: it is cut with the player`s own wire, no question asked', () => {
    const next = applyMove(
      tableOf(['3', '5', '6']),
      'p1',
      triple('p2:1:1', 'p2:1:2', 'p2:1:3', 3, 'p1:1:1'),
    );
    expect(next.pending).toBeNull();
    expect(status(next, 'p2:1:1')).toBe('cut');
    expect(status(next, 'p1:1:1')).toBe('cut');
    expect(status(next, 'p2:1:2')).toBe('uncut');
    expect(next.dial).toBe(tableOf(['3']).dial);
    expect(next.turn).toBe('p2');
    expect(next.equipment[0]).toMatchObject({ used: true, usedBy: 'p1' });
    expect(next.equipmentLog).toEqual([{ card: 'triple-detector', seat: 'p1' }]);
    expect(next.lastAction).toMatchObject({ result: 'cut', detector: 'triple', wire: 'p2:1:1' });
    expect(next.lastAction).toMatchObject({ second: 'p2:1:2', third: 'p2:1:3' });
  });

  it('two or more match: the teammate chooses the wire to cut among the matching ones', () => {
    const asked = applyMove(
      tableOf(['3', '5', '3']),
      'p1',
      triple('p2:1:1', 'p2:1:2', 'p2:1:3', 3, 'p1:1:1'),
    );
    expect(asked.pending).toMatchObject({
      kind: 'detector',
      seat: 'p2',
      by: 'p1',
      detector: 'triple',
      wires: ['p2:1:1', 'p2:1:2', 'p2:1:3'],
      prompt: 'choose-cut',
    });
    expect(asked.turn).toBe('p1');
    expect(why(asked, 'p2', { type: 'choose-cut', wire: w('p2:1:2') })).toBe('not-a-match');
    const done = applyMove(asked, 'p2', { type: 'choose-cut', wire: w('p2:1:3') });
    expect(status(done, 'p2:1:3')).toBe('cut');
    expect(status(done, 'p2:1:1')).toBe('uncut');
    expect(status(done, 'p1:1:1')).toBe('cut');
    expect(done.turn).toBe('p2');
  });

  it('none matches: one section on the dial and the teammate picks the wire for the token', () => {
    const asked = applyMove(
      tableOf(['4', '5', '6']),
      'p1',
      triple('p2:1:1', 'p2:1:2', 'p2:1:3', 3, 'p1:1:1'),
    );
    expect(asked.pending).toMatchObject({ prompt: 'choose-info' });
    const done = applyMove(asked, 'p2', { type: 'choose-info', wire: w('p2:1:2') });
    expect(done.dial).toBe(asked.dial + 1);
    expect(infoOf(done, 'p2:1:2')).toBe(5);
    expect(infoOf(done, 'p2:1:1')).toBeNull();
    expect(status(done, 'p1:1:1')).toBe('uncut');
  });

  it('explodes when all three wires are red, and never lets a red wire take the token', () => {
    const allRed = applyMove(
      tableOf(['4.5', '5.5', '6.5']),
      'p1',
      triple('p2:1:1', 'p2:1:2', 'p2:1:3', 3, 'p1:1:1'),
    );
    expect(allRed.ended).toEqual({ won: false, reason: 'red-wire' });
    const some = applyMove(
      tableOf(['4.5', '5', '6.5']),
      'p1',
      triple('p2:1:1', 'p2:1:2', 'p2:1:3', 3, 'p1:1:1'),
    );
    expect(some.ended).toBeNull();
    expect(why(some, 'p2', { type: 'choose-info', wire: w('p2:1:1') })).toBe('info-on-red');
    expect(legalMoves(some, 'p2')).toEqual([{ type: 'choose-info', wire: 'p2:1:2' }]);
  });

  it('ends the mission at the skull with no token', () => {
    const next = applyMove(
      tableOf(['4', '5', '6'], { dial: SKULL - 1 }),
      'p1',
      triple('p2:1:1', 'p2:1:2', 'p2:1:3', 3, 'p1:1:1'),
    );
    expect(next.ended).toEqual({ won: false, reason: 'detonator' });
    expect(infoOf(next, 'p2:1:1')).toBeNull();
  });

  it('is refused: wrong number of wires, repeated, another teammate, cut, yellow named, not the turn', () => {
    const state = table({ p1: mine, p2: [['3', '5', '6x', '7']], p3: [['7', '9']] }, [
      'triple-detector',
    ]);
    const check = (move: DualCutMove, seat: SeatId = 'p1') => why(state, seat, move);
    expect(check({ ...triple('p2:1:1', 'p2:1:2', 'p2:1:4', 3, 'p1:1:1'), third: undefined })).toBe(
      'bad-detector',
    );
    expect(
      check({
        ...triple('p2:1:1', 'p2:1:2', 'p2:1:4', 3, 'p1:1:1'),
        second: undefined,
        third: undefined,
      }),
    ).toBe('bad-detector');
    expect(check(triple('p2:1:1', 'p2:1:2', 'p2:1:2', 3, 'p1:1:1'))).toBe('same-wire');
    expect(check(triple('p2:1:1', 'p2:1:2', 'p3:1:1', 3, 'p1:1:1'))).toBe('not-same-teammate');
    expect(check(triple('p2:1:1', 'p2:1:2', 'p2:1:3', 3, 'p1:1:1'))).toBe('already-cut');
    expect(check(triple('p2:1:1', 'p2:1:2', 'p2:1:9', 3, 'p1:1:1'))).toBe('no-such-wire');
    expect(check(triple('p2:1:1', 'p2:1:2', 'p2:1:4', 'yellow', 'p1:1:3'))).toBe(
      'detector-no-yellow',
    );
    expect(check(triple('p2:1:1', 'p2:1:2', 'p2:1:4', 3, 'p1:1:1'), 'p2')).toBe('not-your-turn');
    expect(check(triple('p2:1:1', 'p2:1:2', 'p2:1:4', 3, 'p1:1:1'))).toBe('ok');
    // One of the player's own wires is not a target.
    expect(check(triple('p1:1:2', 'p2:1:2', 'p2:1:4', 3, 'p1:1:1'))).toBe('not-a-teammate');
  });

  it('is refused while locked or used, and a second use is refused', () => {
    const locked = table({ p1: mine, p2: [['3', '5', '6']], p3: [['7']] }, []);
    locked.equipment = [{ id: 'triple-detector', unlocked: false, used: false, usedBy: null }];
    const move = triple('p2:1:1', 'p2:1:2', 'p2:1:3', 3, 'p1:1:1');
    expect(why(locked, 'p1', move)).toBe('equipment-locked');
    expect(why(table({ p1: mine, p2: [['3', '5', '6']], p3: [['7']] }, []), 'p1', move)).toBe(
      'not-on-board',
    );
    const used = applyMove(tableOf(['3', '5', '6', '7']), 'p1', move);
    const again = { ...used, turn: 'p1' as const };
    expect(why(again, 'p1', triple('p2:1:2', 'p2:1:3', 'p2:1:4', 8, 'p1:1:2'))).toBe(
      'equipment-used',
    );
  });

  it('needs its card: the plain Dual Cut and the Double Detector refuse the third wire', () => {
    const state = tableOf(['3', '5', '6']);
    expect(
      why(state, 'p1', {
        ...triple('p2:1:1', 'p2:1:2', 'p2:1:3', 3, 'p1:1:1'),
        detector: 'double',
      }),
    ).toBe('bad-detector');
    expect(
      why(state, 'p1', {
        ...triple('p2:1:1', 'p2:1:2', 'p2:1:3', 3, 'p1:1:1'),
        detector: undefined,
      }),
    ).toBe('bad-detector');
  });

  it('shows everyone the wires pointed at, the value and the detector; the reason only to the teammate', () => {
    const asked = applyMove(
      tableOf(['3', '5', '3']),
      'p1',
      triple('p2:1:1', 'p2:1:2', 'p2:1:3', 3, 'p1:1:1'),
    );
    for (const viewer of ['p1', 'p2', 'p3']) {
      const view = gameViewFor(asked, viewer) as TableView;
      expect(view.pending).toMatchObject({ detector: 'triple', value: 3, seat: 'p2' });
      expect(view.pending).not.toHaveProperty('own');
      expect(view.pending?.prompt !== undefined).toBe(viewer === 'p2');
      expect(view.equipment[0]).toMatchObject({ used: true, usedBy: 'p1' });
      expect(JSON.stringify(view.pending)).not.toContain('p1:1:1');
    }
    expect(gameViewFor(asked, 'p3').stands.p2![0]!.map((wire) => wire.face)).toEqual([
      null,
      null,
      null,
    ]);
  });
});

describe('Super Detector (5)', () => {
  const tableOf = (p2: string[][], patch: Partial<GameState> = {}) =>
    table({ p1: mine, p2, p3: [['7']] }, ['super-detector'], patch);

  it('points at the whole stand: one match is cut at once', () => {
    const state = tableOf([['1', '3', '5', '6', '9']]);
    const next = applyMove(state, 'p1', sup('p2:1:3', 3, 'p1:1:1'));
    expect(next.pending).toBeNull();
    expect(status(next, 'p2:1:2')).toBe('cut');
    expect(status(next, 'p1:1:1')).toBe('cut');
    expect(next.lastAction).toMatchObject({
      result: 'cut',
      detector: 'super',
      wire: 'p2:1:2',
      pointed: ['p2:1:1', 'p2:1:2', 'p2:1:3', 'p2:1:4', 'p2:1:5'],
    });
    expect(next.equipmentLog).toEqual([{ card: 'super-detector', seat: 'p1' }]);
  });

  it('points at the uncut wires only, and asks the teammate when several match', () => {
    const state = tableOf([['3x', '3', '5', '3']]);
    const asked = applyMove(state, 'p1', sup('p2:1:2', 3, 'p1:1:1'));
    expect(asked.pending).toMatchObject({
      detector: 'super',
      wires: ['p2:1:2', 'p2:1:3', 'p2:1:4'],
      prompt: 'choose-cut',
    });
    expect(legalMoves(asked, 'p2').map((m) => (m as { wire: string }).wire)).toEqual([
      'p2:1:2',
      'p2:1:4',
    ]);
  });

  it('a stand with 2 stands: only the stand of the target counts', () => {
    const state = tableOf([
      ['4', '5'],
      ['3', '6'],
    ]);
    const next = applyMove(state, 'p1', sup('p2:2:1', 3, 'p1:1:1'));
    expect(next.pending).toBeNull();
    expect(status(next, 'p2:2:1')).toBe('cut');
    expect(next.lastAction).toMatchObject({ pointed: ['p2:2:1', 'p2:2:2'] });
  });

  it('none matches: the dial moves and the teammate gives the token to a wire that is not red', () => {
    const asked = applyMove(tableOf([['4', '5.5', '6']]), 'p1', sup('p2:1:1', 3, 'p1:1:1'));
    expect(asked.pending).toMatchObject({ prompt: 'choose-info' });
    expect(why(asked, 'p2', { type: 'choose-info', wire: w('p2:1:2') })).toBe('info-on-red');
    const done = applyMove(asked, 'p2', { type: 'choose-info', wire: w('p2:1:3') });
    expect(done.dial).toBe(asked.dial + 1);
    expect(infoOf(done, 'p2:1:3')).toBe(6);
  });

  it('explodes when the whole stand is red', () => {
    const next = applyMove(tableOf([['4.5', '5.5']]), 'p1', sup('p2:1:1', 3, 'p1:1:1'));
    expect(next.ended).toEqual({ won: false, reason: 'red-wire' });
  });

  it('is refused with extra wires, yellow named, a cut target, an own stand, and out of turn', () => {
    const state = tableOf([['3', '5', '6x']]);
    expect(why(state, 'p1', sup('p2:1:1', 3, 'p1:1:1', { second: w('p2:1:2') }))).toBe(
      'bad-detector',
    );
    expect(why(state, 'p1', sup('p2:1:1', 'yellow', 'p1:1:3'))).toBe('detector-no-yellow');
    expect(why(state, 'p1', sup('p2:1:3', 3, 'p1:1:1'))).toBe('already-cut');
    expect(why(state, 'p1', sup('p1:1:2', 3, 'p1:1:1'))).toBe('not-a-teammate');
    expect(why(state, 'p2', sup('p3:1:1', 7, 'p2:1:1'))).toBe('not-your-turn');
    expect(why(state, 'p1', sup('p2:1:1', 3, 'p1:1:1'))).toBe('ok');
  });
});

describe('X or Y Ray (10)', () => {
  const tableOf = (p2: string[], patch: Partial<GameState> = {}) =>
    table({ p1: mine, p2: [p2], p3: [['7']] }, ['x-or-y-ray'], patch);

  it('cuts the wire when it is the first value, with the own wire of that value', () => {
    const next = applyMove(tableOf(['3', '5']), 'p1', ray('p2:1:1', 3, 'p1:1:1', 8, 'p1:1:2'));
    expect(status(next, 'p2:1:1')).toBe('cut');
    expect(status(next, 'p1:1:1')).toBe('cut');
    expect(status(next, 'p1:1:2')).toBe('uncut');
    expect(next.lastAction).toMatchObject({ result: 'cut', value: 3, ray: 8, own: 'p1:1:1' });
    expect(next.equipment[0]).toMatchObject({ used: true, usedBy: 'p1' });
    expect(next.equipmentLog).toEqual([{ card: 'x-or-y-ray', seat: 'p1' }]);
    expect(next.turn).toBe('p2');
  });

  it('cuts the wire when it is the second value, with the own wire of that value', () => {
    const next = applyMove(tableOf(['8', '5']), 'p1', ray('p2:1:1', 3, 'p1:1:1', 8, 'p1:1:2'));
    expect(status(next, 'p2:1:1')).toBe('cut');
    expect(status(next, 'p1:1:2')).toBe('cut');
    expect(status(next, 'p1:1:1')).toBe('uncut');
    expect(next.lastAction).toMatchObject({ result: 'cut', own: 'p1:1:2' });
  });

  it('fails when the wire is neither: the dial moves once and the wire gets its token', () => {
    const state = tableOf(['5', '6']);
    const next = applyMove(state, 'p1', ray('p2:1:1', 3, 'p1:1:1', 8, 'p1:1:2'));
    expect(next.dial).toBe(state.dial + 1);
    expect(infoOf(next, 'p2:1:1')).toBe(5);
    expect(next.pending).toBeNull();
    expect(next.turn).toBe('p2');
  });

  it('a red wire explodes the bomb', () => {
    const next = applyMove(tableOf(['4.5', '6']), 'p1', ray('p2:1:1', 3, 'p1:1:1', 8, 'p1:1:2'));
    expect(next.ended).toEqual({ won: false, reason: 'red-wire' });
  });

  it('allows yellow as one of the two values, both held by the player', () => {
    const next = applyMove(
      tableOf(['3', '5.1']),
      'p1',
      ray('p2:1:2', 'yellow', 'p1:1:3', 3, 'p1:1:1'),
    );
    expect(status(next, 'p2:1:2')).toBe('cut');
    expect(status(next, 'p1:1:3')).toBe('cut');
    const yellow = tableOf(['3', '4.1']);
    expect(why(yellow, 'p1', ray('p2:1:1', 3, 'p1:1:1', 'yellow', 'p1:1:3'))).toBe('ok');
  });

  it('is refused: same value, a value not in hand, not the own wire, red, not the turn', () => {
    const state = tableOf(['3', '5']);
    expect(why(state, 'p1', ray('p2:1:1', 3, 'p1:1:1', 3, 'p1:1:1'))).toBe('same-value');
    expect(why(state, 'p1', ray('p2:1:1', 3, 'p1:1:1', 4, 'p1:1:2'))).toBe('value-not-in-hand');
    expect(why(state, 'p1', ray('p2:1:1', 3, 'p1:1:1', 8, 'p1:1:1'))).toBe('wrong-own-wire');
    expect(why(state, 'p1', ray('p2:1:1', 3, 'p1:1:1', 8, 'p2:1:2'))).toBe('not-your-wire');
    expect(why(state, 'p1', ray('p2:1:1', 3, 'p1:1:1', 'red', 'p1:1:2'))).toBe('cannot-name-red');
    expect(why(state, 'p2', ray('p3:1:1', 5, 'p2:1:2', 3, 'p2:1:1'))).toBe('not-your-turn');
  });

  it('is refused while locked or used', () => {
    const locked = tableOf(['3', '5']);
    locked.equipment[0]!.unlocked = false;
    expect(why(locked, 'p1', ray('p2:1:1', 3, 'p1:1:1', 8, 'p1:1:2'))).toBe('equipment-locked');
    const used = tableOf(['3', '5']);
    used.equipment[0]!.used = true;
    expect(why(used, 'p1', ray('p2:1:1', 3, 'p1:1:1', 8, 'p1:1:2'))).toBe('equipment-used');
  });
});

describe('combinations', () => {
  it('Double Detector with the X or Y Ray: either value on either wire; both cards are used', () => {
    const state = table({ p1: mine, p2: [['5', '8']], p3: [['7']] }, ['x-or-y-ray']);
    const move = ray('p2:1:1', 3, 'p1:1:1', 8, 'p1:1:2', {
      detector: 'double',
      second: w('p2:1:2'),
    });
    const next = applyMove(state, 'p1', move);
    // Only the 8 matches: it is cut with p1's own 8.
    expect(status(next, 'p2:1:2')).toBe('cut');
    expect(status(next, 'p1:1:2')).toBe('cut');
    expect(next.characters.p1!.used).toBe(true);
    expect(next.equipment[0]!.used).toBe(true);
  });

  it('Double Detector with the X or Y Ray: both wires match, the teammate chooses, and the own wire follows', () => {
    const state = table({ p1: mine, p2: [['3', '8']], p3: [['7']] }, ['x-or-y-ray']);
    const asked = applyMove(
      state,
      'p1',
      ray('p2:1:1', 3, 'p1:1:1', 8, 'p1:1:2', { detector: 'double', second: w('p2:1:2') }),
    );
    expect(asked.pending).toMatchObject({ prompt: 'choose-cut', value: 3, ray: 8 });
    for (const viewer of ['p1', 'p2', 'p3']) {
      expect(gameViewFor(asked, viewer).pending).not.toHaveProperty('rayOwn');
      expect(gameViewFor(asked, viewer).pending).not.toHaveProperty('own');
    }
    expect(gameViewFor(asked, 'p3').pending).toMatchObject({ ray: 8 });
    const done = applyMove(asked, 'p2', { type: 'choose-cut', wire: w('p2:1:2') });
    expect(status(done, 'p2:1:2')).toBe('cut');
    expect(status(done, 'p1:1:2')).toBe('cut');
    expect(status(done, 'p1:1:1')).toBe('uncut');
    expect(done.lastAction).toMatchObject({ result: 'cut', own: 'p1:1:2', ray: 8 });
  });

  it('Triple Detector with the X or Y Ray: neither value may be yellow', () => {
    const state = table({ p1: mine, p2: [['5', '6', '8']], p3: [['7']] }, [
      'triple-detector',
      'x-or-y-ray',
    ]);
    const move = triple('p2:1:1', 'p2:1:2', 'p2:1:3', 3, 'p1:1:1', {
      ray: { value: 8, own: w('p1:1:2') },
    });
    const next = applyMove(state, 'p1', move);
    expect(status(next, 'p2:1:3')).toBe('cut');
    expect(status(next, 'p1:1:2')).toBe('cut');
    expect(next.equipment.every((card) => card.used)).toBe(true);
    expect(next.equipmentLog.map((log) => log.card).sort()).toEqual([
      'triple-detector',
      'x-or-y-ray',
    ]);
    const yellow = triple('p2:1:1', 'p2:1:2', 'p2:1:3', 3, 'p1:1:1', {
      ray: { value: 'yellow', own: w('p1:1:3') },
    });
    expect(why(state, 'p1', yellow)).toBe('detector-no-yellow');
  });

  it('Super Detector with the X or Y Ray: points at the stand, names two values', () => {
    const state = table({ p1: mine, p2: [['5', '6', '3', '8']], p3: [['7']] }, [
      'super-detector',
      'x-or-y-ray',
    ]);
    const asked = applyMove(
      state,
      'p1',
      sup('p2:1:1', 3, 'p1:1:1', { ray: { value: 8, own: w('p1:1:2') } }),
    );
    expect(asked.pending).toMatchObject({ detector: 'super', prompt: 'choose-cut', ray: 8 });
    expect((asked.pending as { wires: string[] }).wires).toHaveLength(4);
    expect(legalMoves(asked, 'p2').map((m) => (m as { wire: string }).wire)).toEqual([
      'p2:1:3',
      'p2:1:4',
    ]);
    expect(why(asked, 'p2', { type: 'choose-cut', wire: w('p2:1:1') })).toBe('not-a-match');
  });

  it('with the Stabilizer: no dial move and no explosion for each detector', () => {
    const all: EquipmentId[] = ['stabilizer', 'triple-detector', 'super-detector', 'x-or-y-ray'];
    const stab = (state: GameState) =>
      applyMove(state, 'p1', { type: 'use-equipment', card: 'stabilizer', params: {} });
    const state = table({ p1: mine, p2: [['5', '6', '7.5']], p3: [['7']] }, all);
    const missed = applyMove(stab(state), 'p1', ray('p2:1:1', 3, 'p1:1:1', 8, 'p1:1:2'));
    expect(missed.dial).toBe(state.dial);
    expect(infoOf(missed, 'p2:1:1')).toBe(5);
    const red = table({ p1: mine, p2: [['4.5', '5.5', '6.5']], p3: [['7']] }, all);
    const safe = applyMove(stab(red), 'p1', triple('p2:1:1', 'p2:1:2', 'p2:1:3', 3, 'p1:1:1'));
    expect(safe.ended).toBeNull();
    expect(safe.lastAction).toMatchObject({ result: 'red-stabilized', stabilized: true });
    const stand = applyMove(stab(red), 'p1', sup('p2:1:1', 3, 'p1:1:1'));
    expect(stand.ended).toBeNull();
    const asked = applyMove(stab(state), 'p1', triple('p2:1:1', 'p2:1:2', 'p2:1:3', 3, 'p1:1:1'));
    const done = applyMove(asked, 'p2', { type: 'choose-info', wire: w('p2:1:2') });
    expect(done.dial).toBe(state.dial);
    expect(infoOf(done, 'p2:1:2')).toBe(6);
  });

  it('legalMoves lists the detector cuts of ready cards only, all of them legal', () => {
    const state = table({ p1: mine, p2: [['3', '5', '6', '8']], p3: [['7', '9']] }, [
      'triple-detector',
      'super-detector',
      'x-or-y-ray',
    ]);
    const moves = legalMoves(state, 'p1');
    const cuts = moves.filter((m): m is DualCutMove => m.type === 'dual-cut');
    expect(cuts.some((m) => m.detector === 'triple')).toBe(true);
    expect(cuts.some((m) => m.detector === 'super')).toBe(true);
    expect(cuts.some((m) => m.ray !== undefined)).toBe(true);
    for (const move of cuts) expect(checkMove(state, 'p1', move).ok).toBe(true);
    const none = { ...state, equipment: [] };
    expect(
      legalMoves(none, 'p1').some(
        (m) =>
          m.type === 'dual-cut' && (m.detector === 'triple' || m.detector === 'super' || m.ray),
      ),
    ).toBe(false);
    for (const seat of ['p2', 'p3'] as SeatId[]) {
      expect(legalMoves(state, seat).some((m) => m.type === 'dual-cut')).toBe(false);
    }
  });
});

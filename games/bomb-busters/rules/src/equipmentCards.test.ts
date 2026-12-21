// The simple Equipment cards, legal and illegal (Bomb Busters 05): the tokens (Label ≠, Label =,
// Post-It), the Rewinder, Emergency Batteries, Coffee Mug, General Radar and the Stabilizer.
import { describe, expect, it } from 'vitest';
import type { BoardEquipment, EquipmentId } from './equipment';
import { legalMoves } from './legal';
import { applyMove, checkMove, type BombBustersMove, type UseEquipmentMove } from './moves';
import { board, type Hands } from './test-utils';
import { SKULL, dialStart, type GameState, type SeatId, type WireId } from './types';
import { gameViewFor } from './views';

const table = (hands: Hands, ids: EquipmentId[], patch: Partial<GameState> = {}) =>
  board(hands, {
    equipment: ids.map((id): BoardEquipment => ({ id, unlocked: true, used: false, usedBy: null })),
    ...patch,
  });
const why = (state: GameState, seat: SeatId, move: BombBustersMove) => {
  const result = checkMove(state, seat, move);
  return result.ok ? 'ok' : result.reason;
};
const wires = (a: string, b: string) => [a, b] as [WireId, WireId];
const label = (
  card: 'label-not-equal' | 'label-equal',
  a: string,
  b: string,
): UseEquipmentMove => ({
  type: 'use-equipment',
  card,
  params: { wires: wires(a, b) },
});
const postIt = (wire: string): UseEquipmentMove => ({
  type: 'use-equipment',
  card: 'post-it',
  params: { wire: wire as WireId },
});
const mug = (next: SeatId): UseEquipmentMove => ({
  type: 'use-equipment',
  card: 'coffee-mug',
  params: { next },
});
const batteries = (...characters: SeatId[]): UseEquipmentMove => ({
  type: 'use-equipment',
  card: 'emergency-batteries',
  params: { characters },
});
const radar = (value: number): UseEquipmentMove => ({
  type: 'use-equipment',
  card: 'general-radar',
  params: { value },
});
const rewind: UseEquipmentMove = { type: 'use-equipment', card: 'rewinder', params: {} };
const stabilize: UseEquipmentMove = { type: 'use-equipment', card: 'stabilizer', params: {} };

describe('Label ≠ (1)', () => {
  const state = table(
    { p1: [['1', '2', '2.1', '3.1', '4.5', '5.5', '7x', '8']], p2: [['3']], p3: [['4']] },
    ['label-not-equal'],
  );
  const use = (a: string, b: string, seat: SeatId = 'p1') =>
    why(state, seat, label('label-not-equal', a, b));

  it('puts a token in front of 2 adjacent wires of different values, in stand order', () => {
    const next = applyMove(state, 'p1', label('label-not-equal', 'p1:1:2', 'p1:1:1'));
    expect(next.labels).toEqual([{ kind: 'not-equal', seat: 'p1', wires: ['p1:1:1', 'p1:1:2'] }]);
    expect(next.equipmentLog).toEqual([
      { card: 'label-not-equal', seat: 'p1', wires: ['p1:1:1', 'p1:1:2'] },
    ]);
    expect(next.turn).toBe('p1');
    // Public: every player sees the token.
    expect(gameViewFor(next, 'p2').labels).toEqual(next.labels);
  });

  it('refuses 2 wires of the same value, yellow with yellow and red with red included', () => {
    const same = table({ p1: [['2', '2', '2.1', '3.1', '4.5', '5.5']], p2: [['3']], p3: [['4']] }, [
      'label-not-equal',
    ]);
    const check = (a: string, b: string) => why(same, 'p1', label('label-not-equal', a, b));
    expect(check('p1:1:1', 'p1:1:2')).toBe('not-different');
    expect(check('p1:1:3', 'p1:1:4')).toBe('not-different');
    expect(check('p1:1:5', 'p1:1:6')).toBe('not-different');
    // A yellow next to a red one are different.
    expect(check('p1:1:4', 'p1:1:5')).toBe('ok');
    expect(check('p1:1:2', 'p1:1:3')).toBe('ok');
  });

  it('allows cut wires', () => {
    expect(use('p1:1:7', 'p1:1:8')).toBe('ok');
  });

  it('refuses wires that are not adjacent, not on one stand, not the player`s, or not there', () => {
    expect(use('p1:1:1', 'p1:1:3')).toBe('not-adjacent');
    expect(use('p1:1:1', 'p1:1:1')).toBe('same-wire');
    expect(use('p1:1:1', 'p1:1:9')).toBe('no-such-wire');
    expect(use('p2:1:1', 'p1:1:1')).toBe('not-your-wire');
    const two = table(
      {
        p1: [
          ['1', '2'],
          ['3', '4'],
        ],
        p2: [['3']],
      },
      ['label-not-equal'],
    );
    expect(why(two, 'p1', label('label-not-equal', 'p1:1:2', 'p1:2:1'))).toBe('not-adjacent');
    expect(why(two, 'p1', label('label-not-equal', 'p1:2:1', 'p1:2:2'))).toBe('ok');
  });

  it('may be used by a seat that is not on turn', () => {
    const next = applyMove(
      table({ p1: [['1']], p2: [['3', '4']], p3: [['4']] }, ['label-not-equal']),
      'p2',
      label('label-not-equal', 'p2:1:1', 'p2:1:2'),
    );
    expect(next.labels[0]).toMatchObject({ seat: 'p2' });
  });
});

describe('Label = (12)', () => {
  const state = table(
    { p1: [['2', '2', '3', '4.1', '5.1', '6.5', '7.5', '8']], p2: [['3']], p3: [['4']] },
    ['label-equal'],
  );
  const use = (a: string, b: string) => why(state, 'p1', label('label-equal', a, b));

  it('puts a token in front of 2 adjacent wires of the same value', () => {
    const next = applyMove(state, 'p1', label('label-equal', 'p1:1:1', 'p1:1:2'));
    expect(next.labels).toEqual([{ kind: 'equal', seat: 'p1', wires: ['p1:1:1', 'p1:1:2'] }]);
    expect(next.equipmentLog[0]).toMatchObject({ card: 'label-equal', seat: 'p1' });
  });

  it('counts 2 yellow or 2 red wires as identical, and refuses different values', () => {
    expect(use('p1:1:4', 'p1:1:5')).toBe('ok');
    expect(use('p1:1:6', 'p1:1:7')).toBe('ok');
    expect(use('p1:1:2', 'p1:1:3')).toBe('not-same');
    expect(use('p1:1:5', 'p1:1:6')).toBe('not-same');
  });

  it('allows cut wires and refuses a teammate`s or far wires', () => {
    const cut = table({ p1: [['2x', '2', '9']], p2: [['3']], p3: [['4']] }, ['label-equal']);
    expect(why(cut, 'p1', label('label-equal', 'p1:1:1', 'p1:1:2'))).toBe('ok');
    expect(use('p1:1:1', 'p1:1:3')).toBe('not-adjacent');
    expect(why(state, 'p2', label('label-equal', 'p1:1:1', 'p1:1:2'))).toBe('not-your-wire');
  });
});

describe('Post-It (4)', () => {
  const state = table({ p1: [['3', '4.1', '5.5', '6x', '7']], p2: [['3']], p3: [['4']] }, [
    'post-it',
  ]);

  it('puts an info token with the real value on one of the player`s uncut blue wires', () => {
    const next = applyMove(state, 'p1', postIt('p1:1:1'));
    expect(next.stands.p1![0]![0]!.info).toBe(3);
    expect(next.equipmentLog).toEqual([{ card: 'post-it', seat: 'p1', wire: 'p1:1:1' }]);
    expect(gameViewFor(next, 'p2').stands.p1![0]![0]!.info).toBe(3);
    expect(next.turn).toBe('p1');
  });

  it('refuses yellow, red, cut, already tokened, teammate`s and missing wires', () => {
    expect(why(state, 'p1', postIt('p1:1:2'))).toBe('not-blue');
    expect(why(state, 'p1', postIt('p1:1:3'))).toBe('not-blue');
    expect(why(state, 'p1', postIt('p1:1:4'))).toBe('already-cut');
    expect(why(state, 'p1', postIt('p2:1:1'))).toBe('not-your-wire');
    expect(why(state, 'p1', postIt('p1:1:9'))).toBe('no-such-wire');
    const tokened = board({ p1: [['3', '4']], p2: [['3']] }, { equipment: state.equipment });
    tokened.stands.p1![0]![0]!.info = 3;
    expect(why(tokened, 'p1', postIt('p1:1:1'))).toBe('has-info');
  });

  it('may be used by a seat that is not on turn', () => {
    expect(why(state, 'p2', postIt('p2:1:1'))).toBe('ok');
  });
});

describe('Rewinder (6)', () => {
  it('moves the dial back 1, from any seat, and logs it', () => {
    const state = table({ p1: [['1']], p2: [['3']], p3: [['4']] }, ['rewinder'], { dial: 4 });
    const next = applyMove(state, 'p3', rewind);
    expect(next.dial).toBe(3);
    expect(next.turn).toBe('p1');
    expect(next.equipmentLog).toEqual([{ card: 'rewinder', seat: 'p3' }]);
  });

  it('is refused while the dial is on its start section, allowed one past it', () => {
    const start = table({ p1: [['1']], p2: [['3']], p3: [['4']] }, ['rewinder']);
    expect(start.dial).toBe(dialStart(3));
    expect(why(start, 'p1', rewind)).toBe('dial-at-start');
    expect(why({ ...start, dial: dialStart(3) + 1 }, 'p1', rewind)).toBe('ok');
    expect(why({ ...start, dial: SKULL - 1 }, 'p2', rewind)).toBe('ok');
  });
});

describe('Emergency Batteries (7)', () => {
  const used = (...seats: SeatId[]) => {
    const state = table({ p1: [['1']], p2: [['3']], p3: [['4']] }, ['emergency-batteries']);
    for (const seat of seats) state.characters[seat]!.used = true;
    return state;
  };

  it('flips 1 or 2 used character cards faceup', () => {
    const one = applyMove(used('p1', 'p2'), 'p3', batteries('p1'));
    expect(one.characters.p1!.used).toBe(false);
    expect(one.characters.p2!.used).toBe(true);
    expect(one.equipmentLog).toEqual([
      { card: 'emergency-batteries', seat: 'p3', characters: ['p1'] },
    ]);
    const two = applyMove(used('p1', 'p2'), 'p1', batteries('p2', 'p1'));
    expect(two.characters.p1!.used).toBe(false);
    expect(two.characters.p2!.used).toBe(false);
  });

  it('refuses when no card is used, an unused card, 0 or 3 cards, a repeat, and an unknown seat', () => {
    expect(why(used(), 'p1', batteries('p1'))).toBe('no-used-card');
    expect(why(used('p1'), 'p1', batteries('p2'))).toBe('not-used-card');
    expect(why(used('p1'), 'p1', batteries('p1', 'p2'))).toBe('not-used-card');
    expect(why(used('p1', 'p2', 'p3'), 'p1', batteries())).toBe('bad-cards');
    expect(why(used('p1', 'p2', 'p3'), 'p1', batteries('p1', 'p2', 'p3'))).toBe('bad-cards');
    expect(why(used('p1', 'p2'), 'p1', batteries('p1', 'p1'))).toBe('bad-cards');
    expect(why(used('p1'), 'p1', batteries('p4'))).toBe('bad-seat');
  });

  it('makes the Double Detector usable again', () => {
    const state = table({ p1: [['3', '8']], p2: [['3', '9']], p3: [['3', '7']] }, [
      'emergency-batteries',
    ]);
    const detect = (target: string, second: string, own: string): BombBustersMove => ({
      type: 'dual-cut',
      target: target as WireId,
      value: 3,
      own: own as WireId,
      detector: 'double',
      second: second as WireId,
    });
    // p1 used its Double Detector (cut 3), then p3 flips it back with the batteries.
    const first = applyMove(state, 'p1', detect('p2:1:1', 'p2:1:2', 'p1:1:1'));
    expect(first.characters.p1!.used).toBe(true);
    const again = { ...first, turn: 'p1' as const };
    again.stands.p1![0]!.push({ face: '3', status: 'uncut', info: null });
    expect(why(again, 'p1', detect('p3:1:1', 'p3:1:2', 'p1:1:3'))).toBe('detector-used');
    const flipped = applyMove(again, 'p3', batteries('p1'));
    expect(why(flipped, 'p1', detect('p3:1:1', 'p3:1:2', 'p1:1:3'))).toBe('ok');
  });
});

describe('Coffee Mug (11)', () => {
  const four: Hands = { p1: [['1', '2']], p2: [['3']], p3: [['4']], p4: [['5']] };

  it('skips the turn to the chosen expert, and the game goes on clockwise from them', () => {
    const state = table(four, ['coffee-mug']);
    const next = applyMove(state, 'p1', mug('p3'));
    expect(next.turn).toBe('p3');
    expect(next.equipmentLog).toEqual([{ card: 'coffee-mug', seat: 'p1', next: 'p3' }]);
    // p3 then plays: the turn goes to p4, the next one clockwise, not back to p2.
    const played = applyMove(next, 'p3', {
      type: 'dual-cut',
      target: 'p4:1:1',
      value: 4,
      own: 'p3:1:1',
    });
    expect(played.turn).toBe('p4');
  });

  it('refuses another seat, oneself, an unknown seat and an expert who cannot play', () => {
    const state = table(four, ['coffee-mug']);
    expect(why(state, 'p2', mug('p3'))).toBe('not-your-turn');
    expect(why(state, 'p1', mug('p1'))).toBe('not-another-expert');
    expect(why(state, 'p1', mug('p5'))).toBe('bad-seat');
    const empty = table({ ...four, p3: [['4x']] }, ['coffee-mug']);
    expect(why(empty, 'p1', mug('p3'))).toBe('cannot-play');
    expect(
      legalMoves(empty, 'p1').some(
        (m) => m.type === 'use-equipment' && m.card === 'coffee-mug' && m.params.next === 'p3',
      ),
    ).toBe(false);
  });
});

describe('General Radar (8)', () => {
  it('answers per seat and per stand, counting only uncut blue wires of the number', () => {
    const state = table(
      {
        p1: [
          ['3', '8'],
          ['5', '8x'],
        ],
        p2: [['8.1', '9']],
        p3: [['8x', '7']],
        p4: [['8', '8']],
      },
      ['general-radar'],
    );
    const next = applyMove(state, 'p2', radar(8));
    expect(next.equipmentLog).toEqual([
      {
        card: 'general-radar',
        seat: 'p2',
        value: 8,
        answers: { p1: [true, false], p2: [false], p3: [false], p4: [true] },
      },
    ]);
    expect(next.turn).toBe('p1');
    // The answers are public: every seat sees them, and no face leaks with them.
    for (const viewer of ['p1', 'p3', 'p4', 'watcher']) {
      const view = gameViewFor(next, viewer);
      expect(view.equipmentLog).toEqual(next.equipmentLog);
    }
    expect(gameViewFor(next, 'p3').stands.p4![0]!.map((w) => w.face)).toEqual([null, null]);
  });

  it('refuses a number outside 1 to 12, and is allowed from any seat', () => {
    const state = table({ p1: [['3']], p2: [['4']], p3: [['5']] }, ['general-radar']);
    for (const value of [0, 13, 2.5, -1]) expect(why(state, 'p1', radar(value))).toBe('bad-value');
    for (const seat of ['p1', 'p2', 'p3'] as const) expect(why(state, seat, radar(12))).toBe('ok');
  });
});

describe('Stabilizer (9)', () => {
  const cut = (target: string, value: number): BombBustersMove => ({
    type: 'dual-cut',
    target: target as WireId,
    value,
    own: 'p1:1:1',
  });
  const state = table({ p1: [['1', '2']], p2: [['3', '4.5']], p3: [['5']] }, ['stabilizer']);

  it('is flipped by the turn`s seat before its action, and shows to everyone', () => {
    expect(why(state, 'p2', stabilize)).toBe('not-your-turn');
    const armed = applyMove(state, 'p1', stabilize);
    expect(armed.stabilized).toBe(true);
    expect(armed.turn).toBe('p1');
    expect(armed.equipmentLog).toEqual([{ card: 'stabilizer', seat: 'p1' }]);
    expect(gameViewFor(armed, 'p3').stabilized).toBe(true);
  });

  it('moves no dial on a failed Dual Cut, yet the wrong wire still gets its token', () => {
    const next = applyMove(applyMove(state, 'p1', stabilize), 'p1', cut('p2:1:1', 1));
    expect(next.dial).toBe(state.dial);
    expect(next.stands.p2![0]![0]!.info).toBe(3);
    expect(next.lastAction).toMatchObject({ result: 'info', stabilized: true });
    expect(next.turn).toBe('p2');
    // Without it the dial moves.
    expect(applyMove(state, 'p1', cut('p2:1:1', 1)).dial).toBe(state.dial + 1);
  });

  it('does not end the mission at the last section, and does not explode on a red wire', () => {
    const edge = { ...state, dial: SKULL - 1 };
    const safe = applyMove(applyMove(edge, 'p1', stabilize), 'p1', cut('p2:1:1', 1));
    expect(safe.phase).toBe('playing');
    expect(safe.dial).toBe(SKULL - 1);
    expect(applyMove(edge, 'p1', cut('p2:1:1', 1)).phase).toBe('over');

    const red = table({ p1: [['1', '2']], p2: [['4.5', '5']], p3: [['5']] }, ['stabilizer']);
    const stable = applyMove(applyMove(red, 'p1', stabilize), 'p1', cut('p2:1:1', 1));
    expect(stable.phase).toBe('playing');
    expect(stable.ended).toBeNull();
    expect(stable.lastAction).toMatchObject({ result: 'red-stabilized' });
    expect(stable.dial).toBe(red.dial);
    expect(applyMove(red, 'p1', cut('p2:1:1', 1)).ended).toEqual({
      won: false,
      reason: 'red-wire',
    });
  });

  it('lapses with the turn: the next player, and the same seat later, are not protected', () => {
    const next = applyMove(applyMove(state, 'p1', stabilize), 'p1', cut('p2:1:1', 1));
    expect(next.stabilized).toBe(false);
    const after = applyMove(next, 'p2', {
      type: 'dual-cut',
      target: 'p3:1:1',
      value: 3,
      own: 'p2:1:1',
    });
    expect(after.dial).toBe(state.dial + 1);
  });

  it('lapses with a Coffee Mug skip and with any other action', () => {
    const both = table({ p1: [['1', '2']], p2: [['3']], p3: [['5']] }, [
      'stabilizer',
      'coffee-mug',
    ]);
    const skipped = applyMove(applyMove(both, 'p1', stabilize), 'p1', mug('p2'));
    expect(skipped.stabilized).toBe(false);
    expect(skipped.turn).toBe('p2');
    const revealed = applyMove(applyMove(both, 'p1', stabilize), 'p1', {
      type: 'dual-cut',
      target: 'p2:1:1',
      value: 1,
      own: 'p1:1:1',
    });
    expect(revealed.stabilized).toBe(false);
  });

  it('is used once, and not again while an answer is pending', () => {
    const armed = applyMove(state, 'p1', stabilize);
    expect(why(armed, 'p1', stabilize)).toBe('equipment-used');
    const pending = table({ p1: [['3', '8']], p2: [['3', '3']], p3: [['7']] }, ['stabilizer']);
    const asked = applyMove(pending, 'p1', {
      type: 'dual-cut',
      target: 'p2:1:1',
      value: 3,
      own: 'p1:1:1',
      detector: 'double',
      second: 'p2:1:2',
    });
    expect(why(asked, 'p1', stabilize)).toBe('answer-first');
  });

  it('protects a Double Detector that matches nothing, the teammate still placing the token', () => {
    const detect = table({ p1: [['1', '8']], p2: [['3', '4']], p3: [['5']] }, ['stabilizer']);
    const asked = applyMove(applyMove(detect, 'p1', stabilize), 'p1', {
      type: 'dual-cut',
      target: 'p2:1:1',
      value: 1,
      own: 'p1:1:1',
      detector: 'double',
      second: 'p2:1:2',
    });
    expect(asked.pending).toMatchObject({ prompt: 'choose-info' });
    const done = applyMove(asked, 'p2', { type: 'choose-info', wire: 'p2:1:2' });
    expect(done.dial).toBe(detect.dial);
    expect(done.stands.p2![0]![1]!.info).toBe(4);
    expect(done.stabilized).toBe(false);
  });
});

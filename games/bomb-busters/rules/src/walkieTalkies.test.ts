// The Walkie-Talkies (Equipment 2; Bomb Busters 05): the offer and the teammate's answer, the
// refusals, the sorted placement of both new wires (Q25), the stand the wire came from, tokens and
// labels that follow or leave, what nobody may see, and the answer-first rule while it waits.
import { describe, expect, it } from 'vitest';
import type { BoardEquipment } from './equipment';
import { legalMoves } from './legal';
import { applyMove, checkMove, type BombBustersMove, type UseEquipmentMove } from './moves';
import { board, facesOf, type Hands } from './test-utils';
import type { GameState, SeatId, WireId } from './types';
import { gameViewFor, type TableView } from './views';

const table = (hands: Hands, patch: Partial<GameState> = {}) =>
  board(hands, {
    equipment: [
      { id: 'walkie-talkies', unlocked: true, used: false, usedBy: null } as BoardEquipment,
    ],
    ...patch,
  });
const why = (state: GameState, seat: SeatId, move: BombBustersMove) => {
  const result = checkMove(state, seat, move);
  return result.ok ? 'ok' : result.reason;
};
const offer = (give: string, withSeat: SeatId): UseEquipmentMove => ({
  type: 'use-equipment',
  card: 'walkie-talkies',
  params: { give: give as WireId, with: withSeat },
});
const answer = (wire: string): BombBustersMove => ({ type: 'choose-swap', wire: wire as WireId });
const faces = (state: GameState, seat: SeatId, stand = 1) =>
  state.stands[seat]![stand - 1]!.map((slot) => slot.face);

/** p1 gives its 5 to p2 for p2's 4; both stands stay sorted. */
const hands: Hands = { p1: [['2', '5', '9']], p2: [['4', '6']], p3: [['7']] };
const swap = (state: GameState, by: SeatId, give: string, other: SeatId, back: string) =>
  applyMove(applyMove(state, by, offer(give, other)), other, answer(back));

describe('Walkie-Talkies: the offer', () => {
  it('puts a pending swap: the wire facedown in front of the teammate, nothing else changes', () => {
    const state = table(hands);
    const next = applyMove(state, 'p1', offer('p1:1:2', 'p2'));
    expect(next.pending).toEqual({
      kind: 'swap',
      seat: 'p2',
      by: 'p1',
      give: 'p1:1:2',
      prompt: 'choose-swap',
    });
    expect(next.equipment[0]).toMatchObject({ used: true, usedBy: 'p1' });
    expect(next.turn).toBe('p1');
    expect(next.dial).toBe(state.dial);
    expect(facesOf(next)).toEqual(facesOf(state));
    expect(next.equipmentLog).toEqual([]);
  });

  it('is allowed to any seat at any time, and the asked teammate may be the turn`s seat', () => {
    const state = table(hands);
    for (const seat of ['p1', 'p2', 'p3'] as const) {
      const give = `${seat}:1:1`;
      const other = seat === 'p1' ? 'p2' : 'p1';
      expect(why(state, seat, offer(give, other))).toBe('ok');
    }
    const next = applyMove(state, 'p2', offer('p2:1:1', 'p1'));
    expect(next.pending).toMatchObject({ seat: 'p1', by: 'p2' });
    expect(legalMoves(next, 'p1').every((m) => m.type === 'choose-swap')).toBe(true);
  });

  it('may give a red or a yellow wire', () => {
    const state = table({ p1: [['2', '3.5', '4.1']], p2: [['4']], p3: [['7']] });
    expect(why(state, 'p1', offer('p1:1:2', 'p2'))).toBe('ok');
    expect(why(state, 'p1', offer('p1:1:3', 'p2'))).toBe('ok');
  });

  it('refuses a cut or revealed wire, a wire that is not the player`s, oneself, and an empty hand', () => {
    const state = table({ p1: [['2', '3x', '4.5']], p2: [['4']], p3: [['7x']] });
    state.stands.p1![0]![2]!.status = 'revealed';
    expect(why(state, 'p1', offer('p1:1:2', 'p2'))).toBe('already-cut');
    expect(why(state, 'p1', offer('p1:1:3', 'p2'))).toBe('already-cut');
    expect(why(state, 'p1', offer('p2:1:1', 'p3'))).toBe('not-your-wire');
    expect(why(state, 'p1', offer('p1:1:9', 'p2'))).toBe('no-such-wire');
    expect(why(state, 'p1', offer('p1:1:1', 'p1'))).toBe('not-another-expert');
    expect(why(state, 'p1', offer('p1:1:1', 'p4'))).toBe('bad-seat');
    expect(why(state, 'p1', offer('p1:1:1', 'p3'))).toBe('no-uncut-wires');
    expect(why(state, 'p1', offer('p1:1:1', 'p2'))).toBe('ok');
  });

  it('is used once, locked or on the board only', () => {
    const state = table(hands);
    const done = swap(state, 'p1', 'p1:1:2', 'p2', 'p2:1:1');
    expect(why(done, 'p3', offer('p3:1:1', 'p1'))).toBe('equipment-used');
    expect(
      why(
        { ...state, equipment: [{ ...state.equipment[0]!, unlocked: false }] },
        'p1',
        offer('p1:1:1', 'p2'),
      ),
    ).toBe('equipment-locked');
  });

  it('lists its offers: each own wire to each teammate', () => {
    const state = table(hands);
    const offers = legalMoves(state, 'p3').filter(
      (m) => m.type === 'use-equipment' && m.card === 'walkie-talkies',
    );
    expect(offers).toHaveLength(2);
    expect(legalMoves(state, 'p1').filter((m) => m.type === 'use-equipment')).toHaveLength(6);
  });
});

describe('Walkie-Talkies: while the teammate`s wire is awaited (Q12)', () => {
  const asked = () => applyMove(table(hands), 'p1', offer('p1:1:2', 'p2'));

  it('refuses everything from everyone else, and everything but a wire from the asked seat', () => {
    const state = asked();
    for (const seat of ['p1', 'p3'] as const) {
      expect(why(state, seat, answer(`${seat}:1:1`))).toBe('answer-first');
      expect(why(state, seat, { type: 'reveal-red' })).toBe('answer-first');
      expect(legalMoves(state, seat)).toEqual([]);
    }
    expect(why(state, 'p2', { type: 'reveal-red' })).toBe('answer-first');
    expect(why(state, 'p2', { type: 'solo-cut', value: 4 })).toBe('answer-first');
    expect(why(state, 'p2', { type: 'choose-cut', wire: 'p2:1:1' })).toBe('wrong-answer');
    expect(why(state, 'p2', { type: 'choose-info', wire: 'p2:1:1' })).toBe('wrong-answer');
  });

  it('refuses a card used meanwhile, even an any-time one', () => {
    const state = asked();
    state.equipment.push({ id: 'rewinder', unlocked: true, used: false, usedBy: null });
    state.dial += 1;
    expect(why(state, 'p3', { type: 'use-equipment', card: 'rewinder', params: {} })).toBe(
      'answer-first',
    );
    expect(why(state, 'p2', { type: 'use-equipment', card: 'rewinder', params: {} })).toBe(
      'answer-first',
    );
  });

  it('accepts only an uncut wire of the asked player`s own', () => {
    const state = table({ p1: [['2', '5']], p2: [['4x', '6', '8']], p3: [['7']] });
    const pending = applyMove(state, 'p1', offer('p1:1:2', 'p2'));
    expect(why(pending, 'p2', answer('p2:1:1'))).toBe('already-cut');
    expect(why(pending, 'p2', answer('p1:1:1'))).toBe('not-your-wire');
    expect(why(pending, 'p2', answer('p2:1:7'))).toBe('no-such-wire');
    expect(why(pending, 'p2', answer('p2:1:2'))).toBe('ok');
    expect(legalMoves(pending, 'p2').map((m) => (m as { wire: string }).wire)).toEqual([
      'p2:1:2',
      'p2:1:3',
    ]);
  });

  it('refuses an answer when nothing is pending', () => {
    expect(why(table(hands), 'p2', answer('p2:1:1'))).toBe('no-answer-pending');
  });
});

describe('Walkie-Talkies: the swap', () => {
  it('moves each wire to the other stand, at its sorted place, and keeps every tile', () => {
    const state = table(hands);
    const next = swap(state, 'p1', 'p1:1:2', 'p2', 'p2:1:1');
    expect(faces(next, 'p1')).toEqual(['2', '4', '9']);
    expect(faces(next, 'p2')).toEqual(['5', '6']);
    expect(next.pending).toBeNull();
    expect(facesOf(next)).toEqual(facesOf(state));
    expect(next.equipmentLog).toEqual([
      {
        card: 'walkie-talkies',
        seat: 'p1',
        with: 'p2',
        gave: { from: 'p1:1:2', to: 'p2:1:1' },
        got: { from: 'p2:1:1', to: 'p1:1:2' },
      },
    ]);
  });

  it('sorts a wire that goes far to the left or right, and logs the new places', () => {
    const state = table({ p1: [['3', '5', '9']], p2: [['1', '2', '12']], p3: [['7']] });
    const next = swap(state, 'p1', 'p1:1:1', 'p2', 'p2:1:3');
    expect(faces(next, 'p1')).toEqual(['5', '9', '12']);
    expect(faces(next, 'p2')).toEqual(['1', '2', '3']);
    expect(next.equipmentLog[0]).toMatchObject({
      gave: { from: 'p1:1:1', to: 'p2:1:3' },
      got: { from: 'p2:1:3', to: 'p1:1:3' },
    });
  });

  it('puts a wire right of the identical ones, and red or yellow where their number sorts', () => {
    const state = table({ p1: [['2', '5', '9']], p2: [['5', '5.5', '6.1']], p3: [['7']] });
    const next = swap(state, 'p1', 'p1:1:1', 'p2', 'p2:1:1');
    // p1 receives a 5 between nothing and the 9: [5, 5, 9] with the new 5 right of its own.
    expect(faces(next, 'p1')).toEqual(['5', '9', '5'].sort((a, b) => Number(a) - Number(b)));
    expect(faces(next, 'p2')).toEqual(['2', '5.5', '6.1']);
    const same = swap(
      table({ p1: [['5', '5', '9']], p2: [['5', '8']], p3: [['7']] }),
      'p1',
      'p1:1:1',
      'p2',
      'p2:1:2',
    );
    expect(faces(same, 'p1')).toEqual(['5', '8', '9']);
    expect(faces(same, 'p2')).toEqual(['5', '5']);
  });

  it('keeps the stand each wire came from when a player has 2 stands', () => {
    const state = table({
      p1: [
        ['2', '3'],
        ['8', '9'],
      ],
      p2: [
        ['4', '6'],
        ['10', '11'],
      ],
      p3: [['7']],
    });
    const next = swap(state, 'p1', 'p1:2:1', 'p2', 'p2:1:2');
    expect(faces(next, 'p1', 1)).toEqual(['2', '3']);
    expect(faces(next, 'p1', 2)).toEqual(['6', '9']);
    expect(faces(next, 'p2', 1)).toEqual(['4', '8']);
    expect(faces(next, 'p2', 2)).toEqual(['10', '11']);
    expect(next.equipmentLog[0]).toMatchObject({
      gave: { from: 'p1:2:1', to: 'p2:1:2' },
      got: { from: 'p2:1:2', to: 'p1:2:1' },
    });
  });

  it('changes neither the dial, the turn, the cuts, the Validation tokens nor the unlocking', () => {
    const state = table({ p1: [['2', '5x', '9']], p2: [['4', '6']], p3: [['7']] }, { dial: 3 });
    state.equipment.push({ id: 'rewinder', unlocked: false, used: false, usedBy: null });
    const next = swap(state, 'p1', 'p1:1:1', 'p2', 'p2:1:2');
    expect(next.dial).toBe(3);
    expect(next.turn).toBe('p1');
    expect(next.validated).toEqual(state.validated);
    expect(next.equipment[1]!.unlocked).toBe(false);
    expect(next.stands.p1![0]!.filter((slot) => slot.status === 'cut')).toHaveLength(1);
    expect(next.phase).toBe('playing');
    // The turn's seat plays on with the new wire.
    expect(legalMoves(next, 'p1').some((m) => m.type === 'dual-cut')).toBe(true);
  });

  it('takes the Info token off a wire that moves, and gives the new wire none', () => {
    const state = table(hands);
    state.stands.p1![0]![1]!.info = 5;
    state.stands.p1![0]![0]!.info = 2;
    state.stands.p2![0]![0]!.info = 4;
    state.stands.p2![0]![1]!.info = 6;
    const next = swap(state, 'p1', 'p1:1:2', 'p2', 'p2:1:1');
    expect(next.stands.p1![0]!.map((slot) => slot.info)).toEqual([2, null, null]);
    expect(next.stands.p2![0]!.map((slot) => slot.info)).toEqual([null, 6]);
  });

  it('keeps the Info tokens of the wires that stay, at their new places', () => {
    const state = table({ p1: [['2', '5', '9']], p2: [['4', '6']], p3: [['7']] });
    state.stands.p1![0]![2]!.info = 9;
    const next = swap(state, 'p1', 'p1:1:1', 'p2', 'p2:1:1');
    // p1 is now [4, 5, 9]: the 9 stays last with its token.
    expect(next.stands.p1![0]!.map((slot) => [slot.face, slot.info])).toEqual([
      ['4', null],
      ['5', null],
      ['9', 9],
    ]);
  });

  it('removes a Label that has a swapped wire, and a Label split by the new wire; others follow', () => {
    const state = table({ p1: [['2', '3', '8', '9']], p2: [['5', '6', '7']], p3: [['7']] });
    state.labels = [
      { kind: 'not-equal', seat: 'p1', wires: ['p1:1:1', 'p1:1:2'] },
      { kind: 'equal', seat: 'p2', wires: ['p2:1:2', 'p2:1:3'] },
    ];
    // p1 gives its 3, takes p2's 5: the label on p1:1:1-2 goes, p2's label follows its wires.
    const next = swap(state, 'p1', 'p1:1:2', 'p2', 'p2:1:1');
    expect(faces(next, 'p1')).toEqual(['2', '5', '8', '9']);
    expect(faces(next, 'p2')).toEqual(['3', '6', '7']);
    expect(next.labels).toEqual([{ kind: 'equal', seat: 'p2', wires: ['p2:1:2', 'p2:1:3'] }]);
    // A new wire placed between the 2 wires of a label splits it: the label goes.
    const split = table({ p1: [['2', '8']], p2: [['4', '5']], p3: [['7']] });
    split.stands.p1![0]!.push({ face: '9', status: 'uncut', info: null });
    split.labels = [{ kind: 'not-equal', seat: 'p1', wires: ['p1:1:2', 'p1:1:3'] }];
    const apart = swap(split, 'p1', 'p1:1:1', 'p2', 'p2:1:1');
    expect(faces(apart, 'p1')).toEqual(['4', '8', '9']);
    expect(apart.labels).toEqual([{ kind: 'not-equal', seat: 'p1', wires: ['p1:1:2', 'p1:1:3'] }]);
    const cut = table({ p1: [['2', '8', '9']], p2: [['5', '6']], p3: [['7']] });
    cut.labels = [{ kind: 'not-equal', seat: 'p1', wires: ['p1:1:2', 'p1:1:3'] }];
    const gone = swap(cut, 'p1', 'p1:1:1', 'p2', 'p2:1:1');
    // The 5 goes before the 8: still adjacent, so it stays.
    expect(gone.labels).toHaveLength(1);
    const between = table({ p1: [['2', '8', '9']], p2: [['8', '6']], p3: [['7']] });
    between.stands.p2![0]!.sort((a, b) => Number(a.face) - Number(b.face));
    between.labels = [{ kind: 'not-equal', seat: 'p1', wires: ['p1:1:2', 'p1:1:3'] }];
    const kept = swap(between, 'p1', 'p1:1:1', 'p2', 'p2:1:1');
    expect(kept.labels.every((l) => l.wires.length === 2)).toBe(true);
  });

  it('works for a teammate with nothing but the wire given, and for 5 players', () => {
    const one = table({ p1: [['2', '5']], p2: [['4']], p3: [['7']], p4: [['8']], p5: [['9']] });
    const next = swap(one, 'p5', 'p5:1:1', 'p3', 'p3:1:1');
    expect(faces(next, 'p5')).toEqual(['7']);
    expect(faces(next, 'p3')).toEqual(['9']);
    expect(next.equipment[0]).toMatchObject({ used: true, usedBy: 'p5' });
  });
});

describe('Walkie-Talkies: what each player sees', () => {
  it('shows the offer to everyone, the prompt to the asked seat only, never a value', () => {
    const state = applyMove(table(hands), 'p1', offer('p1:1:2', 'p2'));
    for (const viewer of ['p1', 'p2', 'p3', 'watcher']) {
      const view = gameViewFor(state, viewer) as TableView;
      expect(view.pending).toMatchObject({ kind: 'swap', seat: 'p2', by: 'p1', give: 'p1:1:2' });
      expect(view.pending?.prompt !== undefined).toBe(viewer === 'p2');
      expect(Object.keys(view.pending!).sort()).toEqual(
        ['by', 'give', 'kind', ...(viewer === 'p2' ? ['prompt'] : []), 'seat'].sort(),
      );
    }
    // The wire offered stays hidden from the asked teammate and the others.
    expect(gameViewFor(state, 'p2').stands.p1![0]![1]!.face).toBeNull();
    expect(gameViewFor(state, 'p3').stands.p1![0]![1]!.face).toBeNull();
    expect(gameViewFor(state, 'p1').stands.p1![0]![1]!.face).toBe('5');
  });

  it('shows after the swap only places in the log, each player their own new wire', () => {
    const state = swap(table(hands), 'p1', 'p1:1:2', 'p2', 'p2:1:1');
    const log = JSON.stringify(gameViewFor(state, 'p3').equipmentLog);
    expect(log).not.toMatch(/"(face|value|info)"/);
    expect(Object.keys(gameViewFor(state, 'p3').equipmentLog[0]!).sort()).toEqual([
      'card',
      'gave',
      'got',
      'seat',
      'with',
    ]);
    // p1 sees the 4 it received; p3 sees neither the 4 nor the 5.
    expect(gameViewFor(state, 'p1').stands.p1![0]!.map((w) => w.face)).toEqual(['2', '4', '9']);
    expect(gameViewFor(state, 'p2').stands.p2![0]!.map((w) => w.face)).toEqual(['5', '6']);
    expect(gameViewFor(state, 'p3').stands.p1![0]!.map((w) => w.face)).toEqual([null, null, null]);
    expect(gameViewFor(state, 'p3').stands.p2![0]!.map((w) => w.face)).toEqual([null, null]);
    // The partner's view of p1's stand does not show the 4 either.
    expect(gameViewFor(state, 'p2').stands.p1![0]!.every((w) => w.face === null)).toBe(true);
  });
});

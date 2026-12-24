// Missions 23, 26 and 28 (Bomb Busters 08; Q78-Q80, Q85, Q87): the facedown Equipment deck that loses
// a card each round until "Cut the 4 wires" is done, the 12 Number cards that flip as a value is
// named and skip the experts with no visible number, and Captain Careless.
import { describe, expect, it } from 'vitest';
import type { EquipmentId } from './equipment';
import { legalMoves } from './legal';
import { plays } from './turns';
import { missionDataFor } from './missions/modules';
import type { BombBustersMove } from './moves';
import { card, cut, prepared, solo, use } from './box2.helpers.test';
import { play, why } from './test-utils';
import type { GameState } from './types';
import { gameViewFor } from './views';

const fourMove = (...wires: string[]): BombBustersMove => ({ type: 'cut-four', wires }) as never;

const DECK: EquipmentId[] = [
  'rewinder',
  'post-it',
  'stabilizer',
  'general-radar',
  'coffee-mug',
  'label-equal',
  'walkie-talkies',
];

/** A mission 23 position: the Number card `value`, a hidden deck of `deck`. */
function four(
  hands: Parameters<typeof prepared>[1],
  value = 5,
  deck: EquipmentId[] = DECK,
  patch: Partial<GameState> = {},
): GameState {
  const state = prepared('m23', hands, patch);
  state.missionData['cut-four'] = { value, deck: deck.length, discarded: [], done: false };
  state.missionSecret['cut-four'] = { deck: [...deck], last: state.turn };
  return state;
}

describe('mission 23: the facedown deck and the round discards (Q78)', () => {
  const hands = {
    p1: [['1', '2', '3', '4', '6', '7', '8', '9']],
    p2: [['1', '2', '3', '4', '6', '7', '8', '9']],
  };
  /** A right Dual Cut by `seat` naming `value`, on the first uncut wire of that value of the other. */
  const right = (state: GameState, seat: 'p1' | 'p2', value: number): GameState => {
    const other = seat === 'p1' ? 'p2' : 'p1';
    const at = (who: 'p1' | 'p2') =>
      `${who}:1:${state.stands[who]![0]!.findIndex((slot) => slot.face === String(value) && slot.status === 'uncut') + 1}`;
    return play(state, seat, cut(at(other), value, at(seat)));
  };

  it('discards the top card at the end of each round, before the Captain`s turn, faceup in order', () => {
    let state = four(hands);
    state = right(state, 'p1', 1);
    expect(state.missionData['cut-four']).toMatchObject({ deck: 7, discarded: [] });
    state = right(state, 'p2', 2);
    // The turn is back to the Captain: the round ended, the top card is discarded.
    expect(state.turn).toBe('p1');
    expect(state.missionData['cut-four']).toMatchObject({ deck: 6, discarded: ['rewinder'] });
    expect(state.missionSecret['cut-four']!.deck).toEqual(DECK.slice(1));
    state = right(state, 'p1', 3);
    expect(state.missionData['cut-four']!.discarded).toEqual(['rewinder']);
    state = right(state, 'p2', 4);
    expect(state.missionData['cut-four']!.discarded).toEqual(['rewinder', 'post-it']);
    expect(state.missionData['cut-four']!.deck).toBe(5);
  });

  it('discards when the turn passes the Captain`s place, even a Captain with no wires', () => {
    // p1 (the Captain) has no wire left: the round ends when the turn comes back to p2 after p3.
    let state = four({ p1: [['3x']], p2: [['5', '6', '9']], p3: [['1', '5', '5']] }, 5, DECK, {
      turn: 'p2',
    });
    state.missionSecret['cut-four']!.last = 'p2';
    state = play(state, 'p2', cut('p3:1:1', 6, 'p2:1:2'));
    expect(state.turn).toBe('p3');
    expect(state.missionData['cut-four']!.discarded).toEqual([]);
    state = play(state, 'p3', cut('p2:1:1', 1, 'p3:1:1'));
    expect(state.turn).toBe('p2');
    expect(state.missionData['cut-four']!.discarded).toEqual(['rewinder']);
  });

  it('does nothing with an empty deck, and keeps the pile', () => {
    let state = four(hands, 5, ['rewinder']);
    state = right(right(state, 'p1', 1), 'p2', 2);
    expect(state.missionData['cut-four']).toMatchObject({ deck: 0, discarded: ['rewinder'] });
    state = right(right(state, 'p1', 3), 'p2', 4);
    expect(state.missionData['cut-four']).toMatchObject({ deck: 0, discarded: ['rewinder'] });
    expect(state.phase).toBe('playing');
  });

  it('does not discard once the special action is done', () => {
    const state = four({ p1: [['5', '5', '8']], p2: [['5', '5', '9']] });
    const done = play(state, 'p1', fourMove('p1:1:1', 'p1:1:2', 'p2:1:1', 'p2:1:2'));
    expect(done.missionData['cut-four']).toMatchObject({ done: true, deck: 0 });
    expect(done.missionData['cut-four']!.discarded).toEqual([]);
  });

  it('keeps no Equipment on the board before the action: Equipment is refused', () => {
    const state = four(hands);
    expect(why(state, 'p1', use('rewinder'))).toBe('not-on-board');
    expect(why(state, 'p2', use('general-radar', { value: 5 }))).toBe('not-on-board');
  });

  it('shows the count and the pile to everyone, never the deck`s cards or order', () => {
    const state = four(hands);
    const next = play(state, 'p1', cut('p2:1:2', 2, 'p1:1:2'));
    for (const seat of ['p1', 'p2'] as const) {
      const view = gameViewFor(next, seat);
      expect(view.missionData['cut-four']).toEqual({
        value: 5,
        deck: 7,
        discarded: [],
        done: false,
      });
      expect(JSON.stringify(view)).not.toContain('"last"');
    }
    const later = four(hands, 5, DECK, {});
    later.missionData['cut-four']!.discarded = ['rewinder'];
    later.missionSecret['cut-four']!.deck = DECK.slice(1);
    later.missionData['cut-four']!.deck = 6;
    const text = JSON.stringify(gameViewFor(later, 'p2'));
    expect(text).toContain('"rewinder"');
    expect(text).not.toContain('"post-it"');
    expect(text).not.toContain(JSON.stringify(DECK.slice(1)));
  });
});

describe('mission 23: naming the Number card`s value (Q80)', () => {
  const hands = { p1: [['3', '5', '8']], p2: [['5', '6', '9']], p3: [['1', '5', '5']] };

  it('explodes the bomb (`locked`) in a Dual Cut naming it, before any wire is looked at', () => {
    const state = four(hands);
    const done = play(state, 'p1', cut('p2:1:1', 5, 'p1:1:2'));
    expect(done.ended).toEqual({ won: false, reason: 'locked' });
    expect(done.lastAction).toMatchObject({ type: 'dual-cut', result: 'locked' });
    expect(done.stands.p2![0]![0]!.status).toBe('uncut');
    expect(done.dial).toBe(state.dial);
  });

  it('explodes in a Solo Cut naming it', () => {
    const state = four({ p1: [['5', '5', '8']], p2: [['5x', '5x', '9']] });
    const done = play(state, 'p1', solo(5));
    expect(done.ended).toEqual({ won: false, reason: 'locked' });
    expect(done.lastAction).toMatchObject({ type: 'solo-cut', result: 'locked', wires: [] });
  });

  it('explodes with the X or Y Ray`s second value, with a detector, and with both', () => {
    const rich = () =>
      four(hands, 5, DECK, { equipment: [card('x-or-y-ray'), card('triple-detector')] });
    const ray = play(
      rich(),
      'p1',
      cut('p2:1:2', 3, 'p1:1:1', { ray: { value: 5, own: 'p1:1:2' } }),
    );
    expect(ray.ended).toEqual({ won: false, reason: 'locked' });
    const detector = play(
      rich(),
      'p1',
      cut('p2:1:1', 5, 'p1:1:2', { detector: 'double', second: 'p2:1:2' }),
    );
    expect(detector.ended).toEqual({ won: false, reason: 'locked' });
    // The Stabilizer does not stop it either.
    const stable = rich();
    stable.stabilized = true;
    expect(play(stable, 'p1', cut('p2:1:1', 5, 'p1:1:2')).ended).toEqual({
      won: false,
      reason: 'locked',
    });
  });

  it('lets any other value be named, and the Number card`s value after the action is done', () => {
    const state = four(hands);
    expect(why(state, 'p1', cut('p2:1:2', 3, 'p1:1:1'))).toBe('ok');
    const after = four({ p1: [['5', '5', '8']], p2: [['5', '5', '8', '9']] });
    const done = play(after, 'p1', fourMove('p1:1:1', 'p1:1:2', 'p2:1:1', 'p2:1:2'));
    expect(done.phase).toBe('playing');
    // Value 5 is cut out; name another: no explosion because `done` is set.
    expect(done.missionData['cut-four']!.done).toBe(true);
    expect(why(done, 'p2', cut('p1:1:3', 8, 'p2:1:3'))).toBe('ok');
  });

  it('does not skip a player holding only wires of that value and red ones: theirs is the special action', () => {
    const state = four({ p1: [['3', '8']], p2: [['5', '5', '3.5']], p3: [['1', '5', '5']] });
    state.turn = 'p1';
    expect(plays(state, 'p2')).toBe(true);
    const next = play(state, 'p1', cut('p2:1:1', 3, 'p1:1:1'));
    // The cut failed (p2's wire is a 5); p2 is next and not skipped.
    expect(next.turn).toBe('p2');
    // The special action is theirs: it can name any 4 uncut wires, and is listed.
    expect(legalMoves(next, 'p2').some((m) => m.type === 'cut-four')).toBe(true);
    expect(why(next, 'p2', fourMove('p2:1:1', 'p2:1:2', 'p1:1:2', 'p3:1:1'))).toBe('ok');
  });
});

describe('mission 23: "Cut the 4 wires" (Q79)', () => {
  const hands = { p1: [['5', '5', '8']], p2: [['5', '5', '9', '2']], p3: [['1', '3']] };

  it('cuts the 4 wires of the value on any stands, the dial staying, the turn ending', () => {
    const state = four(hands);
    expect(why(state, 'p1', fourMove('p1:1:1', 'p1:1:2', 'p2:1:1', 'p2:1:2'))).toBe('ok');
    const done = play(state, 'p1', fourMove('p1:1:1', 'p1:1:2', 'p2:1:1', 'p2:1:2'));
    for (const wire of ['p1:1:1', 'p1:1:2'])
      expect(done.stands.p1![0]![Number(wire.slice(-1)) - 1]!.status).toBe('cut');
    expect(done.stands.p2![0]![0]!.status).toBe('cut');
    expect(done.stands.p2![0]![1]!.status).toBe('cut');
    expect(done.dial).toBe(state.dial);
    expect(done.turn).toBe('p2');
    expect(done.validated).toContain(5);
    expect(done.lastAction).toMatchObject({ type: 'cut-four', seat: 'p1', result: 'cut' });
    expect(done.phase).toBe('playing');
  });

  it('puts the cards left in the deck on the board, unlocked, each usable once', () => {
    const state = four(hands, 5, ['rewinder', 'post-it', 'general-radar']);
    const done = play(state, 'p1', fourMove('p1:1:1', 'p1:1:2', 'p2:1:1', 'p2:1:2'));
    expect(done.equipment.map((c) => c.id)).toEqual(['post-it', 'rewinder', 'general-radar']);
    expect(done.equipment.every((c) => c.unlocked && !c.used && c.usedBy === null)).toBe(true);
    expect(done.lastAction).toMatchObject({
      result: 'cut',
      added: ['rewinder', 'post-it', 'general-radar'],
    });
    expect(done.missionData['cut-four']).toMatchObject({ deck: 0, done: true });
    // Hidden before, public now: the cards are in `equipment`; the secret deck is empty.
    expect(done.missionSecret['cut-four']!.deck).toEqual([]);
    // Usable at once (Post-It on an own wire, by any seat).
    expect(why(done, 'p3', use('post-it', { wire: 'p3:1:1' }))).toBe('ok');
    const used = play(done, 'p3', use('post-it', { wire: 'p3:1:1' }));
    expect(why(used, 'p3', use('post-it', { wire: 'p3:1:2' }))).toBe('equipment-used');
  });

  it('puts nothing on the board when the deck is already empty', () => {
    const state = four(hands, 5, []);
    const done = play(state, 'p1', fourMove('p1:1:1', 'p1:1:2', 'p2:1:1', 'p2:1:2'));
    expect(done.equipment).toEqual([]);
    expect(done.lastAction).toMatchObject({ result: 'cut', added: [] });
  });

  it('may be made once only', () => {
    const state = four({ p1: [['5', '5', '8', '8']], p2: [['5', '5', '9', '9']] });
    const done = play(state, 'p1', fourMove('p1:1:1', 'p1:1:2', 'p2:1:1', 'p2:1:2'));
    expect(why(done, 'p2', fourMove('p1:1:3', 'p1:1:4', 'p2:1:3', 'p2:1:4'))).toBe(
      'four-wires-done',
    );
    expect(legalMoves(done, 'p2').some((m) => m.type === 'cut-four')).toBe(false);
  });

  it('explodes the bomb (`red-wire`) when any of the 4 wires is not of the value, saying nothing of which', () => {
    const state = four(hands);
    const done = play(state, 'p1', fourMove('p1:1:1', 'p1:1:2', 'p2:1:1', 'p2:1:3'));
    expect(done.ended).toEqual({ won: false, reason: 'red-wire' });
    expect(done.lastAction).toEqual({
      type: 'cut-four',
      seat: 'p1',
      wires: ['p1:1:1', 'p1:1:2', 'p2:1:1', 'p2:1:3'],
      result: 'red-wire',
    });
    // Nothing was cut, no dial move.
    expect(done.stands.p1![0]!.every((slot) => slot.status === 'uncut')).toBe(true);
    expect(done.dial).toBe(state.dial);
    // The same for a red wire among them.
    const red = four({ p1: [['5', '5', '8', '3.5']], p2: [['5', '5', '9']] });
    expect(play(red, 'p1', fourMove('p1:1:1', 'p1:1:2', 'p2:1:1', 'p1:1:4')).ended).toEqual({
      won: false,
      reason: 'red-wire',
    });
  });

  it('refuses a wrong count, a repeated wire, a missing wire, a cut wire, another turn', () => {
    const state = four({ p1: [['5', '5', '8', '5x']], p2: [['5', '5', '9']] });
    expect(why(state, 'p1', fourMove('p1:1:1', 'p1:1:2', 'p2:1:1') as never)).toBe('four-wires');
    expect(
      why(state, 'p1', {
        type: 'cut-four',
        wires: ['p1:1:1', 'p1:1:1', 'p2:1:1', 'p2:1:2'],
      } as never),
    ).toBe('same-wire');
    expect(why(state, 'p1', fourMove('p1:1:1', 'p1:1:2', 'p2:1:1', 'p9:9:9'))).toBe('no-such-wire');
    expect(why(state, 'p1', fourMove('p1:1:1', 'p1:1:2', 'p2:1:1', 'p1:1:4'))).toBe('already-cut');
    expect(why(state, 'p2', fourMove('p1:1:1', 'p1:1:2', 'p2:1:1', 'p2:1:2'))).toBe(
      'not-your-turn',
    );
  });

  it('is refused while another mission module waits, and in other missions', () => {
    const plain = prepared('m25', { p1: [['5', '5']], p2: [['5', '5']] });
    expect(why(plain, 'p1', fourMove('p1:1:1', 'p1:1:2', 'p2:1:1', 'p2:1:2'))).toBe(
      'not-in-mission',
    );
  });

  it('lists a sample: the seat`s own wires of the value first, never nothing for a lone action', () => {
    // p1 holds all 4 of the value: one move.
    const all = four({ p1: [['5', '5', '5', '5']], p2: [['1', '3']] });
    const moves = legalMoves(all, 'p1').filter((m) => m.type === 'cut-four');
    expect(moves).toEqual([fourMove('p1:1:1', 'p1:1:2', 'p1:1:3', 'p1:1:4')]);
    // The seat knows 3 (2 own + a teammate`s token): 1 missing wire, each teammate wire without a token.
    const known = four({ p1: [['5', '5', '8']], p2: [['1', '3', '5', '9']] });
    known.stands.p2![0]![2]!.info = 5;
    const sample = legalMoves(known, 'p1').filter((m) => m.type === 'cut-four');
    expect(sample.length).toBeGreaterThan(0);
    for (const move of sample) {
      expect(move).toMatchObject({ type: 'cut-four' });
      expect((move as { wires: string[] }).wires.slice(0, 3)).toEqual([
        'p1:1:1',
        'p1:1:2',
        'p2:1:3',
      ]);
    }
    // Every sampled move passes the move check.
    for (const move of sample) expect(why(known, 'p1', move)).toBe('ok');
    // With 2 unknown wires to find, all pairs of teammate wires without a token.
    const two = four({ p1: [['5', '5', '8']], p2: [['1', '3', '9']] });
    const pairs = legalMoves(two, 'p1').filter((m) => m.type === 'cut-four');
    expect(pairs).toHaveLength(3);
  });

  it('is open to a seat that holds only wires of the value, as its lone action', () => {
    const state = four({ p1: [['5', '5', '5', '5']], p2: [['1', '3']] });
    const moves = legalMoves(state, 'p1');
    expect(moves.some((m) => m.type === 'cut-four')).toBe(true);
    const done = play(
      state,
      'p1',
      moves.find((m) => m.type === 'cut-four')!,
    );
    expect(done.stands.p1![0]!.every((slot) => slot.status === 'cut')).toBe(true);
    expect(done.validated).toEqual([5]);
  });

  it('is checked on a seat`s view like on the state (the places only, never the values)', () => {
    const state = four(hands);
    const view = gameViewFor(state, 'p1');
    // Right or wrong makes no difference to the check: both are "ok" here.
    expect(why(view as never, 'p1', fourMove('p1:1:1', 'p1:1:2', 'p2:1:1', 'p2:1:2'))).toBe('ok');
    expect(why(view as never, 'p1', fourMove('p1:1:1', 'p1:1:2', 'p2:1:1', 'p2:1:3'))).toBe('ok');
    expect(missionDataFor(state, 'p2', 0)['cut-four']).toEqual(view.missionData['cut-four']);
  });
});

describe('mission 26: flipping Number cards (Q85)', () => {
  const hands = { p1: [['1', '2', '3']], p2: [['1', '2', '4']], p3: [['3', '4', '5']] };
  /** The cards of the values in play only (a hand-built position deals fewer than the 12). */
  const flip = (
    h: Parameters<typeof prepared>[1] = hands,
    patch: Partial<{ faceup: number[]; facedown: number[]; removed: number[] }> = {},
    state: Partial<GameState> = {},
  ) => {
    const position = prepared('m26', h, state);
    const data = position.missionData['flip-numbers']!;
    data.faceup = [...position.inPlay.blue];
    Object.assign(data, patch);
    return position;
  };

  it('starts with the 12 cards faceup, public', () => {
    const state = prepared('m26', hands);
    expect(state.missionData['flip-numbers']).toEqual({
      faceup: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      facedown: [],
      removed: [],
      opening: null,
    });
    expect(gameViewFor(state, 'p2').missionData['flip-numbers']).toEqual(
      state.missionData['flip-numbers'],
    );
  });

  it('flips the card of the value named in a Dual Cut, whether it succeeds or not', () => {
    const right = play(flip(), 'p1', cut('p2:1:1', 1, 'p1:1:1'));
    expect(right.missionData['flip-numbers']!.facedown).toEqual([1]);
    expect(right.missionData['flip-numbers']!.faceup).not.toContain(1);
    const wrong = play(flip(), 'p1', cut('p2:1:3', 2, 'p1:1:2'));
    expect(wrong.stands.p2![0]![2]!.info).toBe(4);
    expect(wrong.missionData['flip-numbers']!.facedown).toEqual([2]);
  });

  it('flips the card of a Solo Cut`s value, and removes it as its 4 wires are cut', () => {
    const state = flip({ p1: [['7', '7', '7x', '7x']], p2: [['1', '2']] });
    expect(state.missionData['flip-numbers']!.faceup).toEqual([1, 2, 7]);
    const done = play(state, 'p1', solo(7));
    // Flipped by the move, then out of the game with its 4 wires cut: facedown or not.
    expect(done.missionData['flip-numbers']!.removed).toEqual([7]);
    expect(done.missionData['flip-numbers']!.facedown).toEqual([]);
    expect(done.missionData['flip-numbers']!.faceup).toEqual([1, 2]);
  });

  it('flips both values named with the X or Y Ray', () => {
    const state = flip(hands, {}, { equipment: [card('x-or-y-ray')] });
    const done = play(
      state,
      'p1',
      cut('p2:1:1', 1, 'p1:1:1', { ray: { value: 3, own: 'p1:1:3' } }),
    );
    expect(done.missionData['flip-numbers']!.facedown).toEqual([1, 3]);
  });

  it('refuses a value whose card is facedown or removed, in every action that names a value', () => {
    const state = flip(hands, { faceup: [1, 4, 5], facedown: [2, 3] });
    expect(why(state, 'p1', cut('p2:1:3', 2, 'p1:1:2'))).toBe('number-facedown');
    expect(why(state, 'p1', cut('p2:1:3', 3, 'p1:1:3'))).toBe('number-facedown');
    expect(why(state, 'p1', cut('p2:1:1', 1, 'p1:1:1'))).toBe('ok');
    const lone = flip(
      { p1: [['2', '2', '2x', '2x']], p2: [['1']] },
      { faceup: [1], facedown: [2] },
    );
    expect(why(lone, 'p1', solo(2))).toBe('number-facedown');
    const ray = flip(
      hands,
      { faceup: [1, 4, 5], facedown: [2, 3] },
      { equipment: [card('x-or-y-ray')] },
    );
    expect(why(ray, 'p1', cut('p2:1:1', 1, 'p1:1:1', { ray: { value: 3, own: 'p1:1:3' } }))).toBe(
      'number-facedown',
    );
    // Removed cards are not faceup either.
    const gone = flip(hands, { faceup: [1, 4, 5], removed: [2, 3] });
    expect(why(gone, 'p1', cut('p2:1:3', 2, 'p1:1:2'))).toBe('ok');
  });

  it('turns every remaining card faceup when none is, before the next expert is looked for', () => {
    const state = flip(
      { p1: [['1', '2', '6']], p2: [['1', '3', '7']], p3: [['4', '5', '8']] },
      { faceup: [1], facedown: [2, 3, 4, 5, 6, 7, 8] },
    );
    const done = play(state, 'p1', cut('p2:1:1', 1, 'p1:1:1'));
    const data = done.missionData['flip-numbers']!;
    // The 1 was flipped by this cut, so no card is faceup: all come back, the 1 included.
    expect(data.faceup).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(data.facedown).toEqual([]);
    expect(data.opening).toMatchObject({ turn: 'p2', returned: true, skipped: [] });
    expect(done.turn).toBe('p2');
  });

  it('skips an expert with no wire of a visible number: no card flipped, no dial move', () => {
    // Only 1 and 5 are faceup: p1 names the 1 (failing on p3's 5), leaving only the 5 visible.
    const state = flip(
      { p1: [['1', '2', '6']], p2: [['1x', '3', '7']], p3: [['4', '5', '8']] },
      { faceup: [1, 5], facedown: [2, 3, 4, 6, 7, 8] },
    );
    expect(plays(state, 'p2')).toBe(false);
    const done = play(state, 'p1', cut('p3:1:2', 1, 'p1:1:1'));
    expect(done.lastAction).toMatchObject({ result: 'info' });
    expect(done.turn).toBe('p3');
    expect(done.missionData['flip-numbers']!.opening).toMatchObject({
      turn: 'p3',
      returned: false,
      skipped: ['p2'],
    });
    // The failure of p1's cut moved the dial once; skipping p2 moved nothing and flipped nothing.
    expect(done.dial).toBe(state.dial + 1);
    expect(done.missionData['flip-numbers']).toMatchObject({
      faceup: [5],
      facedown: [1, 2, 3, 4, 6, 7, 8],
    });
  });

  it('does not skip an expert whose uncut wires are all red: they reveal them', () => {
    const state = flip(
      { p1: [['1', '2', '6']], p2: [['3.5']], p3: [['1', '5', '8']] },
      { faceup: [1], facedown: [2, 5, 6, 8] },
    );
    expect(plays(state, 'p2')).toBe(true);
    const done = play(state, 'p1', cut('p3:1:1', 1, 'p1:1:1'));
    expect(done.turn).toBe('p2');
    expect(legalMoves(done, 'p2').some((m) => m.type === 'reveal-red')).toBe(true);
    const revealed = play(done, 'p2', { type: 'reveal-red' });
    expect(revealed.stands.p2![0]![0]!.status).toBe('revealed');
    expect(revealed.dial).toBe(state.dial);
  });

  it('lets Reveal Your Red Wires through with no card flipped, and General Radar name any value', () => {
    const state = flip(
      { p1: [['3.5', '4.5']], p2: [['1', '2']] },
      { faceup: [1], facedown: [2] },
      { equipment: [card('general-radar')] },
    );
    expect(why(state, 'p1', { type: 'reveal-red' })).toBe('ok');
    const radar = play(state, 'p1', use('general-radar', { value: 2 }));
    expect(radar.missionData['flip-numbers']).toMatchObject({ faceup: [1], facedown: [2] });
    const revealed = play(state, 'p1', { type: 'reveal-red' });
    expect(revealed.missionData['flip-numbers']).toMatchObject({ faceup: [1], facedown: [2] });
  });

  it('makes the Coffee Mug refuse an expert who cannot act', () => {
    const state = flip(
      { p1: [['1', '2', '6']], p2: [['3', '7']], p3: [['1', '5', '8']] },
      { faceup: [1], facedown: [2, 3, 5, 6, 7, 8] },
      { equipment: [card('coffee-mug')] },
    );
    expect(why(state, 'p1', use('coffee-mug', { next: 'p2' }))).toBe('cannot-play');
    expect(why(state, 'p1', use('coffee-mug', { next: 'p3' }))).toBe('ok');
  });

  it('skips the active expert who lost their last visible number to the Walkie-Talkies', () => {
    const state = flip(
      { p1: [['1', '2']], p2: [['3', '5']], p3: [['1', '4']] },
      { faceup: [1, 5], facedown: [2, 3, 4] },
      { equipment: [card('walkie-talkies')] },
    );
    const asked = play(state, 'p1', use('walkie-talkies', { give: 'p1:1:1', with: 'p2' }));
    const done = play(asked, 'p2', { type: 'choose-swap', wire: 'p2:1:1' });
    // p1 now holds 2 and 3, neither visible: the turn goes to the next expert who can play.
    expect(done.turn).not.toBe('p1');
    expect(done.dial).toBe(state.dial);
  });
});

describe('mission 28: Captain Careless (Q87)', () => {
  const hands = {
    p1: [['3', '5', '8', '2.1']],
    p2: [['3', '6', '9', '2.1']],
    p3: [['1', '5', '8', '3.5']],
  };
  const rich = () =>
    prepared('m28', hands, {
      equipment: [
        card('triple-detector'),
        card('post-it'),
        card('super-detector'),
        card('general-radar'),
        card('stabilizer'),
        card('x-or-y-ray'),
        card('walkie-talkies'),
        card('coffee-mug'),
        card('rewinder'),
        card('label-equal'),
        card('label-not-equal'),
      ],
    });

  it('has Captain Careless on the Captain card: role public, no personal equipment', () => {
    const state = rich();
    expect(state.characters.p1).toMatchObject({
      captain: true,
      equipment: 'none',
      role: 'careless',
    });
    expect(state.characters.p2).toMatchObject({ equipment: 'double-detector' });
    expect(state.characters.p2!.role).toBeUndefined();
    for (const seat of ['p2', 'p3'] as const) {
      expect(gameViewFor(state, seat).characters.p1!.role).toBe('careless');
    }
  });

  it('explodes the bomb with `careless` when their Dual Cut fails: no token, no dial move', () => {
    const state = rich();
    const done = play(state, 'p1', cut('p2:1:2', 3, 'p1:1:1'));
    expect(done.ended).toEqual({ won: false, reason: 'careless' });
    expect(done.lastAction).toMatchObject({ type: 'dual-cut', result: 'careless' });
    expect(done.stands.p2![0]!.every((slot) => slot.info === null)).toBe(true);
    expect(done.dial).toBe(state.dial);
  });

  it('explodes for a wrong "yellow" too', () => {
    const done = play(rich(), 'p1', cut('p2:1:2', 'yellow', 'p1:1:4'));
    expect(done.ended).toEqual({ won: false, reason: 'careless' });
  });

  it('lets a right Dual Cut go on', () => {
    const done = play(rich(), 'p1', cut('p2:1:1', 3, 'p1:1:1'));
    expect(done.phase).toBe('playing');
    expect(done.stands.p2![0]![0]!.status).toBe('cut');
  });

  it('stays a red-wire explosion when pointing only at red', () => {
    const done = play(rich(), 'p1', cut('p3:1:4', 3, 'p1:1:1'));
    expect(done.ended).toEqual({ won: false, reason: 'red-wire' });
  });

  it('refuses every Equipment card from Captain Careless, on their turn or not', () => {
    const state = rich();
    const moves = [
      use('post-it', { wire: 'p1:1:1' }),
      use('stabilizer'),
      use('general-radar', { value: 3 }),
      use('walkie-talkies', { give: 'p1:1:1', with: 'p2' }),
      use('coffee-mug', { next: 'p2' }),
      use('label-equal', { wires: ['p1:1:1', 'p1:1:2'] }),
      use('label-not-equal', { wires: ['p1:1:1', 'p1:1:2'] }),
      use('rewinder'),
    ];
    for (const move of moves)
      expect(why(state, 'p1', move), JSON.stringify(move)).toBe('careless-no-equipment');
    // Not on their turn either (any-time cards).
    const theirs = { ...rich(), turn: 'p2' as const };
    for (const move of [moves[0]!, moves[2]!, moves[3]!, moves[5]!]) {
      expect(why(theirs, 'p1', move), JSON.stringify(move)).toBe('careless-no-equipment');
    }
    // The other experts use them as usual.
    expect(why(theirs, 'p2', use('post-it', { wire: 'p2:1:1' }))).toBe('ok');
    expect(why(state, 'p2', use('post-it', { wire: 'p2:1:1' }))).toBe('ok');
  });

  it('refuses every card of a Dual Cut: the detectors, the Ray and the Double Detector', () => {
    const state = rich();
    expect(
      why(
        state,
        'p1',
        cut('p2:1:1', 3, 'p1:1:1', { detector: 'triple', second: 'p2:1:2', third: 'p2:1:3' }),
      ),
    ).toBe('careless-no-equipment');
    expect(why(state, 'p1', cut('p2:1:1', 3, 'p1:1:1', { detector: 'super' }))).toBe(
      'careless-no-equipment',
    );
    expect(why(state, 'p1', cut('p2:1:1', 3, 'p1:1:1', { ray: { value: 5, own: 'p1:1:2' } }))).toBe(
      'careless-no-equipment',
    );
    expect(
      why(state, 'p1', cut('p2:1:1', 3, 'p1:1:1', { detector: 'double', second: 'p2:1:2' })),
    ).toBe('careless-no-equipment');
  });

  it('never lists an Equipment or detector move for Captain Careless', () => {
    const moves = legalMoves(rich(), 'p1');
    expect(moves.some((m) => m.type === 'use-equipment')).toBe(false);
    expect(moves.some((m) => m.type === 'dual-cut' && (m.detector || m.ray))).toBe(false);
    expect(moves.some((m) => m.type === 'dual-cut')).toBe(true);
    // Another expert keeps them.
    const other = { ...rich(), turn: 'p2' as const };
    expect(
      legalMoves(other, 'p2').some((m) => m.type === 'dual-cut' && m.detector === 'double'),
    ).toBe(true);
  });

  it('lets teammates involve them: Walkie-Talkies, General Radar, a detector, the Coffee Mug', () => {
    const state = { ...rich(), turn: 'p2' as const };
    // Walkie-Talkies with Captain Careless.
    const asked = play(state, 'p2', use('walkie-talkies', { give: 'p2:1:1', with: 'p1' }));
    expect(asked.pending).toMatchObject({ seat: 'p1', prompt: 'choose-swap' });
    // Captain Careless answers the swap (not an Equipment use of their own).
    expect(why(asked, 'p1', { type: 'choose-swap', wire: 'p1:1:2' })).toBe('ok');
    // General Radar counts their wires.
    const radar = play(state, 'p2', use('general-radar', { value: 5 }));
    expect(radar.equipmentLog.at(-1)).toMatchObject({
      card: 'general-radar',
      answers: { p1: [true] },
    });
    // A detector pointed at their wires, even failing: an ordinary token (the teammate failing is not careless).
    const detector = play(
      state,
      'p2',
      cut('p1:1:2', 9, 'p2:1:3', { detector: 'triple', second: 'p1:1:3', third: 'p1:1:4' }),
    );
    expect(detector.pending).toMatchObject({ seat: 'p1', prompt: 'choose-info' });
    // The Coffee Mug names them as the next player.
    expect(why(state, 'p2', use('coffee-mug', { next: 'p1' }))).toBe('ok');
    // Another expert's failed cut is not careless.
    const failed = play(state, 'p2', cut('p1:1:3', 6, 'p2:1:2'));
    expect(failed.ended).toBeNull();
    expect(failed.stands.p1![0]![2]!.info).toBe(8);
  });

  it('refuses Emergency Batteries on their card, since it is in the box', () => {
    const state = { ...rich(), equipment: [card('emergency-batteries')], turn: 'p2' as const };
    state.characters.p2!.used = true;
    expect(why(state, 'p2', use('emergency-batteries', { characters: ['p1'] }))).toBe(
      'no-detector',
    );
    expect(why(state, 'p2', use('emergency-batteries', { characters: ['p2'] }))).toBe('ok');
  });

  it('lets False Bottom play itself when their cut unlocks it', () => {
    const state = prepared(
      'm28',
      {
        p1: [['3', '2.1', '4.1']],
        p2: [['3', '2.1', '4.1', '9']],
      },
      {
        equipment: [
          { ...card('rewinder'), unlocked: false },
          { id: 'false-bottom', unlocked: false, used: false, usedBy: null },
        ],
        equipmentDeck: ['post-it', 'stabilizer'],
      },
    );
    const done = play(state, 'p1', cut('p2:1:2', 'yellow', 'p1:1:2'));
    expect(done.equipment.find((c) => c.id === 'false-bottom')!.used).toBe(true);
    expect(done.equipment.map((c) => c.id)).toContain('post-it');
    expect(done.phase).toBe('playing');
  });
});

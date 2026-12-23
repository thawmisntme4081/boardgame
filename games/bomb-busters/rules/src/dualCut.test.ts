import { describe, expect, it } from 'vitest';
import { checkDualCut } from './dualCut';
import { applyMove, checkMove, type DualCutMove } from './moves';
import { board } from './test-utils';
import { dialStart, type GameState, type SeatId, type WireId } from './types';

const dual = (target: string, value: DualCutMove['value'], own: string): DualCutMove => ({
  type: 'dual-cut',
  target: target as WireId,
  value,
  own: own as WireId,
});
const reason = (state: GameState, seat: SeatId, move: DualCutMove) => {
  const result = checkDualCut(state, seat, move);
  return result.ok ? 'ok' : result.reason;
};

describe('Dual Cut: checks', () => {
  const state = board({
    p1: [
      ['3', '5'],
      ['3', '3.5'],
    ],
    p2: [['3', '4.1', '4.5', '5x']],
    p3: [['7']],
  });

  it('is legal on a teammate wire, naming a value held, cutting an own wire of it', () => {
    expect(reason(state, 'p1', dual('p2:1:1', 3, 'p1:1:1'))).toBe('ok');
    // The own wire may be on either stand, any of the identical ones.
    expect(reason(state, 'p1', dual('p2:1:1', 3, 'p1:2:1'))).toBe('ok');
  });

  it('gives each refusal its code', () => {
    expect(reason(state, 'p2', dual('p1:1:1', 3, 'p2:1:1'))).toBe('not-your-turn');
    expect(reason(state, 'p1', dual('p1:1:2', 3, 'p1:1:1'))).toBe('not-a-teammate');
    expect(reason(state, 'p1', dual('p2:1:4', 5, 'p1:1:2'))).toBe('already-cut');
    expect(reason(state, 'p1', dual('p2:1:1', 9, 'p1:1:1'))).toBe('value-not-in-hand');
    expect(reason(state, 'p1', dual('p2:1:1', 'red', 'p1:2:2'))).toBe('cannot-name-red');
    expect(reason(state, 'p1', dual('p2:1:1', 13 as never, 'p1:1:1'))).toBe('bad-value');
    expect(reason(state, 'p1', dual('p9:1:1', 3, 'p1:1:1'))).toBe('no-such-wire');
    expect(reason(state, 'p1', dual('p2:3:1', 3, 'p1:1:1'))).toBe('no-such-wire');
    expect(reason(state, 'p1', dual('p2:1:1', 3, 'p1:9:1'))).toBe('no-such-wire');
    expect(reason(state, 'p1', dual('p2:1:1', 3, 'p3:1:1'))).toBe('not-your-wire');
    expect(reason(state, 'p1', dual('p2:1:1', 3, 'p1:1:2'))).toBe('wrong-own-wire');
    expect(reason(state, 'p1', dual('p2:1:1', 3, 'p1:2:2'))).toBe('wrong-own-wire');
    // A teammate that is not seated is no wire at all.
    expect(reason(state, 'p1', dual('p4:1:1', 3, 'p1:1:1'))).toBe('no-such-wire');
  });

  it('refuses an own wire already cut and everything once over or before play', () => {
    const cutOwn = board({ p1: [['3x', '3']], p2: [['3']] });
    expect(reason(cutOwn, 'p1', dual('p2:1:1', 3, 'p1:1:1'))).toBe('already-cut');
    expect(reason(cutOwn, 'p1', dual('p2:1:1', 3, 'p1:1:2'))).toBe('ok');
    const over = board({ p1: [['3']], p2: [['3']] }, { phase: 'over' });
    expect(reason(over, 'p1', dual('p2:1:1', 3, 'p1:1:1'))).toBe('game-over');
    const info = board({ p1: [['3']], p2: [['3']] }, { phase: 'info' });
    expect(reason(info, 'p1', dual('p2:1:1', 3, 'p1:1:1'))).toBe('not-playing');
    expect(checkMove(over, 'p1', dual('p2:1:1', 3, 'p1:1:1'))).toEqual({
      ok: false,
      reason: 'game-over',
    });
    expect(checkMove(state, 'p5', dual('p2:1:1', 3, 'p1:1:1'))).toEqual({
      ok: false,
      reason: 'not-seated',
    });
  });

  it('may point at a wire that has an Info token', () => {
    const marked = board({ p1: [['3']], p2: [['3', '8']] });
    marked.stands.p2![0]![0]!.info = 3;
    expect(reason(marked, 'p1', dual('p2:1:1', 3, 'p1:1:1'))).toBe('ok');
  });

  it('may name yellow with a yellow wire, and not without one', () => {
    const yellow = board({ p1: [['3', '4.1']], p2: [['5', '6.1']] });
    expect(reason(yellow, 'p1', dual('p2:1:2', 'yellow', 'p1:1:2'))).toBe('ok');
    expect(reason(yellow, 'p1', dual('p2:1:2', 'yellow', 'p1:1:1'))).toBe('wrong-own-wire');
    const none = board({ p1: [['3']], p2: [['6.1']] });
    expect(reason(none, 'p1', dual('p2:1:1', 'yellow', 'p1:1:1'))).toBe('value-not-in-hand');
  });
});

describe('Dual Cut: success', () => {
  it('cuts both wires at their places, keeps the dial and passes the turn', () => {
    const state = board({ p1: [['3', '5'], ['8']], p2: [['3', '9']], p3: [['3', '4']] });
    const next = applyMove(state, 'p1', dual('p3:1:1', 3, 'p1:1:1'));
    expect(next.stands.p1![0]![0]!.status).toBe('cut');
    expect(next.stands.p3![0]![0]!.status).toBe('cut');
    expect(next.stands.p1![0]![1]!.status).toBe('uncut');
    expect(next.stands.p2![0]![0]!.status).toBe('uncut');
    expect(next.dial).toBe(dialStart(3));
    expect(next.turn).toBe('p2');
    expect(next.lastAction).toEqual({
      type: 'dual-cut',
      seat: 'p1',
      target: 'p3:1:1',
      value: 3,
      result: 'cut',
      own: 'p1:1:1',
    });
    // The input state is never changed.
    expect(state.stands.p1![0]![0]!.status).toBe('uncut');
  });

  it('cuts the chosen own wire among identical ones (second stand)', () => {
    const state = board({ p1: [['3'], ['3', '8']], p2: [['3']] });
    const next = applyMove(state, 'p1', dual('p2:1:1', 3, 'p1:2:1'));
    expect(next.stands.p1![0]![0]!.status).toBe('uncut');
    expect(next.stands.p1![1]![0]!.status).toBe('cut');
  });

  it('cuts yellow wires and gives a Validation token for the 4th blue wire', () => {
    const yellow = board({ p1: [['3.1', '8']], p2: [['5.1', '2']] });
    const next = applyMove(yellow, 'p1', dual('p2:1:1', 'yellow', 'p1:1:1'));
    expect(next.stands.p1![0]![0]!.status).toBe('cut');
    expect(next.stands.p2![0]![0]!.status).toBe('cut');
    const fourth = board({ p1: [['6x', '6x', '6']], p2: [['6', '7']] });
    expect(fourth.validated).toEqual([]);
    const done = applyMove(fourth, 'p1', dual('p2:1:1', 6, 'p1:1:3'));
    expect(done.validated).toEqual([6]);
  });
});

describe('Dual Cut: failure', () => {
  it('on a blue wire moves the dial one section and places an Info token with its value', () => {
    const state = board({ p1: [['3', '5']], p2: [['7', '9']], p3: [['2']] });
    const next = applyMove(state, 'p1', dual('p2:1:1', 3, 'p1:1:1'));
    expect(next.dial).toBe(dialStart(3) + 1);
    expect(next.stands.p2![0]![0]!.info).toBe(7);
    expect(next.stands.p2![0]![0]!.status).toBe('uncut');
    expect(next.stands.p1![0]![0]!.status).toBe('uncut');
    expect(next.phase).toBe('playing');
    expect(next.turn).toBe('p2');
    expect(next.lastAction).toEqual({
      type: 'dual-cut',
      seat: 'p1',
      target: 'p2:1:1',
      value: 3,
      result: 'info',
    });
  });

  it('on a yellow wire places a yellow token', () => {
    const state = board({ p1: [['3']], p2: [['4.1']], p3: [['2']] });
    const next = applyMove(state, 'p1', dual('p2:1:1', 3, 'p1:1:1'));
    expect(next.stands.p2![0]![0]!.info).toBe('yellow');
    expect(next.dial).toBe(dialStart(3) + 1);
  });

  it('on a red wire explodes the bomb at once, with the dial unchanged', () => {
    const state = board({ p1: [['3']], p2: [['4.5']], p3: [['2']] });
    const next = applyMove(state, 'p1', dual('p2:1:1', 3, 'p1:1:1'));
    expect(next.phase).toBe('over');
    expect(next.ended).toEqual({ won: false, reason: 'red-wire' });
    expect(next.dial).toBe(dialStart(3));
    expect(next.stands.p2![0]![0]!.info).toBeNull();
    expect(next.lastAction).toMatchObject({ result: 'red-wire' });
  });

  it('naming yellow on a blue wire is a failure with that wire`s number as the token', () => {
    const state = board({ p1: [['3.1']], p2: [['7']], p3: [['2']] });
    const next = applyMove(state, 'p1', dual('p2:1:1', 'yellow', 'p1:1:1'));
    expect(next.stands.p2![0]![0]!.info).toBe(7);
  });

  it.each([2, 3, 4, 5])(
    'with %i players the Nth mistake loses the mission and places no token',
    (players) => {
      const seats = (['p1', 'p2', 'p3', 'p4', 'p5'] as const).slice(0, players);
      // Everyone holds 1, 2 and 3; naming "1" at someone's "2" is always a mistake.
      const hands = Object.fromEntries(seats.map((s) => [s, [['1', '2', '3']]]));
      let state = board(hands);
      for (let mistake = 1; mistake <= players; mistake++) {
        const seat = state.turn!;
        const other = seats[(seats.indexOf(seat) + 1) % players]!;
        const tokensBefore = seats
          .flatMap((s) => state.stands[s]![0]!)
          .filter((w) => w.info !== null).length;
        state = applyMove(state, seat, dual(`${other}:1:2`, 1, `${seat}:1:1`));
        const tokens = seats
          .flatMap((s) => state.stands[s]![0]!)
          .filter((w) => w.info !== null).length;
        if (mistake < players) {
          expect(state.phase).toBe('playing');
          expect(state.dial).toBe(dialStart(players) + mistake);
          expect(tokens).toBe(tokensBefore + 1);
        } else {
          expect(state.phase).toBe('over');
          expect(state.ended).toEqual({ won: false, reason: 'detonator' });
          expect(tokens).toBe(tokensBefore);
          expect(state.lastAction).toMatchObject({ result: 'detonator' });
        }
      }
    },
  );

  it('with 2 players: the 1st mistake reaches the empty section, the 2nd loses', () => {
    let state = board({ p1: [['1', '2']], p2: [['1', '2']] });
    expect(state.dial).toBe(3);
    state = applyMove(state, 'p1', dual('p2:1:2', 1, 'p1:1:1'));
    expect(state.dial).toBe(4);
    state = applyMove(state, 'p2', dual('p1:1:2', 1, 'p2:1:1'));
    expect(state.ended).toEqual({ won: false, reason: 'detonator' });
  });
});

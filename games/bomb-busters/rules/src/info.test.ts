import { describe, expect, it } from 'vitest';
import { checkPlaceInfo, startInfo } from './info';
import { legalMoves } from './legal';
import { applyMove } from './moves';
import { createGame } from './setup';
import { board } from './test-utils';
import { SEATS, type GameState, type SeatId } from './types';

describe('the setup Info tokens', () => {
  it('go from the Captain clockwise, one per player, then play starts with the Captain', () => {
    for (const players of [2, 3, 4, 5]) {
      for (const captain of SEATS.slice(0, players)) {
        let game: GameState = createGame({ seats: SEATS.slice(0, players), seed: 9, captain });
        const order: SeatId[] = [];
        while (game.phase === 'info') {
          order.push(game.turn!);
          game = applyMove(game, game.turn!, legalMoves(game, game.turn!)[0]!);
        }
        const start = SEATS.slice(0, players).indexOf(captain);
        expect(order).toEqual(SEATS.slice(0, players).map((_, i) => SEATS[(start + i) % players]));
        expect(game.phase).toBe('playing');
        expect(game.turn).toBe(captain);
        // One token per player, even with two stands, each showing its wire's value.
        const tokens = game.seats
          .flatMap((s) => game.stands[s]!.flat())
          .filter((s) => s.info !== null);
        expect(tokens).toHaveLength(players);
        for (const slot of tokens) expect(slot.info).toBe(Number(slot.face));
      }
    }
  });

  it('accepts only the seat in turn, its own uncut blue wire', () => {
    const game = board({ p1: [['3', '4.5', '5.1']], p2: [['3']] }, { phase: 'info' });
    const check = (seat: SeatId, wire: string) =>
      checkPlaceInfo(game, seat, { type: 'place-info', wire: wire as never });
    expect(check('p1', 'p1:1:1').ok).toBe(true);
    expect(check('p2', 'p2:1:1')).toEqual({ ok: false, reason: 'not-your-turn' });
    expect(check('p1', 'p2:1:1')).toEqual({ ok: false, reason: 'not-your-wire' });
    expect(check('p1', 'p1:1:2')).toEqual({ ok: false, reason: 'not-blue' });
    expect(check('p1', 'p1:1:3')).toEqual({ ok: false, reason: 'not-blue' });
    expect(check('p1', 'p1:2:1')).toEqual({ ok: false, reason: 'no-such-wire' });
    expect(
      checkPlaceInfo({ ...game, phase: 'playing' }, 'p1', { type: 'place-info', wire: 'p1:1:1' }),
    ).toEqual({ ok: false, reason: 'not-info-phase' });
  });

  it('skips a player with no blue wire, even the Captain', () => {
    const hands = { p1: [['2.5']], p2: [['4']], p3: [['6'], ['7']] };
    const game = startInfo(board(hands, { phase: 'info' }));
    expect(game.phase).toBe('info');
    expect(game.turn).toBe('p2');
    const next = applyMove(game, 'p2', { type: 'place-info', wire: 'p2:1:1' });
    expect(next.turn).toBe('p3');
    const last = applyMove(next, 'p3', { type: 'place-info', wire: 'p3:2:1' });
    // Back to play: the Captain has only a red wire, and can act.
    expect(last.phase).toBe('playing');
    expect(last.turn).toBe('p1');
    expect(last.stands.p3![0]![0]!.info).toBeNull();
    expect(last.stands.p3![1]![0]!.info).toBe(7);
  });

  it('goes straight to play when nobody has a blue wire', () => {
    const game = startInfo(board({ p1: [['2.5']], p2: [['3.1']] }, { phase: 'info' }));
    expect(game.phase).toBe('playing');
  });

  it('never sets a yellow token', () => {
    const game = board({ p1: [['3.1', '5']], p2: [['2']] }, { phase: 'info' });
    expect(
      applyMove(game, 'p1', { type: 'place-info', wire: 'p1:1:2' }).stands.p1![0]![1]!.info,
    ).toBe(5);
    expect(() => applyMove(game, 'p1', { type: 'place-info', wire: 'p1:1:1' })).toThrow();
  });
});

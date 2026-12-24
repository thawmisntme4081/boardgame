// Mission 10's "Snip!" (Bomb Busters 07; Q31, Q32, Q34): turns in any order, claimed with a move;
// the first one the server receives wins, a later one is refused cleanly.
import { describe, expect, it } from 'vitest';
import { bombBusters } from './definition';
import { legalMoves } from './legal';
import { checkSnip } from './missions/snip';
import type { BombBustersMove } from './moves';
import { built, play, start, why } from './test-utils';
import type { Hands } from './test-utils';
import type { BoardEquipment } from './equipment';
import type { GameState, SeatId } from './types';
import { gameViewFor } from './views';

const snip: BombBustersMove = { type: 'snip' };
const cut = (target: string, value: number, own: string): BombBustersMove =>
  ({ type: 'dual-cut', target, value, own }) as never;

/** Mission 10, nobody active, `last` played the last turn. */
const idle = (hands: Hands, last: SeatId | null = null, patch: Partial<GameState> = {}) =>
  built('m10', hands, {
    turn: null,
    missionData: {
      snip: { last },
      timer: { lengthMs: 900_000, leftMs: 900_000, running: false },
    },
    missionSecret: { timer: { deadline: null } },
    ...patch,
  });
const hands: Hands = {
  p1: [['1', '2']],
  p2: [['1', '2']],
  p3: [['1', '2']],
};

describe('after the setup tokens and after each turn nobody is active', () => {
  it('starts play with no turn seat, the Captain does not play first', () => {
    for (const players of [2, 3, 4, 5]) {
      for (let seed = 1; seed <= 6; seed++) {
        const state = start('m10', players, seed);
        expect(state.phase).toBe('playing');
        expect(state.turn).toBeNull();
        expect(state.missionData.snip).toEqual({ last: null });
        // Every expert who may press it is an actor, as a turn.
        const actors = bombBusters.actors(state);
        expect(actors.length).toBeGreaterThan(0);
        expect(actors.every((a) => a.kind === 'turn')).toBe(true);
        for (const { seat } of actors) expect(checkSnip(state, seat as SeatId).ok).toBe(true);
      }
    }
  });

  it('is null again after a cut, and remembers who played', () => {
    let state = idle(hands);
    state = play(state, 'p1', snip);
    expect(state.turn).toBe('p1');
    state = play(state, 'p1', cut('p2:1:1', 1, 'p1:1:1'));
    expect(state.turn).toBeNull();
    expect(state.missionData.snip).toEqual({ last: 'p1' });
    expect(state.phase).toBe('playing');
  });

  it('refuses every action before someone snipped', () => {
    const state = idle(hands);
    expect(why(state, 'p1', cut('p2:1:1', 1, 'p1:1:1'))).toBe('no-active-player');
    expect(why(state, 'p1', { type: 'solo-cut', value: 1 })).toBe('no-active-player');
    expect(why(state, 'p1', { type: 'reveal-red' })).toBe('no-active-player');
  });
});

describe('the first Snip! wins', () => {
  it('makes its sender the active player, and refuses the next one with `turn-taken`', () => {
    const state = idle(hands);
    expect(why(state, 'p2', snip)).toBe('ok');
    const first = play(state, 'p2', snip);
    expect(first.turn).toBe('p2');
    expect(why(first, 'p1', snip)).toBe('turn-taken');
    expect(why(first, 'p3', snip)).toBe('turn-taken');
    // Same sender twice: also refused, nothing changes.
    expect(why(first, 'p2', snip)).toBe('turn-taken');
  });

  it('through the engine: the second Snip! of a race is refused, the state does not change', () => {
    const state = idle(hands);
    const first = bombBusters.apply(state, snip as never, { by: 'p3', at: 1 });
    expect(bombBusters.validate(first, snip as never, { by: 'p1', at: 1 })).toEqual({
      ok: false,
      reason: 'turn-taken',
    });
    expect(() => bombBusters.apply(first, snip as never, { by: 'p1', at: 1 })).toThrow(
      'turn-taken',
    );
    expect((first as GameState).turn).toBe('p3');
    // The platform's `actors` then names only the active expert.
    expect(bombBusters.actors(first)).toEqual([{ seat: 'p3', kind: 'turn' }]);
  });

  it('is in the move schema', () => {
    expect(bombBusters.moveSchema.safeParse({ type: 'snip' }).success).toBe(true);
  });
});

describe('who may press Snip!', () => {
  it('not a seat that was given up (held)', () => {
    const state = idle(hands, null, { held: ['p2'] });
    expect(why(state, 'p2', snip)).toBe('seat-held');
    expect(bombBusters.actors(state).map((a) => a.seat)).toEqual(['p1', 'p3']);
  });

  it('not an expert with no wire, nor one with no allowed action', () => {
    const state = idle({ p1: [['1', '1x']], p2: [['2', '2x']], p3: [['1x', '1x']] });
    expect(why(state, 'p3', snip)).toBe('no-wires');
    // p1 holds wires, but the others hold none that it could point at: no Dual Cut, no Solo Cut.
    const alone = idle({ p1: [['1']], p2: [['2x']] });
    expect(why(alone, 'p1', snip)).toBe('no-action');
  });

  it('not the expert who just played with 3 or more players, unless nobody else can play', () => {
    const state = idle(hands, 'p2');
    expect(why(state, 'p2', snip)).toBe('just-played');
    expect(why(state, 'p1', snip)).toBe('ok');
    expect(bombBusters.actors(state).map((a) => a.seat)).toEqual(['p1', 'p3']);
    // The only expert left that can play: they go again.
    const last = idle({ p1: [['1', '2']], p2: [['1', '2']], p3: [['1x', '1x']] }, 'p3');
    expect(why(last, 'p1', snip)).toBe('ok');
    const lone = idle({ p1: [['1', '2']], p2: [['1x']], p3: [['2x']] }, 'p1');
    // p1 played last, the others hold no wire: p1 may go again (here without any action: refused).
    expect(why(lone, 'p1', snip)).toBe('no-action');
    const onlyOne = idle({ p1: [['1', '1', '1', '1']], p2: [['2x']], p3: [['3x']] }, 'p1');
    expect(why(onlyOne, 'p1', snip)).toBe('ok');
  });

  it('with 2 players the expert who just played may take the next turn too', () => {
    const state = idle({ p1: [['1', '2']], p2: [['1', '2']] }, 'p1');
    expect(why(state, 'p1', snip)).toBe('ok');
    expect(why(state, 'p2', snip)).toBe('ok');
  });

  it('not while a teammate`s answer is pending, nor when the mission is over', () => {
    const state = play(idle({ p1: [['1', '2']], p2: [['3', '4']], p3: [['1', '2']] }), 'p1', snip);
    const pointed = play(state, 'p1', {
      ...cut('p2:1:1', 1, 'p1:1:1'),
      detector: 'double',
      second: 'p2:1:2',
    } as never);
    expect(pointed.pending).not.toBeNull();
    // `turn` is p1 and a detector waits: only the teammate may act.
    expect(why(pointed, 'p3', snip)).toBe('answer-first');
    expect(why({ ...idle(hands), phase: 'over' }, 'p1', snip)).toBe('game-over');
  });

  it('lists Snip! among the legal moves of eligible seats only, from a view too', () => {
    const state = idle(hands, 'p2', { held: ['p3'] });
    for (const seat of ['p1', 'p2', 'p3'] as const) {
      const listed = legalMoves(gameViewFor(state, seat), seat).some((m) => m.type === 'snip');
      expect([seat, listed]).toEqual([seat, seat === 'p1']);
    }
  });
});

describe('the turn`s Equipment after a Snip!', () => {
  const stabilizer: BoardEquipment = {
    id: 'stabilizer',
    unlocked: true,
    used: false,
    usedBy: null,
  };
  const rewinder: BoardEquipment = { id: 'rewinder', unlocked: true, used: false, usedBy: null };
  const use = (card: string): BombBustersMove =>
    ({ type: 'use-equipment', card, params: {} }) as never;

  it('works once a player has snipped: the Stabilizer before the action', () => {
    const state = idle(hands, null, { equipment: [stabilizer] });
    // Nobody is active: a `start-of-turn` card is not anybody's.
    expect(why(state, 'p1', use('stabilizer'))).toBe('not-your-turn');
    const snipped = play(state, 'p1', snip);
    expect(why(snipped, 'p1', use('stabilizer'))).toBe('ok');
    expect(why(snipped, 'p2', use('stabilizer'))).toBe('not-your-turn');
    const armed = play(snipped, 'p1', use('stabilizer'));
    expect(armed.stabilized).toBe(true);
    // It lapses with the turn.
    expect(play(armed, 'p1', cut('p2:1:1', 1, 'p1:1:1')).stabilized).toBe(false);
  });

  it('lets an `any-time` card be used by anyone while nobody is active', () => {
    const state = idle(hands, null, { equipment: [rewinder], dial: 3 });
    expect(why(state, 'p2', use('rewinder'))).toBe('ok');
    expect(play(state, 'p2', use('rewinder')).turn).toBeNull();
  });
});

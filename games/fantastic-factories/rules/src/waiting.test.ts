// The contractors whose effect waits for the work phase (rulebook page 13): Foreman, Hired Hands
// and Specialist, hired legally and not, and what each does.
import { describe, expect, it } from 'vitest';
import { legalMoves } from './legal';
import type { ContractorId } from './contractors';
import { hand, newGame, play, player, setContractor, setHand, why } from './test-utils';
import type { GameState, WaitingEffect } from './types';
import { viewFor, type TableView } from './views';

/** p1's market turn with `contractor` on the blue space, p1 holding a blue card. */
function hiring(contractor: ContractorId, energy = 5, players = 2): GameState {
  const state = newGame(players);
  state.tools = ['blue', 'green', 'orange', 'pink'];
  setContractor(state, 0, contractor);
  setHand(state, 'p1', ['obelisk-1', 'biolab-1']);
  player(state).energy = energy;
  return state;
}

const hire = { type: 'hire' as const, position: 0, discard: 'obelisk-1' as const };

/** p1 hires `contractor`; the other players take a card, so the work phase starts. */
function hired(contractor: ContractorId, players = 2): GameState {
  let state = play(hiring(contractor, 5, players), 'p1', hire);
  while (state.phase === 'market') {
    state = play(state, state.market!.seat, { type: 'take-blueprint', position: 0 });
  }
  return state;
}

/** Everyone presses "Done", then takes a card until the next work phase. */
function nextRound(state: GameState): GameState {
  let next = state;
  for (const seat of next.seats) next = play(next, seat, { type: 'done' });
  while (next.phase === 'market') {
    next = play(next, next.market!.seat, { type: 'take-blueprint', position: 0 });
  }
  return next;
}

describe.each([
  ['foreman-1', 'foreman', 2],
  ['hired-hands-1', 'hired-hands', 3],
  ['specialist-1', 'specialist', 0],
] as [ContractorId, WaitingEffect, number][])('hiring %s', (card, effect, cost) => {
  it(`costs ${cost} energy and a matching tool, and waits for the work phase`, () => {
    const state = hiring(card);
    const after = play(state, 'p1', hire);
    expect(player(after).energy).toBe(5 - cost);
    expect(player(after).waiting).toBe(effect);
    expect(hand(after)).not.toContain('obelisk-1');
    expect(after.contractorDiscard).toContain(card);
    // Everyone sees what waits.
    expect((viewFor(after, 'p2') as TableView).players.p1!.waiting).toBe(effect);
  });

  it('refuses the wrong tool, a named opponent and too little energy', () => {
    expect(why(hiring(card), 'p1', { ...hire, discard: 'biolab-1' })).toBe('wrong-tool');
    expect(why(hiring(card), 'p1', { ...hire, opponent: 'p2' })).toBe('no-opponent');
    if (cost > 0) expect(why(hiring(card, cost - 1), 'p1', hire)).toBe('cannot-pay');
    expect(why(hiring(card, cost), 'p1', hire)).toBe('ok');
  });
});

describe('Hired Hands', () => {
  it('rolls two extra dice with the others, once', () => {
    const state = hired('hired-hands-1');
    expect(player(state).dice).toHaveLength(6);
    expect(player(state).dice.map((die) => die.extra ?? false)).toEqual([
      false,
      false,
      false,
      false,
      true,
      true,
    ]);
    expect(player(state).waiting).toBeUndefined();
    expect(player(state, 'p2').dice).toHaveLength(4);
    const next = nextRound(state);
    expect(player(next).dice).toHaveLength(4);
  });
});

describe('Foreman', () => {
  const choose = (values: (number | null)[]) => ({ type: 'choose-dice' as const, values });

  it('rolls nothing until the dice are chosen', () => {
    const state = hired('foreman-1');
    expect(player(state).dice).toEqual([]);
    expect(player(state, 'p2').dice).toHaveLength(4);
    expect(player(state).waiting).toBe('foreman');
  });

  it('sets the chosen values and rolls the rest, from the seed', () => {
    const state = hired('foreman-1');
    const after = play(state, 'p1', choose([6, null, 6, null]));
    const values = player(after).dice.map((die) => die.value);
    expect([values[0], values[2]]).toEqual([6, 6]);
    expect(values).toHaveLength(4);
    expect(after.rngState).not.toBe(state.rngState);
    expect(player(after).dice.some((die) => die.extra)).toBe(false);
    expect(player(after).waiting).toBeUndefined();
    expect(play(state, 'p1', choose([6, null, 6, null]))).toEqual(after);
    expect(why(after, 'p1', choose([1, 1, 1, 1]))).toBe('no-foreman');
  });

  it('may choose all four, or none', () => {
    const state = hired('foreman-1');
    const all = play(state, 'p1', choose([1, 2, 3, 4]));
    expect(player(all).dice.map((die) => die.value)).toEqual([1, 2, 3, 4]);
    expect(all.rngState).toBe(state.rngState);
    expect(player(play(state, 'p1', choose([null, null, null, null]))).dice).toHaveLength(4);
  });

  it('blocks every other work move until then', () => {
    const state = hired('foreman-1');
    expect(why(state, 'p1', { type: 'done' })).toBe('choose-dice-first');
    expect(why(state, 'p1', { type: 'place-hq', die: 0, floor: 'research' })).toBe(
      'choose-dice-first',
    );
    expect(why(state, 'p1', { type: 'build', card: 'biolab-1', discard: 'obelisk-1' })).toBe(
      'choose-dice-first',
    );
    const moves = legalMoves(state, 'p1');
    expect(moves.every((move) => move.type === 'choose-dice')).toBe(true);
    for (const move of moves) expect(why(state, 'p1', move)).toBe('ok');
    expect(why(state, 'p2', { type: 'done' })).toBe('ok');
  });

  it('refuses a wrong list, and anyone without the Foreman', () => {
    const state = hired('foreman-1');
    expect(why(state, 'p1', choose([1, 2, 3]))).toBe('bad-values');
    expect(why(state, 'p1', choose([1, 2, 3, 4, null]))).toBe('bad-values');
    expect(why(state, 'p1', choose([0, null, null, null]))).toBe('bad-value');
    expect(why(state, 'p1', choose([7, null, null, null]))).toBe('bad-value');
    expect(why(state, 'p2', choose([1, 2, 3, 4]))).toBe('no-foreman');
    expect(why(hiring('foreman-1'), 'p1', choose([1, 2, 3, 4]))).toBe('wrong-phase');
  });
});

describe('Specialist', () => {
  const take = (value: number) => ({ type: 'take-extra-die' as const, value });

  it('rolls the usual dice and gives an extra die of any value at any time, once', () => {
    let state = hired('specialist-1');
    expect(player(state).dice).toHaveLength(4);
    state = play(state, 'p1', { type: 'place-hq', die: 0, floor: 'research' });
    for (const value of [1, 2, 3, 4, 5, 6]) expect(why(state, 'p1', take(value))).toBe('ok');
    const after = play(state, 'p1', take(6));
    expect(player(after).dice[4]).toEqual({ value: 6, place: null, extra: true });
    expect(player(after).waiting).toBeUndefined();
    expect(why(after, 'p1', take(6))).toBe('no-specialist');
  });

  it('refuses a wrong value, the wrong phase, after "Done" and without the Specialist', () => {
    const state = hired('specialist-1');
    for (const value of [0, 7, 1.5]) expect(why(state, 'p1', take(value))).toBe('bad-value');
    expect(why(state, 'p2', take(3))).toBe('no-specialist');
    expect(why(hiring('specialist-1'), 'p1', take(3))).toBe('wrong-phase');
    expect(why(play(state, 'p1', { type: 'done' }), 'p1', take(3))).toBe('already-done');
  });

  it('is lost at the end of the round when never taken', () => {
    const next = nextRound(hired('specialist-1'));
    expect(player(next).waiting).toBeUndefined();
    expect(why(next, 'p1', take(3))).toBe('no-specialist');
    expect(player(next).dice).toHaveLength(4);
  });
});

// Helpers of the second Surprise box's tests (missions 20 to 29, Bomb Busters 08): a hand-built
// position whose mission modules have run their `setup` and `startTurn`, so a test only overwrites
// the pieces it cares about (the open data of a module, its hidden deck). It is named `.test.ts` so
// the web project's type check (which leaves the test files out) never reads it; its own tests run
// in this file only.
import { describe, expect, it } from 'vitest';
import type { BoardEquipment, EquipmentId } from './equipment';
import { missionOf, setupFor, type MissionId } from './missions';
import { missionStartTurn, modulesOf } from './missions/modules';
import type { BombBustersMove } from './moves';
import { board, type Hands } from './test-utils';
import type { GameState } from './types';

/** An Equipment card on the board, unlocked and unused. */
export const card = (id: EquipmentId, patch: Partial<BoardEquipment> = {}): BoardEquipment => ({
  id,
  unlocked: true,
  used: false,
  usedBy: null,
  ...patch,
});

/** A Dual Cut. */
export const cut = (
  target: string,
  value: number | 'yellow',
  own: string,
  extra: object = {},
): BombBustersMove => ({ type: 'dual-cut', target, value, own, ...extra }) as never;

/** A Solo Cut. */
export const solo = (value: number | 'yellow', extra: object = {}): BombBustersMove =>
  ({ type: 'solo-cut', value, ...extra }) as never;

/** An Equipment move. */
export const use = (id: EquipmentId, params: object = {}): BombBustersMove =>
  ({ type: 'use-equipment', card: id, params }) as never;

/**
 * `mission` in the `playing` phase on hand-built stands, p1 the Captain with the turn: each of the
 * mission's modules has run its `setup` (on these stands) and then its `startTurn`. `patch` is
 * applied before the modules run, so it can change the Captain, the turn or the phase too (a mission
 * still in its setup tokens has `phase: 'info'`; its `startTurn` hooks then do not run).
 */
export function prepared(
  mission: MissionId,
  hands: Hands,
  patch: Partial<GameState> = {},
): GameState {
  const state = board(hands, { mission, ...patch });
  const setup = setupFor(missionOf(mission), state.seats.length);
  for (const module of modulesOf(state)) module.setup?.(state, setup);
  if (state.phase === 'playing') missionStartTurn(state);
  return state;
}

// The tests of the helpers run in this file only, not in each file that imports them.
describe.runIf(expect.getState().testPath?.endsWith('box2.helpers.test.ts'))('the helpers', () => {
  it('builds a playing position with the mission modules set up', () => {
    const state = prepared('m29', { p1: [['1', '2']], p2: [['1', '2']], p3: [['3', '4']] });
    expect(state.phase).toBe('playing');
    expect(state.missionSecret.guessing).toBeDefined();
    expect(state.missionData.guessing?.guesser).not.toBeUndefined();
  });

  it('builds the moves and the cards the tests use', () => {
    expect(cut('p2:1:1', 3, 'p1:1:1')).toEqual({
      type: 'dual-cut',
      target: 'p2:1:1',
      value: 3,
      own: 'p1:1:1',
    });
    expect(solo('yellow')).toEqual({ type: 'solo-cut', value: 'yellow' });
    expect(use('post-it', { a: 1 })).toEqual({
      type: 'use-equipment',
      card: 'post-it',
      params: { a: 1 },
    });
    expect(card('post-it', { used: true })).toMatchObject({ unlocked: true, used: true });
  });
});

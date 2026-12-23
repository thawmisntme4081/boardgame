// A seat given up (`table:leave`) while mission 13 or 18 is under way: the seat, its wires and its
// turn stay the mission's (only marked as held), the special moves still work, and taking the seat
// back restores the state.
import { describe, expect, it } from 'vitest';
import { bombBusters } from './definition';
import { radarAnswers } from './equipmentEffects';
import type { BatRadarData, BatRadarSecret } from './missions/batRadar';
import type { BombBustersMove } from './moves';
import { built } from './test-utils';
import type { Hands } from './test-utils';
import type { GameState, SeatId } from './types';
import { gameViewFor } from './views';

const system = { by: 'system', at: 0 } as const;
const leave = (state: GameState, seat: SeatId) =>
  bombBusters.apply(state, { type: 'table:leave', seat }, system) as GameState;
const join = (state: GameState, seat: SeatId) =>
  bombBusters.apply(state, { type: 'table:join', seat }, system) as GameState;
const move = (state: GameState, by: SeatId, m: BombBustersMove) =>
  bombBusters.apply(state, m, { by, at: 0 }) as GameState;

describe('mission 13 with a held seat', () => {
  const hands: Hands = {
    p1: [['1', '3.5', '2']],
    p2: [['1', '5.5', '2']],
    p3: [['1', '7.5', '2']],
  };
  const alert = () => built('m13', hands, { missionData: { 'red-alert': { tokens: {} } } });

  it('keeps the turn on the held seat and still lets the last 3 reds be cut by the next one', () => {
    const state = alert();
    const held = leave(state, 'p1');
    expect(held.held).toEqual(['p1']);
    expect(held.turn).toBe('p1');
    expect(held.stands).toEqual(state.stands);
    expect(gameViewFor(held, 'p2').held).toEqual(['p1']);
    // The held seat's own red wire is still among the 3 the table may cut at its turn.
    const cutReds = {
      type: 'cut-reds',
      wires: ['p1:1:2', 'p2:1:2', 'p3:1:2'],
    } as never as BombBustersMove;
    expect(bombBusters.validate(held, cutReds, { by: 'p1', at: 0 }).ok).toBe(true);
    expect(bombBusters.validate(held, cutReds, { by: 'p2', at: 0 }).ok).toBe(false);
    expect(join(held, 'p1')).toEqual(state);
  });
});

describe('mission 18 with a held seat', () => {
  const hands: Hands = {
    p1: [['5', '1', '2']],
    p2: [['5', '4', '6']],
    p3: [['8', '9', '10', '11', '12', '3', '7']],
  };
  const RADAR = { id: 'general-radar', unlocked: true, used: false, usedBy: null } as const;
  const revealed = (indicated: SeatId | null): GameState => {
    const state = built('m18', hands, { equipment: [{ ...RADAR }], turn: 'p1' });
    const answers = radarAnswers(state, 5);
    const data: BatRadarData = {
      active: 'p1',
      card: 5,
      answers,
      indicated,
      deck: 0,
      discard: [],
      removed: [],
    };
    const secret: BatRadarSecret = { deck: [], log: [{ seat: 'p1', value: 5, answers }] };
    state.missionData['bat-radar'] = data;
    state.missionSecret['bat-radar'] = secret;
    if (indicated) state.turn = indicated;
    return state;
  };

  it('a held indicated seat keeps the turn and its cut; the others cannot act for it', () => {
    const state = revealed('p2');
    const held = leave(state, 'p2');
    expect(held.held).toEqual(['p2']);
    expect(held.turn).toBe('p2');
    expect(held.missionData['bat-radar']).toEqual(state.missionData['bat-radar']);
    const cutIt = { type: 'dual-cut', target: 'p1:1:1', value: 5, own: 'p2:1:1' } as never;
    expect(bombBusters.validate(held, cutIt, { by: 'p1', at: 0 }).ok).toBe(false);
    // Taken over again, the seat cuts the card's value as before.
    const back = join(held, 'p2');
    expect(back).toEqual(state);
    expect(bombBusters.validate(back, cutIt, { by: 'p2', at: 0 }).ok).toBe(true);
    expect(move(back, 'p2', cutIt).stands.p1![0]![0]!.status).toBe('cut');
  });

  it('the active expert may leave before indicating and still indicate once back', () => {
    const state = revealed(null);
    const held = leave(state, 'p1');
    expect(
      bombBusters.validate(held, { type: 'indicate', seat: 'p2' } as never, { by: 'p2', at: 0 }).ok,
    ).toBe(false);
    const back = join(held, 'p1');
    expect(move(back, 'p1', { type: 'indicate', seat: 'p2' }).turn).toBe('p2');
  });

  it('the older radar answers stay out of the held seat`s view too', () => {
    const view = gameViewFor(leave(revealed(null), 'p3'), 'p2');
    expect(JSON.stringify(view)).not.toContain('"log"');
  });
});

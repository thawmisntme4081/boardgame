// Mission 34, "The Weakest Link" (Bomb Busters 09; Q116-Q119, Q129, Q163, Q164, Q181): refused for 2
// players (`mission-needs-3`), the facedown deal with no pick, what each seat sees (its own pair only,
// never another's, never the leftovers), the weakest link bound alone, the stuck link (dial +2, every
// pair revealed, personal cards gone), and the guess (`accuse`: wrong, right, once per turn).
import { describe, expect, it } from 'vitest';
import { bombBusters, bombBustersConfigSchema, bombBustersLobbySchema } from './definition';
import { legalMoves } from './legal';
import { constraintsOf } from './constraints';
import { minPlayersOf } from './missions';
import { applyMove, canActInView } from './moves';
import { createGame } from './setup';
import { card, cut, prepared, use } from './box2.helpers.test';
import { seatsFor, why } from './test-utils';
import { SKULL, type GameState, type SeatId } from './types';
import { gameViewFor } from './views';
import type { BombBustersMove } from './moves';

const accuse = (target: string, constraint: string) =>
  ({ type: 'accuse', target, constraint }) as BombBustersMove;

describe('mission 34 and 2 players (Q129, Q181)', () => {
  it('lets the lobby pick it before the count is known', () => {
    expect(bombBustersLobbySchema.safeParse({ mission: 'm34' }).success).toBe(true);
  });

  it('needs 3 experts', () => {
    expect(minPlayersOf('m34')).toBe(3);
    expect(minPlayersOf('m33')).toBe(2);
  });

  it('is refused by the lobby and the config with 2 players (mission-needs-3)', () => {
    for (const schema of [bombBustersConfigSchema, bombBustersLobbySchema]) {
      const refused = schema.safeParse({ players: 2, mission: 'm34' });
      expect(refused.success).toBe(false);
      if (!refused.success) expect(refused.error.issues[0]!.message).toBe('mission-needs-3');
      expect(schema.safeParse({ players: 3, mission: 'm34' }).success).toBe(true);
      expect(schema.safeParse({ players: 5, mission: 'm34' }).success).toBe(true);
    }
  });

  it('makes a table of 2 wait for a third after a retry (the table is still `waiting`)', () => {
    const previous = createGame({ seats: seatsFor(3), mission: 'm33', seed: 1 });
    const table = bombBusters.setup({
      config: { players: 3, mission: 'm34' },
      seats: ['p1', 'p2'],
      host: 'p1',
      seed: 2,
      previous,
    } as never);
    expect(table.phase).toBe('waiting');
  });
});

describe('mission 34: the facedown deal (Q116, Q117)', () => {
  it.each([3, 4, 5])('%i players: one weakest link, one constraint each, no pick', (players) => {
    const game = createGame({ seats: seatsFor(players), mission: 'm34', seed: 9 });
    expect(game.missionData['character-pick']).toBeUndefined();
    const hands = game.missionSecret['weakest-link']!.hands;
    expect(Object.keys(hands).sort()).toEqual(game.seats);
    expect(game.seats.filter((seat) => hands[seat]!.weakest)).toHaveLength(1);
    const constraints = game.seats.map((seat) => hands[seat]!.constraint);
    expect(new Set(constraints).size).toBe(players);
    for (const id of constraints) expect(['A', 'B', 'C', 'D', 'E']).toContain(id);
    // Every card looks alike on the table, with no personal equipment.
    for (const seat of game.seats) {
      expect(game.characters[seat]).toMatchObject({
        captain: false,
        equipment: 'none',
        facedown: true,
      });
    }
  });

  it('deals the same with the same seed, and otherwise differently', () => {
    const a = createGame({ seats: seatsFor(4), mission: 'm34', seed: 11 });
    const b = createGame({ seats: seatsFor(4), mission: 'm34', seed: 11 });
    expect(a.missionSecret['weakest-link']).toEqual(b.missionSecret['weakest-link']);
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      seen.add(
        JSON.stringify(createGame({ seats: seatsFor(4), mission: 'm34', seed }).missionSecret),
      );
    }
    expect(seen.size).toBeGreaterThan(3);
  });

  it('gives each seat its own pair only; others and spectators see none', () => {
    const game = createGame({ seats: seatsFor(4), mission: 'm34', seed: 5 });
    const secret = game.missionSecret['weakest-link']!.hands;
    for (const seat of game.seats) {
      const view = gameViewFor(game, seat);
      expect(view.missionData['weakest-link']!.hands).toEqual({ [seat]: secret[seat] });
      expect(JSON.stringify(view)).not.toContain('"missionSecret"');
      // The state's open data (the same for all) never carries a pair.
      expect(JSON.stringify(view.characters)).not.toContain('weakest');
    }
    const spectator = gameViewFor(game, 'spectator' as never);
    expect(spectator.missionData['weakest-link']!.hands).toBeUndefined();
    // Over the engine's view, too.
    const wire = bombBusters.view(game, 'p2', 0) as { missionData: Record<string, unknown> };
    expect(JSON.stringify(wire)).not.toContain(
      JSON.stringify(secret.p1) === JSON.stringify(secret.p2) ? 'x' : `"hands":{"p1"`,
    );
  });

  it('binds only the weakest link, on the state and on their own view', () => {
    const game = createGame({ seats: seatsFor(4), mission: 'm34', seed: 5 });
    const secret = game.missionSecret['weakest-link']!.hands;
    for (const seat of game.seats) {
      const expected = secret[seat]!.weakest ? [secret[seat]!.constraint] : [];
      expect(constraintsOf(game, seat)).toEqual(expected);
      expect(constraintsOf(gameViewFor(game, seat), seat)).toEqual(expected);
      for (const other of game.seats.filter((o) => o !== seat)) {
        // Another seat's view tells nothing of this seat's card.
        expect(constraintsOf(gameViewFor(game, other), seat)).toEqual([]);
      }
    }
  });
});

const HANDS = {
  p1: [['2', '3', '4', '7', '9']],
  p2: [['1', '3', '5', '7', '9']],
  p3: [['2', '4', '6', '8', '10']],
};

/** Mission 34 in play: `weak` holds the Captain card and `link`'s constraint. */
function dealt(weak: SeatId, constraint: string, hands = HANDS): GameState {
  const state = prepared('m34', hands);
  const others = ['B', 'C', 'D', 'E', 'A'].filter((c) => c !== constraint);
  const pairs: Record<string, { weakest: boolean; constraint: string }> = {};
  state.seats.forEach((seat, i) => {
    pairs[seat] =
      seat === weak
        ? { weakest: true, constraint }
        : { weakest: false, constraint: others[i % others.length]! };
  });
  state.missionSecret['weakest-link']!.hands = pairs as never;
  return state;
}

describe('mission 34: the weakest link`s constraint', () => {
  it('refuses a cut under the link`s card to them alone, and tells the others nothing', () => {
    const state = dealt('p1', 'A');
    expect(why(state, 'p1', cut('p2:1:1', 3, 'p1:1:2'))).toBe('constraint-value');
    expect(why(state, 'p1', cut('p2:1:1', 2, 'p1:1:1'))).toBe('ok');
    // Another seat with the same move is not bound.
    const other = dealt('p3', 'A', { ...HANDS });
    expect(why(other, 'p1', cut('p2:1:1', 3, 'p1:1:2'))).toBe('ok');
  });

  it('gives the same answer from the link`s own view', () => {
    const state = dealt('p1', 'A');
    const view = gameViewFor(state, 'p1');
    expect(canActInView(view, 'p1', cut('p2:1:1', 3, 'p1:1:2'))).toBe(false);
    expect(canActInView(view, 'p1', cut('p2:1:1', 2, 'p1:1:1'))).toBe(true);
  });
});

describe('mission 34: the stuck link (Q118, Q163)', () => {
  const stuck = {
    p1: [['2', '4', '6']],
    p2: [['1', '3', '5']],
    p3: [['2', '4', '8']],
  };

  it('advances the dial 2, reveals every pair, takes the personal cards for good, and passes the turn', () => {
    // p2 is the weakest link under A (even only) and holds only odd wires: stuck as their turn begins.
    const state = dealt('p2', 'A', stuck);
    const after = applyMove(state, 'p1', cut('p3:1:1', 2, 'p1:1:1'));
    expect(after.dial).toBe(state.dial + 2);
    const found = after.missionData['weakest-link']!.found!;
    expect(found).toMatchObject({ reason: 'stuck', seat: 'p2', constraint: 'A' });
    expect(found.reason === 'stuck' && Object.keys(found.pairs).sort()).toEqual(['p1', 'p2', 'p3']);
    expect(after.missionSecret['weakest-link']).toBeUndefined();
    for (const seat of after.seats) {
      expect(after.characters[seat]!.equipment).toBe('none');
      expect(after.characters[seat]!.facedown).toBeUndefined();
    }
    // The turn passes to the next expert.
    expect(after.turn).toBe('p3');
    // Every seat now sees the pairs.
    expect(gameViewFor(after, 'p3').missionData['weakest-link']!.found).toMatchObject({
      reason: 'stuck',
    });
  });

  it('explodes at the skull (detonator)', () => {
    const state = dealt('p2', 'A', stuck);
    state.dial = SKULL - 1;
    const after = applyMove(state, 'p1', cut('p3:1:1', 2, 'p1:1:1'));
    expect(after.phase).toBe('over');
    expect(after.ended).toMatchObject({ won: false, reason: 'detonator' });
  });

  it('is the same when Equipment leaves them no action later in the turn (Q163)', () => {
    const hands = { p1: [['2', '4', '6']], p2: [['1', '4']], p3: [['2', '4', '8']] };
    const state = dealt('p2', 'B', hands);
    state.turn = 'p2';
    state.equipment = [card('walkie-talkies')];
    let game = applyMove(state, 'p2', use('walkie-talkies', { give: 'p2:1:1', with: 'p1' }));
    game = applyMove(game, 'p1', { type: 'choose-swap', wire: 'p1:1:2' } as never);
    expect(game.missionData['weakest-link']!.found).toMatchObject({ reason: 'stuck', seat: 'p2' });
    expect(game.dial).toBe(state.dial + 2);
    expect(game.turn).not.toBe('p2');
  });
});

describe('mission 34: the guess (Q119, Q164)', () => {
  it('lists the accusations for a seat that is not the link, on its turn only', () => {
    const state = dealt('p2', 'A');
    const moves = legalMoves(gameViewFor(state, 'p1'), 'p1').filter((m) => m.type === 'accuse');
    // 2 other experts x 5 cards: any of the five, including a card not dealt.
    expect(moves).toHaveLength(10);
    expect(legalMoves(gameViewFor(state, 'p2'), 'p2').some((m) => m.type === 'accuse')).toBe(false);
    expect(legalMoves(gameViewFor(state, 'p3'), 'p3').some((m) => m.type === 'accuse')).toBe(false);
    expect(why(state, 'p3', accuse('p2', 'A'))).toBe('not-your-turn');
  });

  it('refuses the weakest link, themselves, and a second guess in a turn', () => {
    const state = dealt('p2', 'A');
    const link = { ...state, turn: 'p2' as SeatId };
    expect(why(link, 'p2', accuse('p1', 'A'))).toBe('weakest-link-accuses');
    expect(why(state, 'p1', accuse('p1', 'A'))).toBe('not-another-expert');
    const after = applyMove(state, 'p1', accuse('p3', 'D'));
    expect(after.turn).toBe('p1');
    expect(why(after, 'p1', accuse('p3', 'C'))).toBe('already-accused');
  });

  it('a wrong target or card advances the dial 1 and the turn goes on; the table is not told which', () => {
    const state = dealt('p2', 'A');
    const wrongTarget = applyMove(state, 'p1', accuse('p3', 'A'));
    const wrongCard = applyMove(state, 'p1', accuse('p2', 'B'));
    for (const after of [wrongTarget, wrongCard]) {
      expect(after.dial).toBe(state.dial + 1);
      expect(after.turn).toBe('p1');
      expect(after.missionData['weakest-link']!.found).toBeNull();
      expect(after.lastAction).toMatchObject({ type: 'accuse', result: 'wrong' });
      // Still facedown, still hidden.
      expect(after.missionSecret['weakest-link']).toBeDefined();
    }
    expect(wrongTarget.lastAction).toEqual({
      ...wrongCard.lastAction,
      target: 'p3',
      constraint: 'A',
    });
  });

  it('a right guess turns every character card faceup, discards every card unseen, and frees the Double Detectors', () => {
    const state = dealt('p2', 'A');
    const after = applyMove(state, 'p1', accuse('p2', 'A'));
    expect(after.dial).toBe(state.dial);
    expect(after.missionData['weakest-link']!.found).toEqual({
      reason: 'guessed',
      seat: 'p2',
      constraint: 'A',
    });
    expect(after.missionSecret['weakest-link']).toBeUndefined();
    for (const seat of after.seats) {
      expect(after.characters[seat]!.equipment).toBe('double-detector');
      expect(after.characters[seat]!.facedown).toBeUndefined();
    }
    expect(after.characters.p2!.captain).toBe(true);
    // The weakest link's constraint ends; the other cards were discarded unseen (no pair shown).
    expect(constraintsOf(after, 'p2')).toEqual([]);
    expect(JSON.stringify(gameViewFor(after, 'p3'))).not.toContain('"hands"');
    // Ending the turn: nobody accuses again.
    expect(why(after, 'p1', accuse('p2', 'A'))).toBe('link-known');
    // The Double Detector works at once (even for the weakest link).
    const next = { ...after, turn: 'p2' as SeatId };
    expect(
      why(next, 'p2', cut('p1:1:1', 3, 'p2:1:2', { detector: 'double', second: 'p1:1:2' })),
    ).toBe('ok');
  });

  it('explodes when a wrong guess reaches the skull', () => {
    const state = dealt('p2', 'A');
    state.dial = SKULL - 1;
    const after = applyMove(state, 'p1', accuse('p3', 'A'));
    expect(after.phase).toBe('over');
    expect(after.ended).toMatchObject({ won: false, reason: 'detonator' });
  });

  it('resets the once-per-turn limit when the next turn begins', () => {
    const state = dealt('p2', 'A');
    let game = applyMove(state, 'p1', accuse('p3', 'D'));
    game = applyMove(game, 'p1', cut('p3:1:1', 3, 'p1:1:2'));
    // p2's turn (the link, under A: even only, p2 has none but 'p2' wires odd): stuck, see above; use p3.
    expect(game.missionData['weakest-link']!.accused === false || game.phase === 'over').toBe(true);
  });
});

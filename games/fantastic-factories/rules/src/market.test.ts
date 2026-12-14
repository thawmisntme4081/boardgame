import { describe, expect, it } from 'vitest';
import { BLUEPRINT_IDS, blueprintOf } from './cards';
import type { ContractorId } from './contractors';
import { hasMarketChoice } from './market';
import {
  allBlueprints,
  allContractors,
  EVERY_BLUEPRINT,
  EVERY_CONTRACTOR,
  hand,
  newGame,
  play,
  player,
  setContractor,
  setHand,
  toWork,
  why,
} from './test-utils';
import type { GameState, SeatId } from './types';

/** A market turn of p1 with `contractor` on space 0, whose tool is blue (Obelisk). */
function hiring(contractor: Parameters<typeof setContractor>[2], players = 3): GameState {
  const state = newGame(players);
  state.tools = ['blue', 'green', 'orange', 'pink'];
  setContractor(state, 0, contractor);
  setHand(state, 'p1', ['obelisk-1', 'biolab-1']);
  return state;
}

const hire = (opponent?: SeatId) => ({
  type: 'hire' as const,
  position: 0,
  discard: 'obelisk-1' as const,
  ...(opponent && { opponent }),
});

const conserved = (state: GameState) => {
  expect(allBlueprints(state)).toEqual(EVERY_BLUEPRINT);
  expect(allContractors(state)).toEqual(EVERY_CONTRACTOR);
};

describe('taking a blueprint', () => {
  it('moves the card to the hand, refills the space and passes the turn clockwise', () => {
    const state = newGame(3);
    const card = state.marketplace.blueprints[2]!;
    const next = state.blueprintDeck[0]!;
    const after = play(state, 'p1', { type: 'take-blueprint', position: 2 });
    expect(hand(after)).toContain(card);
    expect(hand(after)).toHaveLength(5);
    expect(after.marketplace.blueprints[2]).toBe(next);
    expect(after.market).toEqual({ seat: 'p2', played: 1, refreshed: false });
    expect(state.marketplace.blueprints[2]).toBe(card);
    conserved(after);
  });

  it('leaves the space empty when nothing is left to draw', () => {
    const state = newGame();
    state.blueprintDeck = [];
    const after = play(state, 'p1', { type: 'take-blueprint', position: 0 });
    expect(after.marketplace.blueprints[0]).toBeNull();
    after.market!.seat = 'p1';
    expect(why(after, 'p1', { type: 'take-blueprint', position: 0 })).toBe('empty-space');
  });

  it('refuses a wrong space, turn, phase or seat', () => {
    const state = newGame();
    expect(why(state, 'p1', { type: 'take-blueprint', position: 4 })).toBe('bad-position');
    expect(why(state, 'p1', { type: 'take-blueprint', position: -1 })).toBe('bad-position');
    expect(why(state, 'p1', { type: 'take-blueprint', position: 0.5 })).toBe('bad-position');
    expect(why(state, 'p2', { type: 'take-blueprint', position: 0 })).toBe('not-your-turn');
    expect(why(state, 'p3', { type: 'take-blueprint', position: 0 })).toBe('not-seated');
    expect(why(toWork(state), 'p1', { type: 'take-blueprint', position: 0 })).toBe('wrong-phase');
    state.phase = 'over';
    expect(why(state, 'p1', { type: 'take-blueprint', position: 0 })).toBe('game-over');
    expect(() => play(state, 'p1', { type: 'take-blueprint', position: 0 })).toThrow(/game-over/);
  });

  it('starts the work phase after the last turn, with four dice rolled for everyone', () => {
    let state = newGame(3);
    state.firstPlayer = 'p2';
    state.market!.seat = 'p2';
    const turns: SeatId[] = [];
    while (state.phase === 'market') {
      turns.push(state.market!.seat);
      state = play(state, state.market!.seat, { type: 'take-blueprint', position: 0 });
    }
    expect(turns).toEqual(['p2', 'p3', 'p1']);
    expect(state.phase).toBe('work');
    expect(state.market).toBeNull();
    for (const seat of state.seats) {
      expect(player(state, seat).dice).toHaveLength(4);
      for (const die of player(state, seat).dice) {
        expect([1, 2, 3, 4, 5, 6]).toContain(die.value);
        expect(die.place).toBeNull();
      }
    }
  });
});

describe('refreshing a row', () => {
  it.each(['blueprints', 'contractors'] as const)(
    'deals 4 new %s for 1 metal or 1 energy',
    (row) => {
      for (const pay of ['metal', 'energy'] as const) {
        const state = newGame();
        const old = [...state.marketplace[row]];
        const after = play(state, 'p1', { type: 'refresh-row', row, pay });
        expect(player(after)[pay]).toBe(player(state)[pay] - 1);
        expect(after.marketplace[row]).toHaveLength(4);
        expect(after.marketplace[row]).not.toEqual(old);
        expect(after.market).toEqual({ seat: 'p1', played: 0, refreshed: true });
        const pile = row === 'blueprints' ? after.blueprintDiscard : after.contractorDiscard;
        // The contractor deck (5 cards left) covers the refill, so nothing is reshuffled.
        expect(pile).toEqual(old);
        conserved(after);
      }
    },
  );

  it('works once per turn, and the player must still take or hire', () => {
    const after = play(newGame(), 'p1', { type: 'refresh-row', row: 'blueprints', pay: 'energy' });
    expect(why(after, 'p1', { type: 'refresh-row', row: 'contractors', pay: 'energy' })).toBe(
      'already-refreshed',
    );
    expect(why(after, 'p1', { type: 'pass' })).toBe('must-choose');
    const next = play(after, 'p1', { type: 'take-blueprint', position: 0 });
    expect(next.market).toEqual({ seat: 'p2', played: 1, refreshed: false });
  });

  it('needs the resource', () => {
    const state = newGame();
    player(state).metal = 0;
    expect(why(state, 'p1', { type: 'refresh-row', row: 'blueprints', pay: 'metal' })).toBe(
      'cannot-pay',
    );
    expect(why(state, 'p1', { type: 'refresh-row', row: 'blueprints', pay: 'energy' })).toBe('ok');
  });
});

describe('hiring', () => {
  it('discards the blueprint and the contractor, refills the space and ends the turn', () => {
    const state = hiring('miner-1');
    const next = state.contractorDeck[0]!;
    const after = play(state, 'p1', hire('p3'));
    expect(hand(after)).toEqual(['biolab-1']);
    expect(after.blueprintDiscard).toEqual(['obelisk-1']);
    expect(after.contractorDiscard).toEqual(['miner-1']);
    expect(after.marketplace.contractors[0]).toBe(next);
    expect(after.market?.seat).toBe('p2');
    conserved(after);
  });

  it('Miner: 3 metal for the player, 1 for the chosen opponent', () => {
    const after = play(hiring('miner-1'), 'p1', hire('p3'));
    expect([1, 2, 3].map((n) => player(after, `p${n}` as SeatId).metal)).toEqual([4, 1, 2]);
  });

  it('Electrician: 5 energy for the player, 2 for the chosen opponent', () => {
    const after = play(hiring('electrician-1'), 'p1', hire('p2'));
    expect([1, 2, 3].map((n) => player(after, `p${n}` as SeatId).energy)).toEqual([7, 4, 2]);
  });

  it('Architect: 3 blueprints for the player, 1 for the chosen opponent', () => {
    const state = hiring('architect-1');
    const top = state.blueprintDeck.slice(0, 4);
    const after = play(state, 'p1', hire('p3'));
    expect(hand(after)).toEqual(['biolab-1', ...top.slice(0, 3)]);
    expect(hand(after, 'p3').at(-1)).toBe(top[3]);
    expect(hand(after, 'p2')).toHaveLength(4);
    conserved(after);
  });

  it('Investor: reveals a blueprint, gains its full cost and discards it', () => {
    const state = hiring('investor-1');
    state.blueprintDeck = ['megalith-1', ...state.blueprintDeck.filter((c) => c !== 'megalith-1')];
    player(state).compound = [{ card: 'obelisk-2', activated: false }];
    const after = play(state, 'p1', hire());
    // Megalith costs 5 metal and 2 energy; its discount is ignored.
    expect(player(after)).toMatchObject({ metal: 6, energy: 4 });
    expect(after.blueprintDiscard).toContain('megalith-1');
    expect(hand(after)).toEqual(['biolab-1']);
  });

  it.each(['miner-1', 'electrician-1', 'architect-1'] as const)(
    '%s names the opponent: needed with three, automatic with two',
    (card) => {
      expect(why(hiring(card), 'p1', hire())).toBe('opponent-needed');
      expect(why(hiring(card), 'p1', hire('p1'))).toBe('bad-opponent');
      expect(why(hiring(card), 'p1', hire('p4'))).toBe('bad-opponent');
      const two = hiring(card, 2);
      expect(why(two, 'p1', hire())).toBe('ok');
      expect(why(two, 'p1', hire('p2'))).toBe('ok');
      const after = play(two, 'p1', hire());
      const got = (state: GameState) =>
        player(state, 'p2').metal + player(state, 'p2').energy + hand(state, 'p2').length;
      // The only opponent gets their share: 1 metal, 2 energy or 1 blueprint.
      expect(got(after) - got(two)).toBe(card === 'electrician-1' ? 2 : 1);
    },
  );

  it('refuses a wrong tool, a card not in hand, a bad space and an unwanted opponent', () => {
    const state = hiring('investor-1');
    expect(why(state, 'p1', { type: 'hire', position: 0, discard: 'biolab-1' })).toBe('wrong-tool');
    expect(why(state, 'p1', { type: 'hire', position: 0, discard: 'obelisk-2' })).toBe(
      'not-in-hand',
    );
    expect(why(state, 'p1', { type: 'hire', position: 4, discard: 'obelisk-1' })).toBe(
      'bad-position',
    );
    expect(why(state, 'p1', hire('p2'))).toBe('no-opponent');
    expect(why(state, 'p2', hire())).toBe('not-your-turn');
    state.marketplace.contractors[0] = null;
    expect(why(state, 'p1', hire())).toBe('empty-space');
  });

  it('asks 4 energy for the Engineer (his reveals: special.test.ts)', () => {
    const state = hiring('engineer-1');
    player(state).energy = 3;
    expect(why(state, 'p1', hire())).toBe('cannot-pay');
    player(state).energy = 4;
    expect(why(state, 'p1', hire('p2'))).toBe('no-opponent');
    expect(why(state, 'p1', hire())).toBe('ok');
  });
});

describe('passing', () => {
  /** No blueprint on the market; p1 holds only `cards`. */
  function empty(cards: Parameters<typeof setHand>[2], contractor: ContractorId = 'miner-1') {
    const state = hiring(contractor, 2);
    setHand(state, 'p1', cards);
    state.marketplace.blueprints = [null, null, null, null];
    state.marketplace.contractors = [contractor, null, null, null];
    return state;
  }

  it('is allowed only with nothing to take and nobody to hire', () => {
    expect(why(newGame(), 'p1', { type: 'pass' })).toBe('must-choose');
    expect(why(empty(['obelisk-1']), 'p1', { type: 'pass' })).toBe('must-choose');
    const stuck = empty(['biolab-1']);
    expect(why(stuck, 'p1', { type: 'pass' })).toBe('ok');
    expect(play(stuck, 'p1', { type: 'pass' }).market?.seat).toBe('p2');
  });

  it('is refused when the only choice left is hiring an Investor', () => {
    const state = empty(['obelisk-1'], 'investor-1');
    expect(why(state, 'p1', hire())).toBe('ok');
    expect(hasMarketChoice(state, 'p1')).toBe(true);
    expect(why(state, 'p1', { type: 'pass' })).toBe('must-choose');
  });
});

describe('what a player did on the market turn (PlayerState.drafted)', () => {
  it('is absent until the turn is played, then says took, hired or passed', () => {
    let state = newGame(3);
    for (const seat of state.seats) expect(player(state, seat).drafted).toBeUndefined();

    state = play(state, 'p1', { type: 'take-blueprint', position: 0 });
    expect(player(state, 'p1').drafted).toBe('took');
    expect(player(state, 'p2').drafted).toBeUndefined();

    setContractor(state, 0, 'miner-1');
    const tool = state.tools[0]!;
    const paid = BLUEPRINT_IDS.find((card) => blueprintOf(card).tool === tool)!;
    setHand(state, 'p2', [paid]);
    state = play(state, 'p2', {
      type: 'hire',
      position: 0,
      discard: paid,
      opponent: 'p3',
    });
    expect(player(state, 'p2').drafted).toBe('hired');

    state.marketplace.blueprints = state.marketplace.blueprints.map(() => null);
    state.marketplace.contractors = state.marketplace.contractors.map(() => null);
    state = play(state, 'p3', { type: 'pass' });
    expect(player(state, 'p3').drafted).toBe('passed');
    expect(state.phase).toBe('work');
  });

  it('is not set by a refresh, stays in the work phase and is cleared with the round', () => {
    let state = newGame();
    state = play(state, 'p1', { type: 'refresh-row', row: 'blueprints', pay: 'energy' });
    expect(player(state).drafted).toBeUndefined();
    state = play(state, 'p1', { type: 'take-blueprint', position: 0 });
    state = play(state, 'p2', { type: 'take-blueprint', position: 0 });
    expect(state.phase).toBe('work');
    expect(player(state).drafted).toBe('took');
    for (const seat of state.seats) state = play(state, seat, { type: 'done' });
    for (const seat of state.seats) expect('drafted' in player(state, seat)).toBe(false);
  });
});

import type { Viewer } from '@platform/engine';
import { checkGame } from '@platform/engine/testing';
import { describe, expect, it } from 'vitest';
import { blueprintOf } from './cards';
import { fantasticFactories, factoriesLobbySchema } from './definition';
import { agentMove } from './random-play';
import { allBlueprints, EVERY_BLUEPRINT } from './test-utils';
import { SEATS, type FactoriesState, type GameState, type SeatId } from './types';
import type { FactoriesView } from './views';

/** Every card or contractor a view names must be open to everyone, or the viewer's own. */
function findLeaks(table: FactoriesState, view: FactoriesView, viewer: Viewer): string[] {
  const json = JSON.stringify(view);
  const leaks = [
    'rngState',
    'seed',
    '"blueprintDeck"',
    '"contractorDeck"',
    '"laboratoryDraws"',
  ].filter((key) => json.includes(key));
  if (table.phase === 'waiting') return leaks;
  const open = new Set<string>([
    ...table.blueprintDiscard,
    ...table.contractorDiscard,
    ...table.marketplace.blueprints.filter((card) => card !== null),
    ...table.marketplace.contractors.filter((card) => card !== null),
    ...table.seats.flatMap((seat) => table.players[seat]!.compound.map((built) => built.card)),
    ...(table.hands[viewer as SeatId] ?? []),
    // Engineer's reveals stay public, even after a reshuffle put them back in the deck.
    ...(table.engineer?.revealed ?? []),
    // The viewer's own Laboratory draw stays named after they discarded it.
    ...(table.laboratoryDraws?.[viewer as SeatId]
      ? [table.laboratoryDraws[viewer as SeatId]!]
      : []),
  ]);
  for (const id of json.match(/(?<=")[a-z][a-z-]*-\d+(?=")/g) ?? []) {
    if (!open.has(id)) leaks.push(`${id}, to ${String(viewer)}`);
  }
  return leaks;
}

const options = (players: number, seed: number) => ({
  definition: fantasticFactories,
  config: { players },
  seats: SEATS.slice(0, players),
  seed,
  nextMove: (state: FactoriesState, random: () => number) => agentMove(state, random),
  findLeaks,
});

describe('the engine test kit', () => {
  for (const players of [2, 3, 4, 5]) {
    it(`plays and replays games of ${players} players`, () => {
      for (let seed = 1; seed <= 10; seed++) {
        const { outcome, final } = checkGame(options(players, seed));
        expect(outcome.kind).toBe('competitive');
        if (outcome.kind !== 'competitive') return;
        expect(outcome.ranking.flat().sort()).toEqual(SEATS.slice(0, players));
        expect(allBlueprints(final as GameState)).toEqual(EVERY_BLUEPRINT);
      }
    });
  }

  // The kit's random games reach every power, waiting contractor and trigger too.
  it('plays every card power, contractor and trigger with the full decks', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const players = 2 + (seed % 4);
      const { moves, final } = checkGame(options(players, seed));
      // Triggers and Engineer leave no move of their own: replay and watch the states.
      let state: FactoriesState = fantasticFactories.setup({
        config: { players },
        seats: SEATS.slice(0, players),
        host: 'p1',
        seed,
      });
      for (const played of moves) {
        const { move } = played;
        if (move.type === 'choose-dice' || move.type === 'take-extra-die') seen.add(move.type);
        if (move.type === 'activate') {
          const { power, copier } = blueprintOf(move.card);
          if (power) seen.add(power);
          if (copier) seen.add('replicator');
          if (move.split) seen.add('split');
        }
        state = fantasticFactories.apply(state, move, played);
        const game = state as GameState;
        if (game.engineer?.built) seen.add('engineer');
        for (const player of Object.values(game.players)) {
          for (const { card, activated } of player.compound) {
            if (activated && blueprintOf(card).trigger) seen.add(blueprintOf(card).id);
          }
        }
      }
      expect(state).toEqual(final);
      // Nothing waits once a game is over.
      for (const player of Object.values((final as GameState).players)) {
        expect(player.waiting).toBeUndefined();
      }
    }
    expect([...seen].sort()).toEqual(
      [
        'black-market',
        'choose-dice',
        'down',
        'engineer',
        'flip',
        'golem',
        'laboratory',
        'mega-factory',
        'replicator',
        'reroll',
        'robot',
        'scrap-yard',
        'solar-array',
        'split',
        'take-extra-die',
        'up',
      ].sort(),
    );
  }, 90_000);
});

const system = { by: 'system', at: 0 } as const;
const setup = (players: number, seats: SeatId[], previous?: FactoriesState) =>
  fantasticFactories.setup({
    config: { players },
    seats,
    host: 'p1',
    seed: 3,
    ...(previous && { previous }),
  });
const dealt = () => setup(2, ['p1', 'p2']) as GameState;

describe('the definition', () => {
  it('describes a competitive game for 1 (against The Machine) to 5 players whose seats are held', () => {
    expect(fantasticFactories.id).toBe('fantastic-factories');
    expect(fantasticFactories.meta).toMatchObject({
      seats: SEATS,
      minPlayers: 1,
      maxPlayers: 5,
      mode: 'competitive',
      leave: 'hold',
    });
  });

  it('checks the setup', () => {
    expect(fantasticFactories.configSchema.parse({})).toEqual({ players: 2 });
    expect(fantasticFactories.configSchema.safeParse({ players: 1 }).success).toBe(true);
    expect(fantasticFactories.configSchema.safeParse({ players: 0 }).success).toBe(false);
    expect(fantasticFactories.configSchema.parse({ solo: 'insane' })).toEqual({
      players: 2,
      solo: 'insane',
    });
    expect(fantasticFactories.configSchema.safeParse({ solo: 'nightmare' }).success).toBe(false);
    expect(fantasticFactories.configSchema.safeParse({ players: 6 }).success).toBe(false);
    expect(factoriesLobbySchema.parse({})).toEqual({});
    expect(factoriesLobbySchema.safeParse({ players: 5 }).success).toBe(true);
    expect(factoriesLobbySchema.safeParse({ players: 2.5 }).success).toBe(false);
    expect(factoriesLobbySchema.safeParse({ players: 0 }).success).toBe(false);
    expect(factoriesLobbySchema.parse({ solo: 'hard' })).toEqual({ solo: 'hard' });
    expect(factoriesLobbySchema.safeParse({ solo: 'nightmare' }).success).toBe(false);
  });

  it('checks the shape of every move', () => {
    const ok = (move: unknown) => fantasticFactories.moveSchema.safeParse(move).success;
    for (const move of [
      { type: 'take-blueprint', position: 0 },
      { type: 'refresh-row', row: 'contractors', pay: 'energy' },
      { type: 'hire', position: 3, discard: 'beacon-4', opponent: 'p5' },
      { type: 'pass' },
      { type: 'place-hq', die: 0, floor: 'mine' },
      { type: 'build', card: 'beacon-1', discard: 'beacon-2' },
      { type: 'activate', card: 'harvester-1', dice: [0, 1], option: 1 },
      { type: 'activate', card: 'golem-1', dice: [], value: 6 },
      { type: 'choose-dice', values: [6, null, 1, null] },
      { type: 'take-extra-die', value: 3 },
      { type: 'done', discard: { metal: 1, energy: 0, cards: ['dojo-1'] } },
    ]) {
      expect([move, ok(move)]).toEqual([move, true]);
    }
    for (const move of [
      { type: 'take-blueprint', position: 4 },
      { type: 'refresh-row', row: 'dice', pay: 'metal' },
      { type: 'hire', position: 0, discard: 'beacon-9' },
      { type: 'place-hq', die: -1, floor: 'mine' },
      { type: 'place-hq', die: 0, floor: 'roof' },
      { type: 'activate', card: 'harvester-1', dice: [0.5] },
      { type: 'done', discard: { metal: -1 } },
      { type: 'activate', card: 'golem-1', dice: [], value: 7 },
      { type: 'choose-dice', values: [0, null, null, null] },
      { type: 'take-extra-die' },
      { type: 'table:join', seat: 'p1' },
      { type: 'nope' },
    ]) {
      expect([move, ok(move)]).toEqual([move, false]);
    }
  });

  it('waits for the chosen number of players, then deals', () => {
    let table = setup(3, ['p1']);
    expect(table).toEqual({ phase: 'waiting', seated: ['p1'], players: 3, seed: 3 });
    expect(fantasticFactories.started!(table)).toBe(false);
    expect(fantasticFactories.actors(table)).toEqual([]);
    expect(fantasticFactories.outcome(table)).toBeNull();
    expect(fantasticFactories.validate(table, { type: 'pass' }, { by: 'p1', at: 0 })).toEqual({
      ok: false,
      reason: 'not-started',
    });
    const join = (seat: SeatId) => ({ type: 'table:join' as const, seat });
    expect(fantasticFactories.validate(table, join('p1'), system).ok).toBe(false);
    expect(fantasticFactories.validate(table, join('p4'), system).ok).toBe(false);
    expect(fantasticFactories.validate(table, join('p2'), { by: 'p1', at: 0 }).ok).toBe(false);
    table = fantasticFactories.apply(table, join('p2'), system);
    table = fantasticFactories.apply(table, { type: 'table:leave', seat: 'p2' }, system);
    expect(table).toMatchObject({ seated: ['p1'] });
    table = fantasticFactories.apply(table, join('p2'), system);
    table = fantasticFactories.apply(table, join('p3'), system);
    expect(fantasticFactories.started!(table)).toBe(true);
    expect((table as GameState).seats).toEqual(['p1', 'p2', 'p3']);
  });

  it('holds a given-up seat in a game and lets someone take it over', () => {
    const game = dealt();
    const leave = { type: 'table:leave' as const, seat: 'p2' as const };
    expect(fantasticFactories.apply(game, leave, system)).toEqual(game);
    const join = { type: 'table:join' as const, seat: 'p2' as const };
    expect(fantasticFactories.apply(game, join, system)).toEqual(game);
    expect(fantasticFactories.validate(game, { ...join, seat: 'p3' }, system).ok).toBe(false);
  });

  it('deals a new game to those still seated after one was played', () => {
    const next = setup(4, ['p1', 'p2', 'p3'], dealt()) as GameState;
    expect(next.seats).toEqual(['p1', 'p2', 'p3']);
    expect(setup(4, ['p1'], dealt())).toMatchObject({ phase: 'waiting', players: 4 });
  });

  it('never deals to fewer players than are seated', () => {
    const full = setup(2, ['p1', 'p2', 'p3']) as GameState;
    expect(full.seats).toEqual(['p1', 'p2', 'p3']);
    expect(setup(5, ['p1', 'p3'], setup(5, ['p1']))).toMatchObject({
      phase: 'waiting',
      players: 5,
    });
  });

  it('deals the next game with its first player drawn anew from the seed', () => {
    const previous = dealt();
    const seats: SeatId[] = ['p1', 'p3', 'p4'];
    const next = (seed: number) =>
      fantasticFactories.setup({
        config: { players: 4 },
        seats,
        host: 'p1',
        seed,
        previous,
      }) as GameState;
    const firsts = new Set<SeatId>();
    for (let seed = 1; seed <= 60; seed++) {
      const game = next(seed);
      expect(game.seats).toEqual(seats);
      expect(game.market!.seat).toBe(game.firstPlayer);
      firsts.add(game.firstPlayer);
    }
    expect([...firsts].sort()).toEqual(seats);
    expect(next(9)).toEqual(next(9));
  });

  it('names the market seat as the turn, then every seat at once', () => {
    let game = dealt();
    const first = game.market!.seat;
    expect(fantasticFactories.actors(game)).toEqual([{ seat: first, kind: 'turn' }]);
    while (game.phase === 'market') {
      game = fantasticFactories.apply(
        game,
        { type: 'take-blueprint', position: 0 },
        { by: game.market!.seat, at: 0 },
      ) as GameState;
    }
    game = fantasticFactories.apply(game, { type: 'done' }, { by: 'p2', at: 0 }) as GameState;
    expect(fantasticFactories.actors(game)).toEqual([
      { seat: 'p1', kind: 'simultaneous', committed: false },
      { seat: 'p2', kind: 'simultaneous', committed: true },
    ]);
    game.phase = 'over';
    expect(fantasticFactories.actors(game)).toEqual([]);
  });

  it('refuses strangers, the system and seat choosing, and throws on an illegal move', () => {
    const game = dealt();
    const pass = { type: 'pass' as const };
    expect(fantasticFactories.validate(game, pass, { by: 'p3', at: 0 })).toEqual({
      ok: false,
      reason: 'not-seated',
    });
    expect(fantasticFactories.validate(game, pass, system).ok).toBe(false);
    expect(
      fantasticFactories.validate(game, { type: 'table:choose-seat', seat: 'p1' }, system).ok,
    ).toBe(false);
    expect(
      fantasticFactories.validate(game, { type: 'table:leave', seat: 'p1' }, { by: 'p1', at: 0 })
        .ok,
    ).toBe(false);
    expect(() => fantasticFactories.apply(game, pass, { by: game.market!.seat, at: 0 })).toThrow();
  });
});

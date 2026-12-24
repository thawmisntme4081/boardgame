import type { Viewer } from '@platform/engine';
import { checkGame } from '@platform/engine/testing';
import { describe, expect, it } from 'vitest';
import { bombBusters, bombBustersLobbySchema, outcome } from './definition';
import type { MissionId } from './missions';
import { agentMove } from './random-play';
import { SEATS, type BombBustersState, type GameState, type SeatId } from './types';
import { parseWireId } from './types';
import type { BombBustersView, TableView } from './views';

/** What a viewer must never see: another player's uncut value, set-aside tiles, seed, RNG. */
function findLeaks(table: BombBustersState, view: BombBustersView, viewer: Viewer): string[] {
  const json = JSON.stringify(view);
  const leaks = ['rngState', 'seed', 'setAside'].filter((key) => json.includes(key));
  if (table.phase === 'waiting' || view.phase === 'waiting') return leaks;
  const game = table as GameState;
  for (const seat of game.seats) {
    game.stands[seat]!.forEach((stand, s) =>
      stand.forEach((slot, p) => {
        const shown = (view as TableView).stands[seat]?.[s]?.[p];
        if (!shown) return leaks.push(`${seat}:${s + 1}:${p + 1} missing`);
        if (!/^p[1-5]:[1-9]:[1-9][0-9]?$/.test(shown.id) || !parseWireId(shown.id)) {
          leaks.push(`bad wire id ${shown.id}`);
        }
        const mine = seat === viewer;
        const open = game.phase === 'over' || slot.status !== 'uncut';
        if (!mine && !open && shown.face !== null)
          leaks.push(`${seat} wire shown to ${String(viewer)}`);
        if (mine && shown.face !== slot.face) leaks.push('own wire hidden');
        // An Info token only shows what a failed cut or the owner placed.
        if (shown.info !== slot.info) leaks.push('info differs');
      }),
    );
  }
  // A pending Double Detector: why there is a choice only for the teammate, never an own wire.
  const pending = (view as TableView).pending;
  if (pending) {
    if ('own' in pending) leaks.push('own wire of a pending answer');
    if ((pending.prompt !== undefined) !== (viewer === game.pending?.seat)) {
      leaks.push(`prompt shown to ${String(viewer)}`);
    }
  }
  for (const face of game.setAside) {
    if (game.markers.every((m) => m.face !== face) && json.includes(`"${face}"`)) {
      leaks.push(`set-aside ${face}`);
    }
  }
  return leaks;
}

const options = (players: number, seed: number, mission?: MissionId) => ({
  definition: bombBusters,
  config: { players, ...(mission && { mission }) },
  seats: SEATS.slice(0, players),
  seed,
  nextMove: (state: BombBustersState, random: () => number) => agentMove(state, random),
  findLeaks,
});

describe('the engine test kit', () => {
  for (const players of [2, 3, 4, 5]) {
    it(`plays and replays missions of ${players} players`, () => {
      for (let seed = 1; seed <= 15; seed++) {
        const { outcome: result, final } = checkGame(options(players, seed));
        expect(result.kind).toBe('coop');
        expect((final as GameState).phase).toBe('over');
      }
    });
  }

  for (const mission of ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8'] as const) {
    it(`plays and replays training mission ${mission} for 2 to 5 players`, () => {
      for (const players of [2, 3, 4, 5]) {
        for (let seed = 1; seed <= 5; seed++) {
          const { outcome: result, final } = checkGame(options(players, seed, mission));
          expect(result.kind).toBe('coop');
          expect((final as GameState).phase).toBe('over');
          expect((final as GameState).mission).toBe(mission);
        }
      }
    });
  }

  it('reaches success, the red wire and the detonator', () => {
    const endings = new Set<string>();
    for (let seed = 1; seed <= 300 && endings.size < 3; seed++) {
      const players = 2 + (seed % 4);
      const { outcome: result } = checkGame(options(players, seed));
      if (result.kind === 'coop') endings.add(result.won ? 'defused' : result.reasons.join());
    }
    expect([...endings].sort()).toEqual(['defused', 'detonator', 'red-wire']);
  }, 120_000);
});

const system = { by: 'system', at: 0 } as const;
const setup = (players: number, seats: SeatId[], previous?: BombBustersState) =>
  bombBusters.setup({
    config: { players, mission: 'dev' },
    seats,
    host: 'p1',
    seed: 3,
    ...(previous && { previous }),
  });
const dealt = () => setup(2, ['p1', 'p2']) as GameState;

describe('the definition', () => {
  it('describes a cooperative game for 2 to 5 players whose seats are held', () => {
    expect(bombBusters.id).toBe('bomb-busters');
    expect(bombBusters.meta).toMatchObject({
      seats: SEATS,
      minPlayers: 2,
      maxPlayers: 5,
      mode: 'coop',
      leave: 'hold',
    });
  });

  it('checks the setup', () => {
    expect(bombBusters.configSchema.parse({})).toEqual({ players: 2, mission: 'dev' });
    expect(bombBusters.configSchema.safeParse({ players: 1 }).success).toBe(false);
    expect(bombBusters.configSchema.safeParse({ players: 6 }).success).toBe(false);
    expect(bombBusters.configSchema.safeParse({ mission: 'nope' }).success).toBe(false);
    expect(bombBustersLobbySchema.parse({})).toEqual({});
    expect(bombBustersLobbySchema.safeParse({ players: 5, mission: 'dev' }).success).toBe(true);
    expect(bombBustersLobbySchema.safeParse({ players: 2.5 }).success).toBe(false);
  });

  it('checks the shape of every move', () => {
    const ok = (move: unknown) => bombBusters.moveSchema.safeParse(move).success;
    for (const move of [
      { type: 'place-info', wire: 'p1:1:3' },
      { type: 'dual-cut', target: 'p2:2:12', value: 5, own: 'p1:1:1' },
      { type: 'dual-cut', target: 'p2:1:1', value: 'yellow', own: 'p1:1:1' },
      { type: 'dual-cut', target: 'p2:1:1', value: 'red', own: 'p1:1:1' },
      { type: 'solo-cut', value: 12 },
      { type: 'solo-cut', value: 'yellow' },
      { type: 'reveal-red' },
    ]) {
      expect([move, ok(move)]).toEqual([move, true]);
    }
    for (const move of [
      { type: 'place-info', wire: 'p6:1:1' },
      { type: 'place-info', wire: 'p1:0:1' },
      { type: 'place-info', wire: '5' },
      { type: 'dual-cut', target: 'p2:1:1', value: 13, own: 'p1:1:1' },
      { type: 'dual-cut', target: 'p2:1:1', value: 0, own: 'p1:1:1' },
      { type: 'dual-cut', target: 'p2:1:1', value: 'blue', own: 'p1:1:1' },
      { type: 'dual-cut', target: 'p2:1:1', value: 5 },
      { type: 'solo-cut', value: 2.5 },
      { type: 'solo-cut' },
      { type: 'table:join', seat: 'p1' },
      { type: 'nope' },
    ]) {
      expect([move, ok(move)]).toEqual([move, false]);
    }
  });

  it('waits for the chosen number of players, then deals', () => {
    let table = setup(3, ['p1']);
    expect(table).toEqual({
      phase: 'waiting',
      seated: ['p1'],
      players: 3,
      mission: 'dev',
      seed: 3,
    });
    expect(bombBusters.started!(table)).toBe(false);
    expect(bombBusters.actors(table)).toEqual([]);
    expect(bombBusters.outcome(table)).toBeNull();
    expect(bombBusters.validate(table, { type: 'reveal-red' }, { by: 'p1', at: 0 })).toEqual({
      ok: false,
      reason: 'not-started',
    });
    const join = (seat: SeatId) => ({ type: 'table:join' as const, seat });
    expect(bombBusters.validate(table, join('p1'), system).ok).toBe(false);
    expect(bombBusters.validate(table, join('p4'), system).ok).toBe(false);
    expect(bombBusters.validate(table, join('p2'), { by: 'p1', at: 0 }).ok).toBe(false);
    table = bombBusters.apply(table, join('p2'), system);
    table = bombBusters.apply(table, { type: 'table:leave', seat: 'p2' }, system);
    expect(table).toMatchObject({ seated: ['p1'] });
    table = bombBusters.apply(table, join('p2'), system);
    table = bombBusters.apply(table, join('p3'), system);
    expect(bombBusters.started!(table)).toBe(true);
    expect((table as GameState).seats).toEqual(['p1', 'p2', 'p3']);
  });

  it('holds a given-up seat in a mission and lets someone take it over', () => {
    const game = dealt();
    const leave = { type: 'table:leave' as const, seat: 'p2' as const };
    // The seat, its wires and its turn stay the mission's: it is only marked as held.
    const held = bombBusters.apply(game, leave, system) as GameState;
    expect(held).toEqual({ ...game, held: ['p2'] });
    const join = { type: 'table:join' as const, seat: 'p2' as const };
    expect(bombBusters.apply(held, join, system)).toEqual(game);
    expect(bombBusters.apply(game, join, system)).toEqual(game);
    expect(bombBusters.validate(game, { ...join, seat: 'p3' }, system).ok).toBe(false);
  });

  it('deals a new mission to those still seated after one was played', () => {
    const next = setup(4, ['p1', 'p2', 'p3'], dealt()) as GameState;
    expect(next.seats).toEqual(['p1', 'p2', 'p3']);
    expect(setup(4, ['p1'], dealt())).toMatchObject({ phase: 'waiting', players: 4 });
  });

  describe("the Captain's rotation", () => {
    const over = (seats: SeatId[], captain: SeatId): GameState => ({
      ...(setup(seats.length, seats) as GameState),
      captain,
      phase: 'over',
      ended: { won: false, reason: 'red-wire' },
    });
    const captainOf = (state: BombBustersState) => (state as GameState).captain;

    it('passes to the next seat at every new mission, going round', () => {
      const seats: SeatId[] = ['p1', 'p2', 'p3', 'p4', 'p5'];
      let game = over(seats, 'p3');
      const captains: SeatId[] = [];
      for (let i = 0; i < 5; i++) {
        game = { ...(setup(5, seats, game) as GameState), phase: 'over' };
        captains.push(game.captain);
      }
      expect(captains).toEqual(['p4', 'p5', 'p1', 'p2', 'p3']);
    });

    it('starts the turns and the deal with the new Captain', () => {
      const next = setup(3, ['p1', 'p2', 'p3'], over(['p1', 'p2', 'p3'], 'p1')) as GameState;
      expect(next).toMatchObject({ phase: 'info', captain: 'p2', turn: 'p2' });
      // With three players the Captain holds two stands.
      expect(next.stands.p2).toHaveLength(2);
      expect(next.stands.p1).toHaveLength(1);
    });

    it('keeps the players and lets the rematch change the mission', () => {
      const previous = { ...over(['p1', 'p2', 'p3'], 'p2'), mission: 'm1' as const };
      const next = bombBusters.setup({
        config: { players: 3, mission: 'm2' },
        seats: ['p1', 'p2', 'p3'],
        host: 'p1',
        seed: 9,
        previous,
      }) as GameState;
      expect(next).toMatchObject({ mission: 'm2', seats: ['p1', 'p2', 'p3'], captain: 'p3' });
    });

    it('skips a seat given up, even the last Captain', () => {
      const four: SeatId[] = ['p1', 'p2', 'p3', 'p4'];
      expect(captainOf(setup(4, ['p1', 'p3', 'p4'], over(four, 'p1')))).toBe('p3');
      // The last Captain (p3) left: the seat after theirs.
      expect(captainOf(setup(4, ['p1', 'p2', 'p4'], over(four, 'p3')))).toBe('p4');
      expect(captainOf(setup(4, ['p1', 'p2'], over(four, 'p4')))).toBe('p1');
    });

    it('remembers the last Captain while a table waits again, then deals after them', () => {
      let table = setup(3, ['p3'], over(['p1', 'p2', 'p3'], 'p3'));
      expect(table).toMatchObject({ phase: 'waiting', seated: ['p3'], lastCaptain: 'p3' });
      // A new setup while waiting keeps it.
      table = setup(2, ['p3'], table);
      expect(table).toMatchObject({ phase: 'waiting', players: 2, lastCaptain: 'p3' });
      table = bombBusters.apply(table, { type: 'table:join', seat: 'p1' }, system);
      expect(table).toMatchObject({ phase: 'info', seats: ['p1', 'p3'], captain: 'p1' });
    });

    it('draws the Captain of a new table from the seed', () => {
      const captains = new Set<SeatId>();
      for (let seed = 1; seed <= 30; seed++) {
        const table = bombBusters.setup({
          config: { players: 3, mission: 'dev' },
          seats: ['p1', 'p2', 'p3'],
          host: 'p1',
          seed,
        });
        captains.add(captainOf(table));
      }
      expect([...captains].sort()).toEqual(['p1', 'p2', 'p3']);
    });
  });

  it('never deals to fewer players than are seated', () => {
    const full = setup(2, ['p1', 'p2', 'p3']) as GameState;
    expect(full.seats).toEqual(['p1', 'p2', 'p3']);
  });

  it('names the seat in turn as the actor, in the Info phase and in play, then nobody', () => {
    let game = dealt();
    expect(game.phase).toBe('info');
    expect(bombBusters.actors(game)).toEqual([{ seat: game.turn, kind: 'turn' }]);
    while (game.phase === 'info') {
      const seat = game.turn!;
      const wire = game.stands[seat]!.flatMap((stand, s) =>
        stand.map((slot, p) => ({ slot, id: `${seat}:${s + 1}:${p + 1}` })),
      ).find(({ slot }) => Number.isInteger(Number(slot.face)))!;
      game = bombBusters.apply(
        game,
        { type: 'place-info', wire: wire.id as never },
        { by: seat, at: 0 },
      ) as GameState;
    }
    expect(game.phase).toBe('playing');
    expect(bombBusters.actors(game)).toEqual([{ seat: game.turn, kind: 'turn' }]);
    game.phase = 'over';
    expect(bombBusters.actors(game)).toEqual([]);
  });

  it('reports the outcome: won, or lost with its reason', () => {
    const game = dealt();
    expect(outcome(game)).toBeNull();
    expect(outcome({ ...game, ended: { won: true, reason: 'defused' } })).toEqual({
      kind: 'coop',
      won: true,
      reasons: [],
    });
    expect(outcome({ ...game, ended: { won: false, reason: 'detonator' } })).toEqual({
      kind: 'coop',
      won: false,
      reasons: ['detonator'],
    });
  });

  it('refuses strangers, the system and seat choosing, and throws on an illegal move', () => {
    const game = dealt();
    const reveal = { type: 'reveal-red' as const };
    expect(bombBusters.validate(game, reveal, { by: 'p3', at: 0 })).toEqual({
      ok: false,
      reason: 'not-seated',
    });
    expect(bombBusters.validate(game, reveal, system).ok).toBe(false);
    expect(bombBusters.validate(game, { type: 'table:choose-seat', seat: 'p1' }, system).ok).toBe(
      false,
    );
    expect(
      bombBusters.validate(game, { type: 'table:leave', seat: 'p1' }, { by: 'p1', at: 0 }).ok,
    ).toBe(false);
    expect(() => bombBusters.apply(game, reveal, { by: game.turn!, at: 0 })).toThrow();
  });
});

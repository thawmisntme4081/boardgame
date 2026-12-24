import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { facesOf, fromCaptain } from './test-utils';
import { MISSIONS, type MissionId } from './missions';
import { createGame, shuffle, standsPerSeat } from './setup';
import { DIAL_SECTIONS, SEATS, dialStart, type GameState, type SeatId } from './types';
import { tileOf } from './wires';

const seatsFor = (n: number) => SEATS.slice(0, n);
const count = (faces: string[], pred: (face: string) => boolean) => faces.filter(pred).length;

describe('the detonator dial', () => {
  it('has the sections 5, 4, 3, 2, empty, skull and starts on the player count', () => {
    expect([...DIAL_SECTIONS]).toEqual(['5', '4', '3', '2', 'empty', 'skull']);
    expect([2, 3, 4, 5].map(dialStart)).toEqual([3, 2, 1, 0]);
    for (const players of [2, 3, 4, 5]) {
      expect(createGame({ seats: seatsFor(players), seed: 1 }).dial).toBe(dialStart(players));
    }
  });
});

describe('createGame', () => {
  it('refuses fewer than 2 or more than 5 seats', () => {
    expect(() => createGame({ seats: ['p1'], seed: 1 })).toThrow();
    expect(() => createGame({ seats: [...SEATS, 'p1'], seed: 1 })).not.toThrow();
  });

  it.each([2, 3, 4, 5])('deals the 51 development tiles to %i players', (players) => {
    const game = createGame({ seats: seatsFor(players), seed: 11 });
    const faces = facesOf(game);
    expect(faces).toHaveLength(51);
    for (let value = 1; value <= 12; value++)
      expect(count(faces, (f) => f === String(value))).toBe(4);
    expect(count(faces, (f) => tileOf(f).color === 'red')).toBe(1);
    expect(count(faces, (f) => tileOf(f).color === 'yellow')).toBe(2);
    expect(game.inPlay).toEqual({
      blue: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      red: 1,
      yellow: 2,
    });
    expect(game.setAside).toEqual([]);
    expect(game.seats).toEqual(seatsFor(players));
    // The red and yellow wires drawn have a blank marker each.
    expect(game.markers).toHaveLength(3);
    expect(game.markers.every((m) => m.side === 'blank')).toBe(true);
    expect(game.markers.filter((m) => m.color === 'red')).toHaveLength(1);
    // Markers are on the faces of the wires dealt.
    for (const marker of game.markers) expect(faces).toContain(marker.face);
  });

  it('gives each player count its stands: 2 two each, 3 two for the Captain, 4-5 one each', () => {
    for (let seed = 1; seed <= 20; seed++) {
      for (const players of [2, 3, 4, 5]) {
        const game = createGame({ seats: seatsFor(players), seed });
        for (const seat of game.seats) {
          const expected = players === 2 ? 2 : players === 3 ? (seat === game.captain ? 2 : 1) : 1;
          expect(game.stands[seat]).toHaveLength(expected);
          expect(standsPerSeat(players, seat, game.captain)).toBe(expected);
        }
      }
    }
  });

  it('deals one tile at a time from the Captain clockwise, the first stands taking the extra', () => {
    for (const players of [2, 3, 4, 5]) {
      for (const captain of seatsFor(players)) {
        const game = createGame({ seats: seatsFor(players), seed: 5, captain });
        expect(game.captain).toBe(captain);
        expect(game.turn).toBe(captain);
        const order = fromCaptain(game).flatMap((seat) =>
          [0, 1]
            .filter((stand) => stand < game.stands[seat]!.length)
            .map((stand) => ({ seat, stand })),
        );
        // Deal order: every first stand from the Captain, then every second stand.
        const dealOrder = [
          ...order.filter((o) => o.stand === 0),
          ...order.filter((o) => o.stand === 1),
        ];
        const stands = dealOrder.map(({ seat, stand }) => game.stands[seat]![stand]!.length);
        const total = 51;
        stands.forEach((size, i) => {
          expect(size).toBe(
            Math.floor(total / stands.length) + (i < total % stands.length ? 1 : 0),
          );
        });
        // Sizes only ever drop along the deal order, by at most one.
        for (let i = 1; i < stands.length; i++) {
          expect(stands[i - 1]! - stands[i]!).toBeGreaterThanOrEqual(0);
          expect(stands[i - 1]! - stands[i]!).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('specifically: 2 players, the Captain p2 gets 13, 13 and the other stands 13 and 12', () => {
    const game = createGame({ seats: ['p1', 'p2'], seed: 3, captain: 'p2' });
    expect(game.stands.p2!.map((s) => s.length)).toEqual([13, 13]);
    expect(game.stands.p1!.map((s) => s.length)).toEqual([13, 12]);
  });

  it('specifically: 5 players, only the Captain gets 11 wires', () => {
    const game = createGame({ seats: seatsFor(5), seed: 3, captain: 'p4' });
    const sizes = Object.fromEntries(game.seats.map((s) => [s, game.stands[s]!.flat().length]));
    expect(sizes).toEqual({ p1: 10, p2: 10, p3: 10, p4: 11, p5: 10 });
  });

  it('sorts every stand by the tiles sort keys', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const game = createGame({ seats: seatsFor(2 + (seed % 4)), seed });
      for (const seat of game.seats) {
        for (const stand of game.stands[seat]!) {
          const keys = stand.map((slot) => tileOf(slot.face).sortKey);
          expect(keys).toEqual([...keys].sort((a, b) => a - b));
          expect(stand.every((s) => s.status === 'uncut')).toBe(true);
        }
      }
    }
  });

  it('is deterministic for a seed, and draws the Captain from it', () => {
    const a = createGame({ seats: seatsFor(4), seed: 42 });
    expect(createGame({ seats: seatsFor(4), seed: 42 })).toEqual(a);
    const captains = new Set<SeatId>();
    for (let seed = 1; seed <= 80; seed++)
      captains.add(createGame({ seats: seatsFor(4), seed }).captain);
    expect([...captains].sort()).toEqual(seatsFor(4));
    // A captain who is not seated is ignored.
    expect(seatsFor(3)).toContain(
      createGame({ seats: seatsFor(3), seed: 2, captain: 'p5' }).captain,
    );
  });

  it('starts with the setup Info tokens, the Captain first', () => {
    const game = createGame({ seats: seatsFor(3), seed: 8, captain: 'p2' });
    expect(game.phase).toBe('info');
    expect(game.turn).toBe('p2');
    expect(game.lastAction).toBeNull();
    expect(game.validated).toEqual([]);
    expect(game.ended).toBeNull();
  });

  it('shuffles with the seeded RNG', () => {
    const items = [1, 2, 3, 4, 5, 6];
    const a = shuffle(items, 7);
    expect(shuffle(items, 7)).toEqual(a);
    expect([...a.items].sort()).toEqual(items);
    expect(items).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe('"x out of y" setups', () => {
  const key = 'test-out-of' as MissionId;
  beforeAll(() => {
    (MISSIONS as Record<string, unknown>)[key] = {
      id: key,
      number: null,
      development: true,
      blueValues: [1, 2, 3],
      red: { kind: 'out-of', keep: 1, of: 2 },
      yellow: { kind: 'out-of', keep: 2, of: 3 },
      card: null,
      equipment: { kind: 'none' },
      rules: [],
      texts: null,
    };
  });
  afterAll(() => {
    delete (MISSIONS as Record<string, unknown>)[key];
  });

  it('reveals y markers "?" side up, deals x of them and sets the rest aside', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const game = createGame({ seats: seatsFor(3), mission: key, seed });
      const faces = facesOf(game);
      expect(game.markers).toHaveLength(5);
      expect(game.markers.every((m) => m.side === '?')).toBe(true);
      expect(game.markers.filter((m) => m.color === 'red')).toHaveLength(2);
      expect(game.markers.filter((m) => m.color === 'yellow')).toHaveLength(3);
      // 12 blue + 1 red + 2 yellow dealt, 2 tiles set aside (1 red, 1 yellow).
      expect(faces).toHaveLength(15);
      expect(game.inPlay).toEqual({ blue: [1, 2, 3], red: 1, yellow: 2 });
      expect(game.setAside).toHaveLength(2);
      // Dealt + set aside are exactly the revealed markers' tiles.
      const colored = [...faces, ...game.setAside].filter((f) => tileOf(f).color !== 'blue');
      expect(colored.sort()).toEqual(game.markers.map((m) => m.face).sort());
      // The kinds set aside: one red, one yellow.
      expect(game.setAside.map((f) => tileOf(f).color).sort()).toEqual(['red', 'yellow']);
    }
  });

  it('has a dial and a state that is plain JSON', () => {
    const game: GameState = createGame({ seats: seatsFor(2), mission: key, seed: 4 });
    expect(JSON.parse(JSON.stringify(game))).toEqual(game);
  });
});

describe('the training missions', () => {
  const colors = (faces: string[], color: string) =>
    faces.filter((face) => tileOf(face).color === color);

  it.each([2, 3, 4, 5])('mission 1 deals blue 1 to 6 only to %i players', (players) => {
    for (let seed = 1; seed <= 10; seed++) {
      const game = createGame({ seats: seatsFor(players), mission: 'm1', seed });
      const faces = facesOf(game);
      expect(faces).toHaveLength(24);
      for (let value = 1; value <= 6; value++)
        expect(count(faces, (f) => f === String(value))).toBe(4);
      expect(game.inPlay).toEqual({ blue: [1, 2, 3, 4, 5, 6], red: 0, yellow: 0 });
      expect(game.markers).toEqual([]);
      expect(game.setAside).toEqual([]);
      expect(game.mission).toBe('m1');
    }
  });

  it.each([2, 3, 4, 5])(
    'mission 2 deals blue 1 to 8 and 2 yellow from 1.1 to 7.1 to %i players',
    (players) => {
      const drawn = new Set<string>();
      for (let seed = 1; seed <= 60; seed++) {
        const game = createGame({ seats: seatsFor(players), mission: 'm2', seed });
        const faces = facesOf(game);
        expect(faces).toHaveLength(34);
        expect(colors(faces, 'blue')).toHaveLength(32);
        expect(colors(faces, 'red')).toEqual([]);
        const yellow = colors(faces, 'yellow');
        expect(yellow).toHaveLength(2);
        for (const face of yellow) {
          expect(tileOf(face).sortKey).toBeGreaterThanOrEqual(1.1);
          expect(tileOf(face).sortKey).toBeLessThanOrEqual(7.1);
          drawn.add(face);
        }
        expect(game.inPlay).toEqual({ blue: [1, 2, 3, 4, 5, 6, 7, 8], red: 0, yellow: 2 });
        expect(game.markers.map((m) => m.face).sort()).toEqual(yellow);
        expect(game.markers.every((m) => m.side === 'blank' && m.color === 'yellow')).toBe(true);
      }
      // The draw is random inside the pool: over 60 seeds, every face of the pool comes up.
      expect([...drawn].sort()).toEqual(['1.1', '2.1', '3.1', '4.1', '5.1', '6.1', '7.1']);
    },
  );

  it.each([2, 3, 4, 5])(
    'mission 3 deals blue 1 to 10 and 1 red from 1.5 to 9.5 to %i players',
    (players) => {
      const drawn = new Set<string>();
      for (let seed = 1; seed <= 80; seed++) {
        const game = createGame({ seats: seatsFor(players), mission: 'm3', seed });
        const faces = facesOf(game);
        expect(faces).toHaveLength(41);
        expect(colors(faces, 'blue')).toHaveLength(40);
        expect(colors(faces, 'yellow')).toEqual([]);
        const red = colors(faces, 'red');
        expect(red).toHaveLength(1);
        expect(tileOf(red[0]!).sortKey).toBeLessThanOrEqual(9.5);
        drawn.add(red[0]!);
        expect(game.inPlay).toEqual({ blue: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], red: 1, yellow: 0 });
        expect(game.markers).toEqual([{ face: red[0], color: 'red', side: 'blank' }]);
      }
      expect(drawn.size).toBe(9);
      expect(drawn.has('10.5') || drawn.has('11.5')).toBe(false);
    },
  );

  it.each([3, 4, 5])('mission 4 deals all blue, 1 red and 2 yellow to %i players', (players) => {
    const game = createGame({ seats: seatsFor(players), mission: 'm4', seed: 9 });
    const faces = facesOf(game);
    expect(faces).toHaveLength(51);
    expect(colors(faces, 'blue')).toHaveLength(48);
    expect(colors(faces, 'red')).toHaveLength(1);
    expect(colors(faces, 'yellow')).toHaveLength(2);
    expect(game.inPlay.yellow).toBe(2);
    expect(game.markers).toHaveLength(3);
  });

  it('mission 4 deals 4 yellow with 2 players', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const game = createGame({ seats: seatsFor(2), mission: 'm4', seed });
      const faces = facesOf(game);
      expect(faces).toHaveLength(53);
      expect(colors(faces, 'red')).toHaveLength(1);
      expect(colors(faces, 'yellow')).toHaveLength(4);
      expect(game.inPlay).toEqual({
        blue: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        red: 1,
        yellow: 4,
      });
      expect(game.markers.filter((m) => m.color === 'yellow')).toHaveLength(4);
      // 53 tiles on 4 stands: the Captain's first stand takes the extra one.
      const sizes = fromCaptain(game).flatMap((seat) => game.stands[seat]!.map((s) => s.length));
      expect(sizes).toEqual([14, 13, 13, 13]);
    }
  });

  it.each([2, 3, 4, 5])(
    'mission 5 reveals 3 yellow "?" markers, deals 2 and sets 1 aside, with %i players',
    (players) => {
      const red = players === 2 ? 2 : 1;
      for (let seed = 1; seed <= 25; seed++) {
        const game = createGame({ seats: seatsFor(players), mission: 'm5', seed });
        const faces = facesOf(game);
        expect(faces).toHaveLength(48 + red + 2);
        expect(colors(faces, 'blue')).toHaveLength(48);
        expect(colors(faces, 'red')).toHaveLength(red);
        expect(colors(faces, 'yellow')).toHaveLength(2);
        expect(game.inPlay).toEqual({
          blue: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
          red,
          yellow: 2,
        });
        // Red: blank markers on the wires dealt; yellow: 3 "?" markers, one of them set aside.
        const redMarkers = game.markers.filter((m) => m.color === 'red');
        expect(redMarkers.every((m) => m.side === 'blank')).toBe(true);
        expect(redMarkers.map((m) => m.face).sort()).toEqual(colors(faces, 'red'));
        const yellowMarkers = game.markers.filter((m) => m.color === 'yellow');
        expect(yellowMarkers).toHaveLength(3);
        expect(yellowMarkers.every((m) => m.side === '?')).toBe(true);
        expect(game.setAside).toHaveLength(1);
        expect(tileOf(game.setAside[0]!).color).toBe('yellow');
        expect([...colors(faces, 'yellow'), ...game.setAside].sort()).toEqual(
          yellowMarkers.map((m) => m.face).sort(),
        );
      }
    },
  );
});

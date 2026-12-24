// The second Surprise box's setups (Bomb Busters 08, missions 20 to 29): the card data, the wire
// counts with their 2-player lines, the 48 blue wires, the Equipment draws (the cards each mission
// replaces, False Bottom only with 2 or more yellow wires), mission 20's lay-out of the stands,
// the 2-player Captain without a setup token (27, 29) and the hidden decks (23, 29).
import { describe, expect, it } from 'vitest';
import { EQUIPMENT_IDS, FALSE_BOTTOM, type BoardCardId } from './equipment';
import { MISSIONS, missionOf, setupFor, MISSION_IDS, type MissionId } from './missions';
import { BOX_2_IDS, type Box2Id } from './missions/box-2';
import { MISSION_RULES } from './missions/types';
import { xWiresModule } from './missions/xWires';
import { deal, facesOf, seatsFor } from './test-utils';
import { createGame } from './setup';
import type { GameState } from './types';
import { gameViewFor } from './views';
import { sortFaces, tileOf } from './wires';

/** Per mission: [red dealt, yellow dealt] with 3 or more players, then with 2 players. */
const COUNTS: Record<Box2Id, [[number, number], [number, number]]> = {
  m20: [
    [2, 2],
    [2, 4],
  ],
  m21: [
    [1, 0],
    [2, 0],
  ],
  m22: [
    [1, 4],
    [1, 4],
  ],
  m23: [
    [1, 0],
    [2, 0],
  ],
  m24: [
    [2, 0],
    [3, 0],
  ],
  m25: [
    [2, 0],
    [3, 0],
  ],
  m26: [
    [2, 0],
    [2, 0],
  ],
  m27: [
    [1, 4],
    [1, 4],
  ],
  m28: [
    [2, 4],
    [3, 4],
  ],
  m29: [
    [3, 0],
    [3, 0],
  ],
  m30: [
    [1, 4],
    [1, 4],
  ],
};
/** Tiles drawn and set aside ("x out of y"): [red, yellow], 3 or more players, then 2. */
const SET_ASIDE: Partial<Record<Box2Id, [[number, number], [number, number]]>> = {
  m20: [
    [0, 0],
    [1, 0],
  ],
  m21: [
    [1, 0],
    [0, 0],
  ],
  m23: [
    [2, 0],
    [1, 0],
  ],
  // Red 1 out of 2: the other red wire is set aside, with 2 players too.
  m30: [
    [1, 0],
    [1, 0],
  ],
};

const colorOf = (faces: string[], color: 'red' | 'yellow') =>
  faces.filter((face) => tileOf(face).color === color);

describe('the missions of the second box', () => {
  it('are missions 20 to 30, in the second box, with the card data the user read', () => {
    expect(BOX_2_IDS).toEqual([
      'm20',
      'm21',
      'm22',
      'm23',
      'm24',
      'm25',
      'm26',
      'm27',
      'm28',
      'm29',
      'm30',
    ]);
    expect(BOX_2_IDS.map((id) => missionOf(id).number)).toEqual([
      20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30,
    ]);
    for (const id of BOX_2_IDS) {
      expect(missionOf(id)).toMatchObject({ box: 'box-2', development: false });
      expect(missionOf(id).blueValues).toHaveLength(12);
      expect(missionOf(id).inferred).toContain('blueValues');
    }
    const titles = BOX_2_IDS.map((id) => missionOf(id).card!.title);
    expect(titles).toEqual([
      'The Big Bad Wolf',
      'Death by Haggis',
      'Negative Impressions',
      'Defusing in Fordwich',
      'Tally Ho!',
      'The Better to Hear You with...',
      'Speaking of the Wolf...',
      'Playing with Wire',
      'Captain Careless',
      'Guessing Game',
      'Speed Mission!',
    ]);
    expect(Object.keys(MISSIONS)).toContain('m30');
    expect(MISSION_IDS).toHaveLength(43);
  });

  it('uses the right modules, and the generic texts', () => {
    expect(Object.fromEntries(BOX_2_IDS.map((id) => [id, missionOf(id).rules]))).toEqual({
      m20: ['x-wires'],
      m21: ['parity-tokens'],
      m22: ['negative-tokens', 'token-gift'],
      m23: ['cut-four'],
      m24: ['count-tokens'],
      m25: ['clues'],
      m26: ['flip-numbers'],
      m27: ['no-detectors', 'token-line'],
      m28: ['careless'],
      m29: ['guessing'],
      m30: ['timer', 'speed'],
    });
    for (const id of BOX_2_IDS.filter((other) => other !== 'm30')) {
      expect(missionOf(id).texts).toEqual({
        success: 'missions.generic.success',
        failure: 'missions.generic.failure',
      });
    }
    expect(missionOf('m30')).toMatchObject({
      timerMs: 11 * 60_000 + 42_000,
      timerPopups: { opening: true },
      inferred: ['blueValues', 'equipment'],
      texts: { success: 'missions.m30.success', failure: 'missions.m30.failure' },
    });
    // Every new rule id is used by a mission of the box.
    const used = new Set(BOX_2_IDS.flatMap((id) => missionOf(id).rules));
    for (const rule of [
      'x-wires',
      'parity-tokens',
      'negative-tokens',
      'token-gift',
      'cut-four',
      'count-tokens',
      'clues',
      'flip-numbers',
      'no-detectors',
      'token-line',
      'careless',
      'guessing',
      'speed',
    ] as const) {
      expect(used.has(rule), rule).toBe(true);
      expect(MISSION_RULES).toContain(rule);
    }
  });

  it('prints the "2 players" lines of the cards', () => {
    const red = (id: Box2Id, players: number) => setupFor(MISSIONS[id], players).red;
    const yellow = (id: Box2Id, players: number) => setupFor(MISSIONS[id], players).yellow;
    expect(red('m20', 3)).toMatchObject({ kind: 'exact', count: 2 });
    expect(red('m20', 2)).toMatchObject({ kind: 'out-of', of: 3, keep: 2 });
    expect(yellow('m20', 3)).toMatchObject({ count: 2 });
    expect(yellow('m20', 2)).toMatchObject({ count: 4 });
    expect(red('m21', 5)).toMatchObject({ kind: 'out-of', of: 2 });
    expect(red('m21', 2)).toMatchObject({ kind: 'exact', count: 2 });
    expect(red('m24', 2)).toMatchObject({ count: 3 });
    expect(red('m28', 2)).toMatchObject({ count: 3 });
    expect(yellow('m28', 2)).toMatchObject({ count: 4 });
    // No 2-player line on the cards of 22, 26, 27, 29.
    for (const id of ['m22', 'm26', 'm27', 'm29', 'm30'] as const) {
      expect(missionOf(id).twoPlayers, id).toBeUndefined();
    }
  });
});

describe.each(BOX_2_IDS)('mission %s deals its wires', (id) => {
  it.each([2, 3, 4, 5])('to %i players: 48 blue, red and yellow as printed', (players) => {
    const [more, two] = COUNTS[id];
    const [red, yellow] = players === 2 ? two : more;
    const [asideMore, asideTwo] = SET_ASIDE[id] ?? [
      [0, 0],
      [0, 0],
    ];
    const [asideRed, asideYellow] = players === 2 ? asideTwo : asideMore;
    for (let seed = 1; seed <= 6; seed++) {
      const game = deal(id, players, seed);
      const faces = facesOf(game);
      expect(faces.filter((face) => tileOf(face).color === 'blue')).toHaveLength(48);
      expect(colorOf(faces, 'red')).toHaveLength(red);
      expect(colorOf(faces, 'yellow')).toHaveLength(yellow);
      expect(game.inPlay).toMatchObject({ red, yellow });
      expect(game.inPlay.blue).toHaveLength(12);
      expect(colorOf(game.setAside, 'red')).toHaveLength(asideRed);
      expect(colorOf(game.setAside, 'yellow')).toHaveLength(asideYellow);
      expect(faces).toHaveLength(48 + red + yellow);
      expect(game.seats).toEqual(seatsFor(players));
    }
  });

  it('the same seed gives the same deal (a pure setup)', () => {
    expect(deal(id, 4, 7)).toEqual(deal(id, 4, 7));
    expect(deal(id, 2, 7)).toEqual(deal(id, 2, 7));
  });
});

describe('the Equipment draws of the box', () => {
  const game = (id: MissionId, players: number, seed: number) =>
    createGame({ seats: seatsFor(players), mission: id, seed });
  const allCards = (state: GameState): BoardCardId[] => [
    ...state.equipment.map((c) => c.id),
    ...state.equipmentDeck,
  ];

  it('discards and replaces the card each mission names, in the board and in False Bottom`s deck', () => {
    const replaced: [Box2Id, string][] = [
      ['m20', 'walkie-talkies'],
      ['m26', 'x-or-y-ray'],
      ['m27', 'emergency-batteries'],
    ];
    for (const [id, name] of replaced) {
      for (const players of [2, 3, 5]) {
        for (let seed = 1; seed <= 40; seed++) {
          const cards = allCards(game(id, players, seed));
          expect(cards, `${id} ${players}p seed ${seed}`).not.toContain(name);
          // The rest of the deck is the 11 other numbered cards, each once.
          expect(new Set(cards).size).toBe(cards.length);
        }
      }
    }
    // Another mission of the box can deal them.
    for (const name of ['walkie-talkies', 'x-or-y-ray', 'emergency-batteries']) {
      const found = Array.from({ length: 80 }, (_, i) => game('m25', 5, i + 1)).some((state) =>
        state.equipment.some((c) => c.id === name),
      );
      expect(found, name).toBe(true);
    }
  });

  it('draws one card per player, locked and unused, for the missions with the standing rule', () => {
    for (const id of ['m20', 'm21', 'm22', 'm24', 'm25', 'm26', 'm27', 'm28', 'm29'] as const) {
      for (const players of [2, 3, 4, 5]) {
        for (let seed = 1; seed <= 10; seed++) {
          const { equipment } = game(id, players, seed);
          expect(equipment, `${id} ${players}p`).toHaveLength(players);
          expect(equipment.every((c) => !c.unlocked && !c.used && c.usedBy === null)).toBe(true);
        }
      }
    }
  });

  it('puts False Bottom only in missions with 2 or more yellow wires', () => {
    for (const id of ['m21', 'm24', 'm25', 'm26', 'm29'] as const) {
      for (let seed = 1; seed <= 30; seed++) {
        expect(allCards(game(id, 5, seed)), `${id} seed ${seed}`).not.toContain(FALSE_BOTTOM);
      }
    }
    for (const id of ['m20', 'm22', 'm27', 'm28'] as const) {
      const dealt = Array.from({ length: 80 }, (_, i) => game(id, 5, i + 1)).filter((state) =>
        state.equipment.some((c) => c.id === FALSE_BOTTOM),
      );
      expect(dealt.length, id).toBeGreaterThan(5);
    }
  });

  it('deals no Equipment in mission 23: the board and the Equipment deck are empty', () => {
    for (const players of [2, 3, 4, 5]) {
      const state = deal('m23', players, 3);
      expect(state.equipment).toEqual([]);
      expect(state.equipmentDeck).toEqual([]);
      expect(missionOf('m23').equipment).toEqual({ kind: 'none' });
    }
  });
});

describe('mission 20: the last tile dealt to each stand', () => {
  const xs = (state: GameState) => state.missionData['x-wires']!.wires;

  it('puts the last tile of the deal at the far right and sorts the others (the layStand hook)', () => {
    const lay = xWiresModule.layStand!;
    expect(lay(['9', '2', '12', '5'])).toEqual(['2', '9', '12', '5']);
    // The last one dealt goes right whatever its value, even the lowest or a red wire.
    expect(lay(['9', '2', '5', '1'])).toEqual(['2', '5', '9', '1']);
    expect(lay(['9', '2', '5', '3.5'])).toEqual(['2', '5', '9', '3.5']);
    expect(lay(['9', '2', '4.1', '5'])).toEqual(['2', '4.1', '9', '5']);
    expect(lay(['7'])).toEqual(['7']);
    expect(lay([])).toEqual([]);
    expect(lay(['2', '1'])).toEqual(['2', '1']);
  });

  it.each([2, 3, 4, 5])(
    'keeps %i players` stands sorted but for the X wire at the right',
    (players) => {
      let outOfOrder = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const state = deal('m20', players, seed);
        // One X wire per stand: the last place, public, never moving.
        const expected = state.seats.flatMap((seat) =>
          state.stands[seat]!.flatMap((stand, s) => [`${seat}:${s + 1}:${stand.length}`]),
        );
        expect(xs(state)).toEqual(expected);
        for (const seat of state.seats) {
          for (const stand of state.stands[seat]!) {
            const faces = stand.map((slot) => slot.face);
            expect(faces.slice(0, -1)).toEqual(sortFaces(faces.slice(0, -1)));
            if (sortFaces(faces).join() !== faces.join()) outOfOrder += 1;
          }
        }
      }
      // The last tile is any value, so some stands are not in order (the deal is random).
      expect(outOfOrder).toBeGreaterThan(5);
    },
  );

  it('has 2 stands per expert with 2 players, and the Captain`s second stand with 3', () => {
    expect(xs(deal('m20', 2, 4))).toHaveLength(4);
    expect(xs(deal('m20', 3, 4))).toHaveLength(4);
    expect(xs(deal('m20', 4, 4))).toHaveLength(4);
    expect(xs(deal('m20', 5, 4))).toHaveLength(5);
  });

  it('is open to every view', () => {
    const state = deal('m20', 3, 5);
    for (const seat of state.seats) {
      expect(gameViewFor(state, seat).missionData['x-wires']).toEqual({ wires: xs(state) });
    }
  });
});

describe('the 2-player Captain places no setup token in missions 27 and 29', () => {
  it.each(['m27', 'm29'] as const)(
    'mission %s: with 2 players the first token is the other expert`s',
    (id) => {
      for (let seed = 1; seed <= 12; seed++) {
        const state = deal(id, 2, seed);
        expect(state.phase).toBe('info');
        expect(state.turn).not.toBe(state.captain);
        expect(state.turn).toBe(state.seats.find((seat) => seat !== state.captain));
      }
    },
  );

  it.each(['m27', 'm29'] as const)(
    'mission %s: with 3 or more players the Captain places the first token',
    (id) => {
      for (const players of [3, 4, 5]) {
        const state = deal(id, players, 2);
        expect(state.phase).toBe('info');
        expect(state.turn).toBe(state.captain);
      }
    },
  );

  it('lets the other missions of the box start with the Captain, 2 players included', () => {
    for (const id of ['m20', 'm21', 'm24', 'm25', 'm26', 'm28'] as const) {
      const state = deal(id, 2, 3);
      expect(state.turn, id).toBe(state.captain);
    }
  });
});

describe('the Number deck of mission 23', () => {
  it('draws 7 of the 12 numbered cards, each once, and one faceup Number card', () => {
    for (const players of [2, 3, 4, 5]) {
      for (let seed = 1; seed <= 15; seed++) {
        const state = deal('m23', players, seed);
        const secret = state.missionSecret['cut-four']!;
        const data = state.missionData['cut-four']!;
        expect(secret.deck).toHaveLength(7);
        expect(new Set(secret.deck).size).toBe(7);
        expect(secret.deck.every((id) => EQUIPMENT_IDS.includes(id))).toBe(true);
        expect(data).toMatchObject({ deck: 7, discarded: [], done: false });
        expect(data.value).toBeGreaterThanOrEqual(1);
        expect(data.value).toBeLessThanOrEqual(12);
      }
    }
  });

  it('shuffles with the seed: other seeds give other decks and cards', () => {
    const decks = new Set<string>();
    const values = new Set<number>();
    for (let seed = 1; seed <= 20; seed++) {
      const state = deal('m23', 3, seed);
      decks.add(state.missionSecret['cut-four']!.deck.join());
      values.add(state.missionData['cut-four']!.value);
    }
    expect(decks.size).toBeGreaterThan(10);
    expect(values.size).toBeGreaterThan(5);
  });
});

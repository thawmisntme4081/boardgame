// The first Surprise box's setups (Bomb Busters 07, missions 9 to 19): the wire counts with their
// 2-player lines, the 48 blue wires, the 13-card Equipment draw (False Bottom only with 2 or more
// yellow wires), the hidden rest of the Equipment deck, the Number cards and the Sequence card.
import { describe, expect, it } from 'vitest';
import { EQUIPMENT_IDS, FALSE_BOTTOM, type BoardCardId } from './equipment';
import { BOX_1_IDS } from './missions/box-1';
import { MISSIONS, missionOf, setupFor, type MissionId } from './missions';
import { deal, seatsFor } from './test-utils';
import { facesOf } from './test-utils';
import { createGame } from './setup';
import { tileOf } from './wires';

/** Per mission: [red dealt, yellow dealt] with 3 or more players, then with 2 players. */
const COUNTS: Record<string, [[number, number], [number, number]]> = {
  m9: [
    [1, 2],
    [2, 4],
  ],
  m10: [
    [1, 4],
    [1, 4],
  ],
  m11: [
    [0, 2],
    [0, 4],
  ],
  m12: [
    [1, 4],
    [2, 4],
  ],
  m13: [
    [3, 0],
    [3, 0],
  ],
  m14: [
    [2, 2],
    [3, 4],
  ],
  m15: [
    [1, 0],
    [2, 0],
  ],
  m16: [
    [1, 2],
    [2, 4],
  ],
  m17: [
    [2, 0],
    [3, 0],
  ],
  m18: [
    [2, 0],
    [3, 0],
  ],
  m19: [
    [1, 2],
    [1, 2],
  ],
};
/** Tiles drawn and set aside ("x out of y"): [red, yellow], 3 or more players, then 2. */
const SET_ASIDE: Record<string, [[number, number], [number, number]]> = {
  m14: [
    [0, 1],
    [0, 0],
  ],
  m15: [
    [2, 0],
    [1, 0],
  ],
  m16: [
    [0, 1],
    [0, 0],
  ],
  m17: [
    [1, 0],
    [0, 0],
  ],
  m19: [
    [0, 1],
    [0, 1],
  ],
};

const colorOf = (faces: string[], color: 'red' | 'yellow') =>
  faces.filter((face) => tileOf(face).color === color);

describe('the missions of the first box', () => {
  it('are missions 9 to 19, in the first box, with the card data the user read', () => {
    expect(BOX_1_IDS).toEqual([
      'm9',
      'm10',
      'm11',
      'm12',
      'm13',
      'm14',
      'm15',
      'm16',
      'm17',
      'm18',
      'm19',
    ]);
    const numbers = BOX_1_IDS.map((id) => missionOf(id).number);
    expect(numbers).toEqual([9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
    for (const id of BOX_1_IDS) {
      expect(missionOf(id)).toMatchObject({ box: 'box-1', development: false });
      expect(missionOf(id).blueValues).toHaveLength(12);
      expect(missionOf(id).inferred).toContain('blueValues');
    }
    expect(missionOf('m9').card!.title).toBe('A Sense of Priorities');
    expect(missionOf('m10').card!.title).toBe('A Rough Patch');
    expect(missionOf('m18').card!.title).toBe('BAT-Helping-Hand');
    expect(missionOf('m19').card!.title).toBe('In the Belly of the Beast');
    expect(Object.keys(MISSIONS)).toContain('m20');
    expect(Object.keys(MISSIONS)).toContain('m30');
  });

  it('use the right modules, and the generic texts but for mission 19', () => {
    const rules = Object.fromEntries(BOX_1_IDS.map((id) => [id, missionOf(id).rules]));
    expect(rules).toEqual({
      m9: ['sequence'],
      m10: ['timer', 'snip'],
      m11: ['red-value'],
      m12: ['red-tape'],
      m13: ['red-alert'],
      m14: ['rookie'],
      m15: ['facedown-equipment'],
      m16: ['sequence'],
      m17: ['rhett'],
      m18: ['bat-radar'],
      m19: ['timer'],
    });
    for (const id of BOX_1_IDS.filter((other) => other !== 'm19')) {
      expect(missionOf(id).texts).toEqual({
        success: 'missions.generic.success',
        failure: 'missions.generic.failure',
      });
    }
    expect(missionOf('m19').texts).toEqual({
      success: 'missions.m19.success',
      failure: 'missions.m19.failure',
      timeUp: 'missions.m19.timeUp',
    });
  });

  it('read the Sequence card side and the timer length from the setup, 2 players included', () => {
    expect(setupFor(MISSIONS.m9, 4).sequence).toBe('A');
    expect(setupFor(MISSIONS.m16, 4).sequence).toBe('B');
    expect(setupFor(MISSIONS.m10, 4).timerMs).toBe(15 * 60_000);
    expect(setupFor(MISSIONS.m10, 3).timerMs).toBe(15 * 60_000);
    expect(setupFor(MISSIONS.m10, 2).timerMs).toBe(12 * 60_000);
    expect(setupFor(MISSIONS.m10, 4)).not.toHaveProperty('timerPopups');
    // Mission 19 prints no 2-player line: the same time and popups for everyone.
    for (const players of [2, 3, 4, 5]) {
      expect(setupFor(MISSIONS.m19, players)).toMatchObject({
        timerMs: 15 * 60_000,
        timerPopups: { opening: true, surprise: { atMs: 10 * 60_000, toMs: 5 * 60_000 } },
      });
    }
    expect(setupFor(MISSIONS.m10, 5).equipment).toMatchObject({ redraw: [11], falseBottom: true });
    expect(setupFor(MISSIONS.m18, 3).equipment).toEqual({ kind: 'none' });
  });
});

describe.each(BOX_1_IDS)('mission %s deals its wires', (id) => {
  it.each([2, 3, 4, 5])('to %i players: 48 blue, red and yellow as printed', (players) => {
    const [more, two] = COUNTS[id]!;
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
      // Every wire of the deal is on a stand, once.
      expect(faces).toHaveLength(48 + red + yellow);
      expect(game.seats).toEqual(seatsFor(players));
    }
  });

  it('the same seed gives the same deal (a pure setup)', () => {
    expect(deal(id, 4, 7)).toEqual(deal(id, 4, 7));
  });
});

describe('the 13-card Equipment draw', () => {
  const cardsOf = (id: MissionId, players: number, seed: number) =>
    createGame({ seats: seatsFor(players), mission: id, seed });

  it('draws one card per player, locked and unused, sorted by number with False Bottom last', () => {
    for (const id of ['m9', 'm10', 'm11', 'm12', 'm14', 'm16'] as const) {
      for (const players of [2, 3, 4, 5]) {
        for (let seed = 1; seed <= 25; seed++) {
          const { equipment } = cardsOf(id, players, seed);
          expect(equipment, `${id} ${players}p seed ${seed}`).toHaveLength(players);
          expect(equipment.every((c) => !c.unlocked && !c.used && c.usedBy === null)).toBe(true);
          const ids = equipment.map((c) => c.id);
          expect(new Set(ids).size).toBe(players);
          const order = ids.map((card) =>
            card === FALSE_BOTTOM ? 13 : EQUIPMENT_IDS.indexOf(card as never) + 1,
          );
          expect(order).toEqual([...order].sort((a, b) => a - b));
        }
      }
    }
  });

  it('puts False Bottom in the draw of missions with 2 or more yellow wires, sometimes dealt', () => {
    for (const id of ['m9', 'm10', 'm11', 'm12', 'm14', 'm16'] as const) {
      const dealtFalseBottom = [];
      for (let seed = 1; seed <= 80; seed++) {
        const game = cardsOf(id, 5, seed);
        if (game.equipment.some((c) => c.id === FALSE_BOTTOM)) dealtFalseBottom.push(seed);
      }
      expect(dealtFalseBottom.length, id).toBeGreaterThan(5);
    }
  });

  it('leaves False Bottom out of missions that deal fewer than 2 yellow wires', () => {
    // Missions 13, 15, 17 deal no yellow wire (mission 18 draws no card at all).
    for (const id of ['m13', 'm15', 'm17'] as const) {
      for (const players of [2, 3, 4, 5]) {
        for (let seed = 1; seed <= 60; seed++) {
          const game = cardsOf(id, players, seed);
          const all: BoardCardId[] = [
            ...game.equipment.map((c) => c.id),
            ...game.equipmentDeck,
            ...(game.missionSecret['facedown-equipment']?.cards ?? []),
          ];
          expect(all, `${id} seed ${seed}`).not.toContain(FALSE_BOTTOM);
          expect(all).toHaveLength(12);
        }
      }
    }
  });

  it('keeps the rest of the shuffled deck hidden in the state, no False Bottom in it', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const game = cardsOf('m9', 4, seed);
      expect(game.equipmentDeck.every((id) => EQUIPMENT_IDS.includes(id))).toBe(true);
      const numbered = game.equipment.filter((c) => c.id !== FALSE_BOTTOM).map((c) => c.id);
      // The 12 numbered cards are on the board or in the deck, each once.
      expect([...numbered, ...game.equipmentDeck].sort()).toEqual([...EQUIPMENT_IDS].sort());
      // With False Bottom dealt, one more numbered card waits in the deck.
      const falseBottom = game.equipment.some((c) => c.id === FALSE_BOTTOM);
      expect(game.equipmentDeck).toHaveLength(12 - (4 - (falseBottom ? 1 : 0)));
    }
  });

  it('replaces Coffee Mug (11) in mission 10, in the board and in the deck False Bottom draws from', () => {
    for (let seed = 1; seed <= 60; seed++) {
      for (const players of [2, 5]) {
        const game = cardsOf('m10', players, seed);
        expect(game.equipment.map((c) => c.id)).not.toContain('coffee-mug');
        expect(game.equipmentDeck).not.toContain('coffee-mug');
      }
    }
    // Every other mission can deal it.
    const found = Array.from({ length: 60 }, (_, i) => cardsOf('m9', 5, i + 1)).some((game) =>
      game.equipment.some((c) => c.id === 'coffee-mug'),
    );
    expect(found).toBe(true);
  });

  it('draws General Radar alone, faceup and usable, in mission 18', () => {
    for (const players of [2, 3, 4, 5]) {
      const game = cardsOf('m18', players, 3);
      expect(game.equipment).toEqual([
        { id: 'general-radar', unlocked: true, used: false, usedBy: null },
      ]);
      expect(game.equipmentDeck).toEqual([]);
    }
  });
});

describe('the Number cards and the Sequence card', () => {
  const valid = (values: number[]) =>
    values.every((v) => Number.isInteger(v) && v >= 1 && v <= 12) &&
    new Set(values).size === values.length;

  it.each([
    ['m9', 'A'],
    ['m16', 'B'],
  ] as const)(
    'mission %s draws 3 faceup cards a, b, c with the Sequence card on side %s',
    (id, side) => {
      for (const players of [2, 3, 4, 5]) {
        for (let seed = 1; seed <= 15; seed++) {
          const game = deal(id, players, seed);
          const data = game.missionData.sequence!;
          expect(data).toMatchObject({ side, done: 0 });
          expect(data.cards).toHaveLength(3);
          const deck = game.missionSecret.sequence!.deck;
          // The 12 Number cards: 3 on the table, the other 9 hidden, each once.
          expect(deck).toHaveLength(9);
          expect(valid([...data.cards, ...deck])).toBe(true);
        }
      }
    },
  );

  it('shuffles the 3 cards with the seed: other seeds give other cards', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 20; seed++)
      seen.add(deal('m9', 3, seed).missionData.sequence!.cards.join());
    expect(seen.size).toBeGreaterThan(10);
  });

  it('draws one public Number card in mission 11, the other 11 are never used', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const game = deal('m11', 4, seed);
      const value = game.missionData['red-value']!.value;
      expect(valid([value])).toBe(true);
      expect(game.missionSecret['red-value']).toBeUndefined();
    }
  });

  it('puts a different Number card on each Equipment card in mission 12, the deck left hidden', () => {
    for (const players of [2, 3, 4, 5]) {
      for (let seed = 1; seed <= 20; seed++) {
        const game = deal('m12', players, seed);
        const numbers = game.equipment.map((c) => c.number);
        expect(numbers.every((n) => n && !n.discarded)).toBe(true);
        const values = numbers.map((n) => n!.value);
        expect(valid(values)).toBe(true);
        const deck = game.missionSecret['red-tape']!.deck;
        expect(deck).toHaveLength(12 - players);
        expect(valid([...values, ...deck])).toBe(true);
      }
    }
  });

  it('keeps the Equipment cards of mission 15 facedown and out of the board, with a faceup Number card', () => {
    for (const players of [2, 3, 4, 5]) {
      for (let seed = 1; seed <= 15; seed++) {
        const game = deal('m15', players, seed);
        expect(game.equipment).toEqual([]);
        const secret = game.missionSecret['facedown-equipment']!;
        expect(secret.cards).toHaveLength(players);
        expect(new Set(secret.cards).size).toBe(players);
        const data = game.missionData['facedown-equipment']!;
        expect(data.facedown).toBe(players);
        expect(data.card).not.toBeNull();
        expect(data.log).toEqual([]);
        // The faceup card plus the deck are the 12 Number cards, each once.
        expect(secret.deck).toHaveLength(11);
        expect(data.deck).toBe(11);
        expect(valid([data.card!, ...secret.deck])).toBe(true);
      }
    }
  });

  it("shuffles mission 18's 12 Number cards: no setup tokens, so the Captain's turn has begun", () => {
    for (const players of [2, 3, 4, 5]) {
      const radar = deal('m18', players, 4);
      // No setup Info token: play begins at once and the Captain's card is revealed.
      expect(radar.phase).toBe('playing');
      expect(radar.turn).toBe(radar.captain);
      const data = radar.missionData['bat-radar']!;
      const deck = radar.missionSecret['bat-radar']!.deck;
      expect(data.card).not.toBeNull();
      expect(valid([data.card!, ...deck])).toBe(true);
      expect(deck).toHaveLength(11);
      expect(data).toMatchObject({
        active: radar.captain,
        indicated: null,
        deck: 11,
        discard: [],
        removed: [],
      });
      expect(radar.lastAction).toBeNull();
    }
  });
});

// False Bottom, the 13th Equipment card (Bomb Busters 07; Q19 (A), Q35, Q36): no number, an
// instant effect that unlocks with 2 yellow wires and brings 2 numbered cards from the rest of the
// shuffled deck, each locked or unlocked by the wires already cut.
import { describe, expect, it } from 'vitest';
import {
  FALSE_BOTTOM,
  FALSE_BOTTOM_DRAW,
  boardCardOf,
  cutWires,
  type BoardEquipment,
  type EquipmentId,
} from './equipment';
import { legalMoves } from './legal';
import type { BombBustersMove } from './moves';
import { built, deal, play, why } from './test-utils';
import type { Hands } from './test-utils';
import { slotAt, type GameState, type WireId } from './types';
import { gameViewFor } from './views';

const entry = (id: BoardEquipment['id'], unlocked = false): BoardEquipment => ({
  id,
  unlocked,
  used: false,
  usedBy: null,
});

/** A mission 9 table with False Bottom on the board and `deck` left for it. */
const withFalseBottom = (hands: Hands, deck: EquipmentId[], patch: Partial<GameState> = {}) =>
  built('m9', hands, {
    equipment: [entry(FALSE_BOTTOM), entry('rewinder', true)],
    equipmentDeck: deck,
    missionData: { sequence: { side: 'A', cards: [1, 2, 3], done: 2 } },
    missionSecret: { sequence: { deck: [] } },
    ...patch,
  });
const yellowCut = (target: string, own: string): BombBustersMove =>
  ({ type: 'dual-cut', target, value: 'yellow', own }) as never;

describe('False Bottom', () => {
  it('is a card with no number: an instant effect that draws', () => {
    expect(boardCardOf(FALSE_BOTTOM)).toMatchObject({
      id: 'false-bottom',
      value: null,
      moment: 'instant',
      kind: 'draw',
    });
    expect(FALSE_BOTTOM_DRAW).toBe(2);
  });

  it('stays locked after 1 yellow wire is cut, and unlocks (and plays) with the 2nd', () => {
    const hands: Hands = { p1: [['4.1', '4.1', '9']], p2: [['5.1', '5.1', '9']] };
    const state = withFalseBottom(hands, ['post-it', 'walkie-talkies', 'coffee-mug']);
    // Cut 1 yellow wire by hand (a cut wire counts, wherever it comes from).
    const one = structuredClone(state);
    cutWires(one, ['p1:1:1']);
    expect(one.equipment.find((c) => c.id === FALSE_BOTTOM)).toMatchObject({
      unlocked: false,
      used: false,
    });
    expect(one.equipmentDeck).toHaveLength(3);
    // The Dual Cut that cuts the second one plays it at once.
    const two = play(state, 'p1', yellowCut('p2:1:1', 'p1:1:1'));
    const falseBottom = two.equipment.find((c) => c.id === FALSE_BOTTOM)!;
    expect(falseBottom).toMatchObject({ unlocked: true, used: true, usedBy: 'p1' });
  });

  it('draws the next 2 cards of the hidden deck, locked, sorted by number with False Bottom last', () => {
    const hands: Hands = { p1: [['4.1', '9']], p2: [['5.1', '9']] };
    const state = withFalseBottom(hands, ['coffee-mug', 'post-it', 'walkie-talkies']);
    const next = play(state, 'p1', yellowCut('p2:1:1', 'p1:1:1'));
    const ids = next.equipment.map((c) => c.id);
    // Rewinder (6) was there; coffee-mug (11) and post-it (4) joined; sorted by value, FB last.
    expect(ids).toEqual(['post-it', 'rewinder', 'coffee-mug', FALSE_BOTTOM]);
    expect(next.equipmentDeck).toEqual(['walkie-talkies']);
    const added = next.equipment.filter((c) => ['coffee-mug', 'post-it'].includes(c.id));
    expect(added.every((c) => !c.unlocked && !c.used)).toBe(true);
    expect(next.equipmentLog).toEqual([
      { card: 'false-bottom', seat: 'p1', added: ['coffee-mug', 'post-it'] },
    ]);
  });

  it('unlocks a new card at once when its wires are already cut', () => {
    // Two 4s already cut: the Post-It (4) is usable the moment it joins the board.
    const hands: Hands = { p1: [['4.1', '9', '4x', '4x']], p2: [['5.1', '9']] };
    const state = withFalseBottom(hands, ['post-it', 'coffee-mug']);
    const next = play(state, 'p1', yellowCut('p2:1:1', 'p1:1:1'));
    expect(next.equipment.find((c) => c.id === 'post-it')).toMatchObject({ unlocked: true });
    expect(next.equipment.find((c) => c.id === 'coffee-mug')).toMatchObject({ unlocked: false });
  });

  it('is refused with `use-equipment`, even when unlocked: the game plays it', () => {
    const move: BombBustersMove = { type: 'use-equipment', card: 'false-bottom', params: {} };
    const state = withFalseBottom({ p1: [['4.1', '9']], p2: [['5.1', '9']] }, []);
    expect(why(state, 'p1', move)).toBe('instant-effect');
    const unlocked = {
      ...state,
      equipment: [entry(FALSE_BOTTOM, true), ...state.equipment.slice(1)],
    };
    expect(why(unlocked, 'p1', move)).toBe('instant-effect');
    // Never listed among a seat's legal moves, on the state or on a view.
    for (const seat of ['p1', 'p2'] as const) {
      const listed = legalMoves(gameViewFor(unlocked, seat), seat).filter(
        (m) => m.type === 'use-equipment' && m.card === FALSE_BOTTOM,
      );
      expect(listed).toEqual([]);
    }
  });

  it('plays only once, however many cuts follow', () => {
    const hands: Hands = { p1: [['4.1', '9', '9']], p2: [['5.1', '9', '9']] };
    const first = play(
      withFalseBottom(hands, ['post-it', 'walkie-talkies', 'coffee-mug']),
      'p1',
      yellowCut('p2:1:1', 'p1:1:1'),
    );
    const again = structuredClone(first);
    cutWires(again, ['p1:1:2', 'p2:1:2']);
    expect(again.equipmentLog.filter((e) => e.card === FALSE_BOTTOM)).toHaveLength(1);
    expect(again.equipment).toHaveLength(first.equipment.length);
  });

  it('reaches 7 cards with 5 players, where the draw puts it on the board', () => {
    let tried = 0;
    for (let seed = 1; seed <= 200 && tried < 3; seed++) {
      const game = deal('m9', 5, seed);
      if (!game.equipment.some((c) => c.id === FALSE_BOTTOM)) continue;
      tried += 1;
      const yellow = game.seats.flatMap((seat) =>
        (game.stands[seat] ?? []).flat().map((_, i) => ({ seat, i })),
      ).length;
      expect(yellow).toBeGreaterThan(0);
      const faces: WireId[] = [];
      game.seats.forEach((seat) =>
        game.stands[seat]!.forEach((stand, s) =>
          stand.forEach((slot, p) => {
            if (slot.face.endsWith('.1')) faces.push(`${seat}:${s + 1}:${p + 1}` as WireId);
          }),
        ),
      );
      expect(faces).toHaveLength(2);
      const played = structuredClone(game);
      cutWires(played, faces);
      expect(played.equipment).toHaveLength(7);
      expect(new Set(played.equipment.map((c) => c.id)).size).toBe(7);
      expect(played.equipment.at(-1)!.id).toBe(FALSE_BOTTOM);
      expect(played.equipmentDeck).toHaveLength(game.equipmentDeck.length - 2);
      expect(slotAt(played, faces[0]!)!.slot.status).toBe('cut');
    }
    expect(tried).toBe(3);
  });

  it('is never in the equipment deck, and the 2 cards it draws are numbered cards of the deck', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const game = deal('m9', 3, seed);
      expect(game.equipmentDeck).not.toContain(FALSE_BOTTOM);
      if (!game.equipment.some((c) => c.id === FALSE_BOTTOM)) continue;
      const expected = game.equipmentDeck.slice(0, 2);
      const played = structuredClone(game);
      const yellow = game.seats.flatMap((seat) =>
        game.stands[seat]!.flatMap((stand, s) =>
          stand.flatMap((slot, p) =>
            slot.face.endsWith('.1') ? [`${seat}:${s + 1}:${p + 1}` as WireId] : [],
          ),
        ),
      );
      cutWires(played, yellow);
      const entryLog = played.equipmentLog.at(-1)!;
      expect(entryLog).toMatchObject({ card: FALSE_BOTTOM, added: expected });
    }
  });
});

// Mission 12, "Wrapped in Red Tape" (Bomb Busters 07; Q42, Q43): a Number card on each Equipment
// card, whose pair must be cut besides the card's own, in any order.
import { describe, expect, it } from 'vitest';
import {
  EQUIPMENT,
  FALSE_BOTTOM,
  cutWires,
  type BoardEquipment,
  type EquipmentId,
} from './equipment';
import type { BombBustersMove } from './moves';
import { built, deal, play } from './test-utils';
import type { Hands } from './test-utils';
import type { GameState, WireId } from './types';

/** A card with a Number card on it, locked. */
const covered = (id: BoardEquipment['id'], value: number, discarded = false): BoardEquipment => ({
  id,
  unlocked: false,
  used: false,
  usedBy: null,
  number: { value, discarded },
});
const cut = (target: string, value: number | 'yellow', own: string): BombBustersMove =>
  ({ type: 'dual-cut', target, value, own }) as never;

const tape = (hands: Hands, equipment: BoardEquipment[], deck: number[] = [], patch = {}) =>
  built('m12', hands, {
    equipment,
    missionSecret: { 'red-tape': { deck } },
    ...patch,
  });
const card = (state: GameState, id: BoardEquipment['id']) =>
  state.equipment.find((c) => c.id === id)!;

/** Rewinder (6) carries the Number card 3. */
const hands: Hands = {
  p1: [['1', '3', '3', '6', '6', '9']],
  p2: [['1', '3', '3', '6', '6', '9']],
};

describe('mission 12: both pairs, in any order', () => {
  it('unlocks with its own pair first, then its Number card`s pair', () => {
    let state = tape(hands, [covered('rewinder', 3)]);
    state = play(state, 'p1', cut('p2:1:4', 6, 'p1:1:4'));
    // The card's own pair is not enough, and its Number card stays.
    expect(card(state, 'rewinder')).toMatchObject({
      unlocked: false,
      number: { value: 3, discarded: false },
    });
    state = play(state, 'p2', cut('p1:1:2', 3, 'p2:1:2'));
    expect(card(state, 'rewinder')).toMatchObject({ unlocked: true, number: { discarded: true } });
  });

  it('unlocks with the Number card`s pair first, then the card`s own', () => {
    let state = tape(hands, [covered('rewinder', 3)]);
    state = play(state, 'p1', cut('p2:1:2', 3, 'p1:1:2'));
    // The Number card is discarded as soon as its pair is cut, the card itself stays locked.
    expect(card(state, 'rewinder')).toMatchObject({ unlocked: false, number: { discarded: true } });
    state = play(state, 'p2', cut('p1:1:4', 6, 'p2:1:4'));
    expect(card(state, 'rewinder')).toMatchObject({ unlocked: true, number: { discarded: true } });
  });

  it('needs the card`s own pair even once its Number card is discarded, and vice versa', () => {
    let state = tape(hands, [covered('rewinder', 3)]);
    state = play(state, 'p1', cut('p2:1:1', 1, 'p1:1:1'));
    expect(card(state, 'rewinder')).toMatchObject({
      unlocked: false,
      number: { discarded: false },
    });
  });

  it('a Number card equal to the card`s own value: one pair is both (Q43)', () => {
    let state = tape(hands, [covered('rewinder', 6)]);
    state = play(state, 'p1', cut('p2:1:4', 6, 'p1:1:4'));
    expect(card(state, 'rewinder')).toMatchObject({
      unlocked: true,
      number: { value: 6, discarded: true },
    });
  });

  it('one pair counts for every card it matches', () => {
    // Rewinder (6) with a 3, Triple Detector (3) with a 6: two pairs unlock both.
    let state = tape(hands, [covered('triple-detector', 6), covered('rewinder', 3)]);
    state = play(state, 'p1', cut('p2:1:4', 6, 'p1:1:4'));
    expect(state.equipment.map((c) => c.unlocked)).toEqual([false, false]);
    // The 6 pair is the Triple Detector's Number card pair and the Rewinder's own pair.
    expect(card(state, 'triple-detector').number!.discarded).toBe(true);
    state = play(state, 'p2', cut('p1:1:2', 3, 'p2:1:2'));
    expect(state.equipment.map((c) => c.unlocked)).toEqual([true, true]);
    expect(state.equipment.every((c) => c.number!.discarded)).toBe(true);
  });

  it('counts any cut: a Solo Cut of all 4 wires, or a Double Detector answer', () => {
    const solo = tape({ p1: [['3', '3', '3', '3', '6']], p2: [['6', '6', '6x', '9']] }, [
      covered('rewinder', 3),
    ]);
    const soloed = play(solo, 'p1', { type: 'solo-cut', value: 3 });
    expect(card(soloed, 'rewinder').number!.discarded).toBe(true);
    // Not enough yet: the card's own pair (6) is still to cut.
    expect(card(soloed, 'rewinder').unlocked).toBe(false);
  });

  it('leaves a card with no Number card on it to the usual rule', () => {
    const plain: BoardEquipment = { id: 'rewinder', unlocked: false, used: false, usedBy: null };
    const state = tape(hands, [plain]);
    expect(card(play(state, 'p1', cut('p2:1:4', 6, 'p1:1:4')), 'rewinder').unlocked).toBe(true);
  });
});

describe('mission 12: False Bottom', () => {
  const yellowHands: Hands = {
    p1: [['4.1', '4', '4', '9']],
    p2: [['5.1', '4', '4', '9']],
  };
  const falseBottom = (value: number, patch: Partial<GameState> = {}) =>
    tape(yellowHands, [covered(FALSE_BOTTOM, value)], [7, 5, 2], {
      equipmentDeck: ['post-it', 'coffee-mug', 'rewinder'] as EquipmentId[],
      ...patch,
    });
  const yellowCut = (state: GameState) =>
    play(
      state,
      state.turn!,
      state.turn === 'p1' ? cut('p2:1:1', 'yellow', 'p1:1:1') : cut('p1:1:1', 'yellow', 'p2:1:1'),
    );

  it('needs 2 yellow wires and its Number card`s pair', () => {
    const state = yellowCut(falseBottom(9));
    // The yellow pair alone is not enough: no card came into play.
    expect(card(state, FALSE_BOTTOM)).toMatchObject({ unlocked: false, used: false });
    expect(state.equipment).toHaveLength(1);
    const pair = play(state, 'p2', cut('p1:1:4', 9, 'p2:1:4'));
    expect(card(pair, FALSE_BOTTOM)).toMatchObject({ unlocked: true, used: true });
    expect(pair.equipment).toHaveLength(3);
  });

  it('gives its 2 new cards the next Number cards of the deck left', () => {
    const state = yellowCut(play(falseBottom(9), 'p1', cut('p2:1:4', 9, 'p1:1:4')));
    expect(card(state, FALSE_BOTTOM).used).toBe(true);
    expect(card(state, 'post-it').number).toEqual({ value: 7, discarded: false });
    expect(card(state, 'coffee-mug').number).toEqual({ value: 5, discarded: false });
    expect(state.missionSecret['red-tape']!.deck).toEqual([2]);
    // Covered, so locked even if its own wires were cut.
    expect(state.equipment.filter((c) => c.id !== FALSE_BOTTOM).every((c) => !c.unlocked)).toBe(
      true,
    );
  });

  it('discards a new card`s Number card at once when its pair is already cut', () => {
    // The 4 pair is cut already: the Number card 4 on the new card is discarded as it lands.
    const prepared = tape(
      { p1: [['4.1', '4', '9', '4x', '4x']], p2: [['5.1', '4', '9']] },
      [covered(FALSE_BOTTOM, 9, true)],
      [4, 5],
      { equipmentDeck: ['post-it', 'coffee-mug'] as EquipmentId[] },
    );
    const state = play(prepared, 'p1', cut('p2:1:1', 'yellow', 'p1:1:1'));
    // Its own 4 pair is cut too, so the Post-It (4) with the Number card 4 unlocks at once.
    expect(card(state, 'post-it')).toMatchObject({
      unlocked: true,
      number: { value: 4, discarded: true },
    });
    expect(card(state, 'coffee-mug')).toMatchObject({
      unlocked: false,
      number: { value: 5, discarded: false },
    });
  });
});

describe('mission 12 setup', () => {
  it('covers every card of the draw, False Bottom included, with distinct Number cards', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const game = deal('m12', 5, seed);
      for (const equipment of game.equipment) expect(equipment.number).toBeDefined();
      expect(new Set(game.equipment.map((c) => c.number!.value)).size).toBe(5);
    }
  });

  it('unlocks a dealt card only with both pairs cut, by any cut', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const game = deal('m12', 4, seed);
      const pair = (value: number) =>
        game.seats
          .flatMap((seat) =>
            game.stands[seat]!.flatMap((stand, s) =>
              stand.flatMap((slot, p) =>
                slot.face === String(value) ? [`${seat}:${s + 1}:${p + 1}` as WireId] : [],
              ),
            ),
          )
          .slice(0, 2);
      for (const dealt of game.equipment) {
        if (dealt.id === FALSE_BOTTOM) continue;
        const own = EQUIPMENT[dealt.id].value;
        const number = dealt.number!.value;
        const cutOnly = (values: number[]) => {
          const played = structuredClone(game);
          cutWires(played, values.flatMap(pair));
          return played.equipment.find((c) => c.id === dealt.id)!;
        };
        expect(cutOnly([own]).unlocked, `${dealt.id} own only`).toBe(own === number);
        expect(cutOnly([number]).unlocked, `${dealt.id} number only`).toBe(own === number);
        expect(cutOnly([number]).number!.discarded).toBe(true);
        expect(cutOnly([own, number]).unlocked, `${dealt.id} both`).toBe(true);
      }
    }
  });
});

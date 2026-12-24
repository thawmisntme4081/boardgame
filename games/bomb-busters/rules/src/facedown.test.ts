// Mission 15, "Mission in НОВОСИБИРСК" (Bomb Busters 07; Q49, Q50): facedown Equipment cards that
// the faceup Number card releases one at a time, and are never in a view until flipped.
import { describe, expect, it } from 'vitest';
import { EQUIPMENT_IDS, type BoardCardId } from './equipment';
import type { FacedownData, FacedownSecret } from './missions/facedownEquipment';
import type { BombBustersMove } from './moves';
import { built, deal, play, seatsFor, why } from './test-utils';
import type { Hands } from './test-utils';
import type { GameState } from './types';
import { gameViewFor } from './views';

const cut = (target: string, value: number, own: string): BombBustersMove =>
  ({ type: 'dual-cut', target, value, own }) as never;

/** Mission 15 with the Number card `card` faceup, `cards` facedown and `deck` left. */
function facedown(
  hands: Hands,
  { card, cards, deck }: { card: number | null; cards: BoardCardId[]; deck: number[] },
  patch: Partial<GameState> = {},
): GameState {
  const data: FacedownData = { facedown: cards.length, card, deck: deck.length, log: [] };
  const secret: FacedownSecret = { cards, deck };
  return built('m15', hands, {
    missionData: { 'facedown-equipment': data },
    missionSecret: { 'facedown-equipment': secret },
    ...patch,
  });
}

/** The 4th wire of 3 is cut by this Dual Cut (3x 3x already cut). */
/** Faces of the values 7, 8 and 9 so they count as in play (a value not dealt counts as cut). */
const PAD = ['7', '8', '9'];
const hands: Hands = { p1: [['3', '1', '5', ...PAD]], p2: [['3', '1', '5', '3x', '3x']] };
const finishThree = (state: GameState) => play(state, 'p1', cut('p2:1:1', 3, 'p1:1:1'));

describe('mission 15: flipping a facedown card', () => {
  it('flips the leftmost card when the 4 wires of the faceup Number card are cut', () => {
    const state = finishThree(
      facedown(hands, { card: 3, cards: ['rewinder', 'post-it'], deck: [7, 9] }),
    );
    // The leftmost card joined the board: unlocked, unused, whatever its number.
    expect(state.equipment).toEqual([
      { id: 'rewinder', unlocked: true, used: false, usedBy: null },
    ]);
    const data = state.missionData['facedown-equipment']!;
    expect(data).toMatchObject({ facedown: 1, card: 7, deck: 1 });
    expect(data.log).toEqual([{ kind: 'flip', number: 3, card: 'rewinder', seat: 'p1' }]);
    // The next Number card is faceup and the card flipped is out of the secret.
    expect(state.missionSecret['facedown-equipment']).toEqual({ cards: ['post-it'], deck: [9] });
  });

  it('does not flip a card until all 4 wires of the Number card are cut', () => {
    const partial: Hands = { p1: [['3', '1', '5', ...PAD]], p2: [['3', '1', '5', '3x']] };
    const state = play(
      facedown(partial, { card: 3, cards: ['rewinder'], deck: [7] }),
      'p1',
      cut('p2:1:1', 3, 'p1:1:1'),
    );
    expect(state.equipment).toEqual([]);
    expect(state.missionData['facedown-equipment']).toMatchObject({ facedown: 1, card: 3 });
  });

  it('discards a revealed Number card whose 4 wires are already cut, and replaces it, gaining nothing', () => {
    // 5s are all cut already (4 faces 'x'); after the 3s flip a card, the next card is 5: discarded.
    const done: Hands = {
      p1: [['3', '1', '5x', '5x', ...PAD]],
      p2: [['3', '1', '3x', '3x', '5x', '5x']],
    };
    const state = finishThree(
      facedown(done, { card: 3, cards: ['rewinder', 'post-it'], deck: [5, 8, 9] }),
    );
    const data = state.missionData['facedown-equipment']!;
    expect(state.equipment.map((c) => c.id)).toEqual(['rewinder']);
    expect(data.card).toBe(8);
    expect(data.log).toEqual([
      { kind: 'flip', number: 3, card: 'rewinder', seat: 'p1' },
      { kind: 'discard', number: 5 },
    ]);
    expect(state.missionSecret['facedown-equipment']).toEqual({ cards: ['post-it'], deck: [9] });
  });

  it('does nothing once the deck is empty or no facedown card is left', () => {
    const lastCard = finishThree(facedown(hands, { card: 3, cards: ['rewinder'], deck: [7] }));
    expect(lastCard.equipment.map((c) => c.id)).toEqual(['rewinder']);
    // No facedown card left: the Number cards do nothing more.
    expect(lastCard.missionData['facedown-equipment']).toMatchObject({ facedown: 0, card: null });
    const emptyDeck = finishThree(
      facedown(hands, { card: 3, cards: ['rewinder', 'post-it'], deck: [] }),
    );
    expect(emptyDeck.equipment.map((c) => c.id)).toEqual(['rewinder']);
    expect(emptyDeck.missionData['facedown-equipment']).toMatchObject({ facedown: 1, card: null });
  });

  it('flips them in order, left to right, one Number card after another', () => {
    const chain: Hands = {
      p1: [['3', '5', '1', '1', ...PAD]],
      p2: [['3', '5', '1', '1', '3x', '3x', '5x', '5x']],
    };
    let state = facedown(chain, {
      card: 3,
      cards: ['rewinder', 'post-it', 'coffee-mug'],
      deck: [5, 9],
    });
    state = play(state, 'p1', cut('p2:1:1', 3, 'p1:1:1'));
    // Mission data now says the 5 is faceup but its 4 wires are not all cut (5x 5x + 2 uncut).
    expect(state.equipment.map((c) => c.id)).toEqual(['rewinder']);
    state = play(state, 'p2', cut('p1:1:2', 5, 'p2:1:2'));
    expect(state.equipment.map((c) => c.id)).toEqual(['post-it', 'rewinder']);
    expect(state.missionData['facedown-equipment']!.log.map((e) => e.kind)).toEqual([
      'flip',
      'flip',
    ]);
  });

  it('makes a flipped card usable at once, once, whatever its number', () => {
    const state = finishThree(
      facedown(hands, { card: 3, cards: ['rewinder'], deck: [7] }, { dial: 4 }),
    );
    const rewind: BombBustersMove = { type: 'use-equipment', card: 'rewinder', params: {} };
    expect(why(state, state.turn!, rewind)).toBe('ok');
    const used = play(state, state.turn!, rewind);
    expect(why(used, used.turn!, rewind)).toBe('equipment-used');
  });

  it('never unlocks a card by its own wires: cards lie facedown out of the board', () => {
    const pairs: Hands = { p1: [['6', '6', '1', ...PAD]], p2: [['6', '1', '6']] };
    const state = facedown(pairs, { card: 8, cards: ['rewinder'], deck: [9] });
    // Cutting 2 wires of the Rewinder's value (6) changes nothing: it is not on the board.
    const next = play(state, 'p1', cut('p2:1:1', 6, 'p1:1:1'));
    expect(next.equipment).toEqual([]);
    expect(next.missionSecret['facedown-equipment']!.cards).toEqual(['rewinder']);
  });
});

describe('mission 15: nothing about a facedown card reaches a view', () => {
  it('keeps the ids and the deck`s order out of every seat`s view, from the deal to the flips', () => {
    for (const players of [2, 3, 4, 5]) {
      for (let seed = 1; seed <= 10; seed++) {
        const game = deal('m15', players, seed);
        const secret = game.missionSecret['facedown-equipment']!;
        for (const seat of game.seats) {
          const json = JSON.stringify(gameViewFor(game, seat));
          expect(json).not.toContain('missionSecret');
          for (const id of secret.cards)
            expect(json, `${id} in ${seat}'s view`).not.toContain(`"${id}"`);
          for (const id of EQUIPMENT_IDS) expect(json).not.toContain(`"${id}"`);
          // What a view says: how many cards lie facedown, the faceup Number card, the deck size.
          const view = gameViewFor(game, seat).missionData['facedown-equipment']!;
          expect(view).toEqual({ facedown: players, card: expect.any(Number), deck: 11, log: [] });
          // The rest of the deck is a count, never a list.
          expect(JSON.stringify(view)).not.toContain(JSON.stringify(secret.deck));
        }
      }
    }
  });

  it('shows a card only once flipped, and never the ones still facedown', () => {
    const state = finishThree(
      facedown(hands, { card: 3, cards: ['rewinder', 'post-it', 'coffee-mug'], deck: [7, 9] }),
    );
    for (const seat of seatsFor(2)) {
      const json = JSON.stringify(gameViewFor(state, seat));
      expect(json).toContain('"rewinder"');
      expect(json).not.toContain('"post-it"');
      expect(json).not.toContain('"coffee-mug"');
      expect(json).not.toContain('missionSecret');
    }
  });
});

// The Equipment cards, the common rules (Bomb Busters 05): the data of the 12 cards, the cards a
// mission puts on the board (seeded), unlocking by 2 cut blue wires (Dual Cut, Solo Cut, Double
// Detector), one use per card, a locked card refused, the moments (any time from any seat, your
// turn for the turn's seat only), the answer first (Q12) and the engine contract.
import { describe, expect, it } from 'vitest';
import { bombBusters } from './definition';
import {
  DUAL_CUT_CARDS,
  EQUIPMENT,
  EQUIPMENT_IDS,
  UNLOCK_CUTS,
  equipmentOnBoard,
  type BoardEquipment,
  type EquipmentId,
} from './equipment';
import { legalMoves } from './legal';
import { MISSIONS, type MissionId } from './missions';
import { applyMove, checkMove, type BombBustersMove, type UseEquipmentMove } from './moves';
import { createGame, shuffle } from './setup';
import { board, type Hands } from './test-utils';
import { SEATS, dialStart, type GameState, type SeatId } from './types';

const entry = (id: EquipmentId, unlocked = true): BoardEquipment => ({
  id,
  unlocked,
  used: false,
  usedBy: null,
});
/** A table with these cards unlocked on the board. */
const table = (hands: Hands, ids: EquipmentId[], patch: Partial<GameState> = {}) =>
  board(hands, { equipment: ids.map((id) => entry(id)), ...patch });
const why = (state: GameState, seat: SeatId, move: BombBustersMove) => {
  const result = checkMove(state, seat, move);
  return result.ok ? 'ok' : result.reason;
};
const rewind: UseEquipmentMove = { type: 'use-equipment', card: 'rewinder', params: {} };
const hands: Hands = { p1: [['1', '2']], p2: [['3', '4']], p3: [['5', '6']] };

describe('the 12 cards', () => {
  it('have the numbers, names and moments of the user`s cards', () => {
    const expected: [EquipmentId, number, string, string][] = [
      ['label-not-equal', 1, 'Label ≠', 'any-time'],
      ['walkie-talkies', 2, 'Walkie-Talkies', 'any-time'],
      ['triple-detector', 3, 'Triple Detector', 'your-turn'],
      ['post-it', 4, 'Post-It', 'any-time'],
      ['super-detector', 5, 'Super Detector', 'your-turn'],
      ['rewinder', 6, 'Rewinder', 'any-time'],
      ['emergency-batteries', 7, 'Emergency Batteries', 'any-time'],
      ['general-radar', 8, 'General Radar', 'any-time'],
      ['stabilizer', 9, 'Stabilizer', 'start-of-turn'],
      ['x-or-y-ray', 10, 'X or Y Ray', 'your-turn'],
      ['coffee-mug', 11, 'Coffee Mug', 'your-turn'],
      ['label-equal', 12, 'Label =', 'any-time'],
    ];
    expect(EQUIPMENT_IDS).toHaveLength(12);
    for (const [id, value, name, moment] of expected) {
      expect(EQUIPMENT[id]).toMatchObject({ id, value, name, moment });
    }
    expect(new Set(EQUIPMENT_IDS.map((id) => EQUIPMENT[id].value)).size).toBe(12);
    expect(DUAL_CUT_CARDS).toEqual(['triple-detector', 'super-detector', 'x-or-y-ray']);
    expect(UNLOCK_CUTS).toBe(2);
  });
});

describe('the cards put on the board at setup', () => {
  const equipmentOf = (mission: MissionId, players: number, seed: number) =>
    createGame({ seats: SEATS.slice(0, players), mission, seed }).equipment;

  it('puts none on the development table and on missions 1 and 2', () => {
    for (const mission of ['dev', 'm1', 'm2'] as const) {
      for (const players of [2, 3, 4, 5]) expect(equipmentOf(mission, players, 4)).toEqual([]);
    }
  });

  it('puts one per player from mission 3 on, locked, unused, sorted by number and all different', () => {
    for (const mission of ['m3', 'm4', 'm5', 'm6', 'm7', 'm8'] as const) {
      for (const players of [2, 3, 4, 5]) {
        for (let seed = 1; seed <= 12; seed++) {
          const cards = equipmentOf(mission, players, seed);
          expect(cards).toHaveLength(players);
          const values = cards.map((card) => EQUIPMENT[card.id as EquipmentId].value);
          expect(values).toEqual([...values].sort((a, b) => a - b));
          expect(new Set(values).size).toBe(players);
          for (const card of cards) {
            expect(card).toMatchObject({ unlocked: false, used: false, usedBy: null });
          }
        }
      }
    }
  });

  it('never draws the Coffee Mug or Label = on mission 3, but may on mission 4', () => {
    const seen = new Set<EquipmentId>();
    for (let seed = 1; seed <= 150; seed++) {
      const players = 2 + (seed % 4);
      for (const card of equipmentOf('m3', players, seed)) seen.add(card.id as EquipmentId);
    }
    expect(seen.has('coffee-mug')).toBe(false);
    expect(seen.has('label-equal')).toBe(false);
    expect(seen.size).toBe(10);

    const other = new Set<EquipmentId>();
    for (let seed = 1; seed <= 150; seed++) {
      for (const card of equipmentOf('m4', 3, seed)) other.add(card.id as EquipmentId);
    }
    expect(other.has('coffee-mug') && other.has('label-equal')).toBe(true);
  });

  it('replaces a redrawn card with the next one of the deck', () => {
    const deck: EquipmentId[] = ['coffee-mug', 'rewinder', 'label-equal', 'post-it', 'stabilizer'];
    const drawn = equipmentOnBoard(MISSIONS.m3.equipment, 3, deck);
    expect(drawn.map((card) => card.id)).toEqual(
      ['post-it', 'stabilizer', 'rewinder'].sort(
        (a, b) => EQUIPMENT[a as EquipmentId].value - EQUIPMENT[b as EquipmentId].value,
      ),
    );
    expect(equipmentOnBoard(MISSIONS.m4.equipment, 3, deck).map((card) => card.id)).toEqual([
      'rewinder',
      'coffee-mug',
      'label-equal',
    ]);
  });

  it('is seeded: the same seed gives the same cards, other seeds give other ones', () => {
    expect(equipmentOf('m5', 4, 77)).toEqual(equipmentOf('m5', 4, 77));
    const draws = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      draws.add(
        equipmentOf('m5', 4, seed)
          .map((card) => card.id)
          .join(),
      );
    }
    expect(draws.size).toBeGreaterThan(5);
    // The deal of a seed does not depend on the cards (they are drawn last).
    const deal = (mission: MissionId) =>
      JSON.stringify(createGame({ seats: SEATS.slice(0, 3), mission, seed: 9 }).stands);
    expect(deal('m5')).toEqual(deal('m5'));
    expect(shuffle([...EQUIPMENT_IDS], 5).items).toEqual(shuffle([...EQUIPMENT_IDS], 5).items);
  });
});

describe('unlocking', () => {
  /** A table with the card of value `value` on the board, locked. */
  const locked = (cardsHands: Hands, id: EquipmentId) =>
    board(cardsHands, { equipment: [entry(id, false)] });

  it('stays locked while no pair is cut: a wrong cut cuts nothing', () => {
    const state = locked({ p1: [['3', '8']], p2: [['3', '9']], p3: [['7']] }, 'triple-detector');
    expect(state.equipment[0]!.unlocked).toBe(false);
    const wrong = applyMove(state, 'p1', {
      type: 'dual-cut',
      target: 'p2:1:2',
      value: 3,
      own: 'p1:1:1',
    });
    expect(wrong.equipment[0]!.unlocked).toBe(false);
  });

  it('unlocks when a Dual Cut brings the second wire of the value', () => {
    const state = locked({ p1: [['3', '8']], p2: [['3', '9']], p3: [['7']] }, 'triple-detector');
    const next = applyMove(state, 'p1', {
      type: 'dual-cut',
      target: 'p2:1:1',
      value: 3,
      own: 'p1:1:1',
    });
    expect(next.equipment[0]).toMatchObject({ id: 'triple-detector', unlocked: true, used: false });
  });

  it('does not unlock on the cut of another value or of yellow wires', () => {
    const state = board(
      { p1: [['3.1', '8']], p2: [['3.1', '9']], p3: [['7']] },
      { equipment: [entry('triple-detector', false)] },
    );
    const next = applyMove(state, 'p1', {
      type: 'dual-cut',
      target: 'p2:1:1',
      value: 'yellow',
      own: 'p1:1:1',
    });
    expect(next.stands.p2![0]![0]!.status).toBe('cut');
    expect(next.equipment[0]!.unlocked).toBe(false);
  });

  it('unlocks on a Solo Cut', () => {
    const state = locked({ p1: [['5', '5', '5', '5']], p2: [['7']] }, 'super-detector');
    const next = applyMove(state, 'p1', { type: 'solo-cut', value: 5 });
    expect(next.equipment[0]!.unlocked).toBe(true);
  });

  it('unlocks on a Double Detector, at once or after the teammate`s answer', () => {
    const single = locked({ p1: [['3', '8']], p2: [['3', '9']], p3: [['7']] }, 'triple-detector');
    const cut = applyMove(single, 'p1', {
      type: 'dual-cut',
      target: 'p2:1:1',
      value: 3,
      own: 'p1:1:1',
      detector: 'double',
      second: 'p2:1:2',
    });
    expect(cut.equipment[0]!.unlocked).toBe(true);

    const both = locked({ p1: [['3', '8']], p2: [['3', '3']], p3: [['7']] }, 'triple-detector');
    const asked = applyMove(both, 'p1', {
      type: 'dual-cut',
      target: 'p2:1:1',
      value: 3,
      own: 'p1:1:1',
      detector: 'double',
      second: 'p2:1:2',
    });
    expect(asked.equipment[0]!.unlocked).toBe(false);
    const done = applyMove(asked, 'p2', { type: 'choose-cut', wire: 'p2:1:2' });
    expect(done.equipment[0]!.unlocked).toBe(true);
  });

  it('stays unlocked, and a card that is already used stays used', () => {
    const state = table({ p1: [['3', '8']], p2: [['3', '9']], p3: [['7']] }, ['rewinder']);
    const used = applyMove({ ...state, dial: dialStart(3) + 1 }, 'p3', rewind);
    const next = applyMove(used, 'p1', {
      type: 'dual-cut',
      target: 'p2:1:1',
      value: 3,
      own: 'p1:1:1',
    });
    expect(next.equipment[0]).toMatchObject({ unlocked: true, used: true, usedBy: 'p3' });
  });
});

describe('using a card', () => {
  it('refuses a locked card and a card that is not on the board', () => {
    const state = board(hands, { equipment: [entry('rewinder', false)], dial: 3 });
    expect(why(state, 'p1', rewind)).toBe('equipment-locked');
    expect(
      why(state, 'p1', { ...rewind, card: 'post-it', params: { wire: 'p1:1:1' } } as never),
    ).toBe('not-on-board');
    expect(why(board(hands, { dial: 3 }), 'p1', rewind)).toBe('not-on-board');
  });

  it('turns the card facedown with who used it, once only, even by another player', () => {
    const state = table(hands, ['rewinder'], { dial: 4 });
    const used = applyMove(state, 'p2', rewind);
    expect(used.equipment[0]).toMatchObject({ used: true, usedBy: 'p2' });
    // The first move received wins: the second player is refused, and so is the user again.
    expect(why(used, 'p3', rewind)).toBe('equipment-used');
    expect(why(used, 'p2', rewind)).toBe('equipment-used');
    expect(legalMoves(used, 'p3').some((move) => move.type === 'use-equipment')).toBe(false);
  });

  it('is no action: the turn stays, and several cards follow each other', () => {
    const state = table(hands, ['rewinder', 'post-it', 'label-not-equal'], { dial: 4 });
    let next = applyMove(state, 'p2', rewind);
    next = applyMove(next, 'p3', {
      type: 'use-equipment',
      card: 'post-it',
      params: { wire: 'p3:1:1' },
    });
    next = applyMove(next, 'p1', {
      type: 'use-equipment',
      card: 'label-not-equal',
      params: { wires: ['p1:1:1', 'p1:1:2'] },
    });
    expect(next.turn).toBe('p1');
    expect(next.equipment.every((card) => card.used)).toBe(true);
    expect(next.equipment.map((card) => card.usedBy)).toEqual(['p2', 'p3', 'p1']);
    expect(next.equipmentLog.map((log) => log.card)).toEqual([
      'rewinder',
      'post-it',
      'label-not-equal',
    ]);
  });

  it('refuses the Dual Cut cards with use-equipment: they are named in the cut', () => {
    const state = table(hands, ['triple-detector', 'super-detector', 'x-or-y-ray']);
    for (const card of DUAL_CUT_CARDS) {
      expect(
        why(state, 'p1', { type: 'use-equipment', card, params: {} } as UseEquipmentMove),
      ).toBe('use-in-dual-cut');
    }
  });

  it('is refused before the play and after the end', () => {
    const info = table(hands, ['rewinder'], { phase: 'info', dial: 4 });
    expect(why(info, 'p1', rewind)).toBe('not-playing');
    const over = table(hands, ['rewinder'], { phase: 'over', dial: 4 });
    expect(why(over, 'p1', rewind)).toBe('game-over');
  });

  it('is refused for a seat that is not at the table', () => {
    expect(why(table(hands, ['rewinder'], { dial: 4 }), 'p4', rewind)).toBe('not-seated');
  });
});

describe('the moments', () => {
  it('lets any seat use an any-time card, whoever`s turn it is', () => {
    for (const seat of ['p1', 'p2', 'p3'] as const) {
      const state = table(hands, ['rewinder'], { dial: 4 });
      expect(why(state, seat, rewind)).toBe('ok');
    }
  });

  it('lets only the turn`s seat use a your-turn card or the start-of-turn Stabilizer', () => {
    const state = table(hands, ['coffee-mug', 'stabilizer']);
    const mug = (next: SeatId): UseEquipmentMove => ({
      type: 'use-equipment',
      card: 'coffee-mug',
      params: { next },
    });
    const stabilizer: UseEquipmentMove = { type: 'use-equipment', card: 'stabilizer', params: {} };
    expect(why(state, 'p1', mug('p2'))).toBe('ok');
    expect(why(state, 'p2', mug('p3'))).toBe('not-your-turn');
    expect(why(state, 'p3', mug('p2'))).toBe('not-your-turn');
    expect(why(state, 'p1', stabilizer)).toBe('ok');
    expect(why(state, 'p2', stabilizer)).toBe('not-your-turn');
  });

  it('lists equipment moves for every seat, the turn`s seat getting its own cards too', () => {
    const state = table(hands, ['rewinder', 'coffee-mug', 'stabilizer'], { dial: 4 });
    const cardsOf = (seat: SeatId) => [
      ...new Set(
        legalMoves(state, seat).flatMap((move) =>
          move.type === 'use-equipment' ? [move.card] : [],
        ),
      ),
    ];
    expect(cardsOf('p1').sort()).toEqual(['coffee-mug', 'rewinder', 'stabilizer']);
    expect(cardsOf('p2')).toEqual(['rewinder']);
    expect(cardsOf('p3')).toEqual(['rewinder']);
    for (const seat of ['p1', 'p2', 'p3'] as const) {
      for (const move of legalMoves(state, seat))
        expect(checkMove(state, seat, move).ok).toBe(true);
    }
  });
});

describe('while a teammate`s answer is pending (Q12)', () => {
  const pending = () => {
    const state = table(
      { p1: [['3', '8']], p2: [['3', '3']], p3: [['7', '9']] },
      ['rewinder', 'post-it', 'coffee-mug'],
      { dial: 4 },
    );
    return applyMove(state, 'p1', {
      type: 'dual-cut',
      target: 'p2:1:1',
      value: 3,
      own: 'p1:1:1',
      detector: 'double',
      second: 'p2:1:2',
    });
  };

  it('refuses every Equipment move with answer-first, from every seat, the asked one included', () => {
    const state = pending();
    expect(state.pending).not.toBeNull();
    const post: UseEquipmentMove = {
      type: 'use-equipment',
      card: 'post-it',
      params: { wire: 'p3:1:1' },
    };
    for (const seat of ['p1', 'p2', 'p3'] as const) {
      expect(why(state, seat, rewind)).toBe('answer-first');
    }
    expect(why(state, 'p3', post)).toBe('answer-first');
    for (const seat of ['p1', 'p3'] as const) {
      expect(legalMoves(state, seat)).toEqual([]);
    }
    expect(legalMoves(state, 'p2').every((move) => move.type === 'choose-cut')).toBe(true);
  });

  it('allows the cards again once the answer is given', () => {
    const done = applyMove(pending(), 'p2', { type: 'choose-cut', wire: 'p2:1:1' });
    expect(why(done, 'p3', rewind)).toBe('ok');
  });
});

describe('the engine contract', () => {
  it('validates equipment from any seat and never lists it in the actors', () => {
    const state = table(hands, ['rewinder'], { dial: 4 });
    expect(bombBusters.actors(state)).toEqual([{ seat: 'p1', kind: 'turn' }]);
    for (const by of ['p1', 'p2', 'p3']) {
      expect(bombBusters.validate(state, rewind, { by, at: 0 })).toEqual({ ok: true });
    }
    expect(bombBusters.validate(state, rewind, { by: 'system', at: 0 })).toMatchObject({
      ok: false,
    });
    expect(bombBusters.validate(state, rewind, { by: 'p4', at: 0 })).toMatchObject({ ok: false });
    const next = bombBusters.apply(state, rewind, { by: 'p3', at: 0 }) as GameState;
    expect(next.dial).toBe(3);
  });

  it('parses each card`s params and refuses wrong ones', () => {
    const parse = (move: unknown) => bombBusters.moveSchema.safeParse(move).success;
    expect(parse(rewind)).toBe(true);
    expect(parse({ type: 'use-equipment', card: 'general-radar', params: { value: 8 } })).toBe(
      true,
    );
    expect(parse({ type: 'use-equipment', card: 'general-radar', params: { value: 13 } })).toBe(
      false,
    );
    expect(parse({ type: 'use-equipment', card: 'coffee-mug', params: { next: 'p9' } })).toBe(
      false,
    );
    // False Bottom passes the schema, so the rules refuse it with their own code (`instant-effect`).
    expect(parse({ type: 'use-equipment', card: 'false-bottom', params: {} })).toBe(true);
    expect(parse({ type: 'use-equipment', card: 'post-it', params: {} })).toBe(false);
    expect(
      parse({
        type: 'use-equipment',
        card: 'walkie-talkies',
        params: { give: 'p1:1:1', with: 'p2' },
      }),
    ).toBe(true);
    expect(
      parse({ type: 'use-equipment', card: 'emergency-batteries', params: { characters: [] } }),
    ).toBe(false);
    expect(parse({ type: 'choose-swap', wire: 'p1:1:1' })).toBe(true);
  });
});

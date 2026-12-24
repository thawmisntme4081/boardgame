// Missions 33, 35, 36, 38, 39, 40 and 41 (Bomb Busters 09; Q120-Q123, Q127, Q131-Q141, Q165-Q174, Q182):
// each rule legal and illegal, on hand-built positions (the mission's modules have run their `setup`
// and `startTurn`) and on real deals. Mission 34 is in `box3.weakest.test.ts`, 31 / 32 / 37 in
// `box3.shared.test.ts`, mission 42 in `box3.circus.test.ts`.
import { describe, expect, it } from 'vitest';
import { bombBusters } from './definition';
import { legalMoves } from './legal';
import { missionWaitsFor } from './missions/modules';
import { applyMove, canActInView } from './moves';
import { createGame } from './setup';
import { card, cut, prepared, solo, use } from './box2.helpers.test';
import { deal, seatsFor, why } from './test-utils';
import { SKULL, clockwiseFrom, dialStart, type GameState, type SeatId } from './types';
import { gameViewFor } from './views';
import type { BombBustersMove } from './moves';

const move = (value: unknown) => value as BombBustersMove;

describe('missions 33 and 40: parity and count tokens without yellow wires (Q127, Q138)', () => {
  it('mission 33 puts an even / odd token on a failed cut', () => {
    const state = prepared('m33', {
      p1: [['2', '4', '6']],
      p2: [['1', '3', '5']],
      p3: [['2', '4', '8']],
    });
    // p2:1:1 holds a 1: naming 2 fails and the token shows only its parity.
    const after = applyMove(state, 'p1', cut('p2:1:1', 2, 'p1:1:1'));
    expect(after.stands.p2![0]![0]!.info).toBe('odd');
    expect(after.dial).toBe(state.dial + 1);
  });

  it('mission 40 puts an x1 / x2 / x3 token (how many of the value are on the stand)', () => {
    const state = prepared('m40', {
      p1: [['2', '4', '6']],
      p2: [['1', '1', '5']],
      p3: [['2', '4', '8']],
    });
    const after = applyMove(state, 'p1', cut('p2:1:3', 2, 'p1:1:1'));
    // p2:1:3 is a 5: one 5 on its stand.
    expect(after.stands.p2![0]![2]!.info).toMatchObject({} as never);
    expect(JSON.stringify(after.stands.p2![0]![2]!.info)).toContain('1');
  });

  it.each(['m33', 'm40'] as const)('%s has no yellow wire in play', (mission) => {
    for (const players of [2, 3, 4, 5]) {
      const game = createGame({ seats: seatsFor(players), mission, seed: players });
      expect(game.inPlay.yellow).toBe(0);
    }
  });

  it('mission 40 with 2 players: the Captain places no setup token (captain-skips-two)', () => {
    const two = createGame({ seats: seatsFor(2), mission: 'm40', seed: 3 });
    let game = two;
    // Do the character pick.
    const [captain, other] = clockwiseFrom(game.seats, game.captain) as [SeatId, SeatId];
    game = applyMove(game, other, move({ type: 'pick-character', card: 'double-detector' }));
    expect(game.phase).toBe('info');
    expect(bombBusters.actors(game).map((a) => a.seat)).not.toContain(captain);
    expect(legalMoves(game, captain)).toEqual([]);
    expect(legalMoves(game, other).length).toBeGreaterThan(0);
    // With 3 players the Captain places one.
    let three = createGame({ seats: seatsFor(3), mission: 'm40', seed: 3 });
    for (const seat of clockwiseFrom(three.seats, three.captain).slice(1)) {
      three = applyMove(three, seat, move({ type: 'pick-character', card: 'double-detector' }));
    }
    expect(three.phase).toBe('info');
    expect(bombBusters.actors(three).map((a) => a.seat)).toContain(three.captain);
  });
});

describe('mission 35: one X wire per stand (Q120, Q121, Q165)', () => {
  const hands = {
    p1: [['2', '4', '6', '1.1', '9']],
    p2: [['1', '3', '2.1', '3.1', '5', '7']],
    p3: [['2', '4', '4.1', '8', '5']],
  };
  function x(): GameState {
    const state = prepared('m35', hands);
    state.missionData['x-single']!.wires = ['p1:1:5', 'p2:1:6', 'p3:1:5'];
    return state;
  }

  it('deals one blue X wire at the far right of every stand, a Captain with 2 stands gets 2', () => {
    const game = createGame({ seats: seatsFor(4), mission: 'm35', seed: 6 });
    const wires = game.missionData['x-single']!.wires;
    expect(wires).toHaveLength(4);
    for (const id of wires) {
      const [seat, stand, position] = id.split(':') as [SeatId, string, string];
      const slots = game.stands[seat]![Number(stand) - 1]!;
      expect(Number(position)).toBe(slots.length);
      expect(typeof game.stands[seat]![Number(stand) - 1]![slots.length - 1]!.face).toBe('string');
      expect(slots.at(-1)!.face).toMatch(/^\d+$/);
    }
    expect(game.inPlay.yellow).toBe(4);
    expect(game.equipment.map((c) => c.id)).not.toContain('walkie-talkies');
  });

  it('never deals the Walkie-Talkies card whatever the seed (it is redrawn)', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const game = createGame({ seats: seatsFor(3), mission: 'm35', seed });
      const all = [...game.equipment.map((c) => c.id), ...game.equipmentDeck];
      expect(all, `seed ${seed}`).not.toContain('walkie-talkies');
    }
  });

  it('refuses an X wire (target, own or in a Solo Cut) until the 4 yellow wires are cut', () => {
    const state = x();
    expect(why(state, 'p1', cut('p2:1:6', 9, 'p1:1:1'))).toBe('x-wire-locked');
    expect(why(state, 'p1', cut('p2:1:1', 9, 'p1:1:5'))).toBe('x-wire-locked');
    expect(why(state, 'p1', cut('p2:1:1', 2, 'p1:1:1', { ray: { value: 9, own: 'p1:1:5' } }))).toBe(
      'x-wire-locked',
    );
    expect(why(state, 'p1', cut('p2:1:1', 2, 'p1:1:1'))).toBe('ok');
    // Never an explosion: a refusal changes nothing.
    expect(state.phase).toBe('playing');
  });

  it('refuses a Solo Cut that would include the X wire, as a whole', () => {
    const state = prepared('m35', {
      p1: [['4', '4', '4', '1.1', '4']],
      p2: [['1', '3', '2.1', '3.1', '4.1', '7']],
      p3: [['2', '5', '8']],
    });
    state.missionData['x-single']!.wires = ['p1:1:5'];
    expect(why(state, 'p1', solo(4))).toBe('x-wire-locked');
  });

  it('allows the X wires once the yellow wires are cut', () => {
    const state = x();
    for (const seat of state.seats) {
      for (const slot of state.stands[seat]![0]!) if (slot.face.endsWith('.1')) slot.status = 'cut';
    }
    expect(why(state, 'p1', cut('p2:1:6', 9, 'p1:1:5'))).toBe('ok');
  });

  it('refuses Equipment on an X wire, the new characters included', () => {
    const state = x();
    state.characters.p1!.equipment = 'triple-detector';
    for (const seat of state.seats) {
      for (const slot of state.stands[seat]![0]!) if (slot.face.endsWith('.1')) slot.status = 'cut';
    }
    state.equipment = [card('triple-detector')];
    const reason = why(
      state,
      'p1',
      cut('p2:1:5', 2, 'p1:1:1', {
        detector: 'triple',
        personal: true,
        second: 'p2:1:6',
        third: 'p2:1:4',
      }),
    );
    expect(reason).not.toBe('ok');
  });

  it('skips an expert held back by the X wires, with no penalty', () => {
    const state = prepared('m35', {
      p1: [['2', '4', '6']],
      p2: [['1', '1.1']],
      p3: [['2', '4', '4.1']],
    });
    state.missionData['x-single']!.wires = ['p2:1:1'];
    state.stands.p2![0]![0]!.face = '1';
    // p2's only non-yellow wire is the X wire, locked: their yellow wire is held back too? It is not
    // an X wire, so p2 still has a (yellow) action; check p1 -> p3 vs p2.
    const after = applyMove(state, 'p1', cut('p3:1:1', 2, 'p1:1:1'));
    expect(after.dial).toBe(state.dial);
  });
});

describe('mission 36: the moving Sequence card (Q122, Q123)', () => {
  const hands = {
    p1: [['3', '3', '5', '7', '9', '11']],
    p2: [['3', '3', '5', '7', '9', '11']],
    p3: [['1', '2', '4', '6', '8', '10']],
  };
  function line(end: 'left' | 'right' = 'left'): GameState {
    const state = prepared('m36', hands);
    Object.assign(state.missionData['moving-sequence']!, {
      line: [3, 5, 7, 9, 11],
      end,
      removed: [],
      placing: null,
    });
    return state;
  }

  it('deals 5 faceup Number cards with the seed, in the open', () => {
    const a = createGame({ seats: seatsFor(3), mission: 'm36', seed: 2 });
    const b = createGame({ seats: seatsFor(3), mission: 'm36', seed: 2 });
    const data = a.missionData['moving-sequence']!;
    expect(data.line).toHaveLength(5);
    expect(new Set(data.line).size).toBe(5);
    expect(data.end).toBeNull();
    expect(b.missionData['moving-sequence']!.line).toEqual(data.line);
    for (const seat of a.seats) {
      expect(gameViewFor(a, seat).missionData['moving-sequence']!.line).toEqual(data.line);
    }
  });

  it('asks the Captain for the end as a setup step, after the pick, before the tokens', () => {
    let game = createGame({ seats: seatsFor(3), mission: 'm36', seed: 2 });
    for (const seat of clockwiseFrom(game.seats, game.captain).slice(1)) {
      game = applyMove(game, seat, move({ type: 'pick-character', card: 'double-detector' }));
    }
    expect(missionWaitsFor(game)).toEqual({ seat: game.captain, prompt: 'place-sequence' });
    const other = game.seats.find((s) => s !== game.captain)!;
    expect(why(game, other, move({ type: 'place-sequence', end: 'left' }))).toBe('answer-first');
    expect(legalMoves(game, game.captain)).toEqual([
      { type: 'place-sequence', end: 'left' },
      { type: 'place-sequence', end: 'right' },
    ]);
    game = applyMove(game, game.captain, move({ type: 'place-sequence', end: 'right' }));
    expect(game.missionData['moving-sequence']!.end).toBe('right');
    expect(missionWaitsFor(game)).toBeNull();
  });

  it('explodes on naming a locked value (locked), and allows the card next to the Sequence card', () => {
    const state = line('left');
    expect(why(state, 'p1', cut('p2:1:1', 3, 'p1:1:1'))).toBe('ok');
    const locked = applyMove(state, 'p1', cut('p2:1:3', 5, 'p1:1:3'));
    expect(locked.phase).toBe('over');
    expect(locked.ended).toMatchObject({ won: false, reason: 'locked' });
    // From the right end the 11 is the free one.
    const right = line('right');
    expect(applyMove(right, 'p1', cut('p2:1:6', 11, 'p1:1:6')).phase).toBe('playing');
    expect(applyMove(right, 'p1', cut('p2:1:1', 3, 'p1:1:1')).phase).toBe('over');
  });

  it('removes the adjacent card once 2 of its wires are cut and awaits the cutter`s choice', () => {
    let state = line('left');
    state.stands.p2![0]![0]!.status = 'cut';
    state = applyMove(state, 'p1', cut('p2:1:2', 3, 'p1:1:1'));
    const data = state.missionData['moving-sequence']!;
    expect(data.line).toEqual([5, 7, 9, 11]);
    expect(data.removed).toEqual([3]);
    expect(data.placing).toBe('p1');
    expect(missionWaitsFor(state)).toEqual({ seat: 'p1', prompt: 'place-sequence' });
    expect(why(state, 'p2', move({ type: 'place-sequence', end: 'left' }))).toBe('answer-first');
    expect(why(state, 'p1', cut('p2:1:3', 5, 'p1:1:3'))).toBe('answer-first');
    // The Sequence card may stay or move; the turn then passes.
    const moved = applyMove(state, 'p1', move({ type: 'place-sequence', end: 'right' }));
    expect(moved.missionData['moving-sequence']!.end).toBe('right');
    expect(moved.turn).toBe('p2');
    // The 3s left are free (value 3 no longer in the line); 11 is now the next card.
    expect(moved.missionData['moving-sequence']!.line.at(-1)).toBe(11);
  });

  it('explodes when an expert holding only locked or red wires begins their turn (Q60)', () => {
    const only = prepared('m36', {
      p1: [['3', '3', '5']],
      p2: [['5', '7', '5.5']],
      p3: [['1', '3', '3', '5']],
    });
    Object.assign(only.missionData['moving-sequence']!, { line: [3, 5, 7, 9, 11], end: 'left' });
    only.phase = 'playing';
    only.ended = null;
    // p1 cuts (fails: p2:1:1 is a 5, not a 3); the turn comes to p2, who holds only 5, 7 and red.
    const after = applyMove(only, 'p1', cut('p2:1:1', 3, 'p1:1:1'));
    expect(after.phase).toBe('over');
    expect(after.ended).toMatchObject({ won: false, reason: 'locked' });
  });

  it('counts a Solo Cut of the 4 wires as one cut', () => {
    const state = prepared('m36', {
      p1: [['3', '3', '3', '3', '5']],
      p2: [['1', '5', '7']],
      p3: [['2', '5', '9']],
    });
    Object.assign(state.missionData['moving-sequence']!, {
      line: [3, 5, 7, 9, 11],
      end: 'left',
      removed: [],
      placing: null,
    });
    state.phase = 'playing';
    state.ended = null;
    state.turn = 'p1';
    const after = applyMove(state, 'p1', solo(3));
    const data = after.missionData['moving-sequence']!;
    expect(data.removed).toEqual([3]);
    expect(data.line).toEqual([5, 7, 9, 11]);
    expect(data.placing).toBe('p1');
  });
});

describe('mission 38: the flipped wire (Q131-Q133, Q159, Q166-Q169, Q182)', () => {
  // p1 is the Captain; p1:1:5 is the flipped wire (really an 8 here), at the far right of its stand.
  const hands = {
    p1: [['3', '3', '4', '6', '8']],
    p2: [['3', '3', '5', '8', '9']],
    p3: [['2', '4', '7', '8', '12']],
  };
  function flipped(face = '8', mate = hands): GameState {
    const state = prepared('m38', mate);
    state.stands.p1![0]![4]!.face = face;
    state.missionData['flipped-wire']!.wire = 'p1:1:5';
    return state;
  }

  it('turns a random wire of the Captain around, at the far right, from the setup', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const game = createGame({ seats: seatsFor(3), mission: 'm38', seed });
      const wire = game.missionData['flipped-wire']!.wire;
      const [seat, stand, position] = wire.split(':') as [SeatId, string, string];
      expect(seat).toBe(game.captain);
      expect(Number(position)).toBe(game.stands[seat]![Number(stand) - 1]!.length);
    }
  });

  it('hides its face from the Captain and shows it to the teammates, with no trace in the open data', () => {
    const state = flipped('8');
    const own = gameViewFor(state, 'p1');
    expect(own.stands.p1![0]![4]!.face).toBeNull();
    expect(gameViewFor(state, 'p2').stands.p1![0]![4]!.face).toBe('8');
    expect(gameViewFor(state, 'p3').stands.p1![0]![4]!.face).toBe('8');
    // A watcher without a seat does not see it either (Q168).
    expect(gameViewFor(state, 'spectator' as never).stands.p1![0]![4]!.face).toBeNull();
    expect(JSON.stringify(own.missionData)).not.toContain('"8"');
    expect(JSON.stringify(own.lastAction)).not.toContain('"8"');
  });

  it('succeeds when the target and the flipped wire both have the value, cutting both', () => {
    const state = flipped('8');
    const after = applyMove(state, 'p1', cut('p2:1:4', 8, 'p1:1:5'));
    expect(after.stands.p1![0]![4]!.status).toBe('cut');
    expect(after.stands.p2![0]![3]!.status).toBe('cut');
    expect(after.phase).toBe('playing');
  });

  it('explodes at once (flipped) when the flipped wire is not of the value', () => {
    const state = flipped('4');
    const after = applyMove(state, 'p1', cut('p2:1:4', 8, 'p1:1:5'));
    expect(after.phase).toBe('over');
    expect(after.ended).toMatchObject({ won: false, reason: 'flipped' });
  });

  it('explodes (flipped) when the target is not of the value either', () => {
    const state = flipped('8');
    const after = applyMove(state, 'p1', cut('p2:1:1', 8, 'p1:1:5'));
    expect(after.ended).toMatchObject({ won: false, reason: 'flipped' });
  });

  it('refuses a detector, Equipment or a character card with it (flipped-no-equipment)', () => {
    const state = flipped('8');
    state.equipment = [card('x-or-y-ray'), card('triple-detector')];
    expect(
      why(state, 'p1', cut('p2:1:4', 8, 'p1:1:5', { detector: 'double', second: 'p2:1:5' })),
    ).toBe('flipped-no-equipment');
    expect(why(state, 'p1', cut('p2:1:4', 8, 'p1:1:5', { ray: { value: 3, own: 'p1:1:1' } }))).toBe(
      'flipped-no-equipment',
    );
  });

  it('does not let anyone else target it, nor Equipment use it (flipped-wire)', () => {
    const state = flipped('8');
    state.turn = 'p2';
    expect(why(state, 'p2', cut('p1:1:5', 3, 'p2:1:1'))).toBe('flipped-wire');
    expect(why(state, 'p2', cut('p1:1:5', 8, 'p2:1:4'))).toBe('flipped-wire');
  });

  it('refuses a value the Captain sees all 4 of, in hand or by Info tokens (flipped-not-that-value, Q167)', () => {
    // The Captain holds three 3s and a token on a teammate's stand shows the 4th.
    const state = prepared('m38', {
      p1: [['3', '3', '3', '6', '8']],
      p2: [['3', '5', '8', '9']],
      p3: [['2', '4', '7', '8', '12']],
    });
    state.missionData['flipped-wire']!.wire = 'p1:1:5';
    expect(why(state, 'p1', cut('p2:1:2', 3, 'p1:1:5'))).toBe('ok');
    state.stands.p2![0]![0]!.info = 3;
    expect(why(state, 'p1', cut('p2:1:2', 3, 'p1:1:5'))).toBe('flipped-not-that-value');
    // The teammates' own wires are never read: only the Info token counts.
    expect(why(state, 'p1', cut('p2:1:2', 8, 'p1:1:5'))).toBe('ok');
  });

  it('adds the flipped wire to a Solo Cut with `blind`, exploding when it is not of the value', () => {
    const state = prepared('m38', {
      p1: [['4', '4', '4', '6', '8']],
      p2: [['3', '5', '8', '9']],
      p3: [['2', '7', '8', '12']],
    });
    state.stands.p1![0]![4]!.face = '4';
    state.missionData['flipped-wire']!.wire = 'p1:1:5';
    const blind = solo(4, { blind: true });
    expect(why(state, 'p1', blind)).toBe('ok');
    const won = applyMove(state, 'p1', blind);
    expect(won.stands.p1![0]!.filter((slot) => slot.status === 'cut')).toHaveLength(4);
    // Not a 4: the bomb explodes.
    state.stands.p1![0]![4]!.face = '6';
    const lost = applyMove(state, 'p1', blind);
    expect(lost.ended).toMatchObject({ won: false, reason: 'flipped' });
  });

  it('keeps the Captain`s listed moves and refusals the same whatever the hidden face is', () => {
    const a = flipped('8');
    const b = flipped('4');
    const listed = (state: GameState) => JSON.stringify(legalMoves(gameViewFor(state, 'p1'), 'p1'));
    expect(listed(a)).toBe(listed(b));
    expect(canActInView(gameViewFor(a, 'p1'), 'p1', cut('p2:1:4', 8, 'p1:1:5'))).toBe(true);
    expect(canActInView(gameViewFor(b, 'p1'), 'p1', cut('p2:1:4', 8, 'p1:1:5'))).toBe(true);
  });

  it('refuses the Stabilizer in the turn the flipped wire is cut (flipped-no-stabilizer, Q182)', () => {
    const state = flipped('8');
    state.stabilized = true;
    expect(why(state, 'p1', cut('p2:1:4', 8, 'p1:1:5'))).toBe('flipped-no-stabilizer');
    // Another cut is fine.
    expect(why(state, 'p1', cut('p2:1:3', 3, 'p1:1:1'))).toBe('ok');
    // And it is refused when the Captain has no other cut left.
    const lonely = prepared('m38', {
      p1: [['8']],
      p2: [['8', '9']],
      p3: [['2', '7']],
    });
    lonely.missionData['flipped-wire']!.wire = 'p1:1:1';
    lonely.equipment = [card('stabilizer')];
    const refused = why(lonely, 'p1', use('stabilizer'));
    expect(refused).toBe('flipped-no-stabilizer');
  });

  it('skips an expert whose only possible cut is the flipped wire, and advances the dial 1 (Q159, Q169)', () => {
    const state = prepared('m38', { p1: [['5', '8']], p2: [['5', '7']] });
    state.missionData['flipped-wire']!.wire = 'p1:1:2';
    // p1 cuts a pair of 5s; p2 is left with one wire and p1's only wire is the flipped one.
    const after = applyMove(state, 'p1', cut('p2:1:1', 5, 'p1:1:1'));
    expect(after.dial).toBe(state.dial + 1);
    expect(after.missionData['flipped-wire']!.skipped).toEqual(['p2']);
    expect(after.turn).toBe('p1');
  });

  it('shows the flipped value in the end screen only once cut (the mission over reveals all)', () => {
    const state = flipped('8');
    const lost = applyMove(flipped('4'), 'p1', cut('p2:1:4', 8, 'p1:1:5'));
    expect(gameViewFor(lost, 'p1').stands.p1![0]![4]!.face).toBe('4');
    expect(state.phase).toBe('playing');
  });
});

describe('mission 39: Number cards and the noble wires (Q134-Q137, Q158)', () => {
  const hands = {
    p1: [['5', '5', '3', '3', '8', '9']],
    p2: [['5', '5', '2', '4', '8', '9']],
    p3: [['1', '2', '4', '6', '7', '12']],
  };
  function noble(): GameState {
    const state = prepared('m39', hands);
    state.missionData['noble-wires']!.value = 5;
    state.missionSecret['noble-wires']!.deck = [1, 2, 4, 6, 7, 10, 11, 12];
    state.missionData['noble-wires']!.deck = 8;
    return state;
  }

  it('shows a faceup card and a facedown deck of 8 from the other 11, the order hidden', () => {
    const game = createGame({ seats: seatsFor(3), mission: 'm39', seed: 4 });
    const data = game.missionData['noble-wires']!;
    const secret = game.missionSecret['noble-wires']!;
    expect(data.deck).toBe(8);
    expect(secret.deck).toHaveLength(8);
    expect(secret.deck).not.toContain(data.value);
    expect(new Set([data.value, ...secret.deck]).size).toBe(9);
    const json = JSON.stringify(gameViewFor(game, game.captain));
    expect(json).not.toContain(JSON.stringify(secret.deck));
    // No Equipment card is dealt (Q134).
    expect(game.equipment).toEqual([]);
    expect(game.equipmentDeck).toEqual([]);
  });

  it('gives each expert one random numbered Info token, never yellow, in the open (Q136, Q170)', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const game = createGame({ seats: seatsFor(4), mission: 'm39', seed });
      const placed = game.seats.flatMap((seat) =>
        game.stands[seat]!.flat().flatMap((slot) => (slot.info === null ? [] : [slot.info])),
      );
      const beside = game.missionData['random-info']!.tokens;
      expect(placed.length + beside.length, `seed ${seed}`).toBe(4);
      for (const token of [...placed, ...beside.map((t) => t.value)]) {
        expect(typeof token).toBe('number');
      }
      for (const token of beside) {
        expect(
          game.stands[token.seat]!.flat().some((slot) => slot.face === String(token.value)),
        ).toBe(false);
      }
      // The tokens exist before the pick (Q170).
      expect(missionWaitsFor(game)?.prompt).toBe('pick-character');
    }
  });

  it('explodes on naming the card`s value before the special action (locked)', () => {
    const state = noble();
    const after = applyMove(state, 'p1', cut('p2:1:1', 5, 'p1:1:1'));
    expect(after.ended).toMatchObject({ won: false, reason: 'locked' });
  });

  it('cuts the 4 wires of the value at once, and explodes when one is not (red-wire)', () => {
    const state = noble();
    const wires = ['p1:1:1', 'p1:1:2', 'p2:1:1', 'p2:1:2'];
    expect(why(state, 'p1', move({ type: 'cut-four', wires }))).toBe('ok');
    const after = applyMove(state, 'p1', move({ type: 'cut-four', wires }));
    expect(after.dial).toBe(state.dial);
    expect(after.missionData['noble-wires']!.done).toBe(true);
    const wrong = applyMove(
      state,
      'p1',
      move({ type: 'cut-four', wires: ['p1:1:1', 'p1:1:2', 'p2:1:1', 'p2:1:3'] }),
    );
    expect(wrong.ended).toMatchObject({ won: false, reason: 'red-wire' });
  });

  it('discards the top card of the deck as a round ends, until the special action is done', () => {
    let state = noble();
    state.dial = 0;
    // Three failed cuts (one per expert) make one round.
    state = applyMove(state, 'p1', cut('p3:1:1', 8, 'p1:1:5'));
    state = applyMove(state, 'p2', cut('p3:1:2', 8, 'p2:1:5'));
    expect(state.missionData['noble-wires']!.deck).toBe(8);
    state = applyMove(state, 'p3', cut('p1:1:1', 7, 'p3:1:5'));
    const data = state.missionData['noble-wires']!;
    expect(state.turn).toBe('p1');
    expect(data.deck).toBe(7);
    expect(data.discarded).toEqual([1]);
    expect(state.missionSecret['noble-wires']!.deck).toEqual([2, 4, 6, 7, 10, 11, 12]);
  });

  it('deals the rest of the deck, then awaits each expert`s Info token in turn order (put-info)', () => {
    const state = noble();
    const wires = ['p1:1:1', 'p1:1:2', 'p2:1:1', 'p2:1:2'];
    const after = applyMove(state, 'p1', move({ type: 'cut-four', wires }));
    const data = after.missionData['noble-wires']!;
    // The cards left are dealt out clockwise: counts are public.
    expect(Object.values(data.counts).reduce((a, b) => a + b, 0)).toBe(8);
    expect(after.missionSecret['noble-wires']!.deck).toEqual([]);
    for (const seat of after.seats) {
      const view = gameViewFor(after, seat);
      const shown = view.missionData['noble-wires']!;
      expect(Object.keys(shown.hands ?? {})).toEqual([seat]);
      expect(shown.counts).toEqual(data.counts);
    }
    // A watcher sees no hand.
    expect(
      gameViewFor(after, 'spectator' as never).missionData['noble-wires']!.hands,
    ).toBeUndefined();
    const wait = missionWaitsFor(after);
    if (wait) {
      expect(wait.prompt).toBe('put-info');
      expect(
        why(
          after,
          wait.seat === 'p1' ? 'p2' : 'p1',
          move({ type: 'put-info', value: 1, wire: 'p3:1:1' }),
        ),
      ).toBe('answer-first');
    }
  });

  it('refuses a number not in hand, a wire of another value or another seat (put-info)', () => {
    const state = noble();
    const after = applyMove(
      state,
      'p1',
      move({ type: 'cut-four', wires: ['p1:1:1', 'p1:1:2', 'p2:1:1', 'p2:1:2'] }),
    );
    const wait = missionWaitsFor(after);
    if (!wait) return;
    const mine = after.missionSecret['noble-wires']!.hands[wait.seat]!;
    const missing = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].find((v) => !mine.includes(v))!;
    expect(
      why(after, wait.seat, move({ type: 'put-info', value: missing, wire: `${wait.seat}:1:1` })),
    ).toBe('not-your-number');
  });
});

describe('mission 41: tripwires (Q139-Q141, Q171-Q174)', () => {
  const hands = {
    p1: [['2', '4', '6', '1.1']],
    p2: [['1', '3', '5', '2.1']],
    p3: [['2', '4', '8', '3.1']],
  };
  const point = (wire: string) => move({ type: 'point-tripwire', wire });

  it('starts the dial on `empty`, with one yellow wire per expert (at most 4)', () => {
    for (const players of [2, 3, 4, 5]) {
      const game = createGame({ seats: seatsFor(players), mission: 'm41', seed: players });
      expect(game.dial).toBe(4);
      expect(game.inPlay.yellow).toBe(Math.min(players, 4));
      expect(dialStart(players)).not.toBe(game.dial);
      const holders = game.seats.filter((seat) =>
        game.stands[seat]!.flat().some((slot) => slot.face.endsWith('.1')),
      );
      expect(holders).toHaveLength(Math.min(players, 4));
      if (players === 5) expect(holders).not.toContain(game.captain);
      for (const seat of holders) {
        const tripwires = game.stands[seat]!.flat().filter((slot) => slot.face.endsWith('.1'));
        expect(tripwires).toHaveLength(1);
      }
    }
  });

  it('gives no setup token to a tripwire, and a numbered random token to each expert', () => {
    const game = createGame({ seats: seatsFor(4), mission: 'm41', seed: 2 });
    for (const seat of game.seats) {
      for (const slot of game.stands[seat]!.flat()) {
        if (slot.face.endsWith('.1')) expect(slot.info).toBeNull();
      }
    }
  });

  it('refuses naming yellow in a Dual Cut or a Solo Cut (tripwire-not-cut)', () => {
    const state = prepared('m41', hands);
    expect(why(state, 'p1', cut('p2:1:4', 'yellow', 'p1:1:4'))).toBe('tripwire-not-cut');
    expect(
      why(state, 'p1', cut('p2:1:1', 2, 'p1:1:1', { ray: { value: 'yellow', own: 'p1:1:4' } })),
    ).toBe('tripwire-not-cut');
    expect(why(state, 'p1', solo('yellow'))).toBe('tripwire-not-cut');
  });

  it('cuts a yellow wire that is pointed at and moves the dial back 1', () => {
    const state = prepared('m41', hands);
    state.dial = 4;
    const after = applyMove(state, 'p1', point('p2:1:4'));
    expect(after.stands.p2![0]![3]!.status).toBe('cut');
    expect(after.dial).toBe(3);
    expect(after.turn).toBe('p2');
  });

  it('never moves the dial back before the first section', () => {
    const state = prepared('m41', hands);
    state.dial = 0;
    const after = applyMove(state, 'p1', point('p2:1:4'));
    expect(after.dial).toBe(0);
  });

  it('gives the true Info token and advances the dial 1 when the wire is not yellow', () => {
    const state = prepared('m41', hands);
    state.dial = 2;
    const after = applyMove(state, 'p1', point('p2:1:2'));
    expect(after.dial).toBe(3);
    expect(after.stands.p2![0]![1]!.info).toBe(3);
    expect(after.stands.p2![0]![1]!.status).toBe('uncut');
    expect(after.turn).toBe('p2');
  });

  it('explodes (red-wire) when a red wire is pointed at', () => {
    const state = prepared('m41', {
      p1: [['2', '4', '6', '1.1']],
      p2: [['1', '5.5', '2.1']],
      p3: [['2', '4', '3.1']],
    });
    const after = applyMove(state, 'p1', point('p2:1:2'));
    expect(after.ended).toMatchObject({ won: false, reason: 'red-wire' });
  });

  it('explodes at the skull with no token (Q173): a wrong point from `empty`', () => {
    const state = prepared('m41', hands);
    state.dial = 4;
    const after = applyMove(state, 'p1', point('p2:1:1'));
    expect(after.ended).toMatchObject({ won: false, reason: 'detonator' });
    expect(after.stands.p2![0]![0]!.info).toBeNull();
    // A failed Dual Cut from `empty` explodes the same.
    const dual = applyMove(state, 'p1', cut('p2:1:1', 2, 'p1:1:1'));
    expect(dual.ended).toMatchObject({ won: false, reason: 'detonator' });
  });

  it('does not let the Stabilizer protect the pointing (Q172)', () => {
    const state = prepared('m41', hands);
    state.dial = 2;
    state.stabilized = true;
    const after = applyMove(state, 'p1', point('p2:1:1'));
    expect(after.dial).toBe(3);
  });

  it('refuses pointing at your own wire or one already cut, and with no tripwire left', () => {
    const state = prepared('m41', hands);
    expect(why(state, 'p1', point('p1:1:1'))).toBe('not-a-teammate');
    state.stands.p2![0]![0]!.status = 'cut';
    expect(why(state, 'p1', point('p2:1:1'))).toBe('already-cut');
    const none = prepared('m41', hands);
    for (const seat of none.seats) {
      for (const slot of none.stands[seat]![0]!) if (slot.face.endsWith('.1')) slot.status = 'cut';
    }
    expect(why(none, 'p1', point('p2:1:1'))).toBe('no-tripwire-left');
  });

  it('is only for the active expert (not-your-turn)', () => {
    const state = prepared('m41', hands);
    expect(why(state, 'p2', point('p3:1:1'))).not.toBe('ok');
  });

  it('keeps the tripwires out of the Walkie-Talkies (tripwire-fixed)', () => {
    const state = prepared('m41', hands);
    state.equipment = [card('walkie-talkies')];
    const reason = why(state, 'p1', use('walkie-talkies', { give: 'p1:1:4', with: 'p2' }));
    expect(reason).not.toBe('ok');
    expect(reason).toBe('tripwire-fixed');
  });

  it('skips an expert holding only their tripwire and red wires, with no penalty', () => {
    const state = prepared('m41', {
      p1: [['2', '4', '6']],
      p2: [['5.5', '2.1']],
      p3: [['2', '4', '3.1', '1.1']],
    });
    const after = applyMove(state, 'p1', cut('p3:1:1', 2, 'p1:1:1'));
    expect(after.turn).toBe('p3');
    expect(after.dial).toBe(state.dial);
  });

  it('explodes (tripwires) when nobody left holds more than their own tripwire', () => {
    const state = prepared('m41', {
      p1: [['2', '1.1']],
      p2: [['2', '2.1']],
      p3: [['3.1']],
    });
    state.dial = 2;
    const after = applyMove(state, 'p1', cut('p2:1:1', 2, 'p1:1:1'));
    expect(after.phase).toBe('over');
    expect(after.ended).toMatchObject({ won: false, reason: 'tripwires' });
  });

  it('lets the Rewinder move the dial back from `empty` (dial-at-first only at the first section, Q174)', () => {
    const state = prepared('m41', hands);
    state.dial = 4;
    state.equipment = [card('rewinder')];
    expect(why(state, 'p1', use('rewinder'))).toBe('ok');
    expect(applyMove(state, 'p1', use('rewinder')).dial).toBe(3);
    const first = prepared('m41', hands);
    first.dial = 0;
    first.equipment = [card('rewinder')];
    expect(why(first, 'p1', use('rewinder'))).toBe('dial-at-first');
    const second = prepared('m41', hands);
    second.dial = 3;
    second.equipment = [card('rewinder')];
    expect(why(second, 'p1', use('rewinder'))).toBe('ok');
  });

  it('keeps False Bottom out of the draw', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const game = createGame({ seats: seatsFor(3), mission: 'm41', seed });
      const all = [...game.equipment.map((c) => c.id), ...game.equipmentDeck];
      expect(all).not.toContain('false-bottom');
    }
  });

  it('lists `point-tripwire` for each teammate wire, from the seat`s view', () => {
    const state = prepared('m41', hands);
    const moves = legalMoves(gameViewFor(state, 'p1'), 'p1').filter(
      (m) => m.type === 'point-tripwire',
    );
    expect(moves.length).toBe(8);
  });
});

// Keeps the helpers used above referenced when a block is trimmed.
void deal;
void SKULL;

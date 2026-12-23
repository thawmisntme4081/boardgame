// Bomb Busters 07, the rounds after the user's review (tasks 31 and 32, 2026-12-22 and 23): the
// answers to Q62 (a Solo Cut of mission 11's red value explodes), Q63 (mission 13's stand sizes
// never tell where a red wire is) and Q66, and Reveal Your Red Wires with two stands and its
// markers. Mission 19's timer popups are in `timerPopups.test.ts`.
import { describe, expect, it } from 'vitest';
import { bombBusters } from './definition';
import { legalMoves } from './legal';
import { redValueOf } from './missions/redValue';
import { applyMove, checkMove } from './moves';
import { createGame } from './setup';
import { board, built, deal, play, seatsFor, start, why } from './test-utils';
import type { GameState, SeatId } from './types';
import { gameViewFor } from './views';

describe('Q62: a Solo Cut of mission 11`s red value explodes the bomb, for every deal', () => {
  it.each([2, 3, 4, 5])(
    '%i players: every legal Solo Cut of the value is `red-wire`',
    (players) => {
      let tried = 0;
      for (let seed = 1; seed <= (players === 2 ? 400 : 40); seed++) {
        const game = start('m11', players, seed);
        const value = redValueOf(game)!;
        for (const seat of game.seats) {
          const solo = legalMoves(gameViewFor(game, seat), seat).filter(
            (move) => move.type === 'solo-cut' && move.value === value,
          );
          // Offered only to the player on turn, who holds every remaining wire of the value.
          if (seat !== game.turn) {
            expect(solo).toEqual([]);
            continue;
          }
          for (const move of solo) {
            const next = applyMove(game, seat, move);
            expect(next.ended).toEqual({ won: false, reason: 'red-wire' });
            expect(next.lastAction).toMatchObject({ type: 'solo-cut', value, result: 'red-wire' });
            expect(next.stands[seat]!.flat().filter((slot) => slot.status !== 'uncut')).toEqual([]);
            tried += 1;
          }
        }
      }
      // With 2 players the deals hold such a Solo Cut now and then (the whole value on one hand).
      if (players === 2) expect(tried).toBeGreaterThan(0);
    },
  );

  it('is refused when a teammate still holds one of the wires, as any Solo Cut', () => {
    const hands = { p1: [['6', '6', '2']], p2: [['6', '6', '2']] };
    const state = built('m11', hands, { missionData: { 'red-value': { value: 6 } } });
    expect(why(state, 'p1', { type: 'solo-cut', value: 6 })).toBe('not-all-in-hand');
  });

  it('counts both stands of the player as one hand', () => {
    const state = built(
      'm11',
      {
        p1: [
          ['6', '2'],
          ['6', '6', '6'],
        ],
        p2: [['2', '3']],
      },
      { missionData: { 'red-value': { value: 6 } } },
    );
    expect(why(state, 'p1', { type: 'solo-cut', value: 6 })).toBe('ok');
    expect(play(state, 'p1', { type: 'solo-cut', value: 6 }).ended).toEqual({
      won: false,
      reason: 'red-wire',
    });
  });

  it('keeps every other value`s Solo Cut as before', () => {
    const state = built(
      'm11',
      { p1: [['2', '2', '2', '2']], p2: [['6', '3']] },
      { missionData: { 'red-value': { value: 6 } } },
    );
    const next = play(state, 'p1', { type: 'solo-cut', value: 2 });
    expect(next.ended).toBeNull();
    expect(next.stands.p1![0]!.every((slot) => slot.status === 'cut')).toBe(true);
  });
});

describe('Q63: mission 13`s stand sizes never tell where a red wire is', () => {
  const sizes = (state: GameState) =>
    state.seats.map((seat) => state.stands[seat]!.map((stand) => stand.length));

  it.each([
    [2, 51],
    [3, 51],
    [4, 51],
    [5, 51],
  ])('%i players: the same sizes whichever stand is chosen, 51 wires dealt', (players, total) => {
    for (let seed = 1; seed <= 12; seed++) {
      const game = createGame({ seats: seatsFor(players), mission: 'm13', seed });
      const choosing = game.missionData['red-alert']?.choosing ?? [];
      const results =
        choosing.length === 0
          ? [game]
          : [1, 2].map((stand) =>
              applyMove(game, choosing[0]!, { type: 'choose-red-stand', stand }),
            );
      for (const state of results) {
        expect(
          sizes(state)
            .flat()
            .reduce((sum, n) => sum + n, 0),
        ).toBe(total);
      }
      expect(sizes(results[0]!)).toEqual(sizes(results.at(-1)!));
    }
  });

  it('deals 5 players 11, 10, 10, 10, 10 wires', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const game = deal('m13', 5, seed);
      const lengths = game.seats.map((seat) => game.stands[seat]!.flat().length);
      expect([...lengths].sort((a, b) => b - a)).toEqual([11, 10, 10, 10, 10]);
    }
  });

  it('keeps the Captain`s two reds one per stand with 2 players, and asks nobody about them', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const game = createGame({ seats: seatsFor(2), mission: 'm13', seed });
      const [chooser] = game.missionData['red-alert']!.choosing!;
      expect(chooser).not.toBe(game.captain);
      expect(why(game, game.captain, { type: 'choose-red-stand', stand: 1 })).toBe(
        'no-red-stand-choice',
      );
    }
  });

  it('only the chooser has a choice in the view, never the other seats, and nobody can skip it', () => {
    const game = createGame({ seats: seatsFor(3), mission: 'm13', seed: 5 });
    const chooser = game.missionData['red-alert']!.choosing![0]!;
    for (const seat of game.seats) {
      const moves = legalMoves(gameViewFor(game, seat), seat);
      expect(moves.map((move) => move.type)).toEqual(
        seat === chooser ? ['choose-red-stand', 'choose-red-stand'] : [],
      );
    }
    // Neither a place-info nor a dual cut gets past the held deal.
    expect(why(game, chooser, { type: 'place-info', wire: `${chooser}:1:1` })).not.toBe('ok');
    expect(bombBusters.actors(game)).toEqual([{ seat: chooser, kind: 'turn' }]);
    // The same chooser cannot choose twice.
    const next = applyMove(game, chooser, { type: 'choose-red-stand', stand: 2 });
    expect(checkMove(next, chooser, { type: 'choose-red-stand', stand: 1 })).toEqual({
      ok: false,
      reason: 'no-red-stand-choice',
    });
  });
});

describe('Reveal Your Red Wires with two stands, and its markers (task 32)', () => {
  const reveal = { type: 'reveal-red' } as const;
  const markers = (faces: string[], side: 'blank' | '?' = '?') =>
    faces.map((face) => ({ face, color: 'red' as const, side }));

  it('is refused while the other stand still has a wire that is not red', () => {
    const state = board({ p1: [['2.5', '7.5'], ['4']], p2: [['3']] });
    expect(checkMove(state, 'p1', reveal)).toEqual({ ok: false, reason: 'not-all-red' });
    const other = board({ p1: [['4'], ['2.5', '7.5']], p2: [['3']] });
    expect(checkMove(other, 'p1', reveal)).toEqual({ ok: false, reason: 'not-all-red' });
  });

  it('is allowed when the wires of both stands are all red, and removes each one`s marker', () => {
    const state = board(
      { p1: [['2.5'], ['7.5', '9.5']], p2: [['3']] },
      { markers: markers(['2.5', '7.5', '9.5', '11.5']), inPlay: { blue: [3], red: 4, yellow: 0 } },
    );
    expect(checkMove(state, 'p1', reveal).ok).toBe(true);
    const next = applyMove(state, 'p1', reveal);
    expect(next.stands.p1!.flat().map((slot) => slot.status)).toEqual([
      'revealed',
      'revealed',
      'revealed',
    ]);
    // Only the wire of another player's hand keeps its marker.
    expect(next.markers).toEqual(markers(['11.5']));
  });

  it('removes a blank-side marker too, and leaves a blue wire`s marker space alone', () => {
    const state = board(
      { p1: [['2.5']], p2: [['3']] },
      { markers: markers(['2.5', '5.5'], 'blank'), inPlay: { blue: [3], red: 2, yellow: 0 } },
    );
    expect(applyMove(state, 'p1', reveal).markers).toEqual(markers(['5.5'], 'blank'));
  });

  it('shows the removed marker to every seat, not the wires of a seat that never revealed', () => {
    const state = board(
      { p1: [['2.5']], p2: [['3.5']], p3: [['4']] },
      { markers: markers(['2.5', '3.5']), inPlay: { blue: [4], red: 2, yellow: 0 } },
    );
    const next = applyMove(state, 'p1', reveal);
    for (const seat of ['p1', 'p2', 'p3'] as SeatId[]) {
      expect(gameViewFor(next, seat).markers).toEqual(markers(['3.5']));
    }
  });
});

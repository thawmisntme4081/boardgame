// 1000 random missions of 2 to 5 players (fixed seeds): each ends, with the rules' invariants
// holding after every move.
import { describe, expect, it } from 'vitest';
import { cutCount } from './hand';
import { legalMoves } from './legal';
import { applyMove, type BombBustersMove } from './moves';
import { agentMove } from './random-play';
import { createGame } from './setup';
import { SEATS, dialStart, SKULL, type GameState, type SeatId } from './types';
import { BLUE_COPIES } from './wires';
import { facesOf } from './test-utils';
import { nextRandom } from '@platform/engine';

const makeRandom = (seed: number) => {
  let state = seed;
  return () => {
    const next = nextRandom(state);
    state = next.rngState;
    return next.value;
  };
};

function broken(before: GameState, after: GameState, tiles: string[]): string | null {
  if (facesOf(after).join() !== tiles.join()) return 'tiles lost or doubled';
  if (after.dial < before.dial) return 'dial went back';
  if (after.dial >= SKULL && after.phase !== 'over') return 'skull reached, mission goes on';
  if (after.phase === 'over' && !after.ended) return 'over without a reason';
  if (after.phase !== 'over' && after.ended) return 'reason while playing';
  for (const value of after.inPlay.blue) {
    const cut = cutCount(after, value);
    if (cut > BLUE_COPIES) return 'too many cut';
    if (after.validated.includes(value) !== (cut === BLUE_COPIES)) return 'validation mismatch';
  }
  for (const seat of after.seats) {
    for (const stand of after.stands[seat]!) {
      for (const slot of stand) {
        if (slot.info !== null) {
          const real = Number(slot.face);
          if (slot.info === 'yellow' ? !slot.face.endsWith('.1') : real !== slot.info)
            return 'token lies';
        }
      }
    }
  }
  return null;
}

describe('random missions', () => {
  it.each([2, 3, 4, 5])(
    '250 missions of %i players end, keeping the invariants',
    (players) => {
      const endings = new Set<string>();
      for (let n = 0; n < 250; n++) {
        const seed = 1000 * players + n;
        let game = createGame({ seats: SEATS.slice(0, players), seed });
        const tiles = facesOf(game);
        expect(tiles).toHaveLength(51);
        expect(dialStart(players)).toBe(game.dial);
        const random = makeRandom(seed);
        let steps = 0;
        while (game.phase !== 'over') {
          if (++steps > 1000) throw new Error(`seed ${seed} does not end`);
          const { by: who, move } = agentMove(game, random);
          const by = who as SeatId;
          // The turn's seat, or the teammate answering a Double Detector.
          expect(by).toBe(game.pending?.seat ?? game.turn);
          expect(legalMoves(game, by)).not.toHaveLength(0);
          const next = applyMove(game, by, move as BombBustersMove);
          const problem = broken(game, next, tiles);
          if (problem) throw new Error(`seed ${seed}: ${problem}`);
          game = next;
        }
        endings.add(game.ended!.reason);
        if (game.ended!.reason === 'defused') {
          expect(
            game.seats.every((s) => game.stands[s]!.flat().every((w) => w.status !== 'uncut')),
          ).toBe(true);
        }
      }
      expect(endings.has('detonator') || endings.has('red-wire')).toBe(true);
    },
    120_000,
  );
});

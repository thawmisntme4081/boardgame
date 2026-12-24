// Random missions 20 to 29 with 2 to 5 players (fixed seeds, Bomb Busters 08): each ends, with the
// rules' invariants and each mission's own invariants holding after every move. Kept small apart
// from `box2.kit.test.ts` (the engine kit) and `random.test.ts`, which is slow under a full run.
import { nextRandom } from '@platform/engine';
import { describe, expect, it } from 'vitest';
import { cutCount } from './hand';
import { legalMoves } from './legal';
import { BOX_2_IDS, type Box2Id } from './missions/box-2';
import { applyMove, type BombBustersMove } from './moves';
import { agentMove } from './random-play';
import { deal, facesOf } from './test-utils';
import { SKULL, type GameState, type SeatId } from './types';
import { gameViewFor } from './views';
import { EQUIPMENT_IDS } from './equipment';

const makeRandom = (seed: number) => {
  let state = seed;
  return () => {
    const next = nextRandom(state);
    state = next.rngState;
    return next.value;
  };
};

const ALL_VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/** What must hold after every move of every mission of the box (`null` when it does). */
function broken(
  mission: Box2Id,
  before: GameState,
  after: GameState,
  tiles: string[],
): string | null {
  if (facesOf(after).join() !== tiles.join()) return 'tiles lost or doubled';
  const rewound =
    after.equipmentLog.length > before.equipmentLog.length &&
    after.equipmentLog.at(-1)!.card === 'rewinder';
  if (after.dial < before.dial && !rewound) return 'dial went back';
  if (after.dial >= SKULL && after.phase !== 'over') return 'skull reached, mission goes on';
  if (after.phase === 'over' && !after.ended) return 'over without a reason';
  if (after.phase !== 'over' && after.ended) return 'reason while playing';
  for (const value of after.inPlay.blue) {
    const cut = cutCount(after, value);
    if (cut > 4) return 'too many cut';
    if (after.validated.includes(value) !== (cut === 4)) return 'validation mismatch';
  }
  const ids = after.equipment.map((card) => card.id);
  if (new Set(ids).size !== ids.length) return 'a card twice on the board';
  if (after.equipmentDeck.some((id) => ids.includes(id))) return 'a deck card is on the board';
  if (ids.length > 7) return 'more than 7 cards';
  const over = after.phase === 'over';

  if (mission === 'm20') {
    // The X tokens: each wire once, at most one per stand.
    const wires = after.missionData['x-wires']!.wires;
    if (new Set(wires).size !== wires.length) return 'an X wire twice';
    if (wires.length > after.seats.length * 2) return 'too many X wires';
  }
  if (mission === 'm23') {
    const data = after.missionData['cut-four']!;
    const secret = after.missionSecret['cut-four']!;
    if (data.deck !== secret.deck.length) return 'deck count differs';
    const all = [...secret.deck, ...data.discarded, ...ids];
    if (new Set(all).size !== all.length) return 'an Equipment card in two places';
    if (all.some((id) => !EQUIPMENT_IDS.includes(id as never))) return 'an unknown card';
    if (data.done && secret.deck.length > 0) return 'special action done, deck not empty';
  }
  if (mission === 'm26') {
    const data = after.missionData['flip-numbers']!;
    const all = [...data.faceup, ...data.facedown, ...data.removed].sort((a, b) => a - b);
    if (all.join() !== ALL_VALUES.join()) return `Number cards ${all.join()}`;
    for (const value of data.removed) {
      if (after.inPlay.blue.includes(value) && cutCount(after, value) < 4) {
        return 'a card removed with wires left';
      }
    }
  }
  if (mission === 'm27') {
    const data = after.missionData['token-line']!;
    if (data.line.length > after.seats.length) return 'more tokens than experts in the line';
  }
  if (mission === 'm29') {
    const data = after.missionData.guessing!;
    const secret = after.missionSecret.guessing!;
    if (data.deck !== secret.deck.length) return 'deck count differs';
    for (const seat of after.seats) {
      if (data.counts[seat] !== secret.hands[seat]!.length) return `${seat} count differs`;
    }
    const all = [
      ...Object.values(secret.hands).flat(),
      ...secret.deck,
      ...data.discarded,
      ...(secret.down === null ? [] : [secret.down]),
    ];
    if (new Set(all).size !== all.length) return `a Number card twice (${all.join()})`;
    if (!over && all.length !== 12) return `Number cards lost (${all.join()})`;
    if (!over && data.down !== (secret.down !== null)) return 'down flag differs';
  }
  return null;
}

describe.each(BOX_2_IDS)('random missions of %s', (mission) => {
  it.each([2, 3, 4, 5])(
    '%i players: 6 missions end, keeping the invariants',
    (players) => {
      const endings = new Set<string>();
      for (let n = 0; n < 6; n++) {
        const seed = 900 * players + n;
        let game = deal(mission, players, seed);
        const tiles = facesOf(game);
        const random = makeRandom(seed);
        let steps = 0;
        while (game.phase !== 'over') {
          if (++steps > 1500) throw new Error(`${mission} seed ${seed} does not end`);
          const { by: who, move } = agentMove(game, random);
          const by = who as SeatId;
          expect(game.seats).toContain(by);
          if (game.pending) expect(by).toBe(game.pending.seat);
          expect(legalMoves(gameViewFor(game, by), by)).not.toHaveLength(0);
          const next = applyMove(game, by, move as BombBustersMove);
          const problem = broken(mission, game, next, tiles);
          if (problem) throw new Error(`${mission} seed ${seed} step ${steps}: ${problem}`);
          game = next;
        }
        endings.add(game.ended!.reason);
        if (game.ended!.reason === 'defused') {
          expect(
            game.seats.every((s) => game.stands[s]!.flat().every((w) => w.status !== 'uncut')),
          ).toBe(true);
        }
      }
      expect(endings.size).toBeGreaterThan(0);
    },
    120_000,
  );
});

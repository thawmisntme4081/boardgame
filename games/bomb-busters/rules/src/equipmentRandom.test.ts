// Random missions with the Equipment cards (fixed seeds, missions 3 to 8, 2 to 5 players): the
// random player uses cards from any seat; every mission ends, and after every move the tiles are
// all there, the labels still tell the truth, the tokens do not lie, no view shows a hidden face,
// and a card used stays used.
import { nextRandom } from '@platform/engine';
import { describe, expect, it } from 'vitest';
import { bombBusters } from './definition';
import { EQUIPMENT_IDS, type EquipmentId } from './equipment';
import { cutCount, valueOf } from './hand';
import { applyMove, checkMove, type BombBustersMove } from './moves';
import { agentMove } from './random-play';
import { createGame } from './setup';
import { facesOf } from './test-utils';
import { SKULL, SEATS, parseWireId, slotAt, type GameState, type SeatId } from './types';
import { gameViewFor } from './views';
import { BLUE_COPIES } from './wires';

const makeRandom = (seed: number) => {
  let state = seed;
  return () => {
    const next = nextRandom(state);
    state = next.rngState;
    return next.value;
  };
};
const MISSIONS = ['m3', 'm4', 'm5', 'm6', 'm7', 'm8'] as const;

function broken(before: GameState, after: GameState, tiles: string[]): string | null {
  if (facesOf(after).join() !== tiles.join()) return 'tiles lost or doubled';
  if (after.dial >= SKULL && after.phase !== 'over') return 'skull reached, mission goes on';
  if (after.phase === 'over' && !after.ended) return 'over without a reason';
  for (const value of after.inPlay.blue) {
    const cut = cutCount(after, value);
    if (cut > BLUE_COPIES) return 'too many cut';
    if (after.validated.includes(value) !== (cut === BLUE_COPIES)) return 'validation mismatch';
  }
  for (const [i, card] of after.equipment.entries()) {
    if (before.equipment[i]!.used && !card.used) return 'a used card came back';
    if (before.equipment[i]!.unlocked && !card.unlocked) return 'a card locked again';
    if (card.used && !card.unlocked) return 'used while locked';
    if (card.used !== (card.usedBy !== null)) return 'usedBy mismatch';
  }
  for (const seat of after.seats) {
    for (const stand of after.stands[seat]!) {
      for (const slot of stand) {
        if (slot.info === null) continue;
        const real = Number(slot.face);
        if (slot.info === 'yellow' ? !slot.face.endsWith('.1') : real !== slot.info) {
          return 'token lies';
        }
      }
    }
  }
  for (const label of after.labels) {
    const [a, b] = label.wires.map((id) => slotAt(after, id));
    if (!a || !b || a.seat !== label.seat || b.seat !== label.seat) return 'label off its stand';
    const [pa, pb] = label.wires.map((id) => parseWireId(id)!) as [
      NonNullable<ReturnType<typeof parseWireId>>,
      NonNullable<ReturnType<typeof parseWireId>>,
    ];
    if (pa.stand !== pb.stand || pb.position - pa.position !== 1) return 'label not adjacent';
    const same = valueOf(a.slot) === valueOf(b.slot);
    if (same !== (label.kind === 'equal')) return `label ${label.kind} lies`;
  }
  // Nobody sees another player's uncut face.
  for (const viewer of after.seats) {
    const view = gameViewFor(after, viewer);
    for (const seat of after.seats) {
      for (const [s, stand] of (view.stands[seat] ?? []).entries()) {
        for (const [p, wire] of stand.entries()) {
          const real = after.stands[seat]![s]![p]!;
          const shown = after.phase === 'over' || seat === viewer || real.status !== 'uncut';
          if (wire.face !== (shown ? real.face : null)) return `${viewer} sees ${wire.id}`;
        }
      }
    }
    const json = JSON.stringify(view);
    if (/"(rngState|seed|setAside)"/.test(json)) return 'secret in a view';
    if (after.pending && 'own' in (view.pending ?? {})) return 'own wire in the pending answer';
  }
  return null;
}

describe('random missions with Equipment', () => {
  it.each([2, 3, 4, 5])(
    '25 missions of %i players end, using cards from every seat',
    (players) => {
      const used = new Set<EquipmentId>();
      let fromOtherSeat = 0;
      for (let n = 0; n < 25; n++) {
        const seed = 5000 * players + n;
        const mission = MISSIONS[n % MISSIONS.length]!;
        let game = createGame({ seats: SEATS.slice(0, players), mission, seed });
        expect(game.equipment).toHaveLength(players);
        const tiles = facesOf(game);
        const random = makeRandom(seed);
        let steps = 0;
        while (game.phase !== 'over') {
          if (++steps > 1500) throw new Error(`seed ${seed} (${mission}) does not end`);
          const { by: who, move } = agentMove(game, random);
          const by = who as SeatId;
          if (game.pending) expect(by).toBe(game.pending.seat);
          if ((move as BombBustersMove).type === 'use-equipment' && by !== game.turn) {
            fromOtherSeat += 1;
          }
          // The kit's own check agrees with the rules.
          expect(bombBusters.validate(game, move as BombBustersMove, { by, at: 0 })).toEqual({
            ok: true,
          });
          expect(checkMove(game, by, move as BombBustersMove).ok).toBe(true);
          const next = applyMove(game, by, move as BombBustersMove);
          const problem = broken(game, next, tiles);
          if (problem) throw new Error(`seed ${seed} (${mission}): ${problem}`);
          game = next;
        }
        for (const card of game.equipment) if (card.used) used.add(card.id as EquipmentId);
      }
      expect(used.size).toBeGreaterThanOrEqual(4);
      expect(fromOtherSeat).toBeGreaterThan(0);
      for (const id of used) expect(EQUIPMENT_IDS).toContain(id);
    },
    120_000,
  );

  it('uses every one of the 12 cards somewhere in the random games', () => {
    const used = new Set<EquipmentId>();
    for (let n = 0; n < 160 && used.size < 12; n++) {
      const players = 2 + (n % 4);
      const seed = 9000 + n;
      let game = createGame({ seats: SEATS.slice(0, players), mission: 'm5', seed });
      const random = makeRandom(seed);
      for (let steps = 0; game.phase !== 'over' && steps < 1500; steps++) {
        const { by, move } = agentMove(game, random);
        game = applyMove(game, by as SeatId, move as BombBustersMove);
      }
      for (const card of game.equipment) if (card.used) used.add(card.id as EquipmentId);
    }
    expect([...used].sort()).toEqual([...EQUIPMENT_IDS].sort());
  }, 120_000);
});

// Random missions 9 to 18 with 2 to 5 players (fixed seeds, Bomb Busters 07): each ends, with the
// rules' invariants and each mission's own invariants holding after every move.
import { nextRandom } from '@platform/engine';
import { describe, expect, it } from 'vitest';
import { cutCount, inPlayCount } from './hand';
import { legalMoves } from './legal';
import { BOX_1_IDS, type Box1Id } from './missions/box-1';
import { lockedValues } from './missions/sequence';
import { applyMove, type BombBustersMove } from './moves';
import { agentMove } from './random-play';
import { deal } from './test-utils';
import { facesOf } from './test-utils';
import { SKULL, type GameState, type SeatId } from './types';
import { gameViewFor } from './views';
import { tileOf } from './wires';
import { EQUIPMENT, FALSE_BOTTOM } from './equipment';

const makeRandom = (seed: number) => {
  let state = seed;
  return () => {
    const next = nextRandom(state);
    state = next.rngState;
    return next.value;
  };
};

/** What must hold after every move of every mission of the box. */
function broken(
  mission: Box1Id,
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
  // Every card on the board is there once; False Bottom only once, and only used when 2 yellow are cut.
  const ids = after.equipment.map((card) => card.id);
  if (new Set(ids).size !== ids.length) return 'a card twice on the board';
  const falseBottom = after.equipment.find((card) => card.id === FALSE_BOTTOM);
  if (falseBottom?.used && cutCount(after, 'yellow') < 2) return 'False Bottom played too early';
  if (after.equipmentDeck.some((id) => ids.includes(id))) return 'a deck card is on the board';
  if (ids.length > 7) return 'more than 7 cards';
  for (const card of after.equipment) {
    if (card.id === FALSE_BOTTOM || mission === 'm12' || mission === 'm15' || mission === 'm18')
      continue;
    const value = EQUIPMENT[card.id].value;
    if (card.unlocked && cutCount(after, value) < 2) return `${card.id} unlocked early`;
  }
  // A fake Info token (Rhett's) lies by design; every other token tells the truth.
  for (const seat of after.seats) {
    if (mission === 'm17' && after.characters[seat]!.role === 'rhett') continue;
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
  return missionBroken(mission, after);
}

function missionBroken(mission: Box1Id, after: GameState): string | null {
  const over = after.phase === 'over';
  if (mission === 'm9' || mission === 'm16') {
    const data = after.missionData.sequence!;
    const needed = data.side === 'A' ? 2 : 4;
    const [a, b, c] = data.cards as [number, number, number];
    // No b wire cut before a is done, no c before a and b (the mission ends on a try).
    if (cutCount(after, b) > 0 && cutCount(after, a) < needed) return 'b cut before a';
    if (cutCount(after, c) > 0 && (cutCount(after, a) < needed || cutCount(after, b) < needed)) {
      return 'c cut before b';
    }
    if (lockedValues(after).length !== SEQ_CARDS - 1 - data.done)
      return 'locked values do not follow done';
    if (over && after.ended!.reason === 'locked' && after.lastAction === null)
      return 'locked without a cause';
  }
  if (mission === 'm11') {
    const value = after.missionData['red-value']!.value;
    // Those wires are never cut and never get a token.
    if (cutCount(after, value) > 0) return 'a red-acting wire was cut';
    for (const seat of after.seats) {
      for (const slot of after.stands[seat]!.flat()) {
        if (Number(slot.face) === value && slot.info !== null) return 'token on a red-acting wire';
      }
    }
  }
  if (mission === 'm12') {
    for (const card of after.equipment) {
      if (!card.number) return 'a card without its Number card';
      if (card.number.discarded && cutCount(after, card.number.value) < 2)
        return 'Number card discarded early';
      if (!card.number.discarded && cutCount(after, card.number.value) >= 2)
        return 'Number card kept after its pair';
      if (card.unlocked && !card.number.discarded) return 'unlocked under its Number card';
    }
  }
  if (mission === 'm13') {
    // The red wires leave only together, by the special action.
    const reds = cutCount(after, 'red');
    if (reds !== 0 && reds !== 3) return 'red wires cut one by one';
    const revealed = after.seats
      .flatMap((s) => after.stands[s]!.flat())
      .filter((s) => s.status === 'revealed');
    if (revealed.length > 0) return 'a red wire was revealed';
  }
  if (mission === 'm15') {
    const data = after.missionData['facedown-equipment']!;
    const secret = after.missionSecret['facedown-equipment']!;
    if (data.facedown !== secret.cards.length) return 'facedown count differs';
    if (secret.cards.length + after.equipment.length !== after.seats.length) return 'cards lost';
    if (after.equipment.some((card) => !card.unlocked)) return 'a flipped card is locked';
    if (data.card !== null && cutCount(after, data.card) >= inPlayCount(after, data.card)) {
      return 'faceup Number card with all its wires cut';
    }
  }
  if (mission === 'm18') {
    const data = after.missionData['bat-radar']!;
    const secret = after.missionSecret['bat-radar']!;
    const all = [
      ...secret.deck,
      ...data.discard,
      ...data.removed,
      ...(data.card === null ? [] : [data.card]),
    ];
    // Each Number card is in one place only; removed cards have all their wires cut.
    if (new Set(all).size !== all.length || all.length !== 12) {
      return `Number cards ${all.join()}`;
    }
    for (const value of data.removed) {
      if (cutCount(after, value) < 4) return 'a card removed with wires left';
    }
    for (const value of [...secret.deck, ...data.discard]) {
      if (cutCount(after, value) >= 4) return 'a cut-out card still in the deck';
    }
    if (data.deck !== secret.deck.length) return 'deck count differs';
    if (after.equipment.length !== 1 || after.equipment[0]!.used) return 'General Radar changed';
    if (!over && data.indicated === null && after.turn !== data.active)
      return 'turn is not the active expert';
  }
  if (mission === 'm14' || mission === 'm17') {
    const role = mission === 'm14' ? 'rookie' : 'rhett';
    const holders = after.seats.filter((seat) => after.characters[seat]!.role === role);
    if (holders.join() !== after.captain) return 'the role is not the Captain`s';
  }
  return null;
}
const SEQ_CARDS = 3;

describe.each(BOX_1_IDS)('random missions of %s', (mission) => {
  it.each([2, 3, 4, 5])(
    '%i players: 30 missions end, keeping the invariants',
    (players) => {
      const endings = new Set<string>();
      for (let n = 0; n < 30; n++) {
        const seed = 700 * players + n;
        let game = deal(mission, players, seed);
        const tiles = facesOf(game);
        expect(tiles.filter((face) => tileOf(face).color === 'blue')).toHaveLength(48);
        const random = makeRandom(seed);
        let steps = 0;
        while (game.phase !== 'over') {
          if (++steps > 1500) throw new Error(`${mission} seed ${seed} does not end`);
          const { by: who, move } = agentMove(game, random);
          const by = who as SeatId;
          // An answer is pending: only the asked teammate moves. Else any seat may use an
          // Equipment card, and the turn's seat (or, while nobody is active, whoever may press
          // Snip!) plays.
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
    180_000,
  );
});

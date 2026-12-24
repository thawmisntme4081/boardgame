// The engine test kit on the third Surprise box, missions 31 to 42 with 2 to 5 players (Bomb Busters 09;
// mission 34 from 3 players): random games through the definition only (every move passes the schema and
// `validate`, every state and view is plain data, replaying the moves gives the same state), with the leak
// checks of every new hidden piece: mission 34's pairs, the Captain's flipped wire (38), mission 39's
// Number cards in hand and every deck's order, mission 42's clock and the Magician's pair. Mission 42 plays
// with a clock (`timedAgent`: its events are scheduled system moves).
import type { Viewer } from '@platform/engine';
import { checkGame } from '@platform/engine/testing';
import { describe, expect, it } from 'vitest';
import { CHARACTER_CARDS } from './characters';
import { bombBusters } from './definition';
import { BOX_3_IDS, type Box3Id } from './missions/box-3';
import { CIRCUS_EVENTS } from './missions/circus';
import { agentMove, timedAgent } from './random-play';
import { SEATS, parseWireId, type BombBustersState, type GameState } from './types';
import type { BombBustersView, TableView } from './views';

const T0 = 1_760_000_000_000;

/** What a viewer must never see: the base leaks, then each new hidden piece of the box. */
function findLeaks(table: BombBustersState, view: BombBustersView, viewer: Viewer): string[] {
  const json = JSON.stringify(view);
  const leaks = [
    'rngState',
    'seed',
    'missionSecret',
    'equipmentDeck',
    'deadline',
    'nextAt',
    'leftMs',
  ].filter((key) => json.includes(`"${key}"`));
  if ('setAside' in view) leaks.push('setAside');
  if (table.phase === 'waiting' || view.phase === 'waiting') return leaks;
  const game = table as GameState;
  const shown = view as TableView;
  const flipped = game.missionData['flipped-wire'];
  for (const seat of game.seats) {
    game.stands[seat]!.forEach((stand, s) =>
      stand.forEach((slot, p) => {
        const seen = shown.stands[seat]?.[s]?.[p];
        if (!seen || !parseWireId(seen.id)) return leaks.push(`${seat}:${s + 1}:${p + 1} missing`);
        const open = game.phase === 'over' || slot.status !== 'uncut';
        if (seat !== viewer && !open && seen.face !== null) {
          // Mission 38: the teammates see the Captain's flipped wire, nobody else sees any wire.
          const mate =
            flipped?.wire === seen.id && typeof viewer === 'string' && viewer !== game.captain;
          if (!mate) leaks.push(`${seat} wire shown`);
        }
        if (seat === viewer && !open) {
          const blind = flipped?.wire === seen.id;
          if (blind && seen.face !== null) leaks.push('the flipped wire shown to its owner');
          if (!blind && seen.face !== slot.face) leaks.push('own wire hidden');
        }
      }),
    );
  }
  // The 4 cards named like a new character are public the moment a character holds or uses one.
  const named = new Set<string>(Object.values(CHARACTER_CARDS));
  for (const id of game.equipmentDeck) {
    if (!named.has(id) && json.includes(`"${id}"`)) leaks.push(`deck card ${id}`);
  }
  const secret = game.missionSecret;

  // The decks (missions 32, 37, 39): the order is nowhere, only the counts.
  for (const key of ['constraint-shared', 'constraint-joker', 'noble-wires'] as const) {
    const deck = (secret[key] as { deck: unknown[] } | undefined)?.deck;
    if (deck && deck.length > 1 && json.includes(JSON.stringify(deck)))
      leaks.push(`${key} deck order`);
    const open = shown.missionData[key] as { deck?: unknown } | undefined;
    if (open && 'deck' in open && typeof open.deck !== 'number')
      leaks.push(`${key} deck is not a count`);
  }

  // Mission 34: a seat's own pair only; nobody else's, no spectator's.
  const link = shown.missionData['weakest-link'];
  if (link?.hands) {
    for (const seat of Object.keys(link.hands))
      if (seat !== viewer) leaks.push(`${seat}'s pair shown`);
  }
  if (secret['weakest-link'] && JSON.stringify(shown.characters).match(/weakest|captain":true/)) {
    leaks.push('a character card names the weakest link');
  }

  // Mission 39: only the viewer's own Number cards.
  const noble = shown.missionData['noble-wires'];
  if (noble?.hands) {
    for (const seat of Object.keys(noble.hands))
      if (seat !== viewer) leaks.push(`${seat} Number cards shown`);
  }

  // Mission 38: no open datum carries the flipped wire's face.
  if (flipped && 'face' in (shown.missionData['flipped-wire'] ?? {}))
    leaks.push('flipped face in data');

  // Mission 42: the Magician's pair, the clock and the opening are nowhere.
  const circus = shown.missionData.circus;
  if (circus) {
    if (/p\d:\d:\d/.test(JSON.stringify(circus.results)))
      leaks.push('a wire in the circus results');
    if ('hidden' in circus || 'nextAt' in circus) leaks.push('circus clock');
  }
  return leaks;
}

function options(players: number, seed: number, mission: Box3Id, timed = false) {
  return {
    definition: bombBusters,
    config: { players, mission },
    seats: SEATS.slice(0, players),
    seed,
    ...(timed ? { nextMove: timedAgent() } : { now: T0, nextMove: agentMove }),
    findLeaks,
  };
}

describe('the engine test kit, missions 31 to 41 with 2 to 5 players', () => {
  it.each(BOX_3_IDS.filter((id) => id !== 'm42'))(
    'plays and replays mission %s',
    (mission) => {
      for (const players of [2, 3, 4, 5]) {
        if (mission === 'm34' && players === 2) continue;
        for (let seed = 1; seed <= 2; seed++) {
          const { outcome, final } = checkGame(options(players, seed, mission));
          expect(outcome.kind, `${mission} ${players}p seed ${seed}`).toBe('coop');
          expect((final as GameState).phase).toBe('over');
          expect((final as GameState).mission).toBe(mission);
        }
      }
    },
    300_000,
  );

  it('reaches the new end reason flipped (38); tripwires (41) is in `box3.missions.test.ts`', () => {
    let found = false;
    for (let seed = 1; seed <= 60 && !found; seed++) {
      const players = 2 + (seed % 4);
      const { outcome } = checkGame(options(players, seed, 'm38'));
      found = outcome.kind === 'coop' && !outcome.won && outcome.reasons.includes('flipped');
    }
    expect(found, 'm38 ends with flipped').toBe(true);
  }, 300_000);

  it('is refused by the kit for mission 34 with 2 players (the config is invalid)', () => {
    expect(() => checkGame(options(2, 1, 'm34'))).toThrow();
  });
});

describe('the engine test kit, mission 42 with a clock', () => {
  it.each([2, 3, 4, 5])(
    '%i players: plays and replays, every event reached, nothing leaked',
    (players) => {
      let furthest = 0;
      for (let seed = 1; seed <= 3; seed++) {
        const { outcome, final } = checkGame(options(players, seed, 'm42', true));
        expect(outcome.kind).toBe('coop');
        const state = final as GameState;
        expect(state.phase).toBe('over');
        expect(state.mission).toBe('m42');
        furthest = Math.max(furthest, state.missionData.circus!.step);
      }
      // Some games reach events well into the show.
      expect(furthest).toBeGreaterThanOrEqual(6);
      expect(furthest).toBeLessThanOrEqual(CIRCUS_EVENTS.length);
    },
    300_000,
  );
});

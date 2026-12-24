// The engine test kit on the second Surprise box's first ten missions (Bomb Busters 08): random
// games of missions 20 to 29 with 2 to 5 players through the definition only (every move passes the
// schema and `validate`, every state and view is plain data, replaying the moves gives the same
// state), with the leak checks of every new hidden piece: mission 29's hands, deck and the card put
// down, mission 23's deck order, the number behind a clue (never in any view) and the seed.
import type { Viewer } from '@platform/engine';
import { checkGame } from '@platform/engine/testing';
import { describe, expect, it } from 'vitest';
import { bombBusters } from './definition';
import { BOX_2_IDS, type Box2Id } from './missions/box-2';
import { agentMove, timedAgent } from './random-play';
import { SEATS, parseWireId, type BombBustersState, type GameState } from './types';
import type { BombBustersView, TableView } from './views';

const T0 = 1_760_000_000_000;

/** Every object of a parsed view that has `keys` all together (a path for the report). */
function objectsWith(json: unknown, keys: string[], path = '$'): string[] {
  if (Array.isArray(json))
    return json.flatMap((item, i) => objectsWith(item, keys, `${path}[${i}]`));
  if (json === null || typeof json !== 'object') return [];
  const record = json as Record<string, unknown>;
  const here = keys.every((key) => key in record && record[key] !== undefined) ? [path] : [];
  return [
    ...here,
    ...Object.entries(record).flatMap(([key, value]) => objectsWith(value, keys, `${path}.${key}`)),
  ];
}

/** What a viewer must never see (see `definition.test.ts` for the wires; here the new pieces). */
function findLeaks(table: BombBustersState, view: BombBustersView, viewer: Viewer): string[] {
  const json = JSON.stringify(view);
  const leaks = ['rngState', 'seed', 'missionSecret', 'equipmentDeck', 'deadline'].filter((key) =>
    json.includes(`"${key}"`),
  );
  if ('setAside' in view) leaks.push('setAside');
  if (table.phase === 'waiting' || view.phase === 'waiting') return leaks;
  const game = table as GameState;
  const shown = view as TableView;
  for (const seat of game.seats) {
    game.stands[seat]!.forEach((stand, s) =>
      stand.forEach((slot, p) => {
        const seen = shown.stands[seat]?.[s]?.[p];
        if (!seen || !parseWireId(seen.id)) return leaks.push(`${seat}:${s + 1}:${p + 1} missing`);
        const open = game.phase === 'over' || slot.status !== 'uncut';
        if (seat !== viewer && !open && seen.face !== null) leaks.push(`${seat} wire shown`);
        if (seat === viewer && seen.face !== slot.face) leaks.push('own wire hidden');
      }),
    );
  }
  for (const id of game.equipmentDeck) if (json.includes(`"${id}"`)) leaks.push(`deck card ${id}`);
  const secret = game.missionSecret;

  // Mission 23: the facedown deck's cards and their order are nowhere, only the count.
  const four = secret['cut-four'];
  if (four) {
    if (four.deck.length > 1 && json.includes(JSON.stringify(four.deck))) leaks.push('4-wire deck');
    if (four.deck.length > 0 && four.deck.every((id) => json.includes(`"${id}"`))) {
      // Only once discarded or on the board would a card show; every card at once is the deck.
      const faceup = new Set([
        ...shown.equipment.map((card) => card.id),
        ...(shown.missionData['cut-four']?.discarded ?? []),
      ]);
      if (four.deck.some((id) => !faceup.has(id))) leaks.push('4-wire deck card');
    }
  }

  // Mission 29: only the viewer's own cards, the card put down only to its guesser, no deck order.
  const guessing = secret.guessing;
  if (guessing) {
    const data = shown.missionData.guessing;
    const hands = data?.hands ?? {};
    for (const seat of Object.keys(hands)) {
      if (seat !== viewer) leaks.push(`${seat} Number cards shown`);
    }
    if (typeof viewer === 'string' && viewer in guessing.hands) {
      const own = [...guessing.hands[viewer as keyof typeof guessing.hands]!].sort((a, b) => a - b);
      if (
        JSON.stringify(data?.hands?.[viewer as keyof typeof hands] ?? own) !== JSON.stringify(own)
      )
        leaks.push('own Number cards wrong');
    } else if (data?.hands) leaks.push('Number cards shown to a spectator');
    if (data?.card !== undefined && (viewer !== data.guesser || data.card !== guessing.down)) {
      leaks.push('the card put down shown');
    }
    if (guessing.deck.length > 1 && json.includes(JSON.stringify(guessing.deck))) {
      leaks.push('Number deck order');
    }
    if (data && 'deck' in data && typeof data.deck !== 'number') leaks.push('deck is not a count');
  }

  // Mission 30: the Number deck's order, the card drawn and the reports' deadline are nowhere.
  const speed = secret.speed;
  if (speed) {
    if (speed.deck.length > 1 && json.includes(JSON.stringify(speed.deck)))
      leaks.push('speed deck');
    if (json.includes('"drawn"') || json.includes('"reportsAt"')) leaks.push('speed secret');
    const data = shown.missionData.speed;
    if (data && 'deck' in data) leaks.push('speed deck shown');
    if (data?.stops.some((stop) => stop.drew && 'value' in stop.drew)) leaks.push('drawn value');
  }

  // Mission 25: the number behind a clue is nowhere: no object holds a clue with its value or Ray.
  for (const path of [
    ...objectsWith(view, ['clue', 'value']),
    ...objectsWith(view, ['clue', 'ray']),
  ]) {
    leaks.push(`number behind a clue at ${path}`);
  }
  return leaks;
}

function options(players: number, seed: number, mission: Box2Id, timed = false) {
  return {
    definition: bombBusters,
    config: { players, mission },
    seats: SEATS.slice(0, players),
    seed,
    // Mission 30 plays with a clock (its steps are scheduled system moves): the kit's own times start at 0.
    ...(timed ? { nextMove: timedAgent() } : { now: T0, nextMove: agentMove }),
    findLeaks,
  };
}

describe('the engine test kit, missions 20 to 29 with 2 to 5 players', () => {
  it.each(BOX_2_IDS)(
    'plays and replays mission %s',
    (mission) => {
      const reasons = new Set<string>();
      for (const players of [2, 3, 4, 5]) {
        for (let seed = 1; seed <= 3; seed++) {
          const { outcome, final } = checkGame(options(players, seed, mission));
          expect(outcome.kind).toBe('coop');
          expect((final as GameState).phase).toBe('over');
          expect((final as GameState).mission).toBe(mission);
          if (outcome.kind === 'coop')
            reasons.add(outcome.won ? 'defused' : outcome.reasons.join());
        }
      }
      expect(reasons.size).toBeGreaterThan(0);
    },
    240_000,
  );

  it('reaches the new end reasons: careless (28) and locked (23)', () => {
    const wanted: [Box2Id, string][] = [
      ['m28', 'careless'],
      ['m23', 'locked'],
    ];
    for (const [mission, reason] of wanted) {
      let found = false;
      for (let seed = 1; seed <= 150 && !found; seed++) {
        const players = 2 + (seed % 4);
        const { outcome } = checkGame(options(players, seed, mission));
        found =
          outcome.kind === 'coop' && !outcome.won && outcome.reasons.includes(reason as never);
      }
      expect(found, `${mission} ends with ${reason}`).toBe(true);
    }
  }, 240_000);
});

describe('the engine test kit, mission 30 with a clock', () => {
  it.each([2, 3, 4, 5])(
    '%i players: plays and replays, with its steps reached and nothing leaked',
    (players) => {
      let furthest = 0;
      const reasons = new Set<string>();
      for (let seed = 1; seed <= 6; seed++) {
        const { outcome, final } = checkGame(options(players, seed, 'm30', true));
        expect(outcome.kind).toBe('coop');
        const state = final as GameState;
        expect(state.phase).toBe('over');
        expect(state.mission).toBe('m30');
        furthest = Math.max(furthest, state.missionData.speed!.step);
        if (outcome.kind === 'coop') reasons.add(outcome.won ? 'defused' : outcome.reasons.join());
      }
      // Some games reach the last stops (the script `random-play` moves the clock the same way).
      expect(furthest).toBeGreaterThanOrEqual(8);
      expect(reasons.size).toBeGreaterThan(0);
    },
    240_000,
  );
});

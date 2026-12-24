// The engine test kit on the first Surprise box (Bomb Busters 07): random games of missions 9 to 19
// with 2 to 5 players through the definition only (every move passes the schema and `validate`,
// every state and view is plain data, replaying the moves gives the same state), with the leak
// checks of every new hidden piece: the Equipment and Number decks, the timer's deadline, mission
// 15's facedown cards, mission 18's earlier radar answers, the set-aside tiles and the seed.
import type { Viewer } from '@platform/engine';
import { checkGame } from '@platform/engine/testing';
import { describe, expect, it } from 'vitest';
import { bombBusters } from './definition';
import { BOX_1_IDS, type Box1Id } from './missions/box-1';
import { agentMove } from './random-play';
import { SEATS, type BombBustersState, type GameState, type SeatId } from './types';
import { parseWireId } from './types';
import type { BombBustersView, TableView } from './views';

const T0 = 1_760_000_000_000;

/** What a viewer must never see (see `definition.test.ts` for the wires; here the new pieces). */
function findLeaks(table: BombBustersState, view: BombBustersView, viewer: Viewer): string[] {
  const json = JSON.stringify(view);
  // Mission 13's public tokens carry a `setAside` flag of their own: only the top-level field
  // `setAside` (the tiles an "x out of y" setup put aside) is secret.
  const leaks = ['rngState', 'seed', 'missionSecret', 'equipmentDeck', 'deadline'].filter((key) =>
    json.includes(`"${key}"`),
  );
  if ('setAside' in view) leaks.push('setAside');
  if (table.phase === 'waiting' || view.phase === 'waiting') return leaks;
  const game = table as GameState;
  const table_ = view as TableView;
  for (const seat of game.seats) {
    game.stands[seat]!.forEach((stand, s) =>
      stand.forEach((slot, p) => {
        const shown = table_.stands[seat]?.[s]?.[p];
        if (!shown || !parseWireId(shown.id))
          return leaks.push(`${seat}:${s + 1}:${p + 1} missing`);
        const open = game.phase === 'over' || slot.status !== 'uncut';
        if (seat !== viewer && !open && shown.face !== null) {
          leaks.push(`${seat} wire shown to ${String(viewer)}`);
        }
        if (seat === viewer && shown.face !== slot.face) leaks.push('own wire hidden');
      }),
    );
  }
  for (const face of game.setAside) {
    if (game.markers.every((m) => m.face !== face) && json.includes(`"${face}"`)) {
      leaks.push(`set-aside ${face}`);
    }
  }
  // The Equipment deck left (False Bottom's draw): none of its cards is anywhere in a view.
  for (const id of game.equipmentDeck) if (json.includes(`"${id}"`)) leaks.push(`deck card ${id}`);
  const secret = game.missionSecret;
  // Number decks: their order is nowhere, only counts.
  for (const deck of [
    secret.sequence?.deck,
    secret['red-tape']?.deck,
    secret['facedown-equipment']?.deck,
  ]) {
    if (deck && deck.length > 1 && json.includes(JSON.stringify(deck)))
      leaks.push('Number deck order');
  }
  if (secret['bat-radar']) {
    const deck = secret['bat-radar'].deck;
    if (deck.length > 1 && json.includes(JSON.stringify(deck))) leaks.push('radar deck order');
    const data = table_.missionData['bat-radar'];
    if (data && 'log' in data) leaks.push('radar log in the view');
    // Only the current turn's answers (Q58).
    const last = secret['bat-radar'].log.at(-1);
    if (data?.answers && JSON.stringify(data.answers) !== JSON.stringify(last?.answers)) {
      leaks.push('radar answers are not the current turn`s');
    }
    if (data?.card === null && data.answers !== null) leaks.push('answers without a card');
  }
  if (secret['facedown-equipment']) {
    for (const id of secret['facedown-equipment'].cards) {
      if (json.includes(`"${id}"`)) leaks.push(`facedown card ${id}`);
    }
  }
  if (secret.timer?.deadline != null && json.includes(String(secret.timer.deadline))) {
    leaks.push('the deadline');
  }
  // The time left a view gives never exceeds the mission's length.
  const timer = table_.missionData.timer;
  if (timer && (timer.leftMs > timer.lengthMs || timer.leftMs < 0))
    leaks.push('timer out of range');
  return leaks;
}

/**
 * Options for one game. Missions 10 and 19 play on a clock: every move a second later, now and then
 * a seat given up and taken over again, and sometimes the clock's next moment comes (time running
 * out, mission 19's surprise).
 */
function options(players: number, seed: number, mission: Box1Id) {
  let clock = T0;
  let held: SeatId | null = null;
  return {
    definition: bombBusters,
    config: { players, mission },
    seats: SEATS.slice(0, players),
    seed,
    now: T0,
    nextMove(state: BombBustersState, random: () => number) {
      if ((mission !== 'm10' && mission !== 'm19') || state.phase !== 'playing') {
        return agentMove(state, random);
      }
      clock += 1000;
      const game = state as GameState;
      if (held !== null && random() < 0.4) {
        const seat = held;
        held = null;
        return { by: 'system' as const, move: { type: 'table:join' as const, seat }, at: clock };
      }
      if (held === null && random() < 0.03) {
        held = game.seats[Math.floor(random() * game.seats.length)]!;
        return {
          by: 'system' as const,
          move: { type: 'table:leave' as const, seat: held },
          at: clock,
        };
      }
      const [due] = bombBusters.schedule!(state);
      if (due && (due.at <= clock || random() < 0.01)) {
        clock = Math.max(clock, due.at);
        return { by: 'system' as const, move: due.move, at: clock };
      }
      return { ...agentMove(state, random), at: clock };
    },
    findLeaks,
  };
}

describe('the engine test kit, missions 9 to 19 with 2 to 5 players', () => {
  it.each(BOX_1_IDS)(
    'plays and replays mission %s',
    (mission) => {
      const reasons = new Set<string>();
      for (const players of [2, 3, 4, 5]) {
        for (let seed = 1; seed <= 4; seed++) {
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

  it('reaches the new end reasons: locked, rookie and time', () => {
    const wanted: [Box1Id, string][] = [
      ['m9', 'locked'],
      ['m14', 'rookie'],
      ['m10', 'time'],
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

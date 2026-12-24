// The effects of the simple Equipment cards (Bomb Busters 05, tasks 2-4): the Label and Post-It
// tokens, the Rewinder, Emergency Batteries, Coffee Mug, General Radar and the Stabilizer. Each is an entry of the
// registry in `equipmentUse.ts` (`check`, `apply`, `moves`). Every one logs what it did in
// `equipmentLog` (public: the table saw it); the tokens also stay on the board.
import type { EquipmentLogEntry } from './equipment';
import { actsAsRed, ignoresEquipment, infoTokenOf, valueAsPlayed, valueOf } from './hand';
import type { EquipmentEffect } from './equipmentUse';
import {
  missionActsAsRed,
  missionCheckClue,
  missionNamed,
  missionPostItOnCut,
} from './missions/modules';
import { plays, skipTurnTo } from './turns';
import {
  fail,
  ok,
  parseWireId,
  slotAt,
  wireId,
  wiresOf,
  type Board,
  type Check,
  type GameState,
  type PerSeat,
  type SeatId,
  type WireId,
} from './types';
import { BLUE_VALUES } from './wires';

const log = (state: GameState, entry: EquipmentLogEntry) => state.equipmentLog.push(entry);

// --- Label ≠ and Label = -------------------------------------------------------------------

/**
 * Whether `wires` are 2 adjacent wires of one of `seat`'s own stands (cut ones allowed), and what
 * their values are (the owner knows every face of its stand, and cut faces are open), a wire that
 * acts as red (mission 11) counting as red. Neither may ignore Equipment (mission 20's X wires).
 */
function adjacentPair(
  board: Board,
  seat: SeatId,
  wires: readonly [WireId, WireId],
): Check | { values: [unknown, unknown] } {
  const [a, b] = wires;
  if (a === b) return fail('same-wire');
  const first = slotAt(board, a);
  const second = slotAt(board, b);
  if (!first || !second) return fail('no-such-wire');
  if (first.seat !== seat || second.seat !== seat) return fail('not-your-wire');
  const pa = parseWireId(a)!;
  const pb = parseWireId(b)!;
  if (pa.stand !== pb.stand || Math.abs(pa.position - pb.position) !== 1) {
    return fail('not-adjacent');
  }
  if (wires.some((id) => ignoresEquipment(board, id))) return fail('ignores-equipment');
  return { values: [valueAsPlayed(board, first.slot), valueAsPlayed(board, second.slot)] };
}

type LabelId = 'label-not-equal' | 'label-equal';

function labelEffect<K extends LabelId>(kind: 'not-equal' | 'equal'): EquipmentEffect<K> {
  return {
    check(board, seat, move) {
      const pair = adjacentPair(board, seat, move.params.wires);
      if ('ok' in pair) return pair;
      // Yellow wires are all "yellow" and red wires all "red" in play, so 2 of one color are
      // identical and never different; so are 2 wires that act as red (mission 11, Q40).
      const same = pair.values[0] === pair.values[1];
      if (kind === 'not-equal') return same ? fail('not-different') : ok;
      return same ? ok : fail('not-same');
    },
    apply(state, seat, move) {
      const [a, b] = [...move.params.wires].sort((x, y) => {
        return parseWireId(x)!.position - parseWireId(y)!.position;
      }) as [WireId, WireId];
      state.labels.push({ kind, seat, wires: [a, b] });
      log(state, { card: move.card, seat, wires: [a, b] });
    },
    moves(board, seat) {
      const moves = [];
      const stands = board.stands[seat] ?? [];
      for (let s = 0; s < stands.length; s++) {
        for (let p = 1; p < (stands[s]?.length ?? 0); p++) {
          const wires: [WireId, WireId] = [wireId(seat, s + 1, p), wireId(seat, s + 1, p + 1)];
          moves.push({
            type: 'use-equipment',
            card: kind === 'equal' ? 'label-equal' : 'label-not-equal',
            params: { wires },
          });
        }
      }
      return moves as never;
    },
  };
}

export const labelNotEqual = labelEffect<'label-not-equal'>('not-equal');
export const labelEqual = labelEffect<'label-equal'>('equal');

// --- Post-It ---------------------------------------------------------------------------------

/**
 * Whether `seat` may put the Post-It's token on `wire`: one of their own uncut blue wires (or a cut
 * one, mission 24's `postItOnCut`) without a token, one the mission has a token for, and not one that
 * ignores Equipment (mission 20's X wires).
 */
function checkPostIt(board: Board, seat: SeatId, wire: WireId): Check {
  const found = slotAt(board, wire);
  if (!found) return fail('no-such-wire');
  if (found.seat !== seat) return fail('not-your-wire');
  const { slot } = found;
  if (slot.status !== 'uncut' && !(slot.status === 'cut' && missionPostItOnCut(board))) {
    return fail('already-cut');
  }
  if (ignoresEquipment(board, wire)) return fail('ignores-equipment');
  if (typeof valueOf(slot) !== 'number') return fail('not-blue');
  if (actsAsRed(board, slot)) return fail('info-on-red');
  if (slot.info !== null) return fail('has-info');
  return infoTokenOf(board, wire) === null ? fail('no-count-token') : ok;
}

export const postIt: EquipmentEffect<'post-it'> = {
  check: (board, seat, move) => checkPostIt(board, seat, move.params.wire),
  apply(state, seat, move) {
    const found = slotAt(state, move.params.wire)!;
    found.slot.info = infoTokenOf(state, move.params.wire);
    log(state, { card: 'post-it', seat, wire: move.params.wire });
  },
  moves(board, seat) {
    return wiresOf(board, seat)
      .filter(({ id }) => checkPostIt(board, seat, id).ok)
      .map(({ id }) => ({
        type: 'use-equipment',
        card: 'post-it',
        params: { wire: id },
      }));
  },
};

// --- Rewinder --------------------------------------------------------------------------------

export const rewinder: EquipmentEffect<'rewinder'> = {
  check(board) {
    // The card only says "back 1 space" (any time): the first section of the dial is the one limit.
    return board.dial > 0 ? ok : fail('dial-at-first');
  },
  apply(state, seat) {
    state.dial -= 1;
    log(state, { card: 'rewinder', seat });
  },
  moves: () => [{ type: 'use-equipment', card: 'rewinder', params: {} }],
};

// --- Emergency Batteries ---------------------------------------------------------------------

/**
 * It flips used character cards faceup: the Double Detector, or a new character's power (Q155), may be
 * used again; not a seat without personal equipment (missions 27 and 28).
 */
export const emergencyBatteries: EquipmentEffect<'emergency-batteries'> = {
  check(board, _seat, move) {
    const named = move.params.characters;
    if (named.length < 1 || named.length > 2 || new Set(named).size !== named.length) {
      return fail('bad-cards');
    }
    for (const seat of named) {
      if (!board.seats.includes(seat)) return fail('bad-seat');
    }
    if (named.some((seat) => board.characters[seat]?.equipment === 'none')) {
      return fail('no-detector');
    }
    if (!board.seats.some((seat) => board.characters[seat]?.used)) return fail('no-used-card');
    return named.every((seat) => board.characters[seat]?.used) ? ok : fail('not-used-card');
  },
  apply(state, seat, move) {
    for (const named of move.params.characters) state.characters[named]!.used = false;
    log(state, { card: 'emergency-batteries', seat, characters: [...move.params.characters] });
  },
  moves(board) {
    const used = board.seats.filter((seat) => board.characters[seat]?.used);
    const choices: SeatId[][] = used.map((seat) => [seat]);
    if (used.length >= 2) choices.push(used.slice(0, 2));
    return choices.map((characters) => ({
      type: 'use-equipment',
      card: 'emergency-batteries',
      params: { characters },
    }));
  },
};

// --- Coffee Mug ------------------------------------------------------------------------------

export const coffeeMug: EquipmentEffect<'coffee-mug'> = {
  check(board, seat, move) {
    const next = move.params.next;
    if (!board.seats.includes(next)) return fail('bad-seat');
    if (next === seat) return fail('not-another-expert');
    // The chosen expert must be able to play (wires and an allowed action), as in the turn order.
    return plays(board, next) ? ok : fail('cannot-play');
  },
  apply(state, seat, move) {
    skipTurnTo(state, move.params.next);
    log(state, { card: 'coffee-mug', seat, next: move.params.next });
  },
  moves(board, seat) {
    return board.seats
      .filter((next) => next !== seat)
      .map((next) => ({ type: 'use-equipment', card: 'coffee-mug', params: { next } }));
  },
};

// --- General Radar ---------------------------------------------------------------------------

/**
 * General Radar's answers on `value`: `answers[seat][stand]` says whether that stand has an uncut
 * blue wire of it (stands from 0), wires that ignore Equipment left out (mission 20's
 * X wires). Every player answers truthfully. Shared with mission 18, whose module runs it on each turn's Number card.
 */
export function radarAnswers(state: GameState, value: number): PerSeat<boolean[]> {
  const answers: PerSeat<boolean[]> = {};
  for (const who of state.seats) {
    const stands = state.stands[who] ?? [];
    answers[who] = stands.map((stand, s) =>
      stand.some(
        (slot, p) =>
          slot.status === 'uncut' &&
          valueOf(slot) === value &&
          !ignoresEquipment(state, wireId(who, s + 1, p + 1)),
      ),
    );
  }
  return answers;
}

export const generalRadar: EquipmentEffect<'general-radar'> = {
  check(board, _seat, move) {
    const { value, clue } = move.params;
    if (!Number.isInteger(value) || !BLUE_VALUES.includes(value)) return fail('bad-value');
    // Mission 11 (Q40): the value treated as red cannot be named.
    if (missionActsAsRed(board, value)) return fail('radar-red-value');
    return missionCheckClue(board, clue, value);
  },
  apply(state, seat, move) {
    const { value, clue } = move.params;
    // A number said aloud (mission 25) moves the dial first: at the skull nobody answers.
    const aloud = missionNamed(state, seat, move);
    log(state, {
      card: 'general-radar',
      seat,
      value,
      ...(clue !== undefined && { clue }),
      ...(move.personal && { personal: true as const }),
      ...(aloud && { aloud }),
      answers: aloud === 'skull' ? {} : radarAnswers(state, value),
    });
  },
  moves(board) {
    return board.inPlay.blue.map((value) => ({
      type: 'use-equipment',
      card: 'general-radar',
      params: { value },
    }));
  },
};

// --- Stabilizer ------------------------------------------------------------------------------

/**
 * Flipped by the turn's seat before its action (the `start-of-turn` moment): for the rest of the
 * turn a failed Dual Cut moves no dial and a red wire does not explode, while a wrong blue or
 * yellow wire still gets its Info token (`dualCut.ts`, `detector.ts`). The effect lives in
 * `stabilized` and ends with the turn (`afterAction`, `skipTurnTo`), whatever the action was.
 */
export const stabilizer: EquipmentEffect<'stabilizer'> = {
  check: () => ok,
  apply(state, seat) {
    state.stabilized = true;
    log(state, { card: 'stabilizer', seat });
  },
  moves: () => [{ type: 'use-equipment', card: 'stabilizer', params: {} }],
};

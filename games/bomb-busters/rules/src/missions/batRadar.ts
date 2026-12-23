// Mission 18's BAT-Radar (module `bat-radar`; Q55-Q58, Q68): no Equipment but General Radar (8),
// faceup on the board from the start, never locked and never used up; no setup Info tokens (the
// Captain's neither); the 12 Number cards shuffled into a deck (seeded, its order hidden).
//
// Each turn of the active expert:
// 1. an expert who holds only red wires must Reveal Red Wires: no card is revealed (`startTurn`);
// 2. otherwise the top Number card is revealed (the discard pile is shuffled into a new deck when
//    the deck is empty) and General Radar runs on its value, for everyone to see: each stand says
//    whether it holds an uncut wire of it (`radarAnswers`, the players answer truthfully);
// 3. the active expert indicates a seat, themselves included, who can cut that value
//    (`indicate { seat }`): the radar's public answers say who holds a wire of it, and whoever
//    holds one can always cut it (a Dual Cut naming it, or a Solo Cut when every other wire of it
//    is cut). The indicated seat becomes the turn's seat (`turn`, so it is the actor) and makes the
//    whole turn's action: a Dual Cut naming that value at any teammate's wire (their Double
//    Detector allowed, Q56) or a Solo Cut of it, nothing else (`checkAction`, `must-cut-value`);
//    a failed cut is as usual (Q55). Until then the active expert may make no action
//    (`indicate-first`);
// 4. the turn passes to the left of the active expert, not of the indicated seat, skipping experts
//    with no wire left (`nextTurn`, Q56).
//
// The view shows only the current turn's answers (Q58: players may not ask about earlier turns);
// every answer is kept in `missionSecret` for replay, never in a view. A revealed card goes to the
// discard pile once the turn is over if wires of its value are still uncut (when the next turn
// begins); a card whose 4 wires are all cut leaves the game for good, at once, by any cut and
// wherever it lies (`afterCut`), so the deck and the discard pile only ever hold values with uncut
// wires.
//
// General Radar is used only by the game, in step 2 (Q68, assumption): `use-equipment` refuses it
// (`radar-automatic`).
import type { BoardEquipment } from '../equipment';
import { radarAnswers } from '../equipmentEffects';
import { cutCount, hasWires, inPlayCount } from '../hand';
import { checkRevealRedRule } from '../revealRed';
import { shuffle } from '../shuffle';
import {
  clockwiseFrom,
  fail,
  ok,
  type Board,
  type Check,
  type GameState,
  type PerSeat,
  type SeatId,
} from '../types';
import type { MissionModule } from './modules';
import { shuffleNumberCards } from './numberCards';

/** The active expert names the seat who cuts the turn's Number card value (themselves allowed). */
export interface IndicateMove {
  type: 'indicate';
  seat: SeatId;
}

/** The one card on the board: General Radar, usable from the start, never used up. */
const BAT_RADAR: BoardEquipment = {
  id: 'general-radar',
  unlocked: true,
  used: false,
  usedBy: null,
};

/** The open data (current turn only). */
export interface BatRadarData {
  /** The active expert of the turn (the turn passes to their left); `null` before play. */
  active: SeatId | null;
  /**
   * The Number card revealed this turn; `null` when none was (the active expert holds only red
   * wires and must reveal them). It stays shown for the turn even once its wires are all cut.
   */
  card: number | null;
  /**
   * General Radar's answers on `card` this turn: `answers[seat][stand]` (stands from 0) says
   * whether that stand holds an uncut wire of it; `null` when no card was revealed.
   */
  answers: PerSeat<boolean[]> | null;
  /** The seat the active expert indicated to cut `card`'s value; `null` until then. */
  indicated: SeatId | null;
  /** How many Number cards are left facedown in the deck. */
  deck: number;
  /** The discard pile, faceup, oldest first: shuffled into a new deck when the deck runs out. */
  discard: number[];
  /** The cards whose 4 wires are all cut: out of the game for good, in the order they left. */
  removed: number[];
}

/** One run of General Radar (kept for replay, never in a view: Q58). */
export interface BatRadarRun {
  seat: SeatId;
  value: number;
  answers: PerSeat<boolean[]>;
}

/** The hidden data: the deck's order and every turn's radar answers. */
export interface BatRadarSecret {
  deck: number[];
  log: BatRadarRun[];
}

/**
 * Whether `seat` may indicate `target` now (on a state or a view: open data only): `seat` is the
 * active expert, nobody is indicated yet, a card was revealed (none: the expert holds only red
 * wires and must reveal them) and the radar says `target` holds a wire of its value.
 */
export function checkIndicate(board: Board, seat: SeatId, target: SeatId): Check {
  if (board.phase !== 'playing') return fail('not-playing');
  const data = board.missionData['bat-radar'];
  if (!data) return fail('not-in-mission');
  if (board.turn !== seat || data.active !== seat) return fail('not-your-turn');
  if (data.indicated !== null) return fail('already-indicated');
  if (data.card === null || data.answers === null) return fail('must-reveal-red');
  if (!board.seats.includes(target)) return fail('bad-seat');
  return (data.answers[target] ?? []).some(Boolean) ? ok : fail('cannot-cut-value');
}

/** Whether every dealt wire of `value` is cut. */
const allCut = (state: GameState, value: number): boolean =>
  cutCount(state, value) >= inPlayCount(state, value);

/** The turn's card goes to the discard pile, unless it left the game (on a draft). */
function discardCurrent(data: BatRadarData): void {
  if (data.card !== null && !data.removed.includes(data.card)) data.discard.push(data.card);
  data.card = null;
  data.answers = null;
  data.indicated = null;
}

/**
 * The top Number card (on a draft), the discard pile shuffled into a new deck (seeded) first when
 * the deck is empty; `null` when both are empty (every blue wire is cut then).
 */
function drawCard(state: GameState, data: BatRadarData, secret: BatRadarSecret): number | null {
  if (secret.deck.length === 0 && data.discard.length > 0) {
    const shuffled = shuffle(data.discard, state.rngState);
    state.rngState = shuffled.rngState;
    secret.deck = shuffled.items;
    data.discard = [];
  }
  const card = secret.deck.shift() ?? null;
  data.deck = secret.deck.length;
  return card;
}

export const batRadarModule: MissionModule<'bat-radar'> = {
  id: 'bat-radar',
  setup(state) {
    // No Equipment card is drawn (the mission deals none): General Radar alone, faceup.
    state.equipment = [{ ...BAT_RADAR }];
    const deck = shuffleNumberCards(state);
    state.missionSecret['bat-radar'] = { deck, log: [] };
    state.missionData['bat-radar'] = {
      active: null,
      card: null,
      answers: null,
      indicated: null,
      deck: deck.length,
      discard: [],
      removed: [],
    };
  },
  // No setup Info tokens, the Captain's neither.
  infoStep: { skips: () => true },
  startTurn(state) {
    const data = state.missionData['bat-radar'];
    const secret = state.missionSecret['bat-radar'];
    const seat = state.turn;
    if (!data || !secret || seat === null) return;
    discardCurrent(data);
    data.active = seat;
    // An expert holding only red wires must reveal them: no card this turn.
    if (!hasWires(state, seat) || checkRevealRedRule(state, seat).ok) return;
    const card = drawCard(state, data, secret);
    if (card === null) return;
    const answers = radarAnswers(state, card);
    data.card = card;
    data.answers = answers;
    secret.log.push({ seat, value: card, answers });
  },
  checkMove: (board, seat, move) =>
    move.type === 'indicate' ? checkIndicate(board, seat, move.seat) : null,
  playMove(state, _seat, move) {
    const data = state.missionData['bat-radar'];
    if (move.type !== 'indicate' || !data) return;
    data.indicated = move.seat;
    state.turn = move.seat;
  },
  moves: (board): IndicateMove[] => board.seats.map((seat) => ({ type: 'indicate', seat })),
  checkAction(board, _seat, move) {
    const data = board.missionData['bat-radar'];
    if (!data) return null;
    // The active expert's step: indicate first (a turn with no card is a red-only turn: the
    // expert reveals their red wires as usual).
    if (data.indicated === null) return data.card === null ? null : fail('indicate-first');
    // The indicated seat: a Dual Cut naming the card's value (no second value) or a Solo Cut of it.
    if (move.type === 'reveal-red' || move.value !== data.card) return fail('must-cut-value');
    if (move.type === 'dual-cut' && move.ray !== undefined) return fail('must-cut-value');
    return null;
  },
  // Q68 (assumption): General Radar runs only in step 2, by the game.
  checkEquipment: (_board, _seat, move) =>
    move.card === 'general-radar' ? fail('radar-automatic') : null,
  // After each turn: the expert to the left of the active expert, skipping experts with no wire
  // (the active expert again when nobody else has one). Play begins with the Captain as usual.
  nextTurn(state, played) {
    const data = state.missionData['bat-radar'];
    if (played === null || !data) return false;
    const active = data.active ?? played;
    const order = clockwiseFrom(state.seats, active);
    state.turn = [...order.slice(1), active].find((seat) => hasWires(state, seat)) ?? active;
    return true;
  },
  // A card whose 4 wires are all cut leaves the game at once, wherever it lies.
  afterCut(state) {
    const data = state.missionData['bat-radar'];
    const secret = state.missionSecret['bat-radar'];
    if (!data || !secret) return;
    const leaving = (value: number) => !data.removed.includes(value) && allCut(state, value);
    const gone = [...secret.deck, ...data.discard, ...(data.card === null ? [] : [data.card])]
      .filter(leaving)
      .sort((a, b) => a - b);
    if (gone.length === 0) return;
    data.removed.push(...gone);
    secret.deck = secret.deck.filter((value) => !gone.includes(value));
    data.discard = data.discard.filter((value) => !gone.includes(value));
    data.deck = secret.deck.length;
  },
};

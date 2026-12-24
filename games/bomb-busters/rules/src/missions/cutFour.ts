// Mission 23's facedown Equipment deck and its special action (module `cut-four`; Q78-Q80):
//
// - `setup`: no Equipment card is dealt; 7 of the 12 numbered cards, drawn with the seed, make a
//   facedown deck (no False Bottom: the mission has no yellow wire), and one Number card lies
//   faceup.
// - `startTurn`: at the end of each round, before the Captain's turn, the top card of the deck goes
//   faceup on the discard pile, while the special action is not done; an empty deck does nothing. A
//   round ends when the turn reaches or passes the Captain's place again, so also when the Captain
//   is skipped (no wires left).
// - `onNamed`: naming the Number card's value in a Dual Cut or a Solo Cut explodes the bomb at once
//   (`locked`) while the special action is not done. Unlike the Sequence card's missions, a player
//   holding only such wires (and red ones) does not explode it when their turn begins: the special
//   action is theirs to make, so `canAct` counts it and they are not skipped.
// - The special action `cut-four { wires }` on your turn, once (Q79): 4 different uncut wires among
//   every stand, your own included, with no detector. All of the Number card's value: they are cut
//   (`cutWires`), the dial does not move, the cards left in the deck go on the board unlocked, each
//   usable once, and the turn ends. Anything else: the bomb explodes (`red-wire`), nothing is cut
//   and nothing says which wires were wrong.
//
// Mission 39 (`nobleWires.ts`) plays the same action and the same round ends with a deck of Number cards:
// what both share takes the deck's card type as a parameter, and `cutFourValue` reads either mission.
//
// Hidden information: the deck's cards are only in `missionSecret`, never in `equipment` nor in any
// view (nor are the 5 cards left out, kept nowhere); the open data has the count and the discards.
import {
  EQUIPMENT_IDS,
  addToBoard,
  cutWires,
  type BoardEquipment,
  type EquipmentId,
} from '../equipment';
import { checkActionTurn, checkUncutWires, endMission, handOf, hasWires, valueOf } from '../hand';
import { shuffle } from '../shuffle';
import {
  clockwiseFrom,
  fail,
  slotAt,
  type Board,
  type Check,
  type GameState,
  type SeatId,
  type WireId,
} from '../types';
import type { NamedValue } from '../wires';
import type { MissionModule } from './modules';
import { shuffleNumberCards } from './numberCards';
import { sampleWireSets } from './wireSamples';

/** How many Equipment cards the facedown deck starts with. */
export const CUT_FOUR_DECK = 7;

/** How many wires the special action names. */
export const CUT_FOUR_WIRES = 4;

/** The special action: the 4 wires of the Number card's value (any stands, your own included). */
export interface CutFourMove {
  type: 'cut-four';
  wires: WireId[];
}

/** The open data (`C`: the deck's cards): never the identity of a card still in the deck. */
export interface FourWiresData<C> {
  /** The faceup Number card: the value of the 4 wires to cut at the same time. */
  value: number;
  /** How many cards are left in the facedown deck. */
  deck: number;
  /** The cards discarded at the end of the rounds, faceup, in order (the pile only grows). */
  discarded: C[];
  /** The special action is done: no more discards, and the value is no longer forbidden. */
  done: boolean;
}

/** The hidden data. */
export interface FourWiresSecret<C> {
  /** The facedown deck, the top card first. */
  deck: C[];
  /** Who had the turn before this one (`null` before the first), to see when a round ends. */
  last: SeatId | null;
}

/** Mission 23's open and hidden data: the deck is of Equipment cards. */
export type CutFourData = FourWiresData<EquipmentId>;
export type CutFourSecret = FourWiresSecret<EquipmentId>;

/** The value of the 4 wires still to cut together on `board` (a state or a view), else `null`. */
export function cutFourValue(board: Board): number | null {
  const data = board.missionData['cut-four'] ?? board.missionData['noble-wires'];
  return data && !data.done ? data.value : null;
}

/**
 * Whether the turn, going clockwise from `last` to `next`, reached or passed the Captain's place
 * (the same seat again: it went all the way round).
 */
function roundEnded(state: GameState, last: SeatId, next: SeatId): boolean {
  const order = clockwiseFrom(state.seats, state.captain);
  return order.indexOf(next) <= order.indexOf(last);
}

/**
 * A turn begins (on a draft): when a round has just ended and the special action is not done, the top card
 * of the deck goes faceup on the discard pile.
 */
export function discardAtRoundEnd<C>(
  state: GameState,
  data: FourWiresData<C>,
  secret: FourWiresSecret<C>,
): void {
  if (data.done || state.turn === null) return;
  const { last } = secret;
  secret.last = state.turn;
  if (last === null || !roundEnded(state, last, state.turn)) return;
  const card = secret.deck.shift();
  if (card === undefined) return;
  data.discarded.push(card);
  data.deck = secret.deck.length;
}

/**
 * Whether `seat` may make the special action on `wires` now (on a state or a view: only the wires'
 * places are checked, never their values).
 */
export function checkCutFour(board: Board, seat: SeatId, wires: readonly WireId[]): Check {
  const turn = checkActionTurn(board, seat);
  if (!turn.ok) return turn;
  if (cutFourValue(board) === null) return fail('four-wires-done');
  if (wires.length !== CUT_FOUR_WIRES) return fail('four-wires');
  return checkUncutWires(board, wires);
}

/**
 * Cuts the 4 wires named (on a draft; the special action must be legal): `true` when they are all of the
 * Number card's value; otherwise the bomb explodes and nothing is cut. The module does the rest of a
 * success, the last action included.
 */
export function cutTogether(state: GameState, seat: SeatId, wires: readonly WireId[]): boolean {
  const value = cutFourValue(state);
  if (!wires.every((id) => valueOf(slotAt(state, id)!.slot) === value)) {
    state.lastAction = { type: 'cut-four', seat, wires: [...wires], result: 'red-wire' };
    endMission(state, 'red-wire');
    return false;
  }
  cutWires(state, wires);
  return true;
}

/** Plays mission 23's special action (on a draft; it must be legal). */
function cutFour(state: GameState, seat: SeatId, wires: readonly WireId[]): void {
  const data = state.missionData['cut-four']!;
  const secret = state.missionSecret['cut-four']!;
  if (!cutTogether(state, seat, wires)) return;
  const added = secret.deck.splice(0);
  data.deck = 0;
  data.done = true;
  addToBoard(
    state,
    added.map((id): BoardEquipment => ({ id, unlocked: true, used: false, usedBy: null })),
  );
  state.lastAction = { type: 'cut-four', seat, wires: [...wires], result: 'cut', added };
}

/**
 * A sample of the special action for `legalMoves` (every choice would be thousands): the wires the
 * seat knows to be of the value (its own, then the teammates' with that Info token), completed with
 * teammates' wires without a token: every choice for 1 or 2 missing wires, only wires next to each
 * other in the teammates' hands for 3. None for a seat that knows no such wire, which always has
 * another action.
 */
export function sampleCutFour(board: Board, seat: SeatId): CutFourMove[] {
  const value = cutFourValue(board);
  if (board.phase !== 'playing' || board.turn !== seat || value === null) return [];
  const own = handOf(board, seat).filter(({ slot }) => valueOf(slot) === value);
  const others = board.seats
    .filter((other) => other !== seat)
    .flatMap((other) => handOf(board, other));
  const known = [...own, ...others.filter(({ slot }) => slot.info === value)].map(({ id }) => id);
  const unknown = others.filter(({ slot }) => slot.info === null).map(({ id }) => id);
  if (known.length === 0) return [];
  return sampleWireSets(known, unknown, CUT_FOUR_WIRES).map((wires) => ({
    type: 'cut-four',
    wires,
  }));
}

/** Whether one of `values`, named in a cut, is the value of the 4 wires still to cut together. */
export function namesFourWires(board: Board, values: readonly NamedValue[]): boolean {
  const value = cutFourValue(board);
  return value !== null && values.includes(value);
}

/**
 * Whether the special action is still open to `seat`: the 4 wires stay uncut until it is done, so it is to
 * every expert with wires.
 */
export const mayCutFour = (board: Board, seat: SeatId): boolean =>
  hasWires(board, seat) && cutFourValue(board) !== null;

export const cutFourModule: MissionModule<'cut-four'> = {
  id: 'cut-four',
  setup(state) {
    const cards = shuffle(EQUIPMENT_IDS, state.rngState);
    state.rngState = cards.rngState;
    const deck = cards.items.slice(0, CUT_FOUR_DECK);
    const value = shuffleNumberCards(state)[0]!;
    state.missionSecret['cut-four'] = { deck, last: null };
    state.missionData['cut-four'] = { value, deck: deck.length, discarded: [], done: false };
  },
  startTurn(state) {
    const data = state.missionData['cut-four'];
    const secret = state.missionSecret['cut-four'];
    if (data && secret) discardAtRoundEnd(state, data, secret);
  },
  onNamed: (board, values) => (namesFourWires(board, values) ? 'locked' : null),
  canAct: mayCutFour,
  checkMove: (board, seat, move) =>
    move.type === 'cut-four' ? checkCutFour(board, seat, move.wires) : null,
  playMove(state, seat, move) {
    if (move.type !== 'cut-four') return false;
    cutFour(state, seat, move.wires);
    return true;
  },
  moves: sampleCutFour,
};

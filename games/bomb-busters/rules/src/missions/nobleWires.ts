// Mission 39's Number card, its deck and its special action (module `noble-wires`; Q134, Q135, Q137, Q158), on what
// mission 23 has (`cutFour.ts`):
//
// - `setup`: one Number card faceup (on the board's first Equipment space: the mission has no Equipment
//   card), then a facedown deck of 8 of the 11 others.
// - `startTurn`: at the end of each round, before the Captain's turn, the top card of the deck goes faceup
//   on the discard pile, while the special action is not done.
// - `onNamed`: naming the faceup card's value in a Dual Cut or a Solo Cut explodes the bomb (`locked`)
//   until then.
// - The special action is `cut-four { wires }`, with no character card: right, the 4 wires are cut and the
//   dial does not move; wrong, the bomb explodes (`red-wire`).
// - After it, as part of the same action, the cards left in the deck are dealt facedown one by one, from
//   the Captain clockwise, until none is left. Then each expert in that order puts one Info token of a
//   value among their cards in front of one of their uncut wires of it without a token
//   (`put-info { value, wire }`, `waitsFor`), if the supply still has one: 2 tokens per value, less those
//   on the table. An expert with no such choice is passed over by itself (`skipped`).
//
// The character cards stay usable for the other cuts (Q158).
//
// Hidden information: the deck's cards are only in `missionSecret` (the 3 cards left out are kept nowhere);
// the open data has the count and the discards. The cards dealt are in `missionSecret` too: a view has every
// expert's count and only the viewer's own cards, read through `nobleHandOf`. Being passed over is public,
// as at the table: it only says that the expert has no token to put.
import { heldOf } from '../hand';
import {
  clockwiseFrom,
  fail,
  ok,
  slotAt,
  type Board,
  type Check,
  type GameState,
  type PerSeat,
  type SeatId,
  type WireId,
} from '../types';
import {
  checkCutFour,
  cutTogether,
  discardAtRoundEnd,
  mayCutFour,
  namesFourWires,
  sampleCutFour,
  type FourWiresData,
  type FourWiresSecret,
} from './cutFour';
import type { MissionModule } from './modules';
import { shuffleNumberCards } from './numberCards';
import { infoTokensLeft } from './standTokens';
import { wiresForToken } from './yellowTokens';

/** How many Number cards the facedown deck starts with. */
export const NOBLE_DECK = 8;

/** After the special action: an Info token of a value among the expert's own Number cards. */
export interface PutInfoMove {
  type: 'put-info';
  /** The value of a card they were dealt (`not-your-number` otherwise). */
  value: number;
  /** One of their uncut wires of that value, without a token. */
  wire: WireId;
}

/** The open data. `hands` exists only in a view, never in the state's own entry. */
export interface NobleWiresData extends FourWiresData<number> {
  /** How many Number cards each expert was dealt after the special action; empty before it. */
  counts: PerSeat<number>;
  /** The expert who puts an Info token now, or `null`. */
  placing: SeatId | null;
  /** The experts passed over after the deal: no token they could put, in turn order. */
  skipped: SeatId[];
  /** In a view: the viewer's own cards, sorted, under their seat; nobody else's. */
  hands?: PerSeat<number[]>;
}

/** The hidden data. */
export interface NobleWiresSecret extends FourWiresSecret<number> {
  /** Each expert's Number cards, dealt after the special action. */
  hands: PerSeat<number[]>;
}

/**
 * The Number cards `seat` was dealt, on the state or on the seat's own view; `null` when they are hidden
 * (another seat's view) or not dealt (yet).
 */
export function nobleHandOf(board: Board, seat: SeatId): readonly number[] | null {
  const secret = (board as Partial<GameState>).missionSecret?.['noble-wires'];
  return (secret ?? board.missionData['noble-wires'])?.hands?.[seat] ?? null;
}

/** Every token `seat` could put after the deal (on the state or on the seat's own view). */
export const putInfoChoices = (board: Board, seat: SeatId): PutInfoMove[] =>
  (nobleHandOf(board, seat) ?? [])
    .filter((value) => infoTokensLeft(board, value) > 0)
    .flatMap((value) =>
      wiresForToken(board, seat, value).map((wire) => ({ type: 'put-info', value, wire })),
    );

/** Whether `seat` may put that token now (on the state or on the seat's own view). */
export function checkPutInfo(board: Board, seat: SeatId, { value, wire }: PutInfoMove): Check {
  if (board.missionData['noble-wires']?.placing !== seat) return fail('no-token-due');
  if (!nobleHandOf(board, seat)?.includes(value)) return fail('not-your-number');
  if (infoTokensLeft(board, value) === 0) return fail('no-token-left');
  if (wiresForToken(board, seat, value).includes(wire)) return ok;
  const found = slotAt(board, wire);
  if (!found) return fail('no-such-wire');
  if (found.seat !== seat) return fail('not-your-wire');
  if (found.slot.status !== 'uncut') return fail('already-cut');
  // Of the value but not fitting: it has a token already.
  const matches = heldOf(board, seat, value).some(({ id }) => id === wire);
  return fail(matches ? 'has-info' : 'wrong-info-value');
}

/**
 * The next expert to put a token, after `after` or from the Captain on (on a draft); those with nothing to
 * put are passed over on the way.
 */
function nextToPlace(state: GameState, after: SeatId | null): void {
  const data = state.missionData['noble-wires']!;
  const order = clockwiseFrom(state.seats, state.captain);
  data.placing = null;
  for (const seat of order.slice(after === null ? 0 : order.indexOf(after) + 1)) {
    if (putInfoChoices(state, seat).length > 0) {
      data.placing = seat;
      return;
    }
    data.skipped.push(seat);
  }
}

/** Deals what is left of the deck, one card at a time from the Captain clockwise (on a draft). */
function dealDeck(state: GameState): number {
  const data = state.missionData['noble-wires']!;
  const secret = state.missionSecret['noble-wires']!;
  const order = clockwiseFrom(state.seats, state.captain);
  const cards = secret.deck.splice(0);
  data.deck = 0;
  for (const seat of order) secret.hands[seat] = [];
  cards.forEach((card, i) => secret.hands[order[i % order.length]!]!.push(card));
  for (const seat of order) {
    // Sorted as their owner sees them, so the state and the view list the same choices.
    secret.hands[seat]!.sort((a, b) => a - b);
    data.counts[seat] = secret.hands[seat]!.length;
  }
  return cards.length;
}

/** Plays the special action, then the deal it reveals (on a draft; it must be legal). */
function cutNobleWires(state: GameState, seat: SeatId, wires: readonly WireId[]): void {
  const data = state.missionData['noble-wires']!;
  if (!cutTogether(state, seat, wires)) return;
  data.done = true;
  const dealt = dealDeck(state);
  state.lastAction = { type: 'cut-four', seat, wires: [...wires], result: 'cut', dealt };
  nextToPlace(state, null);
}

export const nobleWiresModule: MissionModule<'noble-wires'> = {
  id: 'noble-wires',
  setup(state) {
    const [value, ...others] = shuffleNumberCards(state);
    const deck = others.slice(0, NOBLE_DECK);
    state.missionSecret['noble-wires'] = { deck, last: null, hands: {} };
    state.missionData['noble-wires'] = {
      value: value!,
      deck: deck.length,
      discarded: [],
      done: false,
      counts: {},
      placing: null,
      skipped: [],
    };
  },
  view(state, viewer) {
    const data = state.missionData['noble-wires'];
    const hand = viewer && state.missionSecret['noble-wires']?.hands[viewer];
    if (!data || !hand) return data;
    return { ...data, hands: { [viewer]: [...hand] } };
  },
  startTurn(state) {
    const data = state.missionData['noble-wires'];
    const secret = state.missionSecret['noble-wires'];
    if (data && secret) discardAtRoundEnd(state, data, secret);
  },
  onNamed: (board, values) => (namesFourWires(board, values) ? 'locked' : null),
  canAct: (board, seat) => mayCutFour(board, seat),
  waitsFor(board) {
    const seat = board.missionData['noble-wires']?.placing;
    return seat ? { seat, prompt: 'put-info' } : null;
  },
  checkMove(board, seat, move) {
    if (move.type === 'cut-four') return checkCutFour(board, seat, move.wires);
    return move.type === 'put-info' ? checkPutInfo(board, seat, move) : null;
  },
  // Every token belongs to the special action, which ends once nobody is awaited.
  playMove(state, seat, move) {
    if (move.type === 'cut-four') cutNobleWires(state, seat, move.wires);
    else if (move.type === 'put-info') {
      const { value, wire } = move;
      slotAt(state, wire)!.slot.info = value;
      state.lastAction = { type: 'put-info', seat, wire, value };
      nextToPlace(state, seat);
    }
    return true;
  },
  moves: (board, seat) =>
    board.missionData['noble-wires']?.placing === seat
      ? putInfoChoices(board, seat)
      : sampleCutFour(board, seat),
};

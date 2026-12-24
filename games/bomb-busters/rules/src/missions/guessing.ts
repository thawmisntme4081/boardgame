// Mission 29's guessing game (module `guessing`; Q88): the 12 Number cards are dealt facedown, 2 to
// each player and 3 to the player on the Captain's right (the seat before the Captain in table
// order), the rest make a facedown deck. With 2 players the Captain places no setup Info token.
//
// - As a turn begins (`startTurn`), the player on the right of the active expert owes a guess: the
//   nearest expert on that side who still has uncut wires. They put one of their cards facedown
//   (`put-number { card }`) before anything else, Equipment included (`waitsFor`); the active expert
//   then plays as usual. The turn has no guess when only one expert has wires left or when that
//   player holds no card.
// - The Coffee Mug: the card put down goes back to its owner, unrevealed, and the next expert's turn
//   begins with a new guess. `startTurn` does it for any card still lying there.
//
// Hidden information: the hands, the deck's order and the card put down are only in `missionSecret`.
// The open data has the counts, the discard pile, who puts a card down and whether it lies there;
// the module's `view` adds the viewer's own hand, and the card put down for the player who put it.
//
// - Once the action is resolved (`endAction`; not when it ended the mission), in this order: the card
//   put down is revealed, and when the action cut wires of its value the dial advances 1, whatever the
//   Stabilizer (at the skull the bomb explodes, `detonator`, and nothing more happens); the cards held
//   whose 4 wires are now cut are discarded, the revealed one too, else the active expert takes it; an
//   expert with no wires left returns their cards to the bottom of the deck; the experts draw.
// - With 1 value left to cut every Number card is discarded, so no more guess is made.
// - Drawing (`drawCards`; also right after `put-number`): every expert with wires and fewer than 2
//   cards draws, one card at a time, clockwise from the active expert, until they hold 2 or the deck is
//   empty (Q90). A drawn card whose 4 wires are cut is discarded, and its player draws again. A dead
//   card still in the deck stays there, unseen, until it is drawn.
//
import { cutCount, endMission, hasWires, valueOf } from '../hand';
import {
  SKULL,
  clockwiseFrom,
  fail,
  ok,
  slotAt,
  type Board,
  type Check,
  type GameState,
  type PerSeat,
  type SeatId,
} from '../types';
import { BLUE_COPIES, type PlayValue } from '../wires';
import type { MissionModule } from './modules';
import { shuffleNumberCards } from './numberCards';
import { captainSkipsWithTwo } from './captainSkips';

/** The Number cards dealt to each player, and to the player on the Captain's right. */
export const GUESSING_HAND = 2;
export const GUESSING_FIRST_HAND = 3;

/** The guess: one of the player's own Number cards, put facedown. */
export interface PutNumberMove {
  type: 'put-number';
  /** The card's value, one in the player's hand (`not-your-number` otherwise). */
  card: number;
}

/** The card revealed after an action, as the whole table saw it. */
export interface GuessReveal {
  /** Who put the card down. */
  guesser: SeatId;
  /** The active expert, whose action was guessed. */
  active: SeatId;
  /** The card's value. */
  card: number;
  /**
   * `missed`: the action cut no wire of that value, the dial did not move; `advanced`: it did, the dial
   * advanced 1; `skull`: it did and the dial reached the skull, the bomb exploded.
   */
  result: 'missed' | 'advanced' | 'skull';
  /**
   * Where the card went: in the active expert's hand; discarded (its 4 wires are cut, or 1 value is
   * left to cut); at the bottom of the deck (the active expert has no wires left); or left on the
   * table (`skull`).
   */
  to: 'hand' | 'discard' | 'deck' | 'table';
}

/** The open data. `hands` and `card` exist only in a view, never in the state's own entry. */
export interface GuessingData {
  /** How many Number cards each player holds (the card put down not counted). */
  counts: PerSeat<number>;
  /** How many cards are left in the facedown deck. */
  deck: number;
  /** The cards discarded, faceup, in order. */
  discarded: number[];
  /** Who guesses this turn; `null` before play and in a turn without a guess. */
  guesser: SeatId | null;
  /** The guesser's card lies facedown on the table; until then everything waits for it. */
  down: boolean;
  /** The guess on the last action; missing when it had none, and once the next cut begins. */
  reveal?: GuessReveal;
  /** In a view: the viewer's own cards, sorted, under their seat; nobody else's. */
  hands?: PerSeat<number[]>;
  /** In the guesser's view: the card they put down, while it lies there. */
  card?: number;
}

/** The hidden data. */
export interface GuessingSecret {
  hands: PerSeat<number[]>;
  /** The facedown deck, the top card first. */
  deck: number[];
  /** The card put down for this turn, out of its owner's hand. */
  down: number | null;
}

/**
 * The Number cards `seat` holds, on the state or on the seat's own view; `null` when they are hidden
 * (another seat's view) or the mission has none.
 */
export function numberHandOf(board: Board, seat: SeatId): readonly number[] | null {
  const secret = (board as Partial<GameState>).missionSecret?.guessing;
  return (secret ?? board.missionData.guessing)?.hands?.[seat] ?? null;
}

/**
 * Who guesses in `active`'s turn, whatever cards they hold: the nearest seat on the right (before it
 * in table order) with uncut wires, or `null` when no other expert has any.
 */
export const guesserFor = (board: Board, active: SeatId): SeatId | null =>
  clockwiseFrom(board.seats, active)
    .slice(1)
    .reverse()
    .find((seat) => hasWires(board, seat)) ?? null;

/** Whether a guess is owed and not put down yet (open data only). */
const guessDue = (board: Board, seat: SeatId): boolean => {
  const data = board.missionData.guessing;
  return board.phase === 'playing' && data?.guesser === seat && !data.down;
};

/** Whether `seat` may put `card` down now (on the state or on the seat's own view). */
export function checkPutNumber(board: Board, seat: SeatId, card: number): Check {
  if (!guessDue(board, seat)) return fail('no-guess-due');
  return numberHandOf(board, seat)?.includes(card) ? ok : fail('not-your-number');
}

/** Brings the public counts up to date with the hidden cards (on a draft). */
function syncCounts(data: GuessingData, secret: GuessingSecret): void {
  for (const [seat, hand] of Object.entries(secret.hands))
    data.counts[seat as SeatId] = hand.length;
  data.deck = secret.deck.length;
  data.down = secret.down !== null;
}

/** Puts the guesser's card facedown (on a draft; the move must be legal). */
function putNumber(state: GameState, seat: SeatId, card: number): void {
  const data = state.missionData.guessing!;
  const secret = state.missionSecret.guessing!;
  const hand = secret.hands[seat]!;
  hand.splice(hand.indexOf(card), 1);
  secret.down = card;
  drawCards(state, data, secret);
  syncCounts(data, secret);
}

/** Whether the 4 wires of `value` are cut. */
const allCut = (board: Board, value: number): boolean => cutCount(board, value) >= BLUE_COPIES;

/** The players clockwise from the active expert, whose action it is or was. */
const fromActive = (state: GameState): SeatId[] =>
  clockwiseFrom(state.seats, state.turn ?? state.captain);

/**
 * The experts short of cards draw, one card at a time and clockwise from the active expert, until
 * nobody is short or the deck is empty (on a draft; the caller syncs the counts).
 */
function drawCards(state: GameState, data: GuessingData, secret: GuessingSecret): void {
  const drawing = fromActive(state).filter((seat) => hasWires(state, seat));
  const isShort = (seat: SeatId) => secret.hands[seat]!.length < GUESSING_HAND;
  while (secret.deck.length > 0 && drawing.some(isShort)) {
    for (const seat of drawing.filter(isShort)) {
      const card = secret.deck.shift();
      if (card === undefined) return;
      if (allCut(state, card)) data.discarded.push(card);
      else secret.hands[seat]!.push(card);
    }
  }
}

/** The value of the wires the action just played cut, or `null` when it cut none. */
function valueJustCut(state: GameState): PlayValue | null {
  const action = state.lastAction;
  let wire;
  if (action?.type === 'solo-cut') wire = action.wires[0];
  // The player's own wire has the value really cut, whichever the X or Y Ray named.
  else if (action?.type === 'dual-cut' && action.result === 'cut') wire = action.own;
  const found = wire && slotAt(state, wire);
  return found ? valueOf(found.slot) : null;
}

/** The end of the active expert's action: the reveal, the discards and the draws (on a draft). */
function endAction(state: GameState): void {
  const data = state.missionData.guessing;
  const secret = state.missionSecret.guessing;
  if (!data || !secret || state.turn === null) return;
  const active = state.turn;
  const card = secret.down;
  secret.down = null;
  delete data.reveal;
  if (card !== null && data.guesser) {
    const matched = valueJustCut(state) === card;
    if (matched) state.dial += 1;
    const skull = matched && state.dial >= SKULL;
    const result = skull ? 'skull' : matched ? 'advanced' : 'missed';
    data.reveal = { guesser: data.guesser, active, card, result, to: 'table' };
    if (skull) {
      syncCounts(data, secret);
      endMission(state, 'detonator');
      return;
    }
    // Taken first: the steps below then treat it as any card in hand.
    secret.hands[active]!.push(card);
  }
  const lastValue = state.inPlay.blue.filter((value) => !allCut(state, value)).length <= 1;
  for (const seat of fromActive(state)) {
    const hand = secret.hands[seat]!;
    const dead = hand.filter((held) => lastValue || allCut(state, held));
    const kept = hand.filter((held) => !dead.includes(held));
    data.discarded.push(...dead);
    if (hasWires(state, seat)) secret.hands[seat] = kept;
    else {
      secret.hands[seat] = [];
      secret.deck.push(...kept);
    }
  }
  if (lastValue) data.discarded.push(...secret.deck.splice(0));
  if (data.reveal) {
    if (data.discarded.includes(data.reveal.card)) data.reveal.to = 'discard';
    else data.reveal.to = hasWires(state, active) ? 'hand' : 'deck';
  }
  drawCards(state, data, secret);
  syncCounts(data, secret);
}

export const guessingModule: MissionModule<'guessing'> = {
  id: 'guessing',
  setup(state) {
    const deck = shuffleNumberCards(state);
    const order = clockwiseFrom(state.seats, state.captain);
    const hands: PerSeat<number[]> = {};
    order.forEach((seat, i) => {
      const right = i === order.length - 1;
      hands[seat] = deck.splice(0, right ? GUESSING_FIRST_HAND : GUESSING_HAND);
    });
    const secret: GuessingSecret = { hands, deck, down: null };
    const data: GuessingData = { counts: {}, deck: 0, discarded: [], guesser: null, down: false };
    syncCounts(data, secret);
    state.missionSecret.guessing = secret;
    state.missionData.guessing = data;
  },
  view(state, viewer) {
    const data = state.missionData.guessing;
    const secret = state.missionSecret.guessing;
    if (!data || !secret) return undefined;
    const hand = viewer && secret.hands[viewer];
    return {
      counts: data.counts,
      deck: data.deck,
      discarded: data.discarded,
      guesser: data.guesser,
      down: data.down,
      ...(data.reveal && { reveal: data.reveal }),
      ...(viewer && hand && { hands: { [viewer]: [...hand].sort((a, b) => a - b) } }),
      ...(viewer !== null &&
        viewer === data.guesser &&
        secret.down !== null && { card: secret.down }),
    };
  },
  startTurn(state) {
    const data = state.missionData.guessing;
    const secret = state.missionSecret.guessing;
    if (!data || !secret || state.turn === null) return;
    // The turn was given away (Coffee Mug): the card was not revealed, it goes back.
    if (secret.down !== null && data.guesser) secret.hands[data.guesser]!.push(secret.down);
    secret.down = null;
    const guesser = guesserFor(state, state.turn);
    data.guesser = guesser && secret.hands[guesser]!.length > 0 ? guesser : null;
    syncCounts(data, secret);
  },
  waitsFor(board) {
    const seat = board.missionData.guessing?.guesser;
    return seat && guessDue(board, seat) ? { seat, prompt: 'put-number' } : null;
  },
  checkMove: (board, seat, move) =>
    move.type === 'put-number' ? checkPutNumber(board, seat, move.card) : null,
  // Not an action: the active expert's turn goes on.
  playMove(state, seat, move) {
    if (move.type === 'put-number') putNumber(state, seat, move.card);
  },
  moves: (board, seat) =>
    guessDue(board, seat)
      ? (numberHandOf(board, seat) ?? []).map((card) => ({ type: 'put-number', card }))
      : [],
  // A new cut begins: the last reveal is over (the cut may end the mission without one of its own).
  named(state, _seat, move) {
    if (move.type !== 'use-equipment') delete state.missionData.guessing?.reveal;
  },
  endAction,
  infoStep: { skips: captainSkipsWithTwo },
};

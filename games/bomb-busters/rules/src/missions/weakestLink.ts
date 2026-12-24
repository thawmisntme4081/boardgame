// Mission 34's weakest link (module `weakest-link`; Q116-Q119, Q129): no character pick; the character
// cards (the Captain card and a Double Detector for each other expert) and the Constraint cards A to E
// are dealt facedown with the seed, one of each per expert. The Captain card only names the weakest link:
// the Captain role (who starts, who is next) stays where it is. The Constraint cards left over leave the
// game, seen by nobody and kept nowhere.
//
// While the cards are facedown nobody has personal equipment (`Character.facedown`, the same for every
// seat), and only the weakest link is bound by their Constraint card (`constraintsOn`).
//
// - Stuck (`startTurn`, Q118): as their turn begins, the weakest link has no Dual Cut, Solo Cut or Reveal
//   Your Red Wires under their card: the dial advances 2 (at the skull the bomb explodes, `detonator`),
//   every pair is revealed and discarded, nobody has personal equipment any more, and the turn passes. An
//   Equipment card that does it later in the turn, before the action, has the same result (`midTurn`):
//   the card's text says "on their turn", and passing for free would name them. So the turn order never
//   skips them silently (`canAct`).
// - The guess (`accuse { target, constraint }`, Q119): any other expert, on their turn before their
//   action, once per turn, one of the 5 cards A to E, dealt or not. Wrong (the expert or the card, the
//   table is not told which): the dial advances 1 and the turn goes on. Right: the character cards turn
//   faceup, each with its Double Detector, and every Constraint card is discarded, unseen.
//
// Hidden: the pairs (`missionSecret`), deleted once they are discarded. The module's `view` gives a seat its own pair only, so the weakest
// link is known to nobody else: `constraintsOn` binds them on the state and on their own view, never on
// another seat's.
import { CONSTRAINT_CHOICES, type ConstraintChoice } from './constraintChoice';
import type { ConstraintId } from '../constraints';
import { endMission, hasWires } from '../hand';
import { shuffle } from '../shuffle';
import { endTurnEarly, hasUsualAction } from '../turns';
import {
  SKULL,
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

/** The 2 cards dealt facedown to an expert. */
export interface LinkPair {
  /** The character card is the Captain card: its holder is the weakest link. */
  weakest: boolean;
  constraint: ConstraintChoice;
}

/** The dial's advance when the weakest link is stuck, and for a wrong guess. */
export const STUCK_STEPS = 2;
export const WRONG_GUESS_STEPS = 1;

/** The guess: who the weakest link is, and under which card. */
export interface AccuseMove {
  type: 'accuse';
  target: SeatId;
  constraint: ConstraintChoice;
}

/** A guess, as the whole table saw it. `skull`: wrong, and the dial reached the skull. */
export interface Accusation {
  by: SeatId;
  target: SeatId;
  constraint: ConstraintChoice;
  result: 'wrong' | 'right' | 'skull';
}

/** How the weakest link came out. */
export type LinkFound =
  | { reason: 'guessed'; seat: SeatId; constraint: ConstraintChoice }
  /** They were stuck: every expert's pair was revealed. `skull`: the dial reached the skull. */
  | {
      reason: 'stuck';
      seat: SeatId;
      constraint: ConstraintChoice;
      pairs: PerSeat<LinkPair>;
      skull?: true;
    };

/** The open data. `hands` exists only in a view, never in the state's own entry. */
export interface WeakestLinkData {
  /** The active expert already guessed this turn. */
  accused: boolean;
  /** Every guess, in order (the list only grows). */
  accusations: Accusation[];
  /** `null` while the cards are facedown. */
  found: LinkFound | null;
  /** In a view: the viewer's own pair, under their seat, while the cards are facedown; nobody else's. */
  hands?: PerSeat<LinkPair>;
}

/** The hidden data: each expert's pair, while the cards are facedown. */
export interface WeakestLinkSecret {
  hands: PerSeat<LinkPair>;
}

/**
 * The facedown pair of `seat`, on the state or on the seat's own view; `null` when it is hidden (another
 * seat's view), once the cards are no longer facedown, or in another mission.
 */
export function linkPairOf(board: Board, seat: SeatId): LinkPair | null {
  const secret = (board as Partial<GameState>).missionSecret?.['weakest-link'];
  return (secret ?? board.missionData['weakest-link'])?.hands?.[seat] ?? null;
}

/** Deals the 2 cards to each expert, from the Captain clockwise (on a draft). */
function dealPairs(state: GameState): PerSeat<LinkPair> {
  const order = clockwiseFrom(state.seats, state.captain);
  const characters = shuffle(
    order.map((_, i) => i === 0),
    state.rngState,
  );
  const constraints = shuffle(CONSTRAINT_CHOICES, characters.rngState);
  state.rngState = constraints.rngState;
  const hands: PerSeat<LinkPair> = {};
  order.forEach((seat, i) => {
    hands[seat] = { weakest: characters.items[i]!, constraint: constraints.items[i]! };
  });
  return hands;
}

/** Whether `seat` may make the guess now (on the state or on the seat's own view). */
export function checkAccuse(board: Board, seat: SeatId, move: AccuseMove): Check {
  const data = board.missionData['weakest-link'];
  if (!data) return fail('not-in-mission');
  if (board.phase !== 'playing') return fail('not-playing');
  if (board.turn !== seat) return fail('not-your-turn');
  if (data.found) return fail('link-known');
  if (linkPairOf(board, seat)?.weakest) return fail('weakest-link-accuses');
  if (data.accused) return fail('already-accused');
  if (!board.seats.includes(move.target)) return fail('bad-seat');
  return move.target === seat ? fail('not-another-expert') : ok;
}

/**
 * The cards are no longer facedown (on a draft): the pairs leave the hidden data, and each character card
 * shows whose it is, with its Double Detector or, once discarded, no equipment for good.
 */
function turnUp(state: GameState, equipment: 'double-detector' | 'none'): PerSeat<LinkPair> {
  const { hands } = state.missionSecret['weakest-link']!;
  delete state.missionSecret['weakest-link'];
  for (const seat of state.seats) {
    state.characters[seat] = { captain: hands[seat]!.weakest, equipment, used: false };
  }
  return hands;
}

/** Makes the guess (on a draft; it must be legal). Not an action: the turn goes on. */
function accuse(state: GameState, seat: SeatId, { target, constraint }: AccuseMove): void {
  const data = state.missionData['weakest-link']!;
  const pair = linkPairOf(state, target)!;
  const right = pair.weakest && pair.constraint === constraint;
  if (!right) state.dial = Math.min(SKULL, state.dial + WRONG_GUESS_STEPS);
  const skull = state.dial >= SKULL;
  const result = right ? 'right' : skull ? 'skull' : 'wrong';
  data.accused = true;
  data.accusations.push({ by: seat, target, constraint, result });
  state.lastAction = { type: 'accuse', seat, target, constraint, result };
  if (right) {
    turnUp(state, 'double-detector');
    data.found = { reason: 'guessed', seat: target, constraint };
  } else if (skull) endMission(state, 'detonator');
}

/** The turn's expert is the weakest link and cannot play under their card (on a draft). */
function revealIfStuck(state: GameState): void {
  const seat = state.turn;
  const pair = seat && linkPairOf(state, seat);
  if (!seat || !pair?.weakest || hasUsualAction(state, seat)) return;
  state.dial = Math.min(SKULL, state.dial + STUCK_STEPS);
  const skull = state.dial >= SKULL;
  state.missionData['weakest-link']!.found = {
    reason: 'stuck',
    seat,
    constraint: pair.constraint,
    pairs: turnUp(state, 'none'),
    ...(skull && { skull }),
  };
  if (skull) endMission(state, 'detonator');
  else endTurnEarly(state);
}

export const weakestLinkModule: MissionModule<'weakest-link'> = {
  id: 'weakest-link',
  setup(state) {
    state.missionSecret['weakest-link'] = { hands: dealPairs(state) };
    state.missionData['weakest-link'] = { accused: false, accusations: [], found: null };
    // Every card looks the same: the Captain card is no longer the Captain's.
    for (const seat of state.seats) {
      state.characters[seat] = { captain: false, equipment: 'none', used: false, facedown: true };
    }
  },
  view(state, viewer) {
    const data = state.missionData['weakest-link'];
    if (!data) return undefined;
    const own = viewer && linkPairOf(state, viewer);
    return {
      accused: data.accused,
      accusations: data.accusations,
      found: data.found,
      ...(viewer && own && { hands: { [viewer]: own } }),
    };
  },
  constraintsOn(board, seat): ConstraintId[] {
    const pair = linkPairOf(board, seat);
    return pair?.weakest ? [pair.constraint] : [];
  },
  // The turn order comes to the weakest link even when their card leaves them nothing: they are then stuck.
  canAct: (board, seat) => !!linkPairOf(board, seat)?.weakest && hasWires(board, seat),
  startTurn(state) {
    const data = state.missionData['weakest-link'];
    if (data) data.accused = false;
    revealIfStuck(state);
  },
  midTurn: revealIfStuck,
  checkMove: (board, seat, move) =>
    move.type === 'accuse' ? checkAccuse(board, seat, move) : null,
  playMove(state, seat, move) {
    if (move.type === 'accuse') accuse(state, seat, move);
  },
  moves: (board, seat) =>
    board.seats
      .flatMap((target) =>
        CONSTRAINT_CHOICES.map((constraint): AccuseMove => ({
          type: 'accuse',
          target,
          constraint,
        })),
      )
      .filter((move) => checkAccuse(board, seat, move).ok),
};

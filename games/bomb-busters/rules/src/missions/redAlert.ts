// Mission 13's red alert (module `red-alert`; Q44-Q46, Q63, Q64):
//
// - `predeal`: the 3 red wires are not shuffled with the others: one is dealt to each expert, from
//   the Captain clockwise (with 2 experts the Captain gets 2, one on each stand, Q45). The blue
//   wires are then dealt as usual (`dealWires`: each stand gets its usual share of all the tiles,
//   so a stand's length never tells where a red wire is) and each stand is sorted.
// - `holdDeal` and `choose-red-stand { stand }` (Q63, settled with the user): an expert with two
//   stands who is dealt exactly one red wire (the Captain with 3 players, the other expert with 2)
//   chooses which stand it goes on, before the blue wires are dealt, and nobody else may learn
//   which: the deal is held back (the shuffled wires and that red wire in `missionSecret`), the
//   open data lists only who still chooses (`choosing`), nobody is active and only that expert has
//   a move (`actors` lists them; no `lastAction`, so the choice is never shown). Once every such
//   expert has chosen, the deal is finished (`finishDeal`) and the setup goes on (the drawn tokens,
//   then the setup Info tokens). The Captain's two red wires with 2 players stay one per stand
//   and an expert with one stand never chooses.
// - `setup` / `infoStep`: each expert draws 1 setup Info token at random (seeded, from the usual
//   1-12 tokens: a yellow one is returned and replaced, so a draw is a blue value 1-12; the supply
//   is unlimited online, Q5); with 2 players the Captain draws none (the card's "2 players" line).
//   An expert with a matching wire chooses which one it points at with `place-info`
//   (`wrong-info-value` for any other wire); one with no match has the token set aside faceup next
//   to their stand (no move). All of it is public from the start (Q46).
// - The special action `cut-reds { wires }` on your turn (Q44): 3 distinct uncut wires among every
//   stand, your own included. All 3 red: they are cut (any cut: the modules' `afterCut`, the
//   Equipment), the dial does not move, the turn ends. Any of them not red: the bomb explodes
//   (`red-wire`), nothing is cut and nothing says which were red; the Stabilizer does not stop it
//   (Q64, assumption: its text is for a Dual Cut).
// - Reveal Your Red Wires is refused in this mission (`reveal-red-off`): red wires leave only
//   through the special action, so `canAct` counts it while red wires are uncut: an expert holding
//   only red wires is never skipped and must make it.
import { nextRandom } from '@platform/engine';
import { cutWires } from '../equipment';
import { finishDeal } from '../setup';
import { checkActionTurn, cutCount, endMission, handOf, hasWires, valueOf } from '../hand';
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
import { BLUE_VALUES, tileOf, type Face } from '../wires';
import type { Deal, MissionModule } from './modules';
import { captainSkipsWithTwo } from './redValue';

/** The special action: the 3 wires named as the red ones (any stands, the sender's own included). */
export interface CutRedsMove {
  type: 'cut-reds';
  wires: WireId[];
}

/** How many wires the special action names. */
export const CUT_REDS_WIRES = 3;

/** An expert's drawn setup token: its value, and whether it was set aside (no matching wire). */
export interface DrawnToken {
  value: number;
  setAside: boolean;
}

/**
 * The setup step of Q63: the expert chooses the stand (1 or 2, counted from 1 as in a wire id) of
 * the one red wire they were dealt, before the blue wires are dealt.
 */
export interface ChooseRedStandMove {
  type: 'choose-red-stand';
  stand: number;
}

/**
 * The open data: each expert's drawn setup token (none for the 2-player Captain; drawn once the
 * wires are dealt), and the experts who still choose the stand of their red wire before the deal
 * (missing or empty once dealt).
 */
export interface RedAlertData {
  tokens: PerSeat<DrawnToken>;
  choosing?: SeatId[];
}

/** The hidden data while the deal is held back: the deal, and each choosing expert's red wire. */
export interface RedAlertSecret {
  deal: Deal;
  reds: PerSeat<Face>;
}

/** The experts who still choose the stand of their red wire on `board` (a state or a view). */
export const redStandChoosers = (board: Board): SeatId[] =>
  board.missionData['red-alert']?.choosing ?? [];

/** Whether `seat` may put its red wire on `stand` now (on a state or a view). */
export function checkRedStand(board: Board, seat: SeatId, stand: number): Check {
  if (board.phase !== 'info' || !redStandChoosers(board).includes(seat)) {
    return fail('no-red-stand-choice');
  }
  const stands = board.stands[seat]?.length ?? 0;
  if (!Number.isInteger(stand) || stand < 1 || stand > stands) return fail('no-such-stand');
  return ok;
}

/** Puts the red wire on the chosen stand (hidden); the last choice finishes the deal. */
function chooseRedStand(state: GameState, seat: SeatId, stand: number): void {
  const secret = state.missionSecret['red-alert']!;
  const at = secret.deal.order.findIndex(
    (place) => place.seat === seat && place.stand === stand - 1,
  );
  secret.deal.preset[at]!.push(secret.reds[seat]!);
  delete secret.reds[seat];
  const choosing = redStandChoosers(state).filter((other) => other !== seat);
  state.missionData['red-alert'] = { tokens: {}, choosing };
  if (choosing.length > 0) return;
  delete state.missionSecret['red-alert'];
  finishDeal(state, secret.deal);
}

/**
 * Holds the deal back when an expert with two stands got exactly one red wire (`predeal` put it on
 * their first stand): it is taken off until they choose.
 */
function holdForRedStands(state: GameState, deal: Deal): boolean {
  const reds: PerSeat<Face> = {};
  for (const seat of state.seats) {
    const places = deal.order.flatMap((place, i) => (place.seat === seat ? [i] : []));
    if (places.length < 2) continue;
    const own = places.flatMap((i) =>
      deal.preset[i]!.filter((face) => tileOf(face).value === 'red').map((face) => ({ i, face })),
    );
    if (own.length !== 1) continue;
    const [{ i, face }] = own as [{ i: number; face: Face }];
    deal.preset[i]!.splice(deal.preset[i]!.indexOf(face), 1);
    reds[seat] = face;
  }
  const choosing = clockwiseFrom(state.seats, state.captain).filter((seat) => reds[seat]);
  if (choosing.length === 0) return false;
  state.missionSecret['red-alert'] = { deal, reds };
  state.missionData['red-alert'] = { tokens: {}, choosing };
  return true;
}

/** The stands the seat may choose for its red wire, before the checks (for `legalMoves`). */
const redStandMoves = (board: Board, seat: SeatId): ChooseRedStandMove[] =>
  redStandChoosers(board).includes(seat)
    ? (board.stands[seat] ?? []).map((_, i) => ({ type: 'choose-red-stand', stand: i + 1 }))
    : [];

/** Whether `seat`'s drawn token may go in front of a wire of `value` (no token drawn: never). */
const matchesToken = (board: Board, seat: SeatId, value: unknown): boolean =>
  board.missionData['red-alert']?.tokens[seat]?.value === value;

/** Whether a red wire is still uncut on the board (they leave only all together). */
const redsLeft = (board: Board): boolean => cutCount(board, 'red') < board.inPlay.red;

/**
 * Whether `seat` may make the special action on `wires` now (on a state or a view: only the wires'
 * places are checked, never their colors).
 */
export function checkCutReds(board: Board, seat: SeatId, wires: readonly WireId[]): Check {
  const turn = checkActionTurn(board, seat);
  if (!turn.ok) return turn;
  if (!redsLeft(board)) return fail('no-red-left');
  if (wires.length !== CUT_REDS_WIRES) return fail('three-wires');
  if (new Set(wires).size !== wires.length) return fail('same-wire');
  for (const id of wires) {
    const found = slotAt(board, id);
    if (!found) return fail('no-such-wire');
    if (found.slot.status !== 'uncut') return fail('already-cut');
  }
  return ok;
}

/** Plays the special action (on a draft; it must be legal). */
function cutReds(state: GameState, seat: SeatId, wires: readonly WireId[]): void {
  const allRed = wires.every((id) => valueOf(slotAt(state, id)!.slot) === 'red');
  state.lastAction = {
    type: 'cut-reds',
    seat,
    wires: [...wires],
    result: allRed ? 'cut' : 'red-wire',
  };
  if (allRed) cutWires(state, wires);
  else endMission(state, 'red-wire');
}

/**
 * A sample of the special action for `legalMoves` (every choice would be thousands): the seat's
 * own red wires first (it knows them), completed with its teammates' uncut wires; none for a seat
 * holding no red wire.
 */
function sampleCutReds(board: Board, seat: SeatId): CutRedsMove[] {
  if (board.phase !== 'playing' || board.turn !== seat || !redsLeft(board)) return [];
  const own = handOf(board, seat)
    .filter(({ slot }) => valueOf(slot) === 'red')
    .map(({ id }) => id);
  const others = board.seats
    .filter((other) => other !== seat)
    .flatMap((other) => handOf(board, other).map(({ id }) => id));
  const move = (wires: WireId[]): CutRedsMove => ({ type: 'cut-reds', wires });
  if (own.length >= CUT_REDS_WIRES) return [move(own.slice(0, CUT_REDS_WIRES))];
  if (own.length === 2) return others.map((id) => move([...own, id]));
  if (own.length === 1) {
    return others.flatMap((a, i) => others.slice(i + 1).map((b) => move([own[0]!, a, b])));
  }
  return [];
}

export const redAlertModule: MissionModule<'red-alert'> = {
  id: 'red-alert',
  // One red wire per expert from the Captain clockwise, round again with fewer than 3 experts; the
  // n-th red wire of an expert goes on their n-th stand (their first when they have only one).
  predeal({ order, red }) {
    const preset: Face[][] = order.map(() => []);
    const firsts = order.filter(({ stand }) => stand === 0).map(({ seat }) => seat);
    const received: PerSeat<number> = {};
    red.forEach((face, k) => {
      const seat = firsts[k % firsts.length]!;
      const nth = received[seat] ?? 0;
      received[seat] = nth + 1;
      const own = order.findIndex((place) => place.seat === seat && place.stand === nth);
      const first = order.findIndex((place) => place.seat === seat);
      preset[own >= 0 ? own : first]!.push(face);
    });
    return preset;
  },
  // The drawn setup tokens, from the Captain clockwise (after the deal: the stands are known).
  setup(state) {
    const tokens: PerSeat<DrawnToken> = {};
    for (const seat of clockwiseFrom(state.seats, state.captain)) {
      if (captainSkipsWithTwo(state, seat)) continue;
      const draw = nextRandom(state.rngState);
      state.rngState = draw.rngState;
      const value = BLUE_VALUES[Math.floor(draw.value * BLUE_VALUES.length)]!;
      const match = handOf(state, seat).some(({ slot }) => valueOf(slot) === value);
      tokens[seat] = { value, setAside: !match };
    }
    state.missionData['red-alert'] = { tokens, choosing: [] };
  },
  holdDeal: holdForRedStands,
  infoStep: {
    // The 2-player Captain draws none; a set-aside token is not placed.
    skips: (board, seat) => {
      const token = board.missionData['red-alert']?.tokens[seat];
      return !token || token.setAside;
    },
    check: (board, seat, slot) =>
      matchesToken(board, seat, valueOf(slot)) ? null : fail('wrong-info-value'),
  },
  checkAction: (_board, _seat, move) =>
    move.type === 'reveal-red' ? fail('reveal-red-off') : null,
  // The special action is open to every expert with wires while red wires are uncut.
  canAct: (board, seat) => hasWires(board, seat) && redsLeft(board),
  checkMove: (board, seat, move) =>
    move.type === 'cut-reds'
      ? checkCutReds(board, seat, move.wires)
      : move.type === 'choose-red-stand'
        ? checkRedStand(board, seat, move.stand)
        : null,
  playMove(state, seat, move) {
    if (move.type === 'choose-red-stand') {
      chooseRedStand(state, seat, move.stand);
      return false;
    }
    if (move.type !== 'cut-reds') return false;
    cutReds(state, seat, move.wires);
    return true;
  },
  moves: (board, seat) => [...redStandMoves(board, seat), ...sampleCutReds(board, seat)],
};

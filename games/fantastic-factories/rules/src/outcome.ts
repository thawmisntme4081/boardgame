// The end of the game and the score (rulebook page 7). The end is triggered as soon as a player
// holds 12 goods or has 10 cards in their compound; the round is finished, then one more round
// is played. Score = goods + the prestige of the compound's cards; ties go to the most metal,
// then energy, then blueprints in hand; still tied, the players share the place. Solo (rulebook
// page 9): The Machine triggers the end with 12 goods only and scores 1 per good, 1 per card in
// its compound and 1 more per Monument (prestige ignored); the metal / energy / hand tie breaks
// do not apply, equal points are a loss for the player.
import type { Contender, Outcome } from '@platform/engine';
import { prestigeOf } from './build';
import { blueprintOf } from './cards';
import {
  END_COMPOUND,
  END_GOODS,
  MACHINE_ID,
  type Board,
  type GameState,
  type MachineState,
  type PerSeat,
  type PlayerState,
  type SeatId,
} from './types';

/** Whether a player meets the end trigger (goods are never spent in the base game). */
export const meetsEndTrigger = (player: PlayerState): boolean =>
  player.goods >= END_GOODS || player.compound.length >= END_COMPOUND;

/**
 * Records the round in which the end was first triggered (on a draft). Reaching it again later,
 * in the extra round too, changes nothing.
 */
export function noteEndTrigger(state: GameState): void {
  if (state.endTriggered !== null) return;
  const machineDone = state.machine !== undefined && state.machine.goods >= END_GOODS;
  if (
    machineDone ||
    state.seats.some((seat) => meetsEndTrigger(state.players[seat] as PlayerState))
  ) {
    state.endTriggered = state.round;
  }
}

/** The extra round is being played (the one after the trigger's): the game ends with it. */
export const isLastRound = (board: Pick<Board, 'endTriggered' | 'round'>): boolean =>
  board.endTriggered !== null && board.round > board.endTriggered;

/** A player's score: goods + prestige. */
export function scoreOf(board: Board, seat: SeatId): number {
  const player = board.players[seat] as PlayerState;
  return player.goods + prestigeOf(player.compound).reduce((total, value) => total + value, 0);
}

/** The Machine's score: 1 per good, 1 per card in its compound, 1 more per Monument. */
export const machineScoreOf = (machine: MachineState): number =>
  machine.goods +
  machine.compound.length +
  machine.compound.filter((card) => blueprintOf(card).type === 'monument').length;

/** What decides a place, in order: score, then the tie breaks (metal, energy, hand size). */
function rankKey(board: Board, seat: SeatId, handSize: number): number[] {
  const player = board.players[seat] as PlayerState;
  return [scoreOf(board, seat), player.metal, player.energy, handSize];
}

const compareKeys = (a: number[], b: number[]): number => {
  for (let i = 0; i < a.length; i++) {
    const diff = (b[i] ?? 0) - (a[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
};

/** Solo: the player against The Machine by points alone; equal points are a loss for the player. */
function soloRanking(board: Board): Contender[][] {
  const seat = board.seats[0] as SeatId;
  const mine = scoreOf(board, seat);
  const theirs = machineScoreOf(board.machine as MachineState);
  return mine > theirs ? [[seat], [MACHINE_ID]] : [[MACHINE_ID], [seat]];
}

/**
 * The ranking (first place first; equal players share a place), given each seat's hand size: the
 * state knows every hand, a view only their counts, so both rank the same way.
 */
export function rankingOf(board: Board, handSizes: PerSeat<number>): Contender[][] {
  if (board.machine) return soloRanking(board);
  const keyed = board.seats
    .map((seat) => ({ seat, key: rankKey(board, seat, handSizes[seat] ?? 0) }))
    .sort((a, b) => compareKeys(a.key, b.key));
  const ranking: Contender[][] = [];
  let previous: number[] | null = null;
  for (const { seat, key } of keyed) {
    if (previous && compareKeys(previous, key) === 0) ranking[ranking.length - 1]?.push(seat);
    else ranking.push([seat]);
    previous = key;
  }
  return ranking;
}

/** What separated a player from the one ranked just above with the same score. */
export type TieBreak = 'metal' | 'energy' | 'cards' | 'shared';

/** One line of the final scores. */
export interface Standing {
  /** A seat, or `MACHINE_ID` for The Machine (it has no metal, energy or hand: 0). */
  seat: Contender;
  /** 1 for the winner; shared places have the same number and the next one is skipped. */
  place: number;
  score: number;
  goods: number;
  prestige: number;
  metal: number;
  energy: number;
  /** Blueprints in hand. */
  cards: number;
  /** `null` when the scores differ (or for the first line). */
  tieBreak: TieBreak | null;
}

/** The ranking as lines, with what each score is made of and the tie breaks used. */
export function standingsOf(board: Board, handSizes: PerSeat<number>): Standing[] {
  const standings: Standing[] = [];
  let place = 1;
  for (const seats of rankingOf(board, handSizes)) {
    for (const seat of seats) {
      if (seat === MACHINE_ID && board.machine) {
        const score = machineScoreOf(board.machine);
        const line = {
          seat,
          place,
          score,
          goods: board.machine.goods,
          prestige: score - board.machine.goods,
          metal: 0,
          energy: 0,
          cards: 0,
        };
        standings.push({ ...line, tieBreak: null });
        continue;
      }
      const player = board.players[seat as SeatId] as PlayerState;
      const score = scoreOf(board, seat as SeatId);
      const line = {
        seat,
        place,
        score,
        goods: player.goods,
        prestige: score - player.goods,
        metal: player.metal,
        energy: player.energy,
        cards: handSizes[seat as SeatId] ?? 0,
      };
      const above = standings[standings.length - 1];
      let tieBreak: TieBreak | null = null;
      // Against The Machine only the points count, so there is no tie break to show.
      if (above && above.score === score && !board.machine) {
        tieBreak =
          (['metal', 'energy', 'cards'] as const).find((key) => above[key] !== line[key]) ??
          'shared';
      }
      standings.push({ ...line, tieBreak });
    }
    place += seats.length;
  }
  return standings;
}

/** The final ranking (first place first; equal players share a place) and the scores. */
export function outcome(state: GameState): Outcome | null {
  if (state.phase !== 'over') return null;
  const handSizes: PerSeat<number> = {};
  for (const seat of state.seats) handSizes[seat] = (state.hands[seat] ?? []).length;
  const ranking = rankingOf(state, handSizes);
  const scores: Record<string, number> = {};
  for (const seat of state.seats) scores[seat] = scoreOf(state, seat);
  if (state.machine) {
    scores[MACHINE_ID] = machineScoreOf(state.machine);
    return {
      kind: 'competitive',
      ranking,
      scores,
      opponents: [{ id: MACHINE_ID, name: 'the-machine' }],
    };
  }
  return { kind: 'competitive', ranking, scores };
}

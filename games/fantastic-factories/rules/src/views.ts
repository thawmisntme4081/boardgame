// What a player may see. Open: every compound, die, resource and good (others' moves are shown
// live), the marketplace, the tool order, both discard piles in full and Engineer's reveals.
// Hidden: the other hands (a count each) and the card each one's Laboratory drew, the order of
// both decks (a count each) and the seed.
import type { Contender, Viewer } from '@platform/engine';
import type { BlueprintId } from './cards';
import { rankingOf, standingsOf, type Standing } from './outcome';
import type { Board, Difficulty, FactoriesState, GameState, PerSeat, SeatId } from './types';

/** A game seen by one player: the `Board` (with only the viewer's hand) and the counts. */
export interface TableView extends Board {
  /** The viewer's seat; `null` for someone watching. */
  you: SeatId | null;
  /** Cards in each hand (the viewer's own hand is in `hands`). */
  handCounts: PerSeat<number>;
  blueprintDeckSize: number;
  contractorDeckSize: number;
  /** The card the viewer's Laboratory drew this round (marked "New" in the hand), if any. */
  laboratoryDraw?: BlueprintId;
}

/** Before the game: who is seated, and how many players the game waits for. */
export interface WaitingView {
  phase: 'waiting';
  you: SeatId | null;
  seated: SeatId[];
  players: number;
  solo?: Difficulty;
}

export type FactoriesView = WaitingView | TableView;

const isSeat = (state: GameState, viewer: Viewer): viewer is SeatId =>
  state.seats.includes(viewer as SeatId);

/** The view of a dealt game for `viewer`; every field is copied by name, never spread. */
export function gameViewFor(state: GameState, viewer: Viewer): TableView {
  const you = isSeat(state, viewer) ? viewer : null;
  const hands: PerSeat<BlueprintId[]> = {};
  if (you) hands[you] = [...(state.hands[you] ?? [])];
  const handCounts: PerSeat<number> = {};
  for (const seat of state.seats) handCounts[seat] = (state.hands[seat] ?? []).length;
  // Only while the card is still in hand: once discarded it may be anywhere, the deck included.
  const drawn = you ? state.laboratoryDraws?.[you] : undefined;
  const laboratoryDraw = drawn && hands[you!]!.includes(drawn) ? drawn : undefined;
  return structuredClone({
    you,
    phase: state.phase,
    seats: state.seats,
    round: state.round,
    firstPlayer: state.firstPlayer,
    market: state.market,
    marketplace: state.marketplace,
    tools: state.tools,
    players: state.players,
    hands,
    handCounts,
    blueprintDiscard: state.blueprintDiscard,
    contractorDiscard: state.contractorDiscard,
    endTriggered: state.endTriggered,
    ...(state.machine && { machine: state.machine }),
    ...(state.engineer && { engineer: state.engineer }),
    ...(laboratoryDraw && { laboratoryDraw }),
    blueprintDeckSize: state.blueprintDeck.length,
    contractorDeckSize: state.contractorDeck.length,
  });
}

/** What `viewer` sees of the table, before or during the game. */
export function viewFor(state: FactoriesState, viewer: Viewer): FactoriesView {
  if (state.phase === 'waiting') {
    const you = state.seated.includes(viewer as SeatId) ? (viewer as SeatId) : null;
    return {
      phase: 'waiting',
      you,
      seated: [...state.seated],
      players: state.players,
      ...(state.solo && { solo: state.solo }),
    };
  }
  return gameViewFor(state, viewer);
}

/** The ranking a view shows at game over: the same order as the game's outcome. */
export const rankingInView = (view: TableView): Contender[][] => rankingOf(view, view.handCounts);

/** The final scores a view shows at game over. */
export const standingsInView = (view: TableView): Standing[] => standingsOf(view, view.handCounts);

// What a player may see. Open: every compound, die, resource and good (others' moves are shown
// live), the marketplace, the tool order and both discard piles in full. Hidden: the other hands
// (a count each), the order of both decks (a count each) and the seed.
import type { Viewer } from '@platform/engine';
import type { BlueprintId } from './cards';
import { rankingOf, standingsOf, type Standing } from './outcome';
import type { Board, FactoriesState, GameState, PerSeat, SeatId } from './types';

/** A game seen by one player: the `Board` (with only the viewer's hand) and the counts. */
export interface TableView extends Board {
  /** The viewer's seat; `null` for someone watching. */
  you: SeatId | null;
  /** Cards in each hand (the viewer's own hand is in `hands`). */
  handCounts: PerSeat<number>;
  blueprintDeckSize: number;
  contractorDeckSize: number;
}

/** Before the game: who is seated, and how many players the game waits for. */
export interface WaitingView {
  phase: 'waiting';
  you: SeatId | null;
  seated: SeatId[];
  players: number;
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
    blueprintDeckSize: state.blueprintDeck.length,
    contractorDeckSize: state.contractorDeck.length,
  });
}

/** What `viewer` sees of the table, before or during the game. */
export function viewFor(state: FactoriesState, viewer: Viewer): FactoriesView {
  if (state.phase === 'waiting') {
    const you = state.seated.includes(viewer as SeatId) ? (viewer as SeatId) : null;
    return { phase: 'waiting', you, seated: [...state.seated], players: state.players };
  }
  return gameViewFor(state, viewer);
}

/** The ranking a view shows at game over: the same order as the game's outcome. */
export const rankingInView = (view: TableView): SeatId[][] => rankingOf(view, view.handCounts);

/** The final scores a view shows at game over. */
export const standingsInView = (view: TableView): Standing[] => standingsOf(view, view.handCounts);

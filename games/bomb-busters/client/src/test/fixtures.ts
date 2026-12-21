// Finished missions as views, for the client's tests (played by the rules' random agent).
import {
  applyMove,
  createGame,
  gameViewFor,
  legalMoves,
  SEATS,
  type BombBustersMove,
  type GameState,
  type MissionId,
  type MissionRecord,
  type SeatId,
  type TableView,
} from '@bomb-busters/rules';

const makeRandom = (seed: number) => {
  let x = seed;
  return () => (x = (x * 48271) % 2147483647) / 2147483647;
};

/** A mission played to its end (or `steps` moves, when given) by random legal moves. */
export function play(players: number, seed: number, mission: MissionId = 'm1', steps = Infinity) {
  let game: GameState = createGame({ seats: SEATS.slice(0, players), mission, seed });
  const random = makeRandom(seed);
  for (let n = 0; game.phase !== 'over' && n < steps && n < 2000; n++) {
    // The seat that must act (the teammate answering, else the turn) plays a random legal move.
    const by = (game.pending?.seat ?? game.turn) as SeatId;
    const moves = legalMoves(gameViewFor(game, by), by);
    game = applyMove(game, by, moves[Math.floor(random() * moves.length)] as BombBustersMove);
  }
  return game;
}

/**
 * The view of a mission that ended the way asked for, for `seat`. A random player rarely wins, so
 * a won mission is a finished one whose ending is set to success (the views only read `ended`).
 */
export function overView(won: boolean, mission: MissionId = 'm1', seat: SeatId = 'p1'): TableView {
  const game = play(3, 1, mission);
  if (game.phase !== 'over') throw new Error('the mission did not end');
  const ended = won ? { won: true, reason: 'defused' as const } : game.ended!;
  return gameViewFor(
    { ...game, ended: ended.won === won ? ended : { won, reason: 'red-wire' } },
    seat,
  );
}

/** The view of a mission still going on. */
export const playingView = (seat: SeatId = 'p1'): TableView =>
  gameViewFor(play(3, 4, 'm1', 6), seat);

export const record = (over: Partial<MissionRecord> = {}): MissionRecord => ({
  v: 1,
  mission: 'm1',
  seat: 'p1',
  result: 'won',
  reason: 'defused',
  players: 3,
  others: ['Ben', 'Cy'],
  captain: null,
  at: 1_700_000_000_000,
  ...over,
});

export const presence = {
  you: 'p1',
  p1: { name: 'Ana', online: true, creator: true },
  p2: { name: 'Ben', online: true, creator: false },
  p3: { name: 'Cy', online: true, creator: false },
};

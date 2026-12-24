import { describe, expect, it } from 'vitest';
import { legalMoves } from './legal';
import { applyMove, canActInView } from './moves';
import { createGame } from './setup';
import { board } from './test-utils';
import { SEATS, type GameState, type SeatId } from './types';
import { gameViewFor, viewFor, type TableView } from './views';
import { openTable } from './table';

const seatsFor = (n: number) => SEATS.slice(0, n);

describe('views', () => {
  it.each([2, 3, 4, 5])('hide every uncut wire from everyone but its owner (%i seats)', (n) => {
    const game = createGame({ seats: seatsFor(n), seed: 21 });
    for (const viewer of [...game.seats, 'spectator', 'system']) {
      const view = viewFor(game, viewer) as TableView;
      expect(view.you).toBe(game.seats.includes(viewer as SeatId) ? viewer : null);
      for (const seat of game.seats) {
        const stands = view.stands[seat]!;
        expect(stands).toHaveLength(game.stands[seat]!.length);
        stands.forEach((stand, s) =>
          stand.forEach((wire, p) => {
            expect(wire.id).toBe(`${seat}:${s + 1}:${p + 1}`);
            const real = game.stands[seat]![s]![p]!;
            expect(wire.face).toBe(seat === viewer ? real.face : null);
            expect(wire.status).toBe('uncut');
          }),
        );
      }
    }
  });

  it('names no seed, RNG, set-aside tile or tile in a wire id', () => {
    const game = createGame({ seats: seatsFor(3), seed: 5 });
    const json = JSON.stringify(viewFor(game, 'p1'));
    for (const key of ['rngState', 'seed', 'setAside']) expect(json).not.toContain(key);
    const other = JSON.stringify(viewFor(game, 'p2'));
    // p2's wires never show in p1's view: count the faces in each stand of p2.
    const faces = game.stands.p2!.flat().map((slot) => slot.face);
    const wires = (JSON.parse(json) as TableView).stands.p2!.flat();
    expect(wires.every((w) => w.face === null)).toBe(true);
    expect(faces.length).toBe(wires.length);
    expect(other).toContain('"you":"p2"');
  });

  it('shows cut wires and Info tokens to everyone, and revealed red wires', () => {
    const state = board({ p1: [['3', '4.5']], p2: [['3', '7']], p3: [['9']] });
    state.stands.p2![0]![1]!.info = 7;
    state.stands.p1![0]![1]!.status = 'revealed';
    const cut = applyMove(state, 'p1', {
      type: 'dual-cut',
      target: 'p2:1:1',
      value: 3,
      own: 'p1:1:1',
    });
    const view = gameViewFor(cut, 'p3');
    expect(view.stands.p2![0]![0]).toMatchObject({ face: '3', status: 'cut' });
    expect(view.stands.p1![0]![0]).toMatchObject({ face: '3', status: 'cut' });
    expect(view.stands.p1![0]![1]).toMatchObject({ face: '4.5', status: 'revealed' });
    expect(view.stands.p2![0]![1]).toMatchObject({ face: null, status: 'uncut', info: 7 });
    expect(view.lastAction).toMatchObject({ type: 'dual-cut', result: 'cut', own: 'p1:1:1' });
  });

  it('carries the board, tokens, dial, turn and last action', () => {
    const game = createGame({ seats: seatsFor(4), seed: 2 });
    const view = gameViewFor(game, 'p3');
    expect(view).toMatchObject({
      phase: 'info',
      captain: game.captain,
      turn: game.turn,
      dial: game.dial,
      markers: game.markers,
      inPlay: game.inPlay,
      validated: [],
      lastAction: null,
      ended: null,
      seats: game.seats,
    });
  });

  it('shows every wire once the mission is over', () => {
    let state: GameState = board({ p1: [['3']], p2: [['3']] });
    state = applyMove(state, 'p1', { type: 'dual-cut', target: 'p2:1:1', value: 3, own: 'p1:1:1' });
    expect(state.phase).toBe('over');
    const view = gameViewFor(state, 'p1');
    expect(view.stands.p2![0]!.map((w) => w.face)).toEqual(['3']);
    expect(gameViewFor(state, 'spectator').stands.p1![0]![0]!.face).toBe('3');
  });

  it('does not alias the state', () => {
    const game = createGame({ seats: seatsFor(2), seed: 3 });
    const view = gameViewFor(game, 'p1');
    view.stands.p1![0]![0]!.status = 'cut';
    view.inPlay.blue.pop();
    expect(game.stands.p1![0]![0]!.status).toBe('uncut');
    expect(game.inPlay.blue).toHaveLength(12);
  });

  it('shows a waiting table without seed or wires', () => {
    const table = openTable({ seats: ['p1'], players: 3, mission: 'dev', seed: 77 });
    const view = viewFor(table, 'p1');
    expect(view).toEqual({
      phase: 'waiting',
      you: 'p1',
      seated: ['p1'],
      players: 3,
      mission: 'dev',
    });
    expect(viewFor(table, 'spectator')).toMatchObject({ you: null });
  });

  it('gives canActInView the same answer as the server for every move listed', () => {
    for (const n of [2, 3, 4, 5]) {
      let game: GameState = createGame({ seats: seatsFor(n), seed: 40 + n });
      for (let step = 0; step < 15 && game.phase !== 'over'; step++) {
        const turn = game.turn!;
        const view = gameViewFor(game, turn);
        const moves = legalMoves(game, turn);
        expect(legalMoves(view, turn)).toEqual(moves);
        for (const move of moves) expect(canActInView(view, turn, move)).toBe(true);
        game = applyMove(game, turn, moves[step % moves.length]!);
      }
    }
  });
});

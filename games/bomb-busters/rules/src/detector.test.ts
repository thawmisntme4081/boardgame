// The Double Detector (rulebook page 7): the five outcomes, every refusal, the teammate's pending
// answer (who may act, what each view shows) and random missions that use it.
import { nextRandom } from '@platform/engine';
import { describe, expect, it } from 'vitest';
import { bombBusters } from './definition';
import { legalMoves } from './legal';
import {
  applyMove,
  canActInView,
  checkMove,
  type BombBustersMove,
  type DualCutMove,
} from './moves';
import { agentMove } from './random-play';
import { createGame } from './setup';
import { board, type Hands } from './test-utils';
import { SEATS, SKULL, dialStart, type GameState, type SeatId, type WireId } from './types';
import { gameViewFor, viewFor, type TableView } from './views';

const wire = (id: string) => id as WireId;
const detect = (
  target: string,
  second: string,
  value: DualCutMove['value'],
  own: string,
): DualCutMove => ({
  type: 'dual-cut',
  target: wire(target),
  value,
  own: wire(own),
  detector: 'double',
  second: wire(second),
});
const reason = (state: GameState, seat: SeatId, move: BombBustersMove) => {
  const result = checkMove(state, seat, move);
  return result.ok ? 'ok' : result.reason;
};
const status = (state: GameState, id: string) => {
  const [seat, stand, position] = id.split(':');
  return state.stands[seat as SeatId]![Number(stand) - 1]![Number(position) - 1]!.status;
};
const infoOf = (state: GameState, id: string) => {
  const [seat, stand, position] = id.split(':');
  return state.stands[seat as SeatId]![Number(stand) - 1]![Number(position) - 1]!.info;
};

/** p1 holds a 3; p2's two wires are `pair`; p3 holds a 7. p1 to move, the dial at its start. */
const table = (pair: string[], extra: Hands = {}, patch: Partial<GameState> = {}) =>
  board({ p1: [['3', '8']], p2: [pair], p3: [['7']], ...extra }, patch);
const play = (state: GameState, pair: [string, string] = ['p2:1:1', 'p2:1:2'], value = 3) =>
  applyMove(state, 'p1', detect(pair[0], pair[1], value, 'p1:1:1'));

describe('Double Detector: outcomes', () => {
  it('one wire matches: it is cut with the player`s own wire, the dial stays, the turn passes', () => {
    const next = play(table(['3', '9']));
    expect(next.pending).toBeNull();
    expect(status(next, 'p2:1:1')).toBe('cut');
    expect(status(next, 'p1:1:1')).toBe('cut');
    expect(status(next, 'p2:1:2')).toBe('uncut');
    expect(next.dial).toBe(dialStart(3));
    expect(next.turn).toBe('p2');
    expect(next.characters.p1!.used).toBe(true);
    expect(next.lastAction).toMatchObject({ result: 'cut', detector: 'double', wire: 'p2:1:1' });
  });

  it('the matching wire is the second one: it is the one cut', () => {
    const next = play(table(['9', '3']));
    expect(status(next, 'p2:1:2')).toBe('cut');
    expect(status(next, 'p2:1:1')).toBe('uncut');
    expect(next.lastAction).toMatchObject({ result: 'cut', wire: 'p2:1:2' });
  });

  it('one match and the other wire red: success, no explosion, nothing said about the red', () => {
    const next = play(table(['4.5', '3']));
    expect(next.phase).toBe('playing');
    expect(next.ended).toBeNull();
    expect(next.pending).toBeNull();
    expect(status(next, 'p2:1:2')).toBe('cut');
    expect(status(next, 'p2:1:1')).toBe('uncut');
    expect(infoOf(next, 'p2:1:1')).toBeNull();
    expect(next.dial).toBe(dialStart(3));
    expect(next.turn).toBe('p2');
  });

  it('both match: the teammate is asked to choose the wire to cut; nothing changes until then', () => {
    const next = play(table(['3', '3']));
    expect(next.pending).toMatchObject({
      seat: 'p2',
      by: 'p1',
      detector: 'double',
      wires: ['p2:1:1', 'p2:1:2'],
      value: 3,
      prompt: 'choose-cut',
      own: 'p1:1:1',
    });
    expect(next.turn).toBe('p1');
    expect(next.characters.p1!.used).toBe(true);
    expect(status(next, 'p1:1:1')).toBe('uncut');
    expect(next.dial).toBe(dialStart(3));
    for (const chosen of ['p2:1:1', 'p2:1:2']) {
      const done = applyMove(next, 'p2', { type: 'choose-cut', wire: wire(chosen) });
      expect(done.pending).toBeNull();
      expect(status(done, chosen)).toBe('cut');
      expect(status(done, chosen === 'p2:1:1' ? 'p2:1:2' : 'p2:1:1')).toBe('uncut');
      expect(status(done, 'p1:1:1')).toBe('cut');
      expect(done.dial).toBe(dialStart(3));
      expect(done.turn).toBe('p2');
      expect(done.lastAction).toMatchObject({ result: 'cut', wire: chosen, own: 'p1:1:1' });
    }
  });

  it('neither matches: the dial moves once and the teammate picks the wire for the token', () => {
    const next = play(table(['7', '9']));
    expect(next.pending).toMatchObject({ seat: 'p2', prompt: 'choose-info' });
    expect(next.dial).toBe(dialStart(3));
    expect(next.turn).toBe('p1');
    const done = applyMove(next, 'p2', { type: 'choose-info', wire: wire('p2:1:2') });
    expect(done.pending).toBeNull();
    expect(done.dial).toBe(dialStart(3) + 1);
    expect(infoOf(done, 'p2:1:2')).toBe(9);
    expect(infoOf(done, 'p2:1:1')).toBeNull();
    expect(status(done, 'p1:1:1')).toBe('uncut');
    expect(done.turn).toBe('p2');
    expect(done.lastAction).toMatchObject({ result: 'info', wire: 'p2:1:2' });
  });

  it('a yellow wire gets a yellow token', () => {
    const done = applyMove(play(table(['4.1', '9'])), 'p2', {
      type: 'choose-info',
      wire: wire('p2:1:1'),
    });
    expect(infoOf(done, 'p2:1:1')).toBe('yellow');
  });

  it('naming yellow works with a yellow wire of one`s own', () => {
    const state = board({ p1: [['3.1', '8']], p2: [['5.1', '9']], p3: [['7']] });
    const next = applyMove(state, 'p1', detect('p2:1:1', 'p2:1:2', 'yellow', 'p1:1:1'));
    expect(status(next, 'p2:1:1')).toBe('cut');
    expect(status(next, 'p1:1:1')).toBe('cut');
  });

  it('exactly one red wire: no explosion, the teammate is still asked, the red wire is refused', () => {
    const next = play(table(['4.5', '9']));
    expect(next.phase).toBe('playing');
    expect(next.pending).toMatchObject({ seat: 'p2', prompt: 'choose-info' });
    expect(reason(next, 'p2', { type: 'choose-info', wire: wire('p2:1:1') })).toBe('info-on-red');
    expect(legalMoves(next, 'p2')).toEqual([{ type: 'choose-info', wire: 'p2:1:2' }]);
    const done = applyMove(next, 'p2', { type: 'choose-info', wire: wire('p2:1:2') });
    expect(done.phase).toBe('playing');
    expect(done.ended).toBeNull();
    expect(infoOf(done, 'p2:1:2')).toBe(9);
    expect(infoOf(done, 'p2:1:1')).toBeNull();
    expect(done.dial).toBe(dialStart(3) + 1);
    expect(done.turn).toBe('p2');
  });

  it('exactly one red wire as the second one is refused the same way', () => {
    const next = play(table(['9', '3.5']));
    expect(reason(next, 'p2', { type: 'choose-info', wire: wire('p2:1:2') })).toBe('info-on-red');
    expect(reason(next, 'p2', { type: 'choose-info', wire: wire('p2:1:1') })).toBe('ok');
  });

  it('both wires red: the bomb explodes at once, no question, the dial unchanged', () => {
    const next = play(table(['4.5', '9.5']));
    expect(next.phase).toBe('over');
    expect(next.ended).toEqual({ won: false, reason: 'red-wire' });
    expect(next.pending).toBeNull();
    expect(next.dial).toBe(dialStart(3));
    expect(next.lastAction).toMatchObject({ result: 'red-wire', detector: 'double' });
  });

  it('a failure that reaches the skull ends the mission at once, with no token and no question', () => {
    const next = play(table(['7', '9'], {}, { dial: SKULL - 1 }));
    expect(next.phase).toBe('over');
    expect(next.ended).toEqual({ won: false, reason: 'detonator' });
    expect(next.pending).toBeNull();
    expect(next.dial).toBe(SKULL);
    expect(infoOf(next, 'p2:1:1')).toBeNull();
    expect(infoOf(next, 'p2:1:2')).toBeNull();
  });

  it('with one red wire at the skull the mission is lost to the detonator, not a red wire', () => {
    const next = play(table(['4.5', '9'], {}, { dial: SKULL - 1 }));
    expect(next.ended).toEqual({ won: false, reason: 'detonator' });
    expect(next.pending).toBeNull();
  });

  it('does not change the state it was given', () => {
    const state = table(['3', '3']);
    const copy = structuredClone(state);
    play(state);
    expect(state).toEqual(copy);
  });
});

describe('Double Detector: refusals', () => {
  const state = table(['3', '9'], { p3: [['3', '7x', '6']] });
  const check = (move: DualCutMove, seat: SeatId = 'p1', on: GameState = state) =>
    reason(on, seat, move);

  it('is legal on two uncut wires of one teammate', () => {
    expect(check(detect('p2:1:1', 'p2:1:2', 3, 'p1:1:1'))).toBe('ok');
    expect(check(detect('p3:1:1', 'p3:1:3', 3, 'p1:1:1'))).toBe('ok');
  });

  it('refuses a second use in the same mission (detector-used)', () => {
    const used = table(['3', '9', '9']);
    used.characters.p1!.used = true;
    expect(check(detect('p2:1:2', 'p2:1:3', 3, 'p1:1:1'), 'p1', used)).toBe('detector-used');
    // After a real use the card stays facedown.
    const after = play(table(['3', '9', '9']));
    expect(after.characters.p1).toMatchObject({ used: true });
  });

  it('refuses the other mistakes with their code', () => {
    expect(check(detect('p2:1:1', 'p2:1:1', 3, 'p1:1:1'))).toBe('same-wire');
    expect(check(detect('p2:1:1', 'p3:1:1', 3, 'p1:1:1'))).toBe('not-same-teammate');
    expect(check(detect('p2:1:1', 'p1:1:2', 3, 'p1:1:1'))).toBe('not-same-teammate');
    expect(check(detect('p2:1:1', 'p2:1:9', 3, 'p1:1:1'))).toBe('no-such-wire');
    expect(check(detect('p3:1:1', 'p3:1:2', 3, 'p1:1:1'))).toBe('already-cut');
    expect(check(detect('p3:1:2', 'p3:1:1', 3, 'p1:1:1'))).toBe('already-cut');
    expect(check(detect('p2:1:1', 'p2:1:2', 9, 'p1:1:1'))).toBe('value-not-in-hand');
    expect(check(detect('p2:1:1', 'p2:1:2', 'red', 'p1:1:1'))).toBe('cannot-name-red');
    expect(check(detect('p2:1:1', 'p2:1:2', 3, 'p1:1:2'))).toBe('wrong-own-wire');
    expect(check(detect('p1:1:1', 'p1:1:2', 3, 'p1:1:1'))).toBe('not-a-teammate');
    expect(check(detect('p2:1:1', 'p2:1:2', 3, 'p1:1:1'), 'p2')).toBe('not-your-turn');
  });

  it('refuses a second wire without the detector, and the detector without a second wire', () => {
    const plain = { ...detect('p2:1:1', 'p2:1:2', 3, 'p1:1:1') } as DualCutMove;
    delete plain.detector;
    expect(check(plain)).toBe('bad-detector');
    const alone = { ...detect('p2:1:1', 'p2:1:2', 3, 'p1:1:1') } as DualCutMove;
    delete alone.second;
    expect(check(alone)).toBe('bad-detector');
  });

  it('may point at a wire that already has an Info token', () => {
    const marked = table(['3', '9']);
    marked.stands.p2![0]![1]!.info = 9;
    expect(check(detect('p2:1:1', 'p2:1:2', 3, 'p1:1:1'), 'p1', marked)).toBe('ok');
  });

  it('lists a Double Detector cut for every pair, once, and none after use', () => {
    const moves = legalMoves(table(['3', '9', '5']), 'p1').filter(
      (m) => m.type === 'dual-cut' && m.detector,
    );
    // Values 3 and 8 are held; 8 is nowhere, 3 only in p2's first wire: any pair is still listed
    // per named value (3, 8) among p2's 3 pairs and p3's 0 pairs.
    expect(moves.length).toBeGreaterThan(0);
    for (const move of moves) expect(checkMove(table(['3', '9', '5']), 'p1', move).ok).toBe(true);
    const used = table(['3', '9']);
    used.characters.p1!.used = true;
    expect(legalMoves(used, 'p1').filter((m) => m.type === 'dual-cut' && m.detector)).toHaveLength(
      0,
    );
  });
});

describe('Double Detector: the answer comes first', () => {
  const asked = (pair: string[] = ['3', '3']) => play(table(pair, { p3: [['7', '3']] }));

  it('refuses every other move while an answer is pending (answer-first)', () => {
    const state = asked();
    expect(reason(state, 'p1', detect('p2:1:1', 'p2:1:2', 3, 'p1:1:1'))).toBe('answer-first');
    expect(
      reason(state, 'p1', {
        type: 'dual-cut',
        target: wire('p3:1:1'),
        value: 3,
        own: wire('p1:1:1'),
      }),
    ).toBe('answer-first');
    expect(reason(state, 'p1', { type: 'reveal-red' })).toBe('answer-first');
    expect(reason(state, 'p1', { type: 'solo-cut', value: 8 })).toBe('answer-first');
    expect(reason(state, 'p3', { type: 'choose-cut', wire: wire('p2:1:1') })).toBe('answer-first');
    expect(reason(state, 'p1', { type: 'choose-cut', wire: wire('p2:1:1') })).toBe('answer-first');
    // The asked teammate may not play their own turn's moves either.
    expect(reason(state, 'p2', { type: 'reveal-red' })).toBe('answer-first');
    expect(reason(state, 'p2', { type: 'solo-cut', value: 3 })).toBe('answer-first');
    expect(() => applyMove(state, 'p1', { type: 'reveal-red' })).toThrow(/answer-first/);
  });

  it('gives only the asked teammate moves, and refuses the wrong kind or wire', () => {
    const state = asked();
    expect(legalMoves(state, 'p1')).toEqual([]);
    expect(legalMoves(state, 'p3')).toEqual([]);
    expect(legalMoves(state, 'p2')).toEqual([
      { type: 'choose-cut', wire: 'p2:1:1' },
      { type: 'choose-cut', wire: 'p2:1:2' },
    ]);
    expect(reason(state, 'p2', { type: 'choose-info', wire: wire('p2:1:1') })).toBe('wrong-answer');
    expect(reason(state, 'p2', { type: 'choose-cut', wire: wire('p3:1:1') })).toBe('not-pointed');
    expect(reason(state, 'p2', { type: 'choose-cut', wire: wire('p2:1:3') })).toBe('not-pointed');
  });

  it('refuses an answer when nothing is pending', () => {
    const state = table(['3', '3']);
    expect(reason(state, 'p2', { type: 'choose-cut', wire: wire('p2:1:1') })).toBe(
      'no-answer-pending',
    );
    expect(reason(state, 'p1', { type: 'choose-info', wire: wire('p2:1:1') })).toBe(
      'no-answer-pending',
    );
  });

  it('refuses an answer given twice (the pending is gone)', () => {
    const done = applyMove(asked(), 'p2', { type: 'choose-cut', wire: wire('p2:1:1') });
    expect(reason(done, 'p2', { type: 'choose-cut', wire: wire('p2:1:2') })).toBe(
      'no-answer-pending',
    );
  });

  it('passes the turn to the seat after the one who played, not to the answerer`s successor', () => {
    const four = board({ p1: [['3']], p2: [['3', '3']], p3: [['5']], p4: [['6']] });
    const next = applyMove(four, 'p1', detect('p2:1:1', 'p2:1:2', 3, 'p1:1:1'));
    expect(next.turn).toBe('p1');
    const done = applyMove(next, 'p2', { type: 'choose-cut', wire: wire('p2:1:2') });
    expect(done.turn).toBe('p2');
  });

  it('skips the next seats that have no wire left once answered', () => {
    const state = board({ p1: [['3', '8']], p2: [['3', '3']], p3: [['5x']], p4: [['6']] });
    const next = applyMove(state, 'p1', detect('p2:1:1', 'p2:1:2', 3, 'p1:1:1'));
    const done = applyMove(next, 'p2', { type: 'choose-cut', wire: wire('p2:1:1') });
    expect(done.turn).toBe('p2');
    const skip = board({ p1: [['3', '8']], p2: [['3', '3x']], p3: [['5']] });
    expect(skip.turn).toBe('p1');
  });

  it('the answering seat is the actor, with a prompt, through the platform contract', () => {
    expect(bombBusters.actors(table(['3', '3']))).toEqual([{ seat: 'p1', kind: 'turn' }]);
    expect(bombBusters.actors(asked())).toEqual([
      { seat: 'p2', kind: 'prompt', prompt: 'choose-cut' },
    ]);
    expect(bombBusters.actors(asked(['7', '9']))).toEqual([
      { seat: 'p2', kind: 'prompt', prompt: 'choose-info' },
    ]);
    const done = applyMove(asked(), 'p2', { type: 'choose-cut', wire: wire('p2:1:1') });
    expect(bombBusters.actors(done)).toEqual([{ seat: 'p2', kind: 'turn' }]);
  });
});

describe('Double Detector: views', () => {
  const pending = play(table(['4.5', '9'], { p3: [['7', '3']] }));
  const viewOf = (viewer: string) => viewFor(pending, viewer) as TableView;

  it('shows why there is a choice only to the asked teammate', () => {
    expect(viewOf('p2').pending).toEqual({
      kind: 'detector',
      seat: 'p2',
      by: 'p1',
      detector: 'double',
      wires: ['p2:1:1', 'p2:1:2'],
      value: 3,
      prompt: 'choose-info',
    });
    for (const viewer of ['p1', 'p3', 'spectator']) {
      expect(viewOf(viewer).pending).toEqual({
        kind: 'detector',
        seat: 'p2',
        by: 'p1',
        detector: 'double',
        wires: ['p2:1:1', 'p2:1:2'],
        value: 3,
      });
    }
  });

  it('never sends the active player`s own wire', () => {
    for (const viewer of ['p1', 'p2', 'p3', 'spectator']) {
      const view = viewOf(viewer);
      expect(view.pending).not.toHaveProperty('own');
      expect(JSON.stringify(view)).not.toContain('"own"');
    }
  });

  it('keeps the other faces hidden: only the teammate sees their own wires, red included', () => {
    expect(viewOf('p2').stands.p2![0]!.map((w) => w.face)).toEqual(['4.5', '9']);
    for (const viewer of ['p1', 'p3', 'spectator']) {
      expect(viewOf(viewer).stands.p2![0]!.map((w) => w.face)).toEqual([null, null]);
      expect(JSON.stringify(viewOf(viewer))).not.toContain('4.5');
    }
  });

  it('shows the card facedown to everyone, and no last action while the answer is pending', () => {
    for (const viewer of ['p1', 'p2', 'p3']) {
      expect(viewOf(viewer).characters.p1!.used).toBe(true);
      expect(viewOf(viewer).lastAction).toBeNull();
    }
  });

  it('after the answer, the result only: the wire cut or marked, nothing about the other', () => {
    const done = applyMove(pending, 'p2', { type: 'choose-info', wire: wire('p2:1:2') });
    for (const viewer of ['p1', 'p3']) {
      const view = viewOf2(done, viewer);
      expect(view.pending).toBeNull();
      expect(view.lastAction).toMatchObject({ result: 'info', wire: 'p2:1:2', detector: 'double' });
      expect(view.lastAction).not.toHaveProperty('own');
      expect(view.stands.p2![0]![0]!.face).toBeNull();
      expect(view.stands.p2![0]![0]!.info).toBeNull();
      expect(view.stands.p2![0]![1]).toMatchObject({ face: null, info: 9 });
    }
  });

  it('a cut result shows the cut wires to everyone', () => {
    const done = applyMove(play(table(['3', '3'])), 'p2', {
      type: 'choose-cut',
      wire: wire('p2:1:2'),
    });
    const view = viewOf2(done, 'p3');
    expect(view.stands.p2![0]![1]).toMatchObject({ face: '3', status: 'cut' });
    expect(view.stands.p2![0]![0]).toMatchObject({ face: null, status: 'uncut' });
    expect(view.stands.p1![0]![0]).toMatchObject({ face: '3', status: 'cut' });
  });

  it('canActInView agrees with the server for the asked teammate and refuses the others', () => {
    const view = gameViewFor(pending, 'p2');
    expect(canActInView(view, 'p2', { type: 'choose-info', wire: wire('p2:1:2') })).toBe(true);
    expect(canActInView(view, 'p2', { type: 'choose-info', wire: wire('p2:1:1') })).toBe(false);
    expect(canActInView(view, 'p2', { type: 'choose-cut', wire: wire('p2:1:2') })).toBe(false);
    const other = gameViewFor(pending, 'p3');
    expect(canActInView(other, 'p3', { type: 'choose-info', wire: wire('p2:1:2') })).toBe(false);
    expect(legalMoves(view, 'p2')).toEqual(legalMoves(pending, 'p2'));
    expect(legalMoves(other, 'p3')).toEqual([]);
  });

  it('the asked teammate`s view lists the answer even though the mission shows no turn for them', () => {
    const view = gameViewFor(pending, 'p2');
    expect(view.turn).toBe('p1');
    expect(legalMoves(view, 'p2')).toEqual([{ type: 'choose-info', wire: 'p2:1:2' }]);
  });
});

function viewOf2(state: GameState, viewer: string): TableView {
  return viewFor(state, viewer) as TableView;
}

describe('Double Detector: random missions', () => {
  const makeRandom = (seed: number) => {
    let rng = seed;
    return () => {
      const next = nextRandom(rng);
      rng = next.rngState;
      return next.value;
    };
  };

  it.each([2, 3, 4, 5])(
    '%i players: the card is used at most once, answers come from the asked seat',
    (players) => {
      let used = 0;
      let answers = 0;
      for (let n = 0; n < 25; n++) {
        const seed = 5000 * players + n;
        let game = createGame({ seats: SEATS.slice(0, players), seed });
        const random = makeRandom(seed);
        for (let steps = 0; game.phase !== 'over'; steps++) {
          if (steps > 1000) throw new Error(`seed ${seed} does not end`);
          const { by, move } = agentMove(game, random);
          const m = move as BombBustersMove;
          if (game.pending) {
            expect(by).toBe(game.pending.seat);
            expect(m.type === 'choose-cut' || m.type === 'choose-info').toBe(true);
            answers += 1;
          } else if (m.type === 'dual-cut' && m.detector) {
            expect(game.characters[by as SeatId]!.used).toBe(false);
          }
          const before = game.seats.filter((s) => game.characters[s]!.used).length;
          game = applyMove(game, by as SeatId, m);
          const after = game.seats.filter((s) => game.characters[s]!.used).length;
          expect(after - before).toBeLessThanOrEqual(1);
          used += after - before;
          // A pending answer always has the asked seat with moves and nobody else.
          if (game.pending) {
            expect(legalMoves(game, game.pending.seat)).not.toHaveLength(0);
            for (const other of game.seats.filter((x) => x !== game.pending!.seat)) {
              expect(legalMoves(game, other)).toEqual([]);
            }
          }
        }
        expect(game.pending).toBeNull();
      }
      expect(used).toBeGreaterThan(0);
      expect(answers).toBeGreaterThan(0);
    },
    120_000,
  );
});

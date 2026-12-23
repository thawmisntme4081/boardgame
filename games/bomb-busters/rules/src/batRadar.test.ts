// Mission 18, "BAT-Helping-Hand" (Bomb Busters 07; Q55-Q58, Q68): General Radar on a revealed
// Number card each turn, the active expert indicates a seat who cuts that value, the turn passes
// to the left of the active expert, and only the current turn's answers are ever shown.
import { describe, expect, it } from 'vitest';
import { bombBusters } from './definition';
import { cutWires } from './equipment';
import { radarAnswers } from './equipmentEffects';
import { legalMoves } from './legal';
import type { BatRadarData, BatRadarSecret } from './missions/batRadar';
import type { BombBustersMove } from './moves';
import { built, deal, play, seatsFor, why } from './test-utils';
import type { Hands } from './test-utils';
import type { GameState, SeatId } from './types';
import { gameViewFor } from './views';

const RADAR = { id: 'general-radar', unlocked: true, used: false, usedBy: null } as const;
const indicate = (seat: SeatId): BombBustersMove => ({ type: 'indicate', seat });
const cut = (target: string, value: number, own: string, extra: object = {}): BombBustersMove =>
  ({ type: 'dual-cut', target, value, own, ...extra }) as never;

/** Every blue value has a wire on the table, so no Number card counts as already cut. */
const ALL = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];

/**
 * Mission 18 mid-game: `active` revealed `card` (General Radar answered for every stand), `deck`
 * and `discard` as given; the hands are the state's, the other values follow `ALL` in p3's hand.
 */
function radar(
  hands: Hands,
  {
    card,
    deck = [],
    discard = [],
    active = 'p1',
    indicated = null,
    removed = [],
  }: {
    card: number | null;
    deck?: number[];
    discard?: number[];
    active?: SeatId;
    indicated?: SeatId | null;
    removed?: number[];
  },
  patch: Partial<GameState> = {},
): GameState {
  const state = built('m18', hands, { equipment: [{ ...RADAR }], turn: active, ...patch });
  const answers = card === null ? null : radarAnswers(state, card);
  const data: BatRadarData = {
    active,
    card,
    answers,
    indicated,
    deck: deck.length,
    discard,
    removed,
  };
  const secret: BatRadarSecret = {
    deck,
    log: card === null ? [] : [{ seat: active, value: card, answers: answers! }],
  };
  state.missionData['bat-radar'] = data;
  state.missionSecret['bat-radar'] = secret;
  if (indicated) state.turn = indicated;
  return state;
}
const data = (state: GameState) => state.missionData['bat-radar']!;
const secret = (state: GameState) => state.missionSecret['bat-radar']!;

/** p1 and p2 hold 5s, p3 does not; every other value is on someone's stand. */
const hands: Hands = {
  p1: [['5', '1', '2', '3']],
  p2: [['5', '4', '6', '7']],
  p3: [['8', '9', '10', '11', '12']],
};

describe('the turn`s start', () => {
  it('reveals the top Number card and runs General Radar on it, at the deal for the Captain', () => {
    for (const players of [2, 3, 4, 5]) {
      for (let seed = 1; seed <= 12; seed++) {
        const game = deal('m18', players, seed);
        const view = data(game);
        expect(view.active).toBe(game.captain);
        expect(game.turn).toBe(game.captain);
        if (view.card === null) continue;
        // The radar's answer says, per seat and stand, whether it holds an uncut wire of it.
        expect(view.answers).toEqual(radarAnswers(game, view.card));
        expect(secret(game).log).toEqual([
          { seat: game.captain, value: view.card, answers: view.answers },
        ]);
        expect(secret(game).deck).toHaveLength(11);
        expect(view.deck).toBe(11);
      }
    }
  });

  it('has only General Radar on the board, faceup, never used up, no Info tokens at the start', () => {
    for (const players of [2, 3, 4, 5]) {
      const game = deal('m18', players, 2);
      expect(game.equipment).toEqual([RADAR]);
      expect(game.stands[game.captain]!.flat().every((slot) => slot.info === null)).toBe(true);
      expect(
        game.seats.every((seat) => game.stands[seat]!.flat().every((s) => s.info === null)),
      ).toBe(true);
      expect(game.phase).toBe('playing');
    }
  });

  it('reveals no card to an expert holding only red wires, who must reveal them', () => {
    const rest = ALL.filter((face) => !['1', '5'].includes(face));
    let state = radar(
      { p1: [['5', '1']], p2: [['3.5']], p3: [['5', ...rest]] },
      { card: 5, deck: [7, 8], active: 'p1', indicated: 'p3' },
    );
    state = play(state, 'p3', cut('p1:1:1', 5, 'p3:1:1'));
    // The turn went to p2, who holds only a red wire: the old card is discarded, none revealed.
    expect(state.turn).toBe('p2');
    expect(data(state)).toMatchObject({ active: 'p2', card: null, answers: null, discard: [5] });
    expect(secret(state).deck).toEqual([7, 8]);
    expect(why(state, 'p2', indicate('p3'))).toBe('must-reveal-red');
    expect(why(state, 'p2', { type: 'reveal-red' })).toBe('ok');
    state = play(state, 'p2', { type: 'reveal-red' });
    expect(state.stands.p2![0]![0]!.status).toBe('revealed');
    // The turn goes on to the left of p2, and a card is revealed for p3.
    expect(state.turn).toBe('p3');
    expect(data(state).card).toBe(7);
  });
});

describe('General Radar is run by the game (Q68)', () => {
  it('refuses `use-equipment` of General Radar from any seat, whatever the value', () => {
    const state = radar(hands, { card: 5, deck: [7] });
    for (const seat of ['p1', 'p2', 'p3'] as const) {
      for (const value of [5, 8]) {
        expect(
          why(state, seat, { type: 'use-equipment', card: 'general-radar', params: { value } }),
        ).toBe('radar-automatic');
      }
      expect(legalMoves(state, seat).some((m) => m.type === 'use-equipment')).toBe(false);
    }
  });

  it('is never used up, whatever happens during the turn', () => {
    let state = radar(hands, { card: 5, deck: [7, 8] });
    state = play(state, 'p1', indicate('p2'));
    state = play(state, 'p2', cut('p1:1:1', 5, 'p2:1:1'));
    expect(state.equipment).toEqual([RADAR]);
  });
});

describe('indicate', () => {
  it('lets only the active expert indicate, a seat the radar says holds the value', () => {
    const state = radar(hands, { card: 5, deck: [7] });
    expect(why(state, 'p2', indicate('p1'))).toBe('not-your-turn');
    expect(why(state, 'p1', indicate('p3'))).toBe('cannot-cut-value');
    expect(why(state, 'p1', indicate('p4'))).toBe('bad-seat');
    expect(why(state, 'p1', indicate('p2'))).toBe('ok');
    // The active expert may indicate themselves.
    expect(why(state, 'p1', indicate('p1'))).toBe('ok');
    const listed = legalMoves(state, 'p1').filter((m) => m.type === 'indicate');
    expect(listed.map((m) => (m as { seat: SeatId }).seat).sort()).toEqual(['p1', 'p2']);
    // Legal moves of a view are the same.
    expect(legalMoves(gameViewFor(state, 'p1'), 'p1')).toEqual(legalMoves(state, 'p1'));
  });

  it('makes the indicated seat the turn`s seat and the actor, and only once', () => {
    let state = radar(hands, { card: 5, deck: [7] });
    expect(bombBusters.actors(state)).toEqual([{ seat: 'p1', kind: 'turn' }]);
    state = play(state, 'p1', indicate('p2'));
    expect(state.turn).toBe('p2');
    expect(data(state)).toMatchObject({ active: 'p1', indicated: 'p2' });
    expect(bombBusters.actors(state)).toEqual([{ seat: 'p2', kind: 'turn' }]);
    expect(why(state, 'p1', indicate('p2'))).toBe('not-your-turn');
    expect(why(state, 'p2', indicate('p2'))).toBe('not-your-turn');
  });

  it('refuses a second indication by an active expert who indicated themselves', () => {
    const self = play(radar(hands, { card: 5, deck: [7] }), 'p1', indicate('p1'));
    expect(self.turn).toBe('p1');
    expect(why(self, 'p1', indicate('p2'))).toBe('already-indicated');
    // And their cut is then restricted to the card's value too.
    expect(why(self, 'p1', cut('p2:1:2', 4, 'p1:1:1'))).toBe('must-cut-value');
  });

  it('refuses every cut of the active expert before they indicate', () => {
    const state = radar(hands, { card: 5, deck: [7] });
    expect(why(state, 'p1', cut('p2:1:1', 5, 'p1:1:1'))).toBe('indicate-first');
    expect(why(state, 'p1', { type: 'solo-cut', value: 1 })).toBe('indicate-first');
    expect(why(state, 'p1', { type: 'reveal-red' })).toBe('indicate-first');
  });

  it('refuses to indicate when no card was revealed (the expert holds only red wires)', () => {
    const red = radar({ p1: [['3.5']], p2: [['5']], p3: [['5', '6']] }, { card: null });
    expect(data(red).answers).toBeNull();
    expect(why(red, 'p1', indicate('p2'))).toBe('must-reveal-red');
    expect(why(red, 'p1', { type: 'reveal-red' })).toBe('ok');
    expect(legalMoves(red, 'p1').some((m) => m.type === 'indicate')).toBe(false);
  });
});

describe('the indicated seat cuts the card`s value only', () => {
  const indicated = () => radar(hands, { card: 5, deck: [7, 8], indicated: 'p2' });

  it('may make a Dual Cut naming it at any teammate`s wire, even one that does not match', () => {
    expect(why(indicated(), 'p2', cut('p1:1:1', 5, 'p2:1:1'))).toBe('ok');
    const failed = play(indicated(), 'p2', cut('p3:1:1', 5, 'p2:1:1'));
    // A failed cut is as usual: the dial moves and the wire gets its Info token.
    expect(failed.dial).toBe(indicated().dial + 1);
    expect(failed.stands.p3![0]![0]!.info).toBe(8);
  });

  it('may use the Double Detector naming the value', () => {
    const pointed = play(
      indicated(),
      'p2',
      cut('p1:1:2', 5, 'p2:1:1', { detector: 'double', second: 'p1:1:3' }),
    );
    expect(pointed.characters.p2!.used).toBe(true);
    expect(pointed.pending).toMatchObject({ seat: 'p1', prompt: 'choose-info' });
  });

  it('may make a Solo Cut of it when every remaining wire is theirs', () => {
    const solo = radar(
      {
        p1: [['5', '5', '1']],
        p2: [['5x', '5x', '2']],
        p3: ALL.slice(2)
          .map((f) => [f])
          .flat().length
          ? [ALL.slice(2)]
          : [[]],
      },
      { card: 5, deck: [], indicated: 'p1' },
    );
    expect(why(solo, 'p1', { type: 'solo-cut', value: 5 })).toBe('ok');
  });

  it('refuses any other value, Reveal Red, and an X or Y Ray second value', () => {
    const state = indicated();
    expect(why(state, 'p2', cut('p1:1:2', 4, 'p2:1:2'))).toBe('must-cut-value');
    expect(why(state, 'p2', { type: 'solo-cut', value: 4 })).toBe('must-cut-value');
    expect(why(state, 'p2', { type: 'reveal-red' })).toBe('must-cut-value');
    const withRay = radar(
      hands,
      { card: 5, deck: [7], indicated: 'p2' },
      {
        equipment: [RADAR, { id: 'x-or-y-ray', unlocked: true, used: false, usedBy: null }],
      },
    );
    expect(
      why(withRay, 'p2', cut('p1:1:1', 5, 'p2:1:1', { ray: { value: 4, own: 'p2:1:2' } })),
    ).toBe('must-cut-value');
  });

  it('refuses the active expert`s cut once another seat holds the turn', () => {
    expect(why(indicated(), 'p1', cut('p2:1:1', 5, 'p1:1:1'))).toBe('not-your-turn');
  });

  it('a pointed red wire explodes the bomb as usual', () => {
    const state = radar(
      { p1: [['5', '3.5']], p2: [['5', '1']], p3: [['3', ...ALL.slice(5)]] },
      { card: 5, deck: [7], indicated: 'p2' },
    );
    const boom = play(state, 'p2', cut('p1:1:2', 5, 'p2:1:1'));
    expect(boom.ended).toEqual({ won: false, reason: 'red-wire' });
  });
});

describe('the turn passes to the left of the active expert', () => {
  it('not of the indicated seat: p1 active, p3 indicated, the next turn is p2`s', () => {
    const state = radar(
      { p1: [['1', '2']], p2: [['3', '4', '5']], p3: [['5', '6', ...ALL.slice(6)]] },
      { card: 5, deck: [7, 8, 9], indicated: 'p3' },
    );
    const next = play(state, 'p3', cut('p2:1:3', 5, 'p3:1:1'));
    expect(next.turn).toBe('p2');
    expect(data(next)).toMatchObject({ active: 'p2', indicated: null });
    expect(next.phase).toBe('playing');
  });

  it('skips experts with no wire left', () => {
    const state = radar(
      { p1: [['5', '1']], p2: [['1x', '2x']], p3: [['5', '6']] },
      { card: 5, deck: [7, 8], active: 'p1', indicated: 'p3' },
    );
    const next = play(state, 'p3', cut('p1:1:1', 5, 'p3:1:1'));
    expect(next.turn).toBe('p3');
    expect(data(next).active).toBe('p3');
  });

  it('goes back to the active expert when nobody else holds a wire', () => {
    const others = ALL.filter((face) => !['1', '5'].includes(face));
    const state = radar(
      {
        p1: [['5', '5', '1', ...others]],
        p2: [['5x', '5x']],
        p3: [others.map((face) => `${face}x`)],
      },
      { card: 5, deck: [3, 4], active: 'p1', indicated: 'p1' },
    );
    expect(why(state, 'p1', { type: 'solo-cut', value: 5 })).toBe('ok');
    const next = play(state, 'p1', { type: 'solo-cut', value: 5 });
    expect(next.turn).toBe('p1');
    expect(data(next)).toMatchObject({ active: 'p1', card: 3, removed: [5], indicated: null });
  });

  it('a whole 3-player game: every turn is a radar card, an indication and one cut of its value', () => {
    for (let seed = 1; seed <= 6; seed++) {
      let state = deal('m18', 3, seed);
      let turns = 0;
      while (state.phase === 'playing' && turns < 80) {
        const { active, card } = data(state);
        if (card !== null) {
          const options = legalMoves(state, active!).filter((m) => m.type === 'indicate');
          expect(options.length).toBeGreaterThan(0);
          state = play(state, active!, options[0]!);
          expect(data(state).indicated).toBe(state.turn);
        }
        const seat = state.turn!;
        const moves = legalMoves(gameViewFor(state, seat), seat).filter(
          (m) => m.type === 'dual-cut' || m.type === 'solo-cut' || m.type === 'reveal-red',
        );
        expect(moves.length).toBeGreaterThan(0);
        if (card !== null) {
          for (const move of moves) {
            expect(move.type === 'reveal-red' ? card : move.value, JSON.stringify(move)).toBe(card);
          }
        }
        state = play(state, seat, moves[0]!);
        while (state.pending) {
          const by = state.pending.seat;
          state = play(state, by, legalMoves(gameViewFor(state, by), by)[0]!);
        }
        turns += 1;
      }
      expect(turns).toBeGreaterThan(0);
    }
  });
});

describe('the Number deck', () => {
  it('discards the card after the turn when it still has uncut wires, faceup', () => {
    let state = radar(hands, { card: 5, deck: [7, 8], indicated: 'p2' });
    state = play(state, 'p2', cut('p1:1:1', 5, 'p2:1:1'));
    // Next turn (p2): the 5 has 2 wires left, so it is on the discard pile; a new card is revealed.
    expect(data(state).discard).toEqual([5]);
    expect(data(state).card).toBe(7);
    expect(secret(state).deck).toEqual([8]);
    expect(data(state).deck).toBe(1);
    expect(data(state).removed).toEqual([]);
  });

  it('removes a card for good the moment its 4 wires are cut, whatever cut did it', () => {
    const all5: Hands = {
      p1: [['5', '5', '1', '2', '3', '4']],
      p2: [['5x', '5x', '6', '7', '8', '9']],
      p3: [['10', '11', '12']],
    };
    let state = radar(all5, { card: 5, deck: [6, 7], indicated: 'p1' });
    state = play(state, 'p1', { type: 'solo-cut', value: 5 });
    expect(data(state).removed).toEqual([5]);
    // The next turn does not put it on the discard pile.
    expect(data(state).discard).toEqual([]);
    expect(data(state).card).toBe(6);
  });

  it('removes a card from the deck, the discard pile and the table the moment its wires are cut', () => {
    // 7 lies in the deck, 8 on the discard pile, 9 is the card on the table: all their wires get cut.
    const faces = (value: string) => [value, value, `${value}x`, `${value}x`];
    const state = radar(
      {
        p1: [[...faces('7'), ...faces('8'), ...faces('9'), '1']],
        p2: [ALL.filter((face) => !['7', '8', '9'].includes(face))],
      },
      { card: 9, deck: [6, 7], discard: [8], active: 'p2' },
    );
    const played = structuredClone(state);
    const uncut = ['p1:1:1', 'p1:1:2', 'p1:1:5', 'p1:1:6', 'p1:1:9', 'p1:1:10'] as const;
    cutWires(played, uncut as never);
    expect(data(played).removed).toEqual([7, 8, 9]);
    expect(secret(played).deck).toEqual([6]);
    expect(data(played)).toMatchObject({ deck: 1, discard: [], card: 9 });
  });

  it('reshuffles the discard pile into a new deck when the deck is empty, seeded', () => {
    const run = () => {
      let state = radar(hands, { card: 5, deck: [], discard: [2, 6, 9], indicated: 'p2' });
      state = play(state, 'p2', cut('p1:1:1', 5, 'p2:1:1'));
      return state;
    };
    const state = run();
    // The 5 was discarded too (2 wires left), the deck was empty: the pile was shuffled and drawn.
    const pile = [2, 6, 9, 5];
    expect(pile).toContain(data(state).card);
    expect(secret(state).deck).toHaveLength(pile.length - 1);
    expect([data(state).card, ...secret(state).deck].sort()).toEqual([...pile].sort());
    expect(data(state).discard).toEqual([]);
    // The same position gives the same new deck.
    expect(run()).toEqual(state);
    expect(state.rngState).not.toBe(radar(hands, { card: 5 }).rngState);
  });
});

describe('only the current turn`s answers are in a view (Q58)', () => {
  it('sends the current card and its answers, never the older ones nor the deck`s order', () => {
    let state = deal('m18', 3, 4);
    const earlier: unknown[] = [];
    for (let turn = 0; turn < 4 && state.phase === 'playing'; turn++) {
      const mine = data(state);
      if (mine.card !== null) earlier.push(mine.answers);
      for (const seat of seatsFor(3)) {
        const view = gameViewFor(state, seat).missionData['bat-radar']!;
        expect(Object.keys(view).sort()).toEqual(
          ['active', 'answers', 'card', 'deck', 'discard', 'indicated', 'removed'].sort(),
        );
        expect(view.answers).toEqual(mine.answers);
        expect(view.deck).toBe(secret(state).deck.length);
        const json = JSON.stringify(gameViewFor(state, seat));
        expect(json).not.toContain('"log"');
        expect(json).not.toContain('missionSecret');
      }
      if (mine.card !== null) {
        const options = legalMoves(state, mine.active!).filter((m) => m.type === 'indicate');
        state = play(state, mine.active!, options[0]!);
      }
      const seat = state.turn!;
      const move = legalMoves(gameViewFor(state, seat), seat).find(
        (m) => m.type === 'dual-cut' || m.type === 'solo-cut' || m.type === 'reveal-red',
      )!;
      state = play(state, seat, move);
      while (state.pending) {
        const by = state.pending.seat;
        state = play(state, by, legalMoves(gameViewFor(state, by), by)[0]!);
      }
    }
    // Every turn's answers were kept for replay in the state, in order.
    expect(secret(state).log.length).toBeGreaterThanOrEqual(earlier.length);
    const log = secret(state).log.map((run) => run.answers);
    expect(log.slice(0, earlier.length)).toEqual(earlier);
  });

  it('never puts the radar log in `equipmentLog` either', () => {
    const state = radar(hands, { card: 5, deck: [7] });
    expect(state.equipmentLog).toEqual([]);
    const next = play(play(state, 'p1', indicate('p2')), 'p2', cut('p1:1:1', 5, 'p2:1:1'));
    expect(next.equipmentLog).toEqual([]);
  });
});

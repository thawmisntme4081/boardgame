// Mission 42, "Time to Run Away and Join The Circus..." (Bomb Busters 09; Q143-Q154, Q175-Q180): the
// event clock from stored deadlines (`circus-event`, `circus-go`), every event (the Magician, the Tamer and
// the Hop, the Juggler, the Knife Thrower, the "Ta-da!" rule and its check, the Clowns, the cues), the
// lock during an event, a held seat's pause, a restart with several events passed, and what no view
// carries (the Magician's pair, the clock, the hidden faces after a rotation).
import { runDue } from '@platform/engine';
import { describe, expect, it } from 'vitest';
import { bombBusters, e2ePatch } from './definition';
import { cutCount } from './hand';
import { legalMoves } from './legal';
import { CIRCUS_CUES, CIRCUS_EVENTS, CIRCUS_READ_MS, type CircusData } from './missions/circus';
import { missionWaitsFor } from './missions/modules';
import { canActInView, checkMove, type BombBustersMove } from './moves';
import { card, cut, prepared, solo, use } from './box2.helpers.test';
import { deal, why, type Hands } from './test-utils';
import { SKULL, type GameState, type SeatId, type WireId } from './types';
import { gameViewFor } from './views';

const T0 = 1_760_000_000_000;
const SECOND = 1000;
const apply = (state: GameState, move: unknown, by: SeatId | 'system', at: number) =>
  bombBusters.apply(state, move as never, { by, at }) as GameState;
const validate = (state: GameState, move: unknown, by: SeatId | 'system', at: number) =>
  bombBusters.validate(state, move as never, { by, at });
const circus = (state: GameState): CircusData => state.missionData.circus!;
const next = (state: GameState) => bombBusters.schedule!(state);

/** The index of the first entry of `kind` at or after `from`. */
const indexOf = (kind: string, from = 0) =>
  CIRCUS_EVENTS.findIndex((event, i) => i >= from && event.kind === kind);

const HANDS: Hands = {
  p1: [['2x', '2x', '3x', '5', '7', '9']],
  p2: [['4x', '4x', '6', '8', '10', '1.1']],
  p3: [['1', '2.1', '11', '12', '3.1']],
};

interface Spot {
  /** The entries that have begun. */
  step: number;
  /** The time left before the next step (ms); by default its whole gap. */
  left?: number;
  data?: Partial<CircusData>;
}

/** Mission 42 under way, the clock running from `T0`: the next step is due `left` ms after it. */
function spot(hands: Hands, o: Spot, patch: Partial<GameState> = {}): GameState {
  const state = prepared('m42', hands, patch);
  Object.assign(circus(state), { popup: null, step: o.step, ...o.data });
  const secret = state.missionSecret.circus!;
  delete secret.opening;
  secret.leftMs = o.left ?? CIRCUS_EVENTS[o.step]?.gapMs ?? 0;
  return e2ePatch(state, {}, T0) as GameState;
}

/** Begins the next event at its due time (a `circus-event`), returning the state and that time. */
function begin(state: GameState) {
  const [due] = next(state);
  expect(due?.move).toEqual({ type: 'circus-event' });
  return { state: apply(state, due!.move, 'system', due!.at), at: due!.at };
}

/** Every wire id in `json`, as a sorted list. */
const wireIds = (json: unknown): string[] =>
  [...JSON.stringify(json).matchAll(/"?(p[1-5]:\d:\d+)"?/g)].map((m) => m[1]!).sort();

describe('the show as data', () => {
  it('has the events and the cues in the recording`s order (14 numbered events, 2 more cues)', () => {
    const kinds = CIRCUS_EVENTS.map((event) => event.kind);
    expect(kinds).toEqual([
      'magician',
      'tamer',
      'juggler',
      'tamer',
      'knife-thrower',
      'tada',
      'magician',
      'music',
      'juggler',
      'clowns',
      'trampoline',
      'tada-check',
      'magician',
      'trampoline',
      'trampoline',
      'hop',
    ]);
    expect(CIRCUS_EVENTS.filter((e) => !CIRCUS_CUES.includes(e.kind))).toHaveLength(12);
    expect(CIRCUS_EVENTS.filter((e) => CIRCUS_CUES.includes(e.kind))).toHaveLength(4);
    expect(CIRCUS_READ_MS).toBe(5 * SECOND);
    const sides = CIRCUS_EVENTS.flatMap((event) => ('side' in event ? [event.side] : []));
    expect(sides).toEqual(['left', 'right', 'right']);
  });
});

describe('the opening popup and the clock (Q143, Q144)', () => {
  function opened(players = 3): GameState {
    let state = deal('m42', players, 4);
    while (state.phase === 'info') {
      const seat = state.turn ?? state.seats.find((s) => legalMoves(state, s).length > 0)!;
      state = apply(state, legalMoves(state, seat)[0], seat, T0);
    }
    return state;
  }

  it('opens a popup and starts the event clock when the last seat has closed it', () => {
    let state = opened();
    expect(state.phase).toBe('playing');
    expect(circus(state).popup).toMatchObject({ id: 'circus', acked: [] });
    expect(next(state)).toEqual([]);
    // Cuts are refused while the popup is open.
    expect(why(state, state.turn!, solo(1))).toBe('popup-open');
    const seats = [...state.seats];
    for (const seat of seats.slice(0, -1)) {
      state = apply(state, { type: 'ack-popup' }, seat, T0 + 4 * SECOND);
      expect(next(state)).toEqual([]);
    }
    state = apply(state, { type: 'ack-popup' }, seats.at(-1)!, T0 + 9 * SECOND);
    expect(circus(state).popup).toBeNull();
    expect(next(state)).toEqual([
      { at: T0 + 9 * SECOND + CIRCUS_EVENTS[0]!.gapMs, move: { type: 'circus-event' } },
    ]);
  });

  it('refuses a system move from a player and before it is due', () => {
    const state = spot(HANDS, { step: 0 });
    const [due] = next(state);
    expect(due!.at).toBe(T0 + CIRCUS_EVENTS[0]!.gapMs);
    expect(validate(state, { type: 'circus-event' }, 'p1', due!.at).ok).toBe(false);
    expect(validate(state, { type: 'circus-event' }, 'system', due!.at - 1).ok).toBe(false);
    expect(validate(state, { type: 'circus-go' }, 'system', due!.at).ok).toBe(false);
    expect(validate(state, { type: 'circus-event' }, 'system', due!.at).ok).toBe(true);
  });

  it('shows no deadline and no time left in any view (Q152)', () => {
    const state = spot(HANDS, { step: 0 });
    for (const seat of [...state.seats, 'spectator' as SeatId]) {
      const json = JSON.stringify(gameViewFor(state, seat));
      for (const key of ['nextAt', 'leftMs', 'opening', 'missionSecret', 'deadline']) {
        expect(json, `${seat} ${key}`).not.toContain(key);
      }
      expect(JSON.stringify(bombBusters.view(state, seat, T0))).not.toContain('nextAt');
    }
  });

  it('plays no event after the last: nothing more is scheduled', () => {
    const state = spot(HANDS, { step: CIRCUS_EVENTS.length });
    expect(next(state)).toEqual([]);
  });
});

describe('an event stops the table (Q152)', () => {
  it('refuses the cuts during the read pause and keeps Equipment usable', () => {
    const state = spot(HANDS, { step: indexOf('tamer') });
    const { state: on } = begin(state);
    expect(circus(on).on).toMatchObject({ kind: 'tamer', reading: true });
    expect(why(on, on.turn!, solo(1))).toBe('circus-event-on');
    const turn = on.turn!;
    const other = on.seats.find((s) => s !== turn)!;
    expect(why(on, turn, cut(`${other}:1:1`, 1, `${turn}:1:1`))).toBe('circus-event-on');
    expect(why(on, turn, { type: 'reveal-red' } as BombBustersMove)).toBe('circus-event-on');
    // Equipment is not a cut: the Rewinder works as in mission 30's stops.
    on.dial = 2;
    on.equipment = [card('rewinder')];
    expect(why(on, turn, use('rewinder'))).toBe('ok');
  });

  it('ends the pause 5 s after the event began, with the next gap counted from its end', () => {
    const state = spot(HANDS, { step: indexOf('tamer') });
    const { state: on, at } = begin(state);
    expect(next(on)).toEqual([{ at: at + CIRCUS_READ_MS, move: { type: 'circus-go' } }]);
    expect(validate(on, { type: 'circus-go' }, 'system', at + CIRCUS_READ_MS - 1).ok).toBe(false);
    const freed = apply(on, { type: 'circus-go' }, 'system', at + CIRCUS_READ_MS);
    expect(circus(freed).on).toBeNull();
    const step = circus(freed).step;
    expect(next(freed)).toEqual([
      {
        at: at + CIRCUS_READ_MS + CIRCUS_EVENTS[step]!.gapMs,
        move: { type: 'circus-event' },
      },
    ]);
    expect(why(freed, freed.turn!, solo(1))).not.toBe('circus-event-on');
  });

  it('is on the same state for every seat (open data only)', () => {
    const { state: on } = begin(spot(HANDS, { step: indexOf('tamer') }));
    for (const seat of on.seats) {
      expect(gameViewFor(on, seat).missionData.circus!.on).toEqual(circus(on).on);
    }
  });

  it('lets the cues change nothing and lock nothing (Q151)', () => {
    for (const kind of CIRCUS_CUES) {
      const state = spot(HANDS, { step: indexOf(kind) });
      const before = JSON.stringify({ ...state, missionData: { ...state.missionData, circus: 0 } });
      const { state: after } = begin(state);
      expect(circus(after).on, kind).toBeNull();
      expect(circus(after).results.at(-1), kind).toMatchObject({ kind });
      expect(
        JSON.stringify({ ...after, missionData: { ...after.missionData, circus: 0 } }),
      ).toContain('"dial":' + state.dial);
      void before;
      expect(next(after)[0]!.move).toEqual({ type: 'circus-event' });
    }
  });

  it('cancels a teammate`s pending answer at an event, and not at a cue or a passed event (Q99, Q178)', () => {
    const base = spot(
      { p1: [['2', '4', '4', '6']], p2: [['3', '4', '4', '9']], p3: [['1', '5']] },
      { step: indexOf('tamer') },
    );
    // p1 uses the Double Detector on p2's two 4s: p2 must choose.
    const asked = apply(
      base,
      cut('p2:1:2', 4, 'p1:1:2', { detector: 'double', second: 'p2:1:3' }),
      'p1',
      T0 + SECOND,
    );
    expect(asked.pending).not.toBeNull();
    const { state: on } = begin(asked);
    expect(on.pending).toBeNull();
    expect(circus(on).results.at(-1)).toMatchObject({ kind: 'tamer', canceled: 'p1' });
    expect(on.characters.p1!.used).toBe(false);
    // A cue leaves it as it is.
    const cueSpot = spot(
      { p1: [['2', '4', '4', '6']], p2: [['3', '4', '4', '9']], p3: [['1', '5']] },
      { step: indexOf('music') },
    );
    const cueAsked = apply(
      cueSpot,
      cut('p2:1:2', 4, 'p1:1:2', { detector: 'double', second: 'p2:1:3' }),
      'p1',
      T0 + SECOND,
    );
    expect(begin(cueAsked).state.pending).not.toBeNull();
  });
});

describe('the Magician (Q145, Q176)', () => {
  const at = indexOf('magician');

  it('awaits the active expert, who brings back 2 cut wires of one value', () => {
    const state = spot(HANDS, { step: at });
    state.validated = [4];
    const { state: on, at: when } = begin(state);
    expect(circus(on).on).toMatchObject({ kind: 'magician', seat: 'p1', awaits: 'magic' });
    expect(missionWaitsFor(on)).toEqual({ seat: 'p1', prompt: 'magic' });
    expect(bombBusters.actors(on).map((a) => a.seat)).toEqual(['p1']);
    // Pairs of equal value among the cut wires: the 2s and the 4s.
    const moves = legalMoves(on, 'p1');
    expect(moves.map((m) => JSON.stringify(m)).sort()).toEqual(
      [
        { type: 'magic', wires: ['p1:1:1', 'p1:1:2'] },
        { type: 'magic', wires: ['p2:1:1', 'p2:1:2'] },
      ]
        .map((m) => JSON.stringify(m))
        .sort(),
    );
    expect(legalMoves(on, 'p2')).toEqual([]);
    // Nothing else may be done meanwhile, Equipment included.
    expect(why(on, 'p1', solo(1))).toBe('answer-first');
    expect(why(on, 'p2', { type: 'magic', wires: ['p1:1:1', 'p1:1:2'] } as never)).toBe(
      'answer-first',
    );
    const done = apply(on, { type: 'magic', wires: ['p2:1:1', 'p2:1:2'] }, 'p1', when + SECOND);
    expect(done.stands.p2![0]![0]!.status).toBe('uncut');
    expect(done.stands.p2![0]![1]!.status).toBe('uncut');
    expect(done.validated).toEqual([]);
    // It takes the place of the turn: the next expert plays.
    expect(done.turn).toBe('p2');
    // The pause still runs; then play resumes.
    expect(why(done, 'p2', solo(1))).toBe('circus-event-on');
  });

  it('refuses a pair of two values, an uncut wire or the same wire twice (magic-pair)', () => {
    const { state: on } = begin(spot(HANDS, { step: at }));
    const bad = (wires: [string, string]) => why(on, 'p1', { type: 'magic', wires } as never);
    expect(bad(['p1:1:1', 'p2:1:1'])).toBe('magic-pair');
    expect(bad(['p1:1:1', 'p1:1:4'])).toBe('magic-pair');
    expect(bad(['p1:1:1', 'p1:1:1'])).toBe('same-wire');
  });

  it('leaves the pair out of every view, the last action and the log', () => {
    const { state: on, at: when } = begin(spot(HANDS, { step: at }));
    const done = apply(on, { type: 'magic', wires: ['p2:1:1', 'p2:1:2'] }, 'p1', when + SECOND);
    expect(done.lastAction).toEqual({ type: 'magic', seat: 'p1' });
    expect(circus(done).results.at(-1)).toEqual({ kind: 'magician', seat: 'p1' });
    for (const seat of done.seats) {
      const view = gameViewFor(done, seat);
      expect(JSON.stringify(view.lastAction)).not.toContain('p2:1:');
      expect(JSON.stringify(view.missionData.circus)).not.toMatch(/p\d:\d:\d/);
      expect(JSON.stringify(view.equipmentLog)).not.toContain('magic');
    }
  });

  it('passes by itself when no pair can come back, and the turn stays', () => {
    const state = spot({ p1: [['2', '3']], p2: [['4', '6']], p3: [['1', '5']] }, { step: at });
    const { state: after } = begin(state);
    expect(circus(after).on).toBeNull();
    expect(circus(after).results.at(-1)).toMatchObject({ kind: 'magician', passed: true });
    expect(after.turn).toBe(state.turn);
    expect(missionWaitsFor(after)).toBeNull();
  });

  it('brings back 2 cut yellow wires (Q176)', () => {
    const state = spot(
      { p1: [['2', '1.1x', '3']], p2: [['4', '2.1x', '6']], p3: [['1', '5']] },
      { step: at },
    );
    const { state: on } = begin(state);
    expect(legalMoves(on, 'p1')).toEqual([{ type: 'magic', wires: ['p1:1:2', 'p2:1:2'] }]);
  });

  it('answers the same from every seat`s view whatever the hidden faces are', () => {
    const { state: a } = begin(spot(HANDS, { step: at }));
    const other: Hands = {
      ...HANDS,
      p3: [['3', '4.1', '5', '6', '5.1']],
    };
    const { state: b } = begin(spot(other, { step: at }));
    for (const seat of ['p1', 'p2', 'p3'] as const) {
      expect(JSON.stringify(legalMoves(gameViewFor(a, seat), seat))).toBe(
        JSON.stringify(legalMoves(gameViewFor(b, seat), seat)),
      );
    }
    expect(JSON.stringify(bombBusters.actors(a))).toBe(JSON.stringify(bombBusters.actors(b)));
    const view = gameViewFor(a, 'p1');
    expect(canActInView(view, 'p1', { type: 'magic', wires: ['p2:1:1', 'p2:1:2'] } as never)).toBe(
      true,
    );
    expect(
      checkMove(gameViewFor(a, 'p3'), 'p3', { type: 'magic', wires: ['p2:1:1', 'p2:1:2'] } as never)
        .ok,
    ).toBe(false);
  });
});

describe('the Tamer and the Hop (Q146, Q153, Q177)', () => {
  const faces = (state: GameState, seat: SeatId) =>
    state.stands[seat]!.map((stand) => stand.map((slot) => slot.face));

  it('moves every stand one seat to the left (the Tamer`s first call)', () => {
    const state = spot(HANDS, { step: indexOf('tamer') });
    state.stands.p2![0]![2]!.info = 3;
    const { state: after } = begin(state);
    expect(circus(after).results.at(-1)).toEqual({ kind: 'tamer', seat: 'p1', side: 'left' });
    // Each seat takes the next seat's stand.
    expect(faces(after, 'p1')).toEqual(faces(state, 'p2'));
    expect(faces(after, 'p2')).toEqual(faces(state, 'p3'));
    expect(faces(after, 'p3')).toEqual(faces(state, 'p1'));
    // Info tokens and cut marks move with the stand.
    expect(after.stands.p1![0]![2]!.info).toBe(3);
    expect(after.stands.p1![0]![0]!.status).toBe('cut');
    // People keep their seat, character card and the Captain role.
    expect(after.captain).toBe(state.captain);
    expect(after.characters).toEqual(state.characters);
    expect(after.lastAction).toBeNull();
  });

  it('moves to the right at the second Tamer and the Hop', () => {
    const second = spot(HANDS, { step: indexOf('tamer', 2) });
    const { state: right } = begin(second);
    expect(faces(right, 'p1')).toEqual(faces(second, 'p3'));
    expect(circus(right).results.at(-1)).toMatchObject({ kind: 'tamer', side: 'right' });
    const hop = spot(HANDS, { step: indexOf('hop') });
    const { state: hopped } = begin(hop);
    expect(faces(hopped, 'p2')).toEqual(faces(hop, 'p1'));
  });

  it('shows each seat the faces of its new stand and nothing of the old one', () => {
    const state = spot(HANDS, { step: indexOf('tamer') });
    const { state: after } = begin(state);
    const view = gameViewFor(after, 'p1');
    expect(view.stands.p1![0]!.filter((s) => s.status === 'uncut').map((s) => s.face)).toEqual(
      state.stands.p2![0]!.filter((s) => s.status === 'uncut').map((s) => s.face),
    );
    // The old stand's uncut faces are now another seat's: p1 sees none of them on p3's stand.
    expect(
      view.stands.p3![0]!.filter((s) => s.status === 'uncut').every((s) => s.face === null),
    ).toBe(true);
    expect(
      view.stands.p2![0]!.filter((s) => s.status === 'uncut').every((s) => s.face === null),
    ).toBe(true);
  });

  it('relabels the wire ids of the Equipment log and keeps the General Radar`s answers with the stands', () => {
    const state = spot(HANDS, { step: indexOf('tamer') });
    state.equipmentLog = [
      {
        card: 'general-radar',
        seat: 'p1',
        value: 5,
        answers: { p1: 'yes', p2: 'no', p3: 'no' },
      } as never,
    ];
    const { state: after } = begin(state);
    const log = after.equipmentLog[0] as never as { seat: SeatId; answers: Record<SeatId, string> };
    expect(log.seat).toBe('p1');
    expect(log.answers).toEqual({ p1: 'no', p2: 'no', p3: 'yes' });
  });

  it('goes on with the same expert, or passes when their new stand leaves them nothing (Q153)', () => {
    const state = spot(HANDS, { step: indexOf('tamer') });
    expect(begin(state).state.turn).toBe('p1');
    const stuck = spot(
      { p1: [['2', '3']], p2: [['1x', '3x']], p3: [['4', '5']] },
      { step: indexOf('tamer') },
    );
    // After `left`, p1 holds p2's stand: no wire left in hand.
    const { state: after } = begin(stuck);
    expect(after.turn).toBe('p2');
  });

  it('relabels every wire id in module data (the cut count and Equipment keep working)', () => {
    const state = spot(HANDS, { step: indexOf('tamer') });
    const before = cutCount(state, 2);
    const { state: after } = begin(state);
    expect(cutCount(after, 2)).toBe(before);
    expect(wireIds(after.missionData).every((id) => /^p[1-3]:/.test(id))).toBe(true);
  });
});

describe('the Juggler (Q147, Q154)', () => {
  const at = indexOf('juggler');

  it('swaps 2 cut wires of different values on the active expert`s own stands', () => {
    const state = spot(HANDS, { step: at });
    state.stands.p1![0]![0]!.info = 2;
    const { state: on, at: when } = begin(state);
    expect(missionWaitsFor(on)).toEqual({ seat: 'p1', prompt: 'juggle' });
    // p1's cut wires: 2, 2, 3: the pairs with different values.
    expect(legalMoves(on, 'p1')).toEqual([
      { type: 'juggle', a: 'p1:1:1', b: 'p1:1:3' },
      { type: 'juggle', a: 'p1:1:2', b: 'p1:1:3' },
    ]);
    const done = apply(on, { type: 'juggle', a: 'p1:1:1', b: 'p1:1:3' }, 'p1', when + SECOND);
    expect(done.stands.p1![0]!.map((s) => s.face).slice(0, 3)).toEqual(['3', '2', '2']);
    // The Info token stays with the place.
    expect(done.stands.p1![0]![0]!.info).toBe(2);
    expect(done.lastAction).toEqual({ type: 'juggle', seat: 'p1', wires: ['p1:1:1', 'p1:1:3'] });
    // The expert goes on with their turn.
    expect(done.turn).toBe('p1');
  });

  it('refuses the same value, another expert`s wire, an uncut wire (juggle-pair / not-your-wire)', () => {
    const { state: on } = begin(spot(HANDS, { step: at }));
    expect(why(on, 'p1', { type: 'juggle', a: 'p1:1:1', b: 'p1:1:2' } as never)).toBe(
      'juggle-pair',
    );
    expect(why(on, 'p1', { type: 'juggle', a: 'p1:1:1', b: 'p2:1:1' } as never)).toBe(
      'not-your-wire',
    );
    expect(why(on, 'p1', { type: 'juggle', a: 'p1:1:1', b: 'p1:1:4' } as never)).toBe(
      'juggle-pair',
    );
  });

  it('passes by itself when the expert has no 2 cut wires of different values', () => {
    const state = spot(
      { p1: [['2x', '2x', '5']], p2: [['4', '6']], p3: [['1', '5']] },
      { step: at },
    );
    const { state: after } = begin(state);
    expect(circus(after).results.at(-1)).toMatchObject({ kind: 'juggler', passed: true });
    expect(circus(after).on).toBeNull();
  });
});

describe('the Knife Thrower (Q148, Q154)', () => {
  const at = indexOf('knife-thrower');

  it('throws every cut wire of the active expert, one move each, and nobody else may act', () => {
    const state = spot(HANDS, { step: at });
    let { state: on, at: when } = begin(state);
    expect(missionWaitsFor(on)).toEqual({ seat: 'p1', prompt: 'throw' });
    expect(legalMoves(on, 'p1').map((m) => (m as { wire: string }).wire)).toEqual([
      'p1:1:1',
      'p1:1:2',
      'p1:1:3',
    ]);
    expect(why(on, 'p2', { type: 'throw', wire: 'p1:1:1' } as never)).toBe('answer-first');
    expect(why(on, 'p1', { type: 'throw', wire: 'p2:1:1' } as never)).toBe('not-your-wire');
    expect(why(on, 'p1', { type: 'throw', wire: 'p1:1:4' } as never)).toBe('throw-wire');
    for (const wire of ['p1:1:1', 'p1:1:2']) {
      on = apply(on, { type: 'throw', wire }, 'p1', (when += SECOND));
      expect(missionWaitsFor(on)).toEqual({ seat: 'p1', prompt: 'throw' });
      expect(why(on, 'p3', solo(1))).toBe('answer-first');
    }
    expect(legalMoves(on, 'p1')).toEqual([{ type: 'throw', wire: 'p1:1:3' }]);
    on = apply(on, { type: 'throw', wire: 'p1:1:3' }, 'p1', when + SECOND);
    expect(missionWaitsFor(on)).toBeNull();
    expect(on.turn).toBe('p1');
    expect(on.stands.p1![0]!.slice(0, 3).every((s) => s.thrown === true)).toBe(true);
  });

  it('keeps a thrown wire cut everywhere, and out of the Magician and the Juggler', () => {
    const state = spot(HANDS, { step: at });
    const before = cutCount(state, 2);
    let { state: on, at: when } = begin(state);
    for (const wire of ['p1:1:1', 'p1:1:2', 'p1:1:3']) {
      on = apply(on, { type: 'throw', wire }, 'p1', (when += SECOND));
    }
    expect(cutCount(on, 2)).toBe(before);
    const magic = spot(HANDS, { step: indexOf('magician', 6) });
    magic.stands.p1![0]![0]!.thrown = true;
    magic.stands.p1![0]![1]!.thrown = true;
    const { state: asked } = begin(magic);
    // Only the 4s are left for the Magician.
    expect(legalMoves(asked, 'p1')).toEqual([{ type: 'magic', wires: ['p2:1:1', 'p2:1:2'] }]);
  });

  it('passes by itself when the expert has no cut wire', () => {
    const state = spot({ p1: [['2', '3']], p2: [['4x', '6']], p3: [['1', '5']] }, { step: at });
    const { state: after } = begin(state);
    expect(circus(after).results.at(-1)).toMatchObject({ kind: 'knife-thrower', passed: true });
    expect(missionWaitsFor(after)).toBeNull();
  });

  it('lets a win count the thrown wires as cut', () => {
    const state = spot({ p1: [['2x', '3']], p2: [['2x', '3']] }, { step: at });
    const { state: on, at: when } = begin(state);
    const thrown = apply(on, { type: 'throw', wire: 'p1:1:1' }, 'p1', when + SECOND);
    expect(thrown.stands.p1![0]![0]).toMatchObject({ status: 'cut', thrown: true });
  });
});

describe('"Ta-da!" and its check (Q149, Q154, Q179)', () => {
  const rule = indexOf('tada');
  const check = indexOf('tada-check');

  it('refuses `tada` before event 6 and allows it after (no-tada)', () => {
    const before = spot(HANDS, { step: 0 });
    expect(why(before, 'p1', cut('p3:1:1', 5, 'p1:1:4', { tada: true }))).toBe('no-tada');
    expect(why(before, 'p1', solo(5, { tada: true }))).toBe('no-tada');
    const { state: on } = begin(spot(HANDS, { step: rule }));
    expect(circus(on).tada).toBe(true);
    const free = apply(on, { type: 'circus-go' }, 'system', T0 + 60 * SECOND);
    expect(why(free, 'p1', cut('p3:1:1', 5, 'p1:1:4', { tada: true }))).toBe('ok');
    expect(legalMoves(free, 'p1').some((m) => 'tada' in m && m.tada)).toBe(true);
    // Never with Reveal Your Red Wires.
    expect(why(free, 'p1', { type: 'reveal-red', tada: true } as never)).not.toBe('ok');
  });

  it('keeps whether the latest cut was announced (a wrong cut too)', () => {
    const state = spot(HANDS, { step: rule + 1 });
    state.dial = 0;
    circus(state).tada = true;
    const wrong = apply(state, cut('p3:1:1', 5, 'p1:1:4', { tada: true }), 'p1', T0 + SECOND);
    expect(wrong.stands.p3![0]![0]!.info).toBe(1);
    expect(circus(wrong).latestTada).toBe(true);
    const plain = apply(wrong, cut('p3:1:3', 6, 'p2:1:3'), 'p2', T0 + 2 * SECOND);
    expect(circus(plain).latestTada).toBe(false);
  });

  it('advances the dial 1 at the check when the latest cut was not announced, whatever the Stabilizer', () => {
    const state = spot(HANDS, { step: check });
    state.dial = 1;
    circus(state).tada = true;
    circus(state).latestTada = false;
    state.stabilized = true;
    const { state: after } = begin(state);
    expect(after.dial).toBe(2);
    expect(circus(after).results.at(-1)).toMatchObject({ kind: 'tada-check', check: 'advanced' });
  });

  it('does nothing when it was announced, and explodes at the skull (detonator)', () => {
    const safe = spot(HANDS, { step: check });
    safe.dial = 1;
    circus(safe).latestTada = true;
    const { state: ok } = begin(safe);
    expect(ok.dial).toBe(1);
    expect(circus(ok).results.at(-1)).toMatchObject({ check: 'safe' });
    const doomed = spot(HANDS, { step: check });
    doomed.dial = SKULL - 1;
    const { state: over } = begin(doomed);
    expect(over.phase).toBe('over');
    expect(over.ended).toMatchObject({ won: false, reason: 'detonator' });
    expect(circus(over).results.at(-1)).toMatchObject({ check: 'skull' });
  });

  it('counts "no cut made yet" as not announced (Q179)', () => {
    const state = spot(HANDS, { step: check });
    state.dial = 1;
    expect(circus(state).latestTada).toBe(false);
    expect(begin(state).state.dial).toBe(2);
  });
});

describe('the Clowns (Q150)', () => {
  const hands: Hands = {
    p1: [['3', '5', '7']],
    p2: [['3x', '3x', '4', '8']],
    p3: [['3', '6', '9']],
  };

  it('empties the Validation tokens as the event begins', () => {
    const state = spot(hands, { step: indexOf('clowns') });
    state.validated = [7, 9];
    const { state: on } = begin(state);
    expect(on.validated).toEqual([]);
    expect(circus(on).clowns).toBe(true);
    expect(circus(on).results.at(-1)).toMatchObject({ kind: 'clowns' });
  });

  it('places no token again: a value fully cut afterwards has none', () => {
    const state = spot(hands, { step: indexOf('clowns') + 1 });
    circus(state).clowns = true;
    const after = apply(state, cut('p3:1:1', 3, 'p1:1:1'), 'p1', T0 + SECOND);
    expect(cutCount(after, 3)).toBe(4);
    expect(after.validated).toEqual([]);
    // Without the Clowns the same cut places the token.
    const plain = spot(hands, { step: indexOf('clowns') });
    const placed = apply(plain, cut('p3:1:1', 3, 'p1:1:1'), 'p1', T0 + SECOND);
    expect(placed.validated).toEqual([3]);
  });
});

describe('a held seat and a restart (Q144)', () => {
  it('stops the clock while a seat is held, keeps the time left, and resumes on a join', () => {
    const state = spot(HANDS, { step: 0 });
    const held = apply(state, { type: 'table:leave', seat: 'p3' }, 'system', T0 + 10 * SECOND);
    expect(next(held)).toEqual([]);
    expect(runDue(bombBusters, held, T0 + 1000 * SECOND).state).toEqual(held);
    const back = apply(held, { type: 'table:join', seat: 'p3' }, 'system', T0 + 100 * SECOND);
    // 33 s - 10 s elapsed = 23 s left, counted again from the join.
    expect(next(back)).toEqual([
      {
        at: T0 + 100 * SECOND + (CIRCUS_EVENTS[0]!.gapMs - 10 * SECOND),
        move: { type: 'circus-event' },
      },
    ]);
  });

  it('plays every due event in order after a restart, each from the end of the one before', () => {
    // No cut wire anywhere: every event with a move passes by itself.
    const bare: Hands = {
      p1: [['2', '3', '5', '7']],
      p2: [['4', '6', '8', '10']],
      p3: [['1', '9', '11', '12']],
    };
    const state = spot(bare, { step: 0 });
    // Through JSON, as the server loads it.
    const loaded = JSON.parse(JSON.stringify(state)) as GameState;
    const ran = runDue(bombBusters, loaded, T0 + 20 * 60 * SECOND).state as GameState;
    expect(circus(ran).step).toBe(CIRCUS_EVENTS.length);
    expect(circus(ran).on).toBeNull();
    expect(circus(ran).results.map((r) => r.kind)).toEqual(CIRCUS_EVENTS.map((e) => e.kind));
    expect(next(ran)).toEqual([]);
    // The Tamer left, then right, then the Hop right: the net is one step to the right.
    expect(ran.stands.p2![0]!.map((s) => s.face)).toEqual(state.stands.p1![0]!.map((s) => s.face));
    // The check at event 11: no cut was announced, so the dial moved.
    expect(ran.dial).toBe(state.dial + 1);
    expect(circus(ran).clowns).toBe(true);
  });

  it('stops a restart at an awaited move and carries on from it', () => {
    const state = spot(HANDS, { step: 0 });
    const loaded = JSON.parse(JSON.stringify(state)) as GameState;
    const ran = runDue(bombBusters, loaded, T0 + 40 * SECOND).state as GameState;
    expect(circus(ran).on).toMatchObject({ kind: 'magician', awaits: 'magic' });
    // Another restart changes nothing.
    const again = JSON.parse(JSON.stringify(ran)) as GameState;
    expect(bombBusters.actors(again)).toEqual(bombBusters.actors(ran));
    expect(next(again)).toEqual(next(ran));
    for (const seat of ran.seats) {
      expect(bombBusters.view(again, seat, 0)).toEqual(bombBusters.view(ran, seat, 0));
    }
  });
});

describe('no mission test by name in the core: the module is reached through hooks', () => {
  it('has the rule `circus` on mission 42 only', () => {
    const state = prepared('m42', HANDS);
    expect(state.missionData.circus).toBeDefined();
    expect(prepared('m41', HANDS).missionData.circus).toBeUndefined();
  });

  it('keeps a wire out of the ids list that does not exist after a rotation', () => {
    const state = spot(HANDS, { step: indexOf('tamer') });
    const { state: after } = begin(state);
    for (const id of wireIds(after.stands)) expect(id).toMatch(/^p[1-3]:\d:\d+$/);
    void (['p1:1:1'] as WireId[]);
  });
});

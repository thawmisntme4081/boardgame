// Every role against its definition (docs/epics/pandemic/phase-04-roles.md): who may use which
// power, and how the powers meet epidemics, outbreaks, the hand limit, events, the turn change
// and eradication. Also: the client's `canActInView` agrees with `validate` on every role move.
import { nextRandom } from '@platform/engine';
import { describe, expect, it } from 'vitest';
import { actionsPerTurn } from './actions';
import { COLORS, cityOf, type CityId, type Color } from './cities';
import { pandemic } from './definition';
import { candidateActions, legalShareOffers } from './legal';
import { applyMove, canActInView, checkMove, type PandemicMove } from './moves';
import { pawnsOf } from './pawns';
import { agentMove } from './random-play';
import { ROLES } from './roles';
import { createGame } from './setup';
import { addCubes, blankGame, city, give, setTurnSeat } from './test-utils';
import {
  EVENT_IDS,
  ROLE_IDS,
  SEATS,
  pawnsOnMap,
  type GameState,
  type HandCard,
  type RoleId,
  type SeatId,
} from './types';
import { viewFor } from './views';

const why = (game: GameState, seat: SeatId, move: PandemicMove): string => {
  const check = checkMove(game, seat, move);
  return check.ok ? 'ok' : check.reason;
};
const play = (game: GameState, ...moves: [SeatId, PandemicMove][]): GameState =>
  moves.reduce((state, [seat, move]) => applyMove(state, seat, move), game);
const cards = (...ids: CityId[]): HandCard[] => ids.map(city);
const event = (id: (typeof EVENT_IDS)[number]): HandCard => ({ kind: 'event', event: id });

const BLUE_FIVE: CityId[] = ['chicago', 'essen', 'london', 'madrid', 'milan'];
const BLUE_CURE: PandemicMove = { type: 'cure', color: 'blue', cards: BLUE_FIVE };

describe('the role list', () => {
  it('is the 12 roles of the Pandemic 04 phase file, each with its module', () => {
    expect([...ROLE_IDS].sort()).toEqual(
      [
        'contingency-planner',
        'crisis-mitigator',
        'dispatcher',
        'generalist',
        'medic',
        'operations-expert',
        'quarantine-specialist',
        'relocation-specialist',
        'researcher',
        'scientist',
        'teacher',
        'z-force-team-member',
      ].sort(),
    );
    for (const id of ROLE_IDS) expect(ROLES[id].id).toBe(id);
  });
});

describe('who may use which power', () => {
  /**
   * p1 (holding `role`) at Atlanta's station with 2 blue cubes under it, p2 in Chicago, p3 in
   * Atlanta with 2 blue cards: everything each power needs is there, so only the role decides.
   */
  function table(role: RoleId): GameState {
    const game = blankGame(3);
    game.roles = { p1: role, p2: 'generalist', p3: 'scientist' };
    // p2 and p3 hold roles the probes never ask about.
    if (role === 'generalist') game.roles.p2 = 'medic';
    if (role === 'scientist') game.roles.p3 = 'medic';
    game.stations = ['atlanta'];
    game.pawns.p2 = 'chicago';
    game.hands.p1 = cards('tokyo', 'paris', 'new-york', 'montreal', 'washington');
    game.hands.p3 = cards('london', 'madrid');
    game.playerDiscard = [event('airlift')];
    addCubes(game, 'atlanta', 'blue', 2);
    addCubes(game, 'lima', 'blue', 1);
    return game;
  }

  const probes: Record<string, PandemicMove> = {
    'move another pawn': { type: 'drive', to: 'montreal', pawn: 'p2' },
    'join a pawn': { type: 'join', to: 'chicago' },
    'take cubes along': { type: 'drive', to: 'miami', carry: { cubes: ['blue'] } },
    'take a pawn along': { type: 'drive', to: 'miami', carry: { cubes: [], pawn: 'p3' } },
    'ops flight': { type: 'ops-flight', to: 'sydney', card: 'tokyo' },
    'take an event': { type: 'take-event', event: 'airlift' },
    'create a student': { type: 'create-student' },
    'to Essen': { type: 'montreal-essen', to: 'essen' },
    'cure with 4 cards': {
      type: 'cure',
      color: 'blue',
      cards: ['paris', 'new-york', 'montreal', 'washington'],
    },
    'cure with help': {
      type: 'cure',
      color: 'blue',
      cards: ['paris', 'new-york', 'montreal'],
      help: [
        { seat: 'p3', city: 'london' },
        { seat: 'p3', city: 'madrid' },
      ],
    },
    'give any card': { type: 'share-offer', direction: 'give', with: 'p3', city: 'tokyo' },
    'build without the card': { type: 'build' },
  };

  const powers: Record<RoleId, string[]> = {
    'contingency-planner': ['take an event'],
    dispatcher: ['move another pawn', 'join a pawn'],
    medic: [],
    'operations-expert': ['ops flight'],
    'quarantine-specialist': [],
    researcher: ['give any card'],
    scientist: ['cure with 4 cards'],
    teacher: ['create a student'],
    'relocation-specialist': ['take cubes along', 'take a pawn along'],
    'crisis-mitigator': [],
    generalist: [],
    'z-force-team-member': ['to Essen', 'cure with help'],
  };

  it.each(ROLE_IDS)('%s has its own powers and no other', (role) => {
    const game = table(role);
    // The Operations Expert's free build needs a city without a station.
    const nowhere = { ...game, stations: ['chicago' as CityId] };
    const allowed = Object.entries(probes)
      .filter(([name, move]) =>
        name === 'build without the card'
          ? checkMove(nowhere, 'p1', move).ok
          : checkMove(game, 'p1', move).ok,
      )
      .map(([name]) => name);
    const expected = [...powers[role]];
    if (role === 'operations-expert') expected.push('build without the card');
    expect(allowed.sort()).toEqual(expected.sort());
  });

  it.each(ROLE_IDS)('%s treats and starts turns as defined', (role) => {
    const game = table(role);
    const treated = applyMove(game, 'p1', { type: 'treat', color: 'blue' });
    expect(treated.cubes.atlanta.blue).toBe(role === 'medic' ? 0 : 1);
    // 2 cubes under the pawn: the Crisis Mitigator has 5 actions.
    const expected = role === 'generalist' || role === 'crisis-mitigator' ? 5 : 4;
    expect(actionsPerTurn(game, 'p1')).toBe(expected);
  });

  it('keeps a role power with its holder: another seat cannot use it on its own turn', () => {
    const game = table('medic');
    game.roles = { p1: 'medic', p2: 'operations-expert', p3: 'z-force-team-member' };
    for (const move of [probes['ops flight'], probes['to Essen']] as PandemicMove[]) {
      expect(why(game, 'p1', move)).toBe('wrong-role');
    }
  });

  it('keeps every role action to its holder’s own turn', () => {
    for (const [role, move] of [
      ['contingency-planner', probes['take an event']],
      ['dispatcher', probes['move another pawn']],
      ['operations-expert', probes['ops flight']],
      ['teacher', probes['create a student']],
      ['z-force-team-member', probes['to Essen']],
    ] as [RoleId, PandemicMove][]) {
      const game = table(role);
      setTurnSeat(game, 'p3');
      expect(why(game, 'p1', move), role).toBe('not-your-turn');
    }
  });
});

describe('Dispatcher', () => {
  /** p1 the Dispatcher in Atlanta, p2 in Chicago. */
  function dispatching(): GameState {
    const game = blankGame(3);
    game.roles = { p1: 'dispatcher', p2: 'medic', p3: 'scientist' };
    game.pawns.p2 = 'chicago';
    return game;
  }

  it('pays Direct and Charter Flights from its own hand, the charter with the moved pawn’s city', () => {
    const game = dispatching();
    give(game, 'p2', city('tokyo'), city('chicago'));
    const direct: PandemicMove = { type: 'direct', to: 'tokyo', pawn: 'p2' };
    const charter: PandemicMove = { type: 'charter', to: 'tokyo', pawn: 'p2' };
    expect(why(game, 'p1', direct)).toBe('card-missing');
    expect(why(game, 'p1', charter)).toBe('card-missing');
    // The card of the Dispatcher's own city does not charter another pawn.
    give(game, 'p1', city('atlanta'));
    expect(why(game, 'p1', charter)).toBe('card-missing');
    give(game, 'p1', city('chicago'));
    const done = play(game, ['p1', charter], ['p2', { type: 'move-accept' }]);
    expect(done.pawns.p2).toBe('tokyo');
    expect(done.hands.p1).toEqual(cards('atlanta'));
    expect(done.hands.p2).toHaveLength(2);
  });

  it('shuttles another pawn between stations, and joins only a city with another pawn', () => {
    const game = dispatching();
    game.stations = ['chicago', 'tokyo'];
    expect(why(game, 'p1', { type: 'shuttle', to: 'tokyo', pawn: 'p2' })).toBe('ok');
    expect(why(game, 'p1', { type: 'join', to: 'tokyo', pawn: 'p2' })).toBe('no-pawn-there');
    expect(why(game, 'p1', { type: 'join', to: 'chicago', pawn: 'p2' })).toBe('same-city');
    expect(why(game, 'p1', { type: 'join', to: 'atlanta', pawn: 'p2' })).toBe('ok');
  });

  it('blocks events and the turn while its offer is open; only the owner accepts', () => {
    const game = dispatching();
    give(game, 'p3', event('one-quiet-night'));
    const offered = applyMove(game, 'p1', { type: 'drive', to: 'montreal', pawn: 'p2' });
    expect(why(offered, 'p3', { type: 'play-event', event: 'one-quiet-night' })).toBe(
      'answer-first',
    );
    expect(why(offered, 'p1', { type: 'pass' })).toBe('answer-first');
    expect(why(offered, 'p1', { type: 'restart-turn' })).toBe('cannot-restart');
    expect(why(offered, 'p3', { type: 'move-accept' })).toBe('not-your-answer');
    expect(why(offered, 'p1', { type: 'move-accept' })).toBe('not-your-answer');
    expect(why(offered, 'p2', { type: 'move-cancel' })).toBe('not-your-turn');
  });

  it('moves a Medic into a cured city: the cubes go at once and can eradicate the disease', () => {
    const game = dispatching();
    game.cures.blue = 'cured';
    addCubes(game, 'montreal', 'blue', 3);
    const done = play(
      game,
      ['p1', { type: 'drive', to: 'montreal', pawn: 'p2' }],
      ['p2', { type: 'move-accept' }],
    );
    expect(done.cubes.montreal.blue).toBe(0);
    expect(done.cures.blue).toBe('eradicated');
    expect(done.turn.actionsLeft).toBe(3);
  });

  it('carries the Quarantine Specialist’s protection with the pawn it moves', () => {
    const game = dispatching();
    game.roles.p2 = 'quarantine-specialist';
    game.infectionDeck = ['seoul', 'jakarta'];
    const moved = play(
      game,
      ['p1', { type: 'join', to: 'atlanta', pawn: 'p2' }],
      ['p2', { type: 'move-accept' }],
      ['p1', { type: 'pass' }],
    );
    moved.turn = { ...moved.turn, step: 'infect', infectionsLeft: 1 };
    moved.infectionDeck = ['washington', 'chicago'];
    const after = applyMove(moved, 'p1', { type: 'infect' });
    expect(after.cubes.washington.red + after.cubes.washington.blue).toBe(0);
  });
});

describe('Medic and Quarantine Specialist in the infect step and epidemics', () => {
  function epidemicOn(game: GameState, bottom: CityId): GameState {
    game.turn = { ...game.turn, step: 'epidemic', epidemics: 1, epidemicStep: 'infect' };
    game.infectionDeck = ['seoul', 'jakarta', 'manila', 'sydney', bottom];
    return applyMove(game, 'p1', { type: 'epidemic' });
  }

  it.each([
    ['quarantine-specialist', 'chicago', 'none'],
    ['medic', 'atlanta', 'cured'],
  ] as const)(
    'the %s stops an epidemic’s 3 cubes without an outbreak; the card is still discarded',
    (role, target, cure) => {
      const game = blankGame(2);
      game.roles.p2 = role;
      game.cures.blue = cure;
      addCubes(game, 'lima', 'blue', 1);
      const after = epidemicOn(game, target);
      expect(after.cubes[target].blue).toBe(0);
      expect(after.outbreaks).toBe(0);
      expect(after.infectionDiscard).toContain(target);
    },
  );

  it('the Medic does not stop an uncured disease, in the infect step or an epidemic', () => {
    const game = blankGame(2);
    game.roles.p2 = 'medic';
    expect(epidemicOn(game, 'atlanta').cubes.atlanta.blue).toBe(3);
  });

  it('an outbreak next to the Medic places nothing in its city for a cured disease only', () => {
    for (const [cure, expected] of [
      ['cured', 0],
      ['none', 1],
    ] as const) {
      const game = blankGame(2);
      game.roles.p2 = 'medic';
      game.cures.blue = cure;
      addCubes(game, 'chicago', 'blue', 3);
      game.turn = { ...game.turn, step: 'infect', infectionsLeft: 1 };
      game.infectionDeck = ['chicago', 'seoul'];
      const after = applyMove(game, 'p1', { type: 'infect' });
      expect(after.outbreaks).toBe(1);
      expect(after.cubes.atlanta.blue).toBe(expected);
    }
  });

  it('roles do not change the 9 starting infections', () => {
    const deal = (p1: RoleId, p2: RoleId) =>
      createGame({ seats: ['p1', 'p2'], epidemics: 4, seed: 5, roles: { p1, p2 } }).cubes;
    expect(deal('quarantine-specialist', 'medic')).toEqual(deal('scientist', 'generalist'));
  });

  it('a Medic airlifted on another player’s turn clears a cured city', () => {
    const game = blankGame(2);
    game.roles.p2 = 'medic';
    game.cures.blue = 'cured';
    addCubes(game, 'paris', 'blue', 2);
    give(game, 'p2', event('airlift'));
    const after = applyMove(game, 'p2', {
      type: 'play-event',
      event: 'airlift',
      pawn: 'p2',
      to: 'paris',
    });
    expect(after.cubes.paris.blue).toBe(0);
    expect(after.cures.blue).toBe('eradicated');
    expect(after.turn.actionsLeft).toBe(4);
  });
});

describe('Researcher', () => {
  function researching(): GameState {
    const game = blankGame(2);
    game.roles = { p1: 'researcher', p2: 'medic' };
    give(game, 'p1', city('tokyo'));
    return game;
  }

  it('still needs the partner in its city', () => {
    const game = researching();
    game.pawns.p2 = 'chicago';
    expect(why(game, 'p1', { type: 'share-offer', direction: 'give', with: 'p2' })).toBe(
      'not-together',
    );
  });

  it('can push the partner over the hand limit: the partner discards before play goes on', () => {
    const game = researching();
    game.hands.p2 = cards(...BLUE_FIVE, 'paris', 'new-york');
    const done = play(
      game,
      ['p1', { type: 'share-offer', direction: 'give', with: 'p2', city: 'tokyo' }],
      ['p2', { type: 'share-accept' }],
    );
    expect(done.pending).toEqual({ kind: 'discard', seat: 'p2' });
    expect(why(done, 'p1', { type: 'pass' })).toBe('answer-first');
  });

  it('lets another player take any of its city cards on that player’s turn', () => {
    const game = researching();
    setTurnSeat(game, 'p2');
    expect(
      why(game, 'p2', { type: 'share-offer', direction: 'take', with: 'p1', city: 'tokyo' }),
    ).toBe('ok');
  });
});

describe('taking any card from the Researcher', () => {
  /** p1's turn, p2 the Researcher in the same city (Atlanta) holding Tokyo and Paris. */
  function taking(): GameState {
    const game = blankGame(3);
    game.roles = { p1: 'medic', p2: 'researcher', p3: 'scientist' };
    game.hands.p2 = cards('tokyo', 'paris');
    return game;
  }
  const take: PandemicMove = { type: 'share-offer', direction: 'take', with: 'p2', city: 'tokyo' };

  it('is an offer the Researcher answers; the action is spent when it accepts', () => {
    const offered = applyMove(taking(), 'p1', take);
    expect(offered.pending).toEqual({ kind: 'share', from: 'p2', to: 'p1', city: 'tokyo' });
    expect(offered.turn.actionsLeft).toBe(4);
    expect(why(offered, 'p1', { type: 'share-accept' })).toBe('not-your-answer');
    expect(why(offered, 'p3', { type: 'share-accept' })).toBe('not-your-answer');
    expect(pandemic.actors(offered)).toEqual([{ seat: 'p2', kind: 'prompt', prompt: 'share' }]);
    const done = applyMove(offered, 'p2', { type: 'share-accept' });
    expect(done.hands.p1).toEqual(cards('tokyo'));
    expect(done.hands.p2).toEqual(cards('paris'));
    expect(done.turn.actionsLeft).toBe(3);
    expect(done.pending).toBeNull();
    // Restart turn gives the card back.
    expect(applyMove(done, 'p1', { type: 'restart-turn' }).hands.p2).toEqual(
      cards('tokyo', 'paris'),
    );
  });

  it.each([
    ['p2', { type: 'share-decline' }],
    ['p1', { type: 'share-cancel' }],
  ] as const)('changes nothing when %s sends %o', (seat, move) => {
    const off = play(taking(), ['p1', take], [seat, move]);
    expect(off.pending).toBeNull();
    expect(off.hands.p1).toEqual([]);
    expect(off.hands.p2).toEqual(cards('tokyo', 'paris'));
    expect(off.turn.actionsLeft).toBe(4);
  });

  it('makes a taker over the hand limit discard before drawing', () => {
    const game = taking();
    game.hands.p1 = cards(...BLUE_FIVE, 'new-york', 'washington');
    game.turn.actionsLeft = 1;
    const done = play(game, ['p1', take], ['p2', { type: 'share-accept' }]);
    expect(done.pending).toEqual({ kind: 'discard', seat: 'p1' });
    expect(done.turn.step).toBe('draw');
    expect(why(done, 'p1', { type: 'draw' })).toBe('answer-first');
    const discarded = applyMove(done, 'p1', { type: 'discard', card: city('chicago') });
    expect(discarded.pending).toBeNull();
    expect(why(discarded, 'p1', { type: 'draw' })).toBe('ok');
  });

  it('still needs the shared city, the card in the Researcher’s hand and the taker’s turn', () => {
    const away = taking();
    away.pawns.p2 = 'chicago';
    expect(why(away, 'p1', take)).toBe('not-together');
    expect(why(taking(), 'p1', { ...take, city: 'lima' })).toBe('card-missing');
    expect(why(taking(), 'p3', take)).toBe('not-your-turn');
  });

  it.each(ROLE_IDS)('from a partner who is %s: only the Researcher', (role) => {
    const game = taking();
    game.roles = { p1: 'medic', p2: role, p3: role === 'scientist' ? 'generalist' : 'scientist' };
    expect(why(game, 'p1', take)).toBe(role === 'researcher' ? 'ok' : 'wrong-role');
  });

  it('does not let the Researcher itself take another city’s card', () => {
    const game = taking();
    setTurnSeat(game, 'p2');
    game.hands.p1 = cards('lima');
    expect(
      why(game, 'p2', { type: 'share-offer', direction: 'take', with: 'p1', city: 'lima' }),
    ).toBe('wrong-role');
  });

  it('is listed among the legal offers, which random play uses', () => {
    expect(legalShareOffers(taking(), 'p1')).toEqual(
      expect.arrayContaining([take, { ...take, city: 'paris' }]),
    );
  });

  it('works for a Teacher’s student in the Researcher’s city, not from the teacher pawn elsewhere', () => {
    const game = taking();
    game.roles.p1 = 'teacher';
    game.pawns.p1 = 'tokyo';
    game.pawns['p1-s1'] = 'atlanta';
    game.turn.pawn = 'p1-s1';
    const done = play(game, ['p1', take], ['p2', { type: 'share-accept' }]);
    expect(done.hands.p1).toEqual(cards('tokyo'));
    game.turn.pawn = 'p1';
    expect(why(game, 'p1', take)).toBe('not-together');
  });

  it('gives no such power to a Teacher partner: its student shares the city card only', () => {
    const game = taking();
    game.roles.p2 = 'teacher';
    game.pawns.p2 = 'tokyo';
    game.pawns['p2-s1'] = 'atlanta';
    game.hands.p2 = cards('atlanta', 'tokyo');
    expect(why(game, 'p1', take)).toBe('wrong-role');
    expect(why(game, 'p1', { type: 'share-offer', direction: 'take', with: 'p2' })).toBe('ok');
  });
});

describe('Scientist', () => {
  function curing(...held: CityId[]): GameState {
    const game = blankGame(2);
    game.roles.p1 = 'scientist';
    game.stations = ['atlanta'];
    game.hands.p1 = cards(...held);
    return game;
  }

  it('discards exactly 4 cards of one color', () => {
    const game = curing(...BLUE_FIVE, 'tokyo');
    const cure = (picked: CityId[]): PandemicMove => ({
      type: 'cure',
      color: 'blue',
      cards: picked,
    });
    expect(why(game, 'p1', cure(BLUE_FIVE.slice(0, 3)))).toBe('bad-cards');
    expect(why(game, 'p1', BLUE_CURE)).toBe('bad-cards');
    expect(why(game, 'p1', cure(['chicago', 'essen', 'london', 'tokyo']))).toBe('bad-cards');
    const done = applyMove(game, 'p1', cure(BLUE_FIVE.slice(0, 4)));
    expect(done.hands.p1).toEqual(cards('milan', 'tokyo'));
  });

  it('wins with the fourth cure from 4 cards', () => {
    const game = curing(...BLUE_FIVE.slice(0, 4));
    game.cures = { blue: 'none', yellow: 'cured', black: 'cured', red: 'eradicated' };
    const done = applyMove(game, 'p1', {
      type: 'cure',
      color: 'blue',
      cards: BLUE_FIVE.slice(0, 4),
    });
    expect(done.status).toBe('won');
  });
});

describe('Operations Expert', () => {
  function operating(): GameState {
    const game = blankGame(2);
    game.roles = { p1: 'operations-expert', p2: 'medic' };
    game.stations = ['atlanta', 'tokyo'];
    give(game, 'p1', city('atlanta'), city('paris'));
    return game;
  }

  it('flies with the card of the city it is in, and keeps it for a free build', () => {
    const game = operating();
    expect(why(game, 'p1', { type: 'ops-flight', to: 'lima', card: 'atlanta' })).toBe('ok');
    expect(why(game, 'p1', { type: 'ops-flight', to: 'atlanta', card: 'paris' })).toBe('same-city');
    expect(why(game, 'p1', { type: 'ops-flight', to: 'lima', card: 'cairo' })).toBe('card-missing');
    const built = play(game, ['p1', { type: 'drive', to: 'chicago' }], ['p1', { type: 'build' }]);
    expect(built.stations).toContain('chicago');
    expect(built.hands.p1).toHaveLength(2);
  });

  it('moves a station when all 6 are built, still without a card', () => {
    const game = operating();
    game.stations = ['atlanta', 'tokyo', 'lima', 'cairo', 'delhi', 'paris'];
    game.pawns.p1 = 'chicago';
    expect(why(game, 'p1', { type: 'build' })).toBe('bad-station-to-move');
    const built = applyMove(game, 'p1', { type: 'build', move: 'lima' });
    expect(built.stations).toContain('chicago');
    expect(built.stations).not.toContain('lima');
    expect(built.hands.p1).toHaveLength(2);
  });

  it('flies once a turn: again on its next turn, or after Restart turn', () => {
    const flown = applyMove(operating(), 'p1', { type: 'ops-flight', to: 'tokyo', card: 'paris' });
    expect(why(flown, 'p1', { type: 'ops-flight', to: 'lima', card: 'atlanta' })).toBe(
      'power-used',
    );
    const restarted = applyMove(flown, 'p1', { type: 'restart-turn' });
    expect(restarted.turn.flightUsed).toBe(false);
    expect(restarted.pawns.p1).toBe('atlanta');

    // Round the table: p2 passes, p1 may fly again.
    const ending = structuredClone(flown);
    ending.turn = { ...ending.turn, step: 'infect', infectionsLeft: 1 };
    ending.infectionDeck = ['seoul', 'jakarta', 'manila'];
    let next = applyMove(ending, 'p1', { type: 'infect' });
    next.turn = { ...next.turn, step: 'infect', infectionsLeft: 1 };
    next = applyMove(next, 'p2', { type: 'infect' });
    expect(next.turn.seat).toBe('p1');
    expect(why(next, 'p1', { type: 'ops-flight', to: 'lima', card: 'atlanta' })).toBe('ok');
  });

  it('does not fly when a Dispatcher moves it: there is no such move for another pawn', () => {
    const parsed = pandemic.moveSchema.parse({
      type: 'ops-flight',
      to: 'lima',
      card: 'paris',
      pawn: 'p2',
    });
    expect(parsed).not.toHaveProperty('pawn');
  });
});

describe('Contingency Planner', () => {
  function planning(): GameState {
    const game = blankGame(2);
    game.roles = { p1: 'contingency-planner', p2: 'medic' };
    game.playerDiscard = [event('airlift'), event('one-quiet-night'), city('paris')];
    return game;
  }

  it('plays the stored card out of turn: it leaves the game, and another may be taken', () => {
    const taken = applyMove(planning(), 'p1', { type: 'take-event', event: 'one-quiet-night' });
    setTurnSeat(taken, 'p2');
    const played = applyMove(taken, 'p1', { type: 'play-event', event: 'one-quiet-night' });
    expect(played.contingency).toBeNull();
    expect(played.playerDiscard).not.toContainEqual(event('one-quiet-night'));
    expect(played.quietNight).toBe(true);
    setTurnSeat(played, 'p1');
    expect(why(played, 'p1', { type: 'take-event', event: 'one-quiet-night' })).toBe('no-event');
    expect(why(played, 'p1', { type: 'take-event', event: 'airlift' })).toBe('ok');
  });

  it('keeps the stored Airlift when the other pawn’s owner declines', () => {
    const game = planning();
    game.contingency = 'airlift';
    const declined = play(
      game,
      ['p1', { type: 'play-event', event: 'airlift', pawn: 'p2', to: 'tokyo' }],
      ['p2', { type: 'move-decline' }],
    );
    expect(declined.contingency).toBe('airlift');
    expect(declined.pawns.p2).toBe('atlanta');
  });

  it('does not count the stored card toward the hand limit', () => {
    const game = planning();
    game.contingency = 'airlift';
    game.hands.p1 = cards(...BLUE_FIVE, 'paris');
    game.hands.p2 = cards('atlanta');
    // 6 cards plus the stored one, then a 7th card taken: still within the limit.
    const after = play(
      game,
      ['p1', { type: 'share-offer', direction: 'take', with: 'p2' }],
      ['p2', { type: 'share-accept' }],
    );
    expect(after.hands.p1).toHaveLength(7);
    expect(after.contingency).toBe('airlift');
    expect(after.pending).toBeNull();
  });
});

describe('Crisis Mitigator and Generalist over a turn', () => {
  it('keeps the count taken at the start of the turn when the cubes go or the pawn moves', () => {
    const game = blankGame(2);
    game.roles = { p1: 'medic', p2: 'crisis-mitigator' };
    addCubes(game, 'atlanta', 'blue', 3);
    addCubes(game, 'atlanta', 'red', 1);
    game.turn = { ...game.turn, step: 'infect', infectionsLeft: 1 };
    game.infectionDeck = ['seoul', 'jakarta'];
    const start = applyMove(game, 'p1', { type: 'infect' });
    expect(start.turn).toMatchObject({ seat: 'p2', actionsLeft: 7 });
    const treated = applyMove(start, 'p2', { type: 'treat', color: 'blue' });
    expect(treated.turn.actionsLeft).toBe(6);
    const left = applyMove(treated, 'p2', { type: 'drive', to: 'chicago' });
    expect(left.turn.actionsLeft).toBe(5);
    expect(applyMove(left, 'p2', { type: 'restart-turn' }).turn.actionsLeft).toBe(7);
  });

  it('lets a Generalist spend 5 actions before drawing', () => {
    let game = blankGame(2);
    game.roles.p1 = 'generalist';
    game.turn.actionsLeft = actionsPerTurn(game, 'p1');
    for (const to of ['chicago', 'atlanta', 'chicago', 'atlanta'] as const) {
      game = applyMove(game, 'p1', { type: 'drive', to });
    }
    expect(game.turn.step).toBe('actions');
    expect(applyMove(game, 'p1', { type: 'drive', to: 'chicago' }).turn.step).toBe('draw');
  });
});

describe('Teacher', () => {
  it('has one hand for all its pawns, held to the limit', () => {
    const game = blankGame(2);
    game.roles = { p1: 'teacher', p2: 'medic' };
    game.pawns['p1-s1'] = 'chicago';
    game.pawns.p2 = 'chicago';
    game.turn.pawn = 'p1-s1';
    game.hands.p1 = cards(...BLUE_FIVE.slice(1), 'paris', 'new-york', 'tokyo');
    game.hands.p2 = cards('chicago');
    const after = play(
      game,
      ['p1', { type: 'share-offer', direction: 'take', with: 'p2' }],
      ['p2', { type: 'share-accept' }],
    );
    expect(after.pending).toEqual({ kind: 'discard', seat: 'p1' });
  });

  it('keeps its students across turns, and Restart turn removes one created this turn', () => {
    const game = blankGame(2);
    game.roles = { p1: 'teacher', p2: 'medic' };
    const made = applyMove(game, 'p1', { type: 'create-student' });
    expect(pawnsOf(made, 'p1')).toEqual(['p1', 'p1-s1']);
    // Created this turn: the pawn of the turn stays the teacher.
    expect(made.turn.pawn).toBe('p1');
    expect(pawnsOf(applyMove(made, 'p1', { type: 'restart-turn' }), 'p1')).toEqual(['p1']);
  });
});

describe('Z-Force helped cure and what happens around it', () => {
  function helping(): GameState {
    const game = blankGame(3);
    game.roles = { p1: 'z-force-team-member', p2: 'scientist', p3: 'medic' };
    game.stations = ['atlanta'];
    game.hands.p1 = cards('chicago', 'montreal', 'new-york');
    game.hands.p2 = cards('london', 'madrid');
    game.hands.p3 = [event('one-quiet-night')];
    return game;
  }
  const cure: PandemicMove = {
    type: 'cure',
    color: 'blue',
    cards: ['chicago', 'montreal', 'new-york'],
    help: [
      { seat: 'p2', city: 'london' },
      { seat: 'p2', city: 'madrid' },
    ],
  };

  it('blocks events and Restart turn while it waits', () => {
    const offered = applyMove(helping(), 'p1', cure);
    expect(why(offered, 'p3', { type: 'play-event', event: 'one-quiet-night' })).toBe(
      'answer-first',
    );
    expect(why(offered, 'p1', { type: 'restart-turn' })).toBe('cannot-restart');
  });

  it('is taken back by Restart turn, the helpers’ cards included', () => {
    const game = helping();
    addCubes(game, 'atlanta', 'blue', 2);
    const done = play(game, ['p1', cure], ['p2', { type: 'cure-accept' }]);
    expect(why(done, 'p2', { type: 'restart-turn' })).toBe('not-your-turn');
    const back = applyMove(done, 'p1', { type: 'restart-turn' });
    expect(back.cures.blue).toBe('none');
    expect(back.hands.p1).toEqual(game.hands.p1);
    expect(back.hands.p2).toEqual(game.hands.p2);
    expect(back.playerDiscard).toEqual([]);
    expect(back.turn.actionsLeft).toBe(4);
    expect(back.pending).toBeNull();
    // What the cure did on the map comes back too (the Medic had cleared its city).
    expect(back.cubes.atlanta.blue).toBe(2);
    expect(back.supply).toEqual(game.supply);
    // And it can be offered again.
    expect(why(back, 'p1', cure)).toBe('ok');
  });

  it('is taken back after the last action, with two helpers, until the draw', () => {
    const game = helping();
    game.hands.p2 = cards('london');
    game.hands.p3 = cards('madrid');
    game.turn.actionsLeft = 1;
    const two: PandemicMove = {
      type: 'cure',
      color: 'blue',
      cards: ['chicago', 'montreal', 'new-york'],
      help: [
        { seat: 'p2', city: 'london' },
        { seat: 'p3', city: 'madrid' },
      ],
    };
    const done = play(
      game,
      ['p1', two],
      ['p3', { type: 'cure-accept' }],
      ['p2', { type: 'cure-accept' }],
    );
    expect(done.turn.step).toBe('draw');
    const back = applyMove(done, 'p1', { type: 'restart-turn' });
    expect(back.turn).toMatchObject({ step: 'actions', actionsLeft: 1 });
    expect(back.hands.p2).toEqual(cards('london'));
    expect(back.hands.p3).toEqual(cards('madrid'));
  });

  it('lets the Medic clear its city and eradicate when the last helper accepts', () => {
    const game = helping();
    addCubes(game, 'atlanta', 'blue', 2);
    const done = play(game, ['p1', cure], ['p2', { type: 'cure-accept' }]);
    expect(done.cubes.atlanta.blue).toBe(0);
    expect(done.cures.blue).toBe('eradicated');
  });
});

describe('Relocation Specialist outbreaks', () => {
  it('can lose the game with the 8th outbreak', () => {
    const game = blankGame(2);
    game.roles.p1 = 'relocation-specialist';
    game.outbreaks = 7;
    addCubes(game, 'atlanta', 'blue', 1);
    addCubes(game, 'chicago', 'blue', 3);
    const done = applyMove(game, 'p1', {
      type: 'drive',
      to: 'chicago',
      carry: { cubes: ['blue'] },
    });
    expect(done).toMatchObject({ status: 'lost', lossReason: 'outbreaks' });
  });
});

describe('canActInView and validate agree on role moves', () => {
  const to: CityId[] = ['montreal', 'essen', 'atlanta', 'chicago', 'tokyo', 'washington'];

  /** Role moves, legal or not, for `seat` in `state`. */
  function candidates(state: GameState, seat: SeatId): PandemicMove[] {
    const hand = state.hands[seat] ?? [];
    const cities = hand.flatMap((card) => (card.kind === 'city' ? [card.city] : []));
    const here = state.pawns[seat] as CityId;
    const colorsHere = COLORS.flatMap((c) => Array<Color>(state.cubes[here][c]).fill(c)).slice(
      0,
      3,
    );
    const others = pawnsOnMap(state).filter((pawn) => pawn !== seat);
    const help = state.seats
      .filter((other) => other !== seat)
      .flatMap((other) =>
        (state.hands[other] ?? []).flatMap((card) =>
          card.kind === 'city' ? [{ seat: other, city: card.city }] : [],
        ),
      );
    return [
      ...candidateActions(state, seat),
      ...to.flatMap((city): PandemicMove[] => [
        { type: 'montreal-essen', to: city },
        { type: 'drive', to: city, carry: { cubes: colorsHere } },
        { type: 'drive', to: city, carry: { cubes: colorsHere, pawn: others[0]! } },
        ...cities.map((card): PandemicMove => ({ type: 'ops-flight', to: city, card })),
        ...others.map((pawn): PandemicMove => ({ type: 'join', to: city, pawn })),
      ]),
      ...cityOf(here).links.map((city): PandemicMove => ({
        type: 'drive',
        to: city,
        carry: { cubes: colorsHere },
      })),
      ...EVENT_IDS.map((e): PandemicMove => ({ type: 'take-event', event: e })),
      { type: 'create-student' },
      ...pawnsOnMap(state).map((pawn): PandemicMove => ({ type: 'choose-pawn', pawn })),
      ...COLORS.flatMap((color): PandemicMove[] => {
        const own = cities.filter((c) => cityOf(c).color === color);
        const given = help.filter((h) => cityOf(h.city).color === color).slice(0, 2);
        return [4, 5].map((size) => ({
          type: 'cure',
          color,
          cards: own.slice(0, size - given.length),
          ...(given.length > 0 ? { help: given } : {}),
        }));
      }),
      ...state.seats.flatMap((other) =>
        cities.flatMap((c): PandemicMove[] => [
          { type: 'share-offer', direction: 'give', with: other, city: c },
          { type: 'share-offer', direction: 'take', with: other, city: c },
        ]),
      ),
      ...help.map(({ seat: other, city: c }): PandemicMove => ({
        type: 'share-offer',
        direction: 'take',
        with: other,
        city: c,
      })),
      { type: 'move-accept' },
      { type: 'move-accept', carry: { cubes: [] } },
      { type: 'move-decline' },
      { type: 'move-cancel' },
      { type: 'cure-accept' },
      { type: 'cure-decline' },
      { type: 'cure-cancel' },
      { type: 'restart-turn' },
    ];
  }

  it.each(ROLE_IDS)('%s, along a seeded game', (role) => {
    let rng = ROLE_IDS.indexOf(role) + 1;
    const random = () => {
      const next = nextRandom(rng);
      rng = next.rngState;
      return next.value;
    };
    const roles: RoleId[] = [role, ...ROLE_IDS.filter((r) => r !== role).slice(0, 2)];
    let game = createGame({
      seats: SEATS.slice(0, 3),
      epidemics: 4,
      seed: 40 + ROLE_IDS.indexOf(role),
      roles: { p1: roles[0]!, p2: roles[1]!, p3: roles[2]! },
    });
    for (let step = 0; step < 150 && game.status === 'playing'; step++) {
      if (step % 5 === 0 || game.pending) {
        for (const seat of game.seats) {
          const view = viewFor(game, seat);
          for (const move of candidates(game, seat)) {
            const server = pandemic.validate(game, move, { by: seat, at: 0 }).ok;
            if (canActInView(view, seat, move) !== server) {
              expect.fail(`step ${step} ${seat} ${JSON.stringify(move)}: server ${server}`);
            }
          }
        }
      }
      const { by, move } = agentMove(game, random);
      game = applyMove(game, by as SeatId, move as PandemicMove);
    }
  });
});

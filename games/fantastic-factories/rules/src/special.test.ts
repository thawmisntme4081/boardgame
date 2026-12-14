// Phase 05 (rulebook pages 10-13): the three cards that trigger on their own (Scrap Yard, Solar
// Array, Laboratory), Black Market, Replicator and the Engineer, each legal and illegal, the
// once-per-round limits, and what a view shows of them.
import { describe, expect, it } from 'vitest';
import { kindOf, type BlueprintId } from './cards';
import { defaultDiscard, legalMoves } from './legal';
import type { FactoriesMove } from './moves';
import { blackMarketSplits, blackMarketValue } from './powers';
import { canBeCopied, type ActivateMove } from './recipes';
import {
  allBlueprints,
  EVERY_BLUEPRINT,
  hand,
  newGame,
  play,
  player,
  setCompound,
  setContractor,
  setHand,
  setMarketBlueprint,
  toWork,
  why,
} from './test-utils';
import type { GameState, SeatId } from './types';
import { viewFor, type TableView } from './views';

/** p1 in the work phase with `cards` built, `dice` rolled and these resources. */
function table(
  cards: BlueprintId[],
  dice: number[] = [1, 2, 3, 4],
  { energy = 10, metal = 5, held = [] as BlueprintId[] } = {},
): GameState {
  const state = toWork(newGame(), { p1: dice });
  setCompound(state, 'p1', cards);
  setHand(state, 'p1', held);
  Object.assign(player(state), { energy, metal });
  return state;
}

const activate = (
  card: BlueprintId,
  dice: number[] = [],
  more: Partial<ActivateMove> = {},
): ActivateMove => ({ type: 'activate', card, dice, ...more });

const built = (state: GameState, card: BlueprintId, seat: SeatId = 'p1') =>
  player(state, seat).compound.find((entry) => entry.card === card)!;

const resources = (state: GameState) => [player(state).metal, player(state).energy];

/** Both players press "Done": the next round starts. */
const nextRound = (state: GameState) =>
  (['p1', 'p2'] as const).reduce(
    (next, seat) =>
      play(next, seat, {
        type: 'done',
        discard: defaultDiscard(player(next, seat), hand(next, seat)),
      }),
    state,
  );

/** Builds Biolab (1 metal, 3 energy), paying with an orange Foundry. */
const buildBiolab: FactoriesMove = { type: 'build', card: 'biolab-1', discard: 'foundry-1' };

describe.each([
  ['Scrap Yard', 'scrap-yard-1', { metal: 1 }, [5, 7]],
  ['Solar Array', 'solar-array-1', { energy: 2 }, [4, 9]],
] as const)('%s', (_, card, gave, after) => {
  const state = () => table([card], [1, 1], { held: ['biolab-1', 'foundry-1'] });

  it('gives its bonus after another card is built, on its own', () => {
    const next = play(state(), 'p1', buildBiolab);
    expect(resources(next)).toEqual(after);
    expect(built(next, card)).toEqual({ card, activated: true, made: gave });
  });

  it('gives it once per round, and again the next round', () => {
    let next = play(state(), 'p1', buildBiolab);
    setHand(next, 'p1', ['dojo-1', 'assembly-line-1']);
    const before = resources(next);
    next = play(next, 'p1', { type: 'build', card: 'dojo-1', discard: 'assembly-line-1' });
    expect(resources(next)).toEqual([before[0]! - 1, before[1]! - 1]);

    next = nextRound(next);
    expect(built(next, card)).toEqual({ card, activated: false });
  });

  it('does not fire on its own build', () => {
    const start = table([], [1], {
      held: [card, card.startsWith('scrap') ? 'laboratory-1' : 'biolab-1'],
    });
    const next = play(start, 'p1', { type: 'build', card, discard: hand(start)[1]! });
    expect(resources(next)).toEqual([4, 8]);
    expect(built(next, card)).toEqual({ card, activated: false });
  });

  it('has nothing to activate', () => {
    expect(why(state(), 'p1', activate(card))).toBe('cannot-activate');
  });
});

it('Scrap Yard and Solar Array both fire on one build', () => {
  const state = table(['scrap-yard-1', 'solar-array-1'], [1], {
    held: ['biolab-1', 'foundry-1'],
  });
  expect(resources(play(state, 'p1', buildBiolab))).toEqual([5, 9]);
});

describe('Laboratory', () => {
  const state = () => table(['laboratory-1', 'biolab-1', 'nuclear-plant-1'], [1, 6, 2]);
  const goods = activate('biolab-1', [0]);

  it('draws a blueprint after a good is gained, once per round', () => {
    const start = state();
    const top = start.blueprintDeck[0]!;
    let next = play(start, 'p1', goods);
    expect(hand(next)).toEqual([top]);
    expect(next.laboratoryDraws).toEqual({ p1: top });
    expect(built(next, 'laboratory-1')).toMatchObject({ activated: true, made: { draw: 1 } });

    next = play(next, 'p1', activate('nuclear-plant-1', [1]));
    expect(hand(next)).toHaveLength(1);

    next = nextRound(next);
    expect(next.laboratoryDraws).toBeUndefined();
    expect(built(next, 'laboratory-1').activated).toBe(false);
  });

  it('is not triggered by anything but goods, and has nothing to activate', () => {
    const start = table(['laboratory-1', 'power-plant-1'], [3, 3]);
    let next = play(start, 'p1', activate('power-plant-1', [0]));
    next = play(next, 'p1', { type: 'place-hq', die: 1, floor: 'generate' });
    expect(built(next, 'laboratory-1').activated).toBe(false);
    expect(why(start, 'p1', activate('laboratory-1'))).toBe('cannot-activate');
  });

  it('also draws for Mega Factory', () => {
    const start = table(['laboratory-1', 'mega-factory-1'], [2, 2, 2]);
    const next = play(start, 'p1', activate('mega-factory-1', [0, 1, 2], { value: 6 }));
    expect(hand(next)).toHaveLength(1);
  });

  it('draws nothing with the deck and the discard pile empty, and counts as used', () => {
    const start = state();
    start.blueprintDeck = [];
    start.blueprintDiscard = [];
    const next = play(start, 'p1', goods);
    expect(hand(next)).toEqual([]);
    expect(next.laboratoryDraws).toBeUndefined();
    expect(built(next, 'laboratory-1')).toMatchObject({ activated: true, made: {} });
  });

  it('shows the drawn card to its player only', () => {
    const next = play(state(), 'p1', goods);
    const card = next.laboratoryDraws!.p1!;
    expect((viewFor(next, 'p1') as TableView).laboratoryDraw).toBe(card);
    for (const viewer of ['p2', null] as const) {
      const json = JSON.stringify(viewFor(next, viewer as SeatId));
      expect(json).not.toContain('laboratoryDraw');
      expect(json).not.toContain(`"${card}"`);
    }
    expect(JSON.stringify(viewFor(next, 'p1'))).not.toContain('laboratoryDraws');
  });
});

describe('Black Market', () => {
  const state = (held: BlueprintId[], dice = [3, 5]) =>
    table(['black-market-1'], dice, { held, energy: 0, metal: 0 });
  const trade = (card: BlueprintId, split?: { metal: number; energy: number }, die = 0) =>
    activate('black-market-1', [die], { discard: [card], ...(split && { split }) });

  it('turns a die and a blueprint into its build cost, once per round', () => {
    const start = state(['obelisk-1', 'dojo-1']);
    const next = play(start, 'p1', trade('obelisk-1'));
    expect(resources(next)).toEqual([3, 1]);
    expect(hand(next)).toEqual(['dojo-1']);
    expect(next.blueprintDiscard).toContain('obelisk-1');
    expect(player(next).dice[0]!.place).toEqual({ kind: 'card', card: 'black-market-1' });
    expect(built(next, 'black-market-1')).toMatchObject({ made: { metal: 3, energy: 1 } });
    expect(why(next, 'p1', trade('dojo-1', undefined, 1))).toBe('already-activated');
    expect(allBlueprints(next)).toEqual(EVERY_BLUEPRINT);
  });

  it('takes any die, whatever its value', () => {
    for (const value of [1, 2, 3, 4, 5, 6]) {
      expect(why(state(['dojo-1'], [value]), 'p1', trade('dojo-1'))).toBe('ok');
    }
  });

  it('gives at most 4, the player splitting a dearer card', () => {
    expect(blackMarketSplits('beacon-1')).toEqual([
      { metal: 2, energy: 2 },
      { metal: 1, energy: 3 },
      { metal: 0, energy: 4 },
    ]);
    const start = state(['beacon-1']);
    const next = play(start, 'p1', trade('beacon-1', { metal: 1, energy: 3 }));
    expect(resources(next)).toEqual([1, 3]);
    expect(why(start, 'p1', trade('beacon-1'))).toBe('split-needed');
    for (const split of [
      { metal: 3, energy: 1 },
      { metal: 2, energy: 1 },
      { metal: 2, energy: 4 },
      { metal: -1, energy: 5 },
    ]) {
      expect(why(start, 'p1', trade('beacon-1', split))).toBe('bad-split');
    }
  });

  it('ignores Megalith discount and refuses a split for a card of 4 or less', () => {
    expect(blackMarketValue('megalith-1')).toEqual({ metal: 5, energy: 2, split: true });
    expect(why(state(['dojo-1']), 'p1', trade('dojo-1', { metal: 1, energy: 1 }))).toBe(
      'bad-split',
    );
    expect(why(state(['golem-1']), 'p1', trade('golem-1'))).toBe('ok');
  });

  it('refuses a missing die or card, two of either, and a card not in hand', () => {
    const start = state(['dojo-1', 'golem-1']);
    expect(why(start, 'p1', activate('black-market-1', [], { discard: ['dojo-1'] }))).toBe(
      'wrong-dice',
    );
    expect(why(start, 'p1', activate('black-market-1', [0, 1], { discard: ['dojo-1'] }))).toBe(
      'wrong-dice',
    );
    expect(why(start, 'p1', activate('black-market-1', [0]))).toBe('bad-discard');
    expect(
      why(start, 'p1', activate('black-market-1', [0], { discard: ['dojo-1', 'golem-1'] })),
    ).toBe('bad-discard');
    expect(why(start, 'p1', trade('obelisk-1'))).toBe('not-in-hand');
  });

  it('lists legal moves that all pass, one per split', () => {
    const start = state(['beacon-1'], [3]);
    const moves = legalMoves(start, 'p1').filter((move) => move.type === 'activate');
    expect(moves).toHaveLength(3);
    for (const move of moves) expect(why(start, 'p1', move)).toBe('ok');
  });
});

describe('Replicator', () => {
  /** p1 with `cards` and Replicator built, `source` on marketplace space 0. */
  function copying(
    source: BlueprintId,
    dice: number[],
    { cards = [] as BlueprintId[], energy = 10, held = [] as BlueprintId[] } = {},
  ) {
    const state = table(['replicator-1', ...cards], dice, { energy, held });
    setMarketBlueprint(state, 0, source);
    return state;
  }
  const copy = (dice: number[], more: Partial<ActivateMove> = {}) =>
    activate('replicator-1', dice, { copy: 0, ...more });

  it('uses a marketplace recipe for 1 energy and its own costs, dice on Replicator', () => {
    const next = play(copying('biolab-1', [1]), 'p1', copy([0]));
    expect(player(next).goods).toBe(1);
    expect(resources(next)).toEqual([5, 8]);
    expect(player(next).dice[0]!.place).toEqual({ kind: 'card', card: 'replicator-1' });
    expect(built(next, 'replicator-1')).toEqual({
      card: 'replicator-1',
      activated: true,
      copied: 'biolab-1',
      made: { goods: 1 },
    });
    expect(next.marketplace.blueprints[0]).toBe('biolab-1');
    expect(player(nextRound(next)).compound[0]).toEqual({ card: 'replicator-1', activated: false });
  });

  it('takes the copied card choices and discards', () => {
    const harvester = play(copying('harvester-1', [2, 2]), 'p1', copy([0, 1], { option: 1 }));
    expect(player(harvester).energy).toBe(10 - 1 + 7);
    const incinerator = play(
      copying('incinerator-1', [], { held: ['dojo-1'] }),
      'p1',
      copy([], { discard: ['dojo-1'] }),
    );
    expect(resources(incinerator)).toEqual([4, 15]);
  });

  it('copies powers too: Training, Golem, Robot, Mega Factory and Black Market', () => {
    const dojo = play(copying('dojo-1', [2]), 'p1', copy([0]));
    expect(player(dojo).dice[0]).toEqual({ value: 5, place: null });
    expect(player(dojo).energy).toBe(8);

    const golem = play(copying('golem-1', []), 'p1', copy([], { value: 4 }));
    expect(player(golem).dice).toHaveLength(1);
    expect(player(golem).energy).toBe(5);

    const robot = play(copying('robot-1', []), 'p1', copy([]));
    expect(player(robot).dice).toHaveLength(1);
    expect(resources(robot)).toEqual([4, 9]);

    const mega = play(copying('mega-factory-1', [2, 2, 2]), 'p1', copy([0, 1, 2], { value: 6 }));
    expect(player(mega).goods).toBe(2);
    expect(player(mega).dice[0]!.place).toEqual({ kind: 'card', card: 'replicator-1' });

    const market = play(
      copying('black-market-1', [2], { held: ['obelisk-1'] }),
      'p1',
      copy([0], { discard: ['obelisk-1'] }),
    );
    expect(resources(market)).toEqual([8, 10]);
  });

  it('triggers Laboratory with a copied good', () => {
    const state = copying('biolab-1', [1], { cards: ['laboratory-1'] });
    expect(hand(play(state, 'p1', copy([0])))).toHaveLength(1);
  });

  it.each([
    'obelisk-1',
    'beacon-1',
    'megalith-1',
    'laboratory-1',
    'scrap-yard-1',
    'solar-array-1',
    'replicator-2',
  ] as const)('cannot copy %s', (source) => {
    expect(canBeCopied(source)).toBe(false);
    const state = copying(source, [1, 2]);
    expect(why(state, 'p1', copy([]))).toBe('cannot-copy');
    expect(legalMoves(state, 'p1').some((m) => m.type === 'activate' && m.copy === 0)).toBe(false);
  });

  it('may copy a kind already built, and both players the same card', () => {
    const state = copying('biolab-2', [1, 1], { cards: ['biolab-1'] });
    setCompound(state, 'p2', ['replicator-2']);
    Object.assign(player(state, 'p2'), { energy: 5, dice: [{ value: 1, place: null }] });
    let next = play(state, 'p1', activate('biolab-1', [0]));
    next = play(next, 'p1', copy([1]));
    next = play(next, 'p2', activate('replicator-2', [0], { copy: 0 }));
    expect(player(next).goods).toBe(2);
    expect(player(next, 'p2').goods).toBe(1);
  });

  it('is once per round, whichever card it copies', () => {
    const state = copying('biolab-1', [1, 1]);
    const next = play(state, 'p1', copy([0]));
    expect(why(next, 'p1', copy([1]))).toBe('already-activated');
  });

  it('says why a copy is refused', () => {
    const state = copying('biolab-1', [1]);
    expect(why(state, 'p1', activate('replicator-1', [0]))).toBe('copy-needed');
    expect(why(state, 'p1', copy([0], { copy: 4 }))).toBe('bad-position');
    expect(why(state, 'p1', copy([0], { copy: -1 }))).toBe('bad-position');
    state.marketplace.blueprints[1] = null;
    expect(why(state, 'p1', copy([0], { copy: 1 }))).toBe('empty-space');
    expect(why(table(['biolab-1'], [1]), 'p1', activate('biolab-1', [0], { copy: 0 }))).toBe(
      'bad-copy',
    );
    // Biolab needs 1 energy of its own, on top of Replicator's.
    player(state).energy = 1;
    expect(why(state, 'p1', copy([0]))).toBe('cannot-pay');
    player(state).energy = 0;
    expect(why(state, 'p1', copy([0]))).toBe('cannot-pay');
    player(state).energy = 2;
    expect(why(state, 'p1', copy([0]))).toBe('ok');
  });

  it('lists only legal copies', () => {
    const state = copying('biolab-1', [1, 4]);
    const moves = legalMoves(state, 'p1').filter((move) => move.type === 'activate');
    expect(moves.length).toBeGreaterThan(0);
    for (const move of moves) expect(why(state, 'p1', move)).toBe('ok');
  });
});

describe('the Engineer', () => {
  /** p1's market turn: the Engineer under the blue tool, `top` on top of the deck. */
  function hiring(top: BlueprintId[], compound: BlueprintId[] = [], energy = 4) {
    const state = newGame();
    state.tools = ['blue', 'green', 'orange', 'pink'];
    setContractor(state, 0, 'engineer-1');
    setHand(state, 'p1', ['obelisk-1']);
    setCompound(state, 'p1', compound);
    stack(state, top);
    Object.assign(player(state), { energy, metal: 1 });
    return state;
  }
  /** Moves `top` to the top of the deck, from wherever those cards are. */
  function stack(state: GameState, top: BlueprintId[]) {
    const keep = (card: BlueprintId) => !top.includes(card);
    for (const seat of state.seats) state.hands[seat] = hand(state, seat).filter(keep);
    state.marketplace.blueprints = state.marketplace.blueprints.map((card) =>
      card && keep(card) ? card : null,
    );
    state.blueprintDeck = [...top, ...state.blueprintDeck.filter(keep)];
  }
  const hire: FactoriesMove = { type: 'hire', position: 0, discard: 'obelisk-1' };

  it('builds the revealed card for 4 energy, with no cost and no tool card', () => {
    const next = play(hiring(['mega-factory-1']), 'p1', hire);
    expect(player(next).compound.map((b) => b.card)).toEqual(['mega-factory-1']);
    expect(resources(next)).toEqual([1, 0]);
    expect(hand(next)).toEqual([]);
    expect(next.engineer).toEqual({
      seat: 'p1',
      revealed: ['mega-factory-1'],
      built: 'mega-factory-1',
      triggers: [],
    });
    expect(next.market?.seat).toBe('p2');
  });

  it('cannot be hired without 4 energy', () => {
    expect(why(hiring(['biolab-1'], [], 3), 'p1', hire)).toBe('cannot-pay');
  });

  it('reveals again while the card cannot be built, discarding the others', () => {
    const state = hiring(
      ['biolab-2', 'megalith-2', 'obelisk-2'],
      ['biolab-1', 'megalith-1', 'scrap-yard-1'],
    );
    const next = play(state, 'p1', hire);
    expect(next.engineer).toMatchObject({
      revealed: ['biolab-2', 'megalith-2', 'obelisk-2'],
      built: 'obelisk-2',
      triggers: [{ card: 'scrap-yard-1', made: { metal: 1 } }],
    });
    expect(next.blueprintDiscard).toEqual(expect.arrayContaining(['biolab-2', 'megalith-2']));
    expect(allBlueprints(next)).toEqual(EVERY_BLUEPRINT);
  });

  it('builds a first Megalith at no cost', () => {
    const next = play(hiring(['megalith-1']), 'p1', hire);
    expect(next.engineer!.built).toBe('megalith-1');
    expect(resources(next)).toEqual([1, 0]);
  });

  it('uses the triggers up for the round', () => {
    let next = play(hiring(['obelisk-2'], ['solar-array-1']), 'p1', hire);
    expect(player(next).energy).toBe(2);
    toWork(next);
    setHand(next, 'p1', ['dojo-1', 'assembly-line-1']);
    Object.assign(player(next), { energy: 1 });
    next = play(next, 'p1', { type: 'build', card: 'dojo-1', discard: 'assembly-line-1' });
    expect(player(next).energy).toBe(0);
  });

  it('can end the game when it builds the tenth card', () => {
    const state = hiring(
      ['obelisk-2'],
      [1, 2, 3, 4]
        .map((n) => `beacon-${n}` as BlueprintId)
        .concat(['biolab-1', 'dojo-1', 'foundry-1', 'golem-1', 'robot-1']),
    );
    expect(play(state, 'p1', hire).endTriggered).toBe(1);
  });

  it('makes the deck again from the discard pile when it runs out, never twice the same', () => {
    const state = hiring([], ['biolab-1']);
    state.blueprintDeck = ['biolab-2'];
    state.blueprintDiscard = ['warehouse-1'];
    const next = play(state, 'p1', hire);
    const { revealed, built: card } = next.engineer!;
    expect(new Set(revealed).size).toBe(revealed.length);
    expect(revealed[0]).toBe('biolab-2');
    // The card discarded to hire is in the pile too.
    expect(['warehouse-1', 'obelisk-1']).toContain(card);
  });

  it('builds nothing when no blueprint left can be built', () => {
    // Deck empty; the pile holds only the card paid to hire, a Biolab already built.
    const state = hiring([], ['biolab-1']);
    state.tools[0] = 'orange';
    setHand(state, 'p1', ['biolab-2']);
    state.blueprintDeck = [];
    state.blueprintDiscard = [];
    const next = play(state, 'p1', { type: 'hire', position: 0, discard: 'biolab-2' });
    expect(next.engineer).toEqual({
      seat: 'p1',
      revealed: ['biolab-2'],
      built: null,
      triggers: [],
    });
    expect(next.blueprintDiscard).toEqual(['biolab-2']);
    expect(player(next).energy).toBe(0);
  });

  it('shows the reveals to everyone until the round ends', () => {
    let next = play(hiring(['biolab-2', 'obelisk-2'], ['biolab-1']), 'p1', hire);
    for (const viewer of ['p1', 'p2'] as const) {
      expect((viewFor(next, viewer) as TableView).engineer).toEqual(next.engineer);
    }
    next = toWork(next);
    next = nextRound(next);
    expect(next.engineer).toBeUndefined();
  });

  it('is the only way a card is built in the market phase', () => {
    const next = play(hiring(['biolab-2']), 'p1', hire);
    expect(kindOf(next.engineer!.built!)).toBe('biolab');
    expect(why(next, 'p2', buildBiolab)).toBe('wrong-phase');
  });
});

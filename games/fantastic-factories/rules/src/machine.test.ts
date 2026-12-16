// Solo mode (Fantastic Factories 08): The Machine's setup, its turn (the green die's market
// action, the work dice's goods), the end trigger, the scores and the result. Dice are forced by
// searching for an `rngState` whose next rolls are the ones wanted, so no test depends on luck.
import { nextRandom, runDue, type Viewer } from '@platform/engine';
import { checkGame } from '@platform/engine/testing';
import { describe, expect, it } from 'vitest';
import { BLUEPRINT_IDS, blueprintOf, CARD_TYPES, type BlueprintId, type CardType } from './cards';
import { fantasticFactories } from './definition';
import { checkMachineTurn, MACHINE_DIE_TYPES, machineTurnDue, playMachineTurn } from './machine';
import { machineScoreOf, outcome, rankingOf, scoreOf, standingsOf } from './outcome';
import { agentMove } from './random-play';
import { createGame } from './setup';
import { player, setMarketBlueprint } from './test-utils';
import {
  DIFFICULTIES,
  MACHINE_COLORS,
  MACHINE_ID,
  MACHINE_START_CARDS,
  type Difficulty,
  type FactoriesState,
  type GameState,
  type MachineColor,
  type MachineState,
} from './types';
import { gameViewFor, rankingInView, standingsInView, viewFor, type TableView } from './views';

const solo = (difficulty: Difficulty = 'easy', seed = 1): GameState =>
  createGame({ seats: ['p1'], seed, firstPlayer: 'p1', solo: difficulty });

const machineOf = (state: GameState): MachineState => state.machine as MachineState;

/** Blueprints of a type (the first ones in id order). */
const cardsOf = (type: CardType): BlueprintId[] =>
  BLUEPRINT_IDS.filter((id) => blueprintOf(id).type === type);

/** An `rngState` whose next five rolls (red, blue, purple, yellow, green) are `dice`. */
function rngFor(dice: Partial<Record<MachineColor, number>>): number {
  for (let candidate = 1; candidate < 2_000_000; candidate++) {
    let rng = candidate;
    let good = true;
    for (const color of MACHINE_COLORS) {
      const next = nextRandom(rng);
      rng = next.rngState;
      const want = dice[color];
      if (want !== undefined && 1 + Math.floor(next.value * 6) !== want) {
        good = false;
        break;
      }
    }
    if (good) return candidate;
  }
  throw new Error('no rngState found');
}

/** The player's market and work done: The Machine's turn is due, with `dice` to be rolled. */
function due(dice: Partial<Record<MachineColor, number>> = {}, difficulty?: Difficulty) {
  const state = solo(difficulty);
  state.phase = 'work';
  state.market = null;
  player(state).done = true;
  state.rngState = rngFor(dice);
  state.machineDue = 0;
  return state;
}

/** Puts a Monument on top so a draw can never change the counts of a type. */
const MONUMENT = 'obelisk-1' as BlueprintId;

describe('the Machine at setup', () => {
  it('deals 2, 3, 4 or 5 cards by difficulty, none a Monument, grouped by type', () => {
    expect(MACHINE_START_CARDS).toEqual({ easy: 2, medium: 3, hard: 4, insane: 5 });
    for (const difficulty of DIFFICULTIES) {
      for (let seed = 1; seed <= 60; seed++) {
        const state = solo(difficulty, seed);
        const machine = machineOf(state);
        expect(machine.difficulty).toBe(difficulty);
        expect(machine.compound).toHaveLength(MACHINE_START_CARDS[difficulty]);
        expect(machine.compound.every((card) => blueprintOf(card).type !== 'monument')).toBe(true);
        expect(machine).toMatchObject({ goods: 0, dice: [] });
        expect(machine.last).toBeUndefined();
        const ranks = machine.compound.map((card) => CARD_TYPES.indexOf(blueprintOf(card).type));
        expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
      }
    }
  });

  it('discards a Monument it is dealt and deals another, until the count is full', () => {
    // A Monument anywhere among the first draws ends up in the discard pile, never the compound.
    let seen = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const state = solo('insane', seed);
      const machine = machineOf(state);
      const monuments = state.blueprintDiscard.filter(
        (card) => blueprintOf(card).type === 'monument',
      );
      seen += monuments.length;
      expect(machine.compound).toHaveLength(5);
      expect(machine.compound.some((card) => monuments.includes(card))).toBe(false);
      // Every discarded card at setup is a Monument (nothing else is thrown away).
      expect(state.blueprintDiscard.length).toBe(monuments.length);
    }
    // 16+ Monuments in the 74 cards: over 300 deals some are certainly discarded.
    expect(seen).toBeGreaterThan(0);
  });

  it('keeps every blueprint in exactly one place', () => {
    for (const difficulty of DIFFICULTIES) {
      const state = solo(difficulty, 5);
      const all = [
        ...state.blueprintDeck,
        ...state.blueprintDiscard,
        ...state.marketplace.blueprints.filter((card) => card !== null),
        ...(state.hands.p1 ?? []),
        ...machineOf(state).compound,
      ].sort();
      expect(all).toEqual([...BLUEPRINT_IDS].sort());
    }
  });

  it('gives the player alone a normal start and leaves a game without solo untouched', () => {
    const state = solo('medium', 3);
    expect(state.seats).toEqual(['p1']);
    expect(state.hands.p1).toHaveLength(4);
    expect(state.marketplace.blueprints.filter(Boolean)).toHaveLength(4);
    expect(createGame({ seats: ['p1', 'p2'], seed: 3 }).machine).toBeUndefined();
  });

  it('refuses a Machine against two players', () => {
    expect(() => createGame({ seats: ['p1', 'p2'], seed: 1, solo: 'easy' })).toThrow();
  });

  it('is the same game for the same seed', () => {
    expect(solo('hard', 9)).toEqual(solo('hard', 9));
    expect(machineOf(solo('hard', 9)).compound).not.toEqual(machineOf(solo('hard', 10)).compound);
  });
});

describe('a one-player table (rules)', () => {
  const setup = (config: unknown, seats = ['p1'] as ['p1']) =>
    fantasticFactories.setup({
      config: fantasticFactories.configSchema.parse(config),
      seats,
      host: 'p1',
      seed: 4,
    });

  it('deals at once when its creator sits, for players 1 or for solo', () => {
    const alone = setup({ players: 1 }) as GameState;
    expect(alone).toMatchObject({ phase: 'market', seats: ['p1'] });
    expect(alone.machine).toBeUndefined();
    const machine = setup({ solo: 'hard' }) as GameState;
    expect(machine).toMatchObject({ phase: 'market', seats: ['p1'] });
    expect(machine.machine).toMatchObject({ difficulty: 'hard' });
    expect(machine.machine?.compound).toHaveLength(4);
    // A solo table is for one whatever `players` says.
    const ignored = setup({ players: 4, solo: 'easy' }) as GameState;
    expect(ignored.seats).toEqual(['p1']);
  });

  it('still waits for the others in a game for two', () => {
    expect(setup({ players: 2 })).toMatchObject({ phase: 'waiting' });
    expect(fantasticFactories.configSchema.safeParse({ solo: 'nope' }).success).toBe(false);
    expect(fantasticFactories.meta.minPlayers).toBe(1);
  });

  it('deals a rematch alone at once', () => {
    const previous = setup({ solo: 'easy' });
    const again = fantasticFactories.setup({
      config: fantasticFactories.configSchema.parse({ solo: 'easy' }),
      seats: ['p1'],
      host: 'p1',
      seed: 99,
      previous,
    }) as GameState;
    expect(again).toMatchObject({ phase: 'market', round: 1 });
    expect(again.machine?.goods).toBe(0);
  });

  it('plays the player market phase, then the work phase, with the round left open', () => {
    let state = setup({ solo: 'easy' });
    state = fantasticFactories.apply(
      state,
      { type: 'take-blueprint', position: 0 },
      { by: 'p1', at: 10 },
    );
    expect((state as GameState).phase).toBe('work');
    // The Machine does not play before the player is done.
    expect(fantasticFactories.schedule?.(state)).toEqual([]);
    state = fantasticFactories.apply(state, { type: 'done' }, { by: 'p1', at: 55 });
    const game = state as GameState;
    expect(game).toMatchObject({ phase: 'work', round: 1, machineDue: 55 });
    expect(machineTurnDue(game)).toBe(true);
    expect(fantasticFactories.schedule?.(state)).toEqual([
      { at: 55, move: { type: 'machine-turn' } },
    ]);
    // The player cannot act any more; the round waits for The Machine.
    expect(fantasticFactories.validate(state, { type: 'done' }, { by: 'p1', at: 60 }).ok).toBe(
      false,
    );
    const played = runDue(fantasticFactories, state, 55);
    expect(played.moves).toEqual([{ move: { type: 'machine-turn' }, by: 'system', at: 55 }]);
    const next = played.state as GameState;
    expect(next).toMatchObject({ phase: 'market', round: 2 });
    expect(next.machineDue).toBeUndefined();
    expect(next.players.p1?.done).toBe(false);
    expect(machineOf(next).dice.map((die) => die.color)).toEqual([...MACHINE_COLORS]);
    expect(machineOf(next).last?.round).toBe(1);
    expect(fantasticFactories.schedule?.(played.state)).toEqual([]);
  });
});

describe('the Machine move is the platform’s alone', () => {
  it('is refused from a seat, before it is due and in a game for several players', () => {
    const waiting = solo();
    const move = { type: 'machine-turn' } as const;
    const system = { by: 'system', at: 0 } as const;
    expect(fantasticFactories.validate(due(), move, { by: 'p1', at: 0 })).toEqual({
      ok: false,
      reason: 'not-allowed',
    });
    expect(fantasticFactories.validate(waiting, move, system)).toEqual({
      ok: false,
      reason: 'not-machine-turn',
    });
    const multi = createGame({ seats: ['p1', 'p2'], seed: 1, firstPlayer: 'p1' });
    multi.phase = 'work';
    multi.market = null;
    for (const seat of multi.seats) player(multi, seat).done = true;
    expect(fantasticFactories.validate(multi, move, system)).toEqual({
      ok: false,
      reason: 'not-machine-turn',
    });
    expect(fantasticFactories.validate(due(), move, system).ok).toBe(true);
    expect(checkMachineTurn(waiting)).toEqual({ ok: false, reason: 'not-machine-turn' });
    expect(() => playMachineTurn(waiting)).toThrow();
  });

  it('cannot be sent by a client (the move schema refuses it)', () => {
    expect(fantasticFactories.moveSchema.safeParse({ type: 'machine-turn' }).success).toBe(false);
  });

  it('is what the random player makes once the player is done', () => {
    const state = due();
    expect(agentMove(state, () => 0.5)).toEqual({ by: 'system', move: { type: 'machine-turn' } });
  });

  it('is never due in a game without The Machine', () => {
    const multi = createGame({ seats: ['p1', 'p2'], seed: 1, firstPlayer: 'p1' });
    multi.phase = 'work';
    for (const seat of multi.seats) player(multi, seat).done = true;
    expect(machineTurnDue(multi)).toBe(false);
  });
});

describe('the green die (market action)', () => {
  it.each([1, 2, 3, 4])('%i takes the blueprint at that position into its compound', (value) => {
    const state = due({ green: value });
    const before = structuredClone(state);
    const card = before.marketplace.blueprints[value - 1]!;
    const top = before.blueprintDeck[0]!;
    const next = playMachineTurn(state);
    const machine = machineOf(next);
    expect(machine.dice.find((die) => die.color === 'green')?.value).toBe(value);
    expect(machine.compound).toContain(card);
    expect(machine.compound).toHaveLength(machineOf(before).compound.length + 1);
    expect(machine.last).toMatchObject({ round: 1, took: card, discarded: null });
    // The space is refilled from the top of the deck; the other three are the same.
    expect(next.marketplace.blueprints[value - 1]).toBe(top);
    next.marketplace.blueprints.forEach((other, i) => {
      if (i !== value - 1) expect(other).toBe(before.marketplace.blueprints[i]);
    });
    expect(next.blueprintDiscard).toEqual(before.blueprintDiscard);
    expect(next.marketplace.contractors).toEqual(before.marketplace.contractors);
    expect(next.contractorDiscard).toEqual([]);
  });

  it('takes nothing from an empty position and goes straight to its work phase', () => {
    const state = due({ green: 3, red: 1, blue: 1, purple: 1, yellow: 1 });
    state.marketplace.blueprints[2] = null;
    state.blueprintDeck = [];
    state.blueprintDiscard = [];
    const start = machineOf(state).compound;
    const next = playMachineTurn(state);
    expect(machineOf(next).compound).toEqual(start);
    expect(machineOf(next).last).toMatchObject({ took: null, discarded: null });
    expect(next.marketplace.blueprints[2]).toBeNull();
    // Its goods still count: dice of 1 make a good for each type it has a card of.
    const types = new Set(start.map((card) => blueprintOf(card).type));
    const expected = (['red', 'blue', 'purple', 'yellow'] as const).filter((color) =>
      types.has(MACHINE_DIE_TYPES[color]),
    );
    expect(machineOf(next).last?.made).toEqual(expected);
    expect(machineOf(next).goods).toBe(expected.length);
    expect(next).toMatchObject({ phase: 'market', round: 2 });
  });

  it.each([
    [5, 'blueprints'],
    [6, 'contractors'],
  ] as const)('%i takes the top of the deck, then discards the %s row and refills it', (v, row) => {
    const state = due({ green: v });
    const before = structuredClone(state);
    const top = before.blueprintDeck[0]!;
    const next = playMachineTurn(state);
    const machine = machineOf(next);
    expect(machine.compound).toContain(top);
    expect(machine.last).toMatchObject({ took: top, discarded: row });
    if (row === 'blueprints') {
      expect(next.blueprintDiscard).toEqual([
        ...before.blueprintDiscard,
        ...before.marketplace.blueprints,
      ]);
      // Four new cards, the next ones of the deck.
      expect(next.marketplace.blueprints).toEqual(before.blueprintDeck.slice(1, 5));
      expect(next.marketplace.contractors).toEqual(before.marketplace.contractors);
      expect(next.contractorDiscard).toEqual([]);
    } else {
      expect(next.contractorDiscard).toEqual(before.marketplace.contractors);
      expect(next.marketplace.contractors).toEqual(before.contractorDeck.slice(0, 4));
      expect(next.marketplace.blueprints).toEqual(before.marketplace.blueprints);
      expect(next.blueprintDiscard).toEqual(before.blueprintDiscard);
      expect(next.blueprintDeck).toEqual(before.blueprintDeck.slice(1));
    }
  });

  it('keeps a Monument drawn from the deck with a 5 or 6, whatever it is', () => {
    for (const green of [5, 6]) {
      const state = due({ green });
      state.blueprintDeck = [MONUMENT, ...state.blueprintDeck.filter((card) => card !== MONUMENT)];
      state.marketplace.blueprints = state.marketplace.blueprints.map((card) =>
        card === MONUMENT ? null : card,
      );
      const next = playMachineTurn(state);
      expect(machineOf(next).compound).toContain(MONUMENT);
      expect(machineOf(next).last?.took).toBe(MONUMENT);
    }
  });

  it('keeps the compound grouped by type after a card is added', () => {
    const state = due({ green: 1 });
    machineOf(state).compound = [cardsOf('training')[0]!, cardsOf('utility')[0]!];
    setMarketBlueprint(state, 0, cardsOf('production')[0]!);
    const next = playMachineTurn(state);
    expect(machineOf(next).compound.map((card) => blueprintOf(card).type)).toEqual([
      'production',
      'utility',
      'training',
    ]);
  });

  it('makes a new deck from the discard pile when it runs out, as every draw does', () => {
    const state = due({ green: 5 });
    state.blueprintDiscard = state.blueprintDeck.splice(1);
    const top = state.blueprintDeck[0]!;
    const total = 74;
    const next = playMachineTurn(state);
    expect(machineOf(next).compound).toContain(top);
    const all = [
      ...next.blueprintDeck,
      ...next.blueprintDiscard,
      ...next.marketplace.blueprints.filter((card) => card !== null),
      ...(next.hands.p1 ?? []),
      ...machineOf(next).compound,
    ];
    expect(all).toHaveLength(total);
    expect(new Set(all).size).toBe(total);
  });
});

describe('the work dice (goods by card type)', () => {
  /** Training x2, Production x1, no Special, Utility x3 and a Monument that counts for nothing. */
  function arranged(dice: Partial<Record<MachineColor, number>>, goods = 0) {
    const state = due({ green: 1, ...dice });
    const machine = machineOf(state);
    machine.compound = [
      ...cardsOf('training').slice(0, 2),
      ...cardsOf('production').slice(0, 1),
      ...cardsOf('utility').slice(0, 3),
    ];
    machine.goods = goods;
    // The green die takes a Monument: no type's count changes.
    setMarketBlueprint(state, 0, MONUMENT);
    return state;
  }

  it('maps red, blue, purple and yellow to training, production, special and utility', () => {
    expect(MACHINE_DIE_TYPES).toEqual({
      red: 'training',
      blue: 'production',
      purple: 'special',
      yellow: 'utility',
    });
  });

  it('makes 1 good for each die at most the number of cards of its type', () => {
    const next = playMachineTurn(arranged({ red: 2, blue: 1, purple: 1, yellow: 3 }, 5));
    // red 2 <= 2, blue 1 <= 1, purple 1 > 0 cards, yellow 3 <= 3.
    expect(machineOf(next).last?.made).toEqual(['red', 'blue', 'yellow']);
    expect(machineOf(next).goods).toBe(8);
  });

  it('makes nothing when a die is above its type’s cards', () => {
    const next = playMachineTurn(arranged({ red: 3, blue: 2, purple: 6, yellow: 4 }, 2));
    expect(machineOf(next).last?.made).toEqual([]);
    expect(machineOf(next).goods).toBe(2);
  });

  it('never makes more than one good per die, however many cards there are', () => {
    const next = playMachineTurn(arranged({ red: 1, blue: 1, purple: 1, yellow: 1 }));
    expect(machineOf(next).goods).toBe(3);
    expect(machineOf(next).last?.made).toEqual(['red', 'blue', 'yellow']);
  });

  it('counts the cards after the green die’s card is added', () => {
    const state = arranged({ red: 3, blue: 1, purple: 1, yellow: 1 });
    // A third Training card arrives with the green die: red 3 now makes a good.
    setMarketBlueprint(state, 0, cardsOf('training')[2]!);
    const next = playMachineTurn(state);
    expect(machineOf(next).last?.made).toEqual(['red', 'blue', 'yellow']);
    // And a Special card makes purple 1 work.
    const other = arranged({ red: 6, blue: 6, purple: 1, yellow: 6 });
    setMarketBlueprint(other, 0, cardsOf('special')[0]!);
    expect(machineOf(playMachineTurn(other)).last?.made).toEqual(['purple']);
  });

  it('never makes a good from the green die', () => {
    const state = arranged({ red: 6, blue: 6, purple: 6, yellow: 6, green: 1 });
    expect(machineOf(playMachineTurn(state)).goods).toBe(0);
  });

  it('shows what its turn did until the next one', () => {
    const next = playMachineTurn(arranged({ red: 1, blue: 1, purple: 1, yellow: 1 }));
    const machine = machineOf(next);
    expect(machine.dice).toHaveLength(5);
    expect(machine.dice.every((die) => die.value >= 1 && die.value <= 6)).toBe(true);
    expect(machine.last).toMatchObject({ round: 1, took: MONUMENT });
    // Kept through the next market phase.
    expect(next.phase).toBe('market');
  });
});

describe('the end trigger and the extra round', () => {
  it('is set by The Machine at 12 goods only', () => {
    const state = arranged12(11, { red: 1, blue: 1, purple: 1, yellow: 1 });
    const next = playMachineTurn(state);
    expect(machineOf(next).goods).toBeGreaterThanOrEqual(12);
    expect(next.endTriggered).toBe(1);
    // Everyone plays one more round.
    expect(next).toMatchObject({ phase: 'market', round: 2 });
  });

  function arranged12(goods: number, dice: Partial<Record<MachineColor, number>>) {
    const state = due({ green: 1, ...dice });
    const machine = machineOf(state);
    machine.compound = [
      cardsOf('training')[0]!,
      cardsOf('production')[0]!,
      cardsOf('special')[0]!,
      cardsOf('utility')[0]!,
    ];
    machine.goods = goods;
    setMarketBlueprint(state, 0, MONUMENT);
    return state;
  }

  it('is not set by 11 goods, nor by 10 cards', () => {
    const state = arranged12(10, { red: 6, blue: 6, purple: 6, yellow: 1 });
    expect(machineOf(playMachineTurn(state)).goods).toBe(11);
    expect(playMachineTurn(state).endTriggered).toBeNull();
    const cards = arranged12(0, { red: 6, blue: 6, purple: 6, yellow: 6 });
    machineOf(cards).compound = [
      ...cardsOf('training').slice(0, 5),
      ...cardsOf('production').slice(0, 5),
    ];
    expect(machineOf(cards).compound).toHaveLength(10);
    expect(playMachineTurn(cards).endTriggered).toBeNull();
  });

  it('is set by the player as usual (12 goods), the extra round then ends the game', () => {
    const state = due({ green: 1, red: 6, blue: 6, purple: 6, yellow: 6 });
    player(state).goods = 12;
    const next = playMachineTurn(state);
    expect(next.endTriggered).toBe(1);
    expect(next).toMatchObject({ phase: 'market', round: 2 });
    // Round 2: the player plays, then The Machine; the game is over.
    const extra = structuredClone(next);
    extra.phase = 'work';
    extra.market = null;
    player(extra).done = true;
    extra.rngState = rngFor({});
    const last = playMachineTurn(extra);
    expect(last.phase).toBe('over');
    expect(outcome(last)).not.toBeNull();
  });

  it('plays the extra round for both when The Machine triggers, then the game ends', () => {
    let state = arranged12(11, { red: 1, blue: 1, purple: 1, yellow: 1 });
    state = playMachineTurn(state);
    expect(state.phase).toBe('market');
    expect(outcome(state)).toBeNull();
    state.phase = 'work';
    state.market = null;
    player(state).done = true;
    state = playMachineTurn(state);
    expect(state.phase).toBe('over');
    // Reaching 12 again changes nothing.
    expect(state.endTriggered).toBe(1);
    expect(machineOf(state).last?.round).toBe(2);
  });
});

describe('the scores and the result', () => {
  /** A finished game: the player has `mine` points (goods), The Machine `theirs`. */
  function finished(mine: number, theirs: number): GameState {
    const state = solo('medium', 2);
    state.phase = 'over';
    state.market = null;
    state.endTriggered = 1;
    state.players.p1!.goods = mine;
    const machine = machineOf(state);
    machine.compound = [cardsOf('training')[0]!, cardsOf('utility')[0]!];
    // Score = goods + 2 cards.
    machine.goods = theirs - 2;
    return state;
  }

  it('scores The Machine at 1 per good, 1 per card and 1 more per Monument', () => {
    const machine: MachineState = {
      difficulty: 'easy',
      compound: [cardsOf('training')[0]!, cardsOf('utility')[0]!, 'obelisk-1', 'beacon-1'],
      goods: 4,
      dice: [],
    };
    expect(machineScoreOf(machine)).toBe(4 + 4 + 2);
    // Prestige of the cards is ignored.
    machine.compound = [cardsOf('special')[0]!];
    expect(machineScoreOf(machine)).toBe(5);
    machine.compound = ['megalith-1'];
    machine.goods = 0;
    expect(machineScoreOf(machine)).toBe(2);
  });

  it('scores the player as usual (goods and prestige)', () => {
    const state = finished(5, 0);
    state.players.p1!.compound = [{ card: 'beacon-1', activated: false }];
    expect(scoreOf(state, 'p1')).toBe(5 + blueprintOf('beacon-1').prestige);
  });

  it('wins for the player only with MORE points', () => {
    const state = finished(13, 12);
    expect(rankingOf(state, { p1: 4 })).toEqual([['p1'], [MACHINE_ID]]);
    expect(outcome(state)).toEqual({
      kind: 'competitive',
      ranking: [['p1'], [MACHINE_ID]],
      scores: { p1: 13, [MACHINE_ID]: 12 },
      opponents: [{ id: MACHINE_ID, name: 'the-machine' }],
    });
  });

  it('loses with fewer points', () => {
    const state = finished(11, 12);
    expect(outcome(state)).toMatchObject({ ranking: [[MACHINE_ID], ['p1']] });
  });

  it('loses with EQUAL points: no tie break, not even more metal or energy', () => {
    const state = finished(12, 12);
    state.players.p1!.metal = 9;
    state.players.p1!.energy = 9;
    state.hands.p1 = [...(state.hands.p1 ?? []), ...state.hands.p1!];
    expect(outcome(state)).toEqual({
      kind: 'competitive',
      ranking: [[MACHINE_ID], ['p1']],
      scores: { p1: 12, [MACHINE_ID]: 12 },
      opponents: [{ id: MACHINE_ID, name: 'the-machine' }],
    });
  });

  it('is the same in a view and in the state', () => {
    for (const [mine, theirs] of [
      [13, 12],
      [12, 12],
      [3, 12],
    ] as const) {
      const state = finished(mine, theirs);
      const view = gameViewFor(state, 'p1');
      expect(rankingInView(view)).toEqual((outcome(state) as { ranking: string[][] }).ranking);
      expect(standingsInView(view)).toEqual(
        standingsOf(state, { p1: (state.hands.p1 ?? []).length }),
      );
    }
  });

  it('lists The Machine in the standings with no tie break, a shared score or not', () => {
    const lines = standingsOf(finished(12, 12), { p1: 4 });
    expect(lines.map((line) => [line.seat, line.place, line.score, line.tieBreak])).toEqual([
      [MACHINE_ID, 1, 12, null],
      ['p1', 2, 12, null],
    ]);
    const win = standingsOf(finished(15, 12), { p1: 4 });
    expect(win.map((line) => [line.seat, line.place])).toEqual([
      ['p1', 1],
      [MACHINE_ID, 2],
    ]);
    const machine = win[1]!;
    expect(machine).toMatchObject({ goods: 10, prestige: 2, metal: 0, energy: 0, cards: 0 });
  });

  it('ends the game with the outcome in the definition too', () => {
    expect(fantasticFactories.outcome(finished(20, 10))).toMatchObject({
      ranking: [['p1'], [MACHINE_ID]],
    });
    expect(fantasticFactories.outcome(solo())).toBeNull();
  });

  it('ranks the player first exactly when strictly ahead, for every pair of scores', () => {
    for (let mine = 0; mine <= 30; mine++) {
      for (let theirs = 2; theirs <= 30; theirs++) {
        const result = outcome(finished(mine, theirs));
        if (!result || result.kind !== 'competitive') throw new Error('no outcome');
        expect(result.ranking, `${mine} v ${theirs}`).toEqual(
          mine > theirs ? [['p1'], [MACHINE_ID]] : [[MACHINE_ID], ['p1']],
        );
      }
    }
  });
});

describe('the view of a solo game', () => {
  it('shows The Machine in full (its dice and compound are public) and no deck', () => {
    const state = playMachineTurn(due({ green: 2 }));
    const view = viewFor(state, 'p1') as TableView;
    expect(view.machine).toEqual(state.machine);
    expect(view.machine?.dice).toHaveLength(5);
    const json = JSON.stringify(view);
    expect(json).not.toMatch(/rngState|"seed"|"blueprintDeck"|"contractorDeck"|machineDue/);
    expect(viewFor(solo(), 'p1')).toMatchObject({ machine: { goods: 0, dice: [] } });
  });

  it('has no Machine in a game of several players', () => {
    const view = gameViewFor(createGame({ seats: ['p1', 'p2'], seed: 1 }), 'p1');
    expect(view.machine).toBeUndefined();
  });

  it("shows a waiting table's difficulty", () => {
    const waiting: FactoriesState = {
      phase: 'waiting',
      seated: [],
      players: 1,
      seed: 1,
      solo: 'hard',
    };
    expect(viewFor(waiting, 'p1')).toMatchObject({ phase: 'waiting', solo: 'hard' });
  });
});

describe('contractors that give to an opponent in a solo game', () => {
  const hire = (kind: string) => {
    const game = solo('easy', 6);
    game.tools = ['blue', 'green', 'orange', 'pink'];
    const tool = BLUEPRINT_IDS.find((id) => blueprintOf(id).tool === 'blue')!;
    game.hands.p1 = [tool];
    const id = [...game.contractorDeck, ...game.marketplace.contractors].find((c) =>
      c?.startsWith(`${kind}-`),
    )!;
    game.contractorDeck = game.contractorDeck.filter((c) => c !== id);
    game.marketplace.contractors[0] = id;
    const before = structuredClone(game);
    const move = { type: 'hire', position: 0, discard: tool } as const;
    const check = fantasticFactories.validate(game, move, { by: 'p1', at: 0 });
    expect(check).toEqual({ ok: true });
    return { before, next: fantasticFactories.apply(game, move, { by: 'p1', at: 0 }) as GameState };
  };

  it('gives the player their own share and the opponent’s is ignored', () => {
    const electrician = hire('electrician');
    expect(electrician.next.players.p1!.energy).toBe(electrician.before.players.p1!.energy + 5);
    const miner = hire('miner');
    expect(miner.next.players.p1!.metal).toBe(miner.before.players.p1!.metal + 3);
    const architect = hire('architect');
    // Discards one card for the hire and draws 3; nothing is drawn for anyone else.
    expect(architect.next.hands.p1).toHaveLength(3);
    expect(Object.keys(architect.next.players)).toEqual(['p1']);
    expect(architect.next.blueprintDeck).toHaveLength(architect.before.blueprintDeck.length - 3);
  });
});

describe('solo games through the engine test kit', () => {
  const loose = (player: FactoriesState, view: unknown, viewer: Viewer): string[] => {
    if (player.phase === 'waiting') return [];
    const json = JSON.stringify(view);
    const leaks = [
      'rngState',
      '"seed"',
      '"blueprintDeck"',
      '"contractorDeck"',
      'machineDue',
    ].filter((key) => json.includes(key));
    const open = new Set<string>([
      ...player.blueprintDiscard,
      ...player.contractorDiscard,
      ...player.marketplace.blueprints.filter((card) => card !== null),
      ...player.marketplace.contractors.filter((card) => card !== null),
      ...player.seats.flatMap((seat) => player.players[seat]!.compound.map((b) => b.card)),
      ...(player.machine?.compound ?? []),
      ...(player.machine?.last?.took ? [player.machine.last.took] : []),
      ...(player.engineer?.revealed ?? []),
      ...(player.hands[viewer as 'p1'] ?? []),
      ...(player.laboratoryDraws?.[viewer as 'p1'] ? [player.laboratoryDraws.p1!] : []),
    ]);
    for (const id of json.match(/(?<=")[a-z][a-z-]*-\d+(?=")/g) ?? []) {
      if (!open.has(id)) leaks.push(`${id}, to ${String(viewer)}`);
    }
    return leaks;
  };

  for (const difficulty of DIFFICULTIES) {
    it(`plays and replays ${difficulty} games to a win or a loss, with a fixed seed`, () => {
      for (let seed = 1; seed <= 8; seed++) {
        const {
          outcome: result,
          final,
          moves,
        } = checkGame({
          definition: fantasticFactories,
          config: { solo: difficulty },
          seats: ['p1'],
          seed,
          nextMove: (state, random) => agentMove(state, random),
          findLeaks: loose,
        });
        if (result.kind !== 'competitive') throw new Error('competitive game expected');
        expect(result.ranking.flat().sort()).toEqual([MACHINE_ID, 'p1']);
        expect(result.opponents).toEqual([{ id: MACHINE_ID, name: 'the-machine' }]);
        const game = final as GameState;
        expect(machineOf(game).difficulty).toBe(difficulty);
        // The Machine plays after every round of the player, so as many turns as rounds.
        expect(moves.filter((m) => m.by === 'system')).toHaveLength(game.round);
        const mine = scoreOf(game, 'p1');
        const theirs = machineScoreOf(machineOf(game));
        expect(result.scores).toEqual({ p1: mine, [MACHINE_ID]: theirs });
        expect(result.ranking[0]).toEqual(mine > theirs ? ['p1'] : [MACHINE_ID]);
      }
    }, 60_000);
  }

  it('plays the same game twice from the same seed', () => {
    const run = () =>
      checkGame({
        definition: fantasticFactories,
        config: { solo: 'hard' },
        seats: ['p1'],
        seed: 12,
        nextMove: (state, random) => agentMove(state, random),
      });
    const a = run();
    const b = run();
    expect(b.final).toEqual(a.final);
    expect(b.moves).toEqual(a.moves);
  });

  it('plays a one-player game without The Machine too (players 1)', () => {
    const { outcome: result } = checkGame({
      definition: fantasticFactories,
      config: { players: 1 },
      seats: ['p1'],
      seed: 3,
      nextMove: (state, random) => agentMove(state, random),
    });
    expect(result.kind).toBe('competitive');
  });
});

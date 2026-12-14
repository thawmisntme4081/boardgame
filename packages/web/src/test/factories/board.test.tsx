// Fantastic Factories' plain board, through its client module (as the shell loads it).
import factories from '@factories/client';
import {
  createGame,
  viewFor,
  type BlueprintId,
  type ContractorId,
  type GameState,
  type SeatId,
  type TableView,
} from '@factories/rules';
import type { FactoriesMove } from '@factories/rules/definition';
import type { PlatformApi, RematchState, SeatPresence } from '@platform/ui/game';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const NO_REMATCH: RematchState = { by: null, config: null, accepted: [] };
const presence: SeatPresence = {
  you: 'p1',
  p1: { name: 'Ana', online: true, creator: true },
  p2: { name: 'Ben', online: true, creator: false },
  p3: { name: 'Cy', online: true, creator: false },
};

const send = vi.fn<(move: FactoriesMove) => Promise<boolean>>();
const rematch = vi.fn(async () => true);
const declineRematch = vi.fn(async () => true);
const leave = vi.fn(async () => {});

beforeEach(() => {
  send.mockReset().mockResolvedValue(true);
  rematch.mockClear();
  declineRematch.mockClear();
  leave.mockClear();
  factories.reset?.();
  factories.connect({ send, rematch, declineRematch, leave } as unknown as PlatformApi<
    unknown,
    unknown
  > as never);
});
afterEach(cleanup);

/** A dealt game, p1 first; tools fixed so the hire selects are known. */
function deal(players = 3): GameState {
  const game = createGame({
    seats: (['p1', 'p2', 'p3'] as const).slice(0, players),
    seed: 1,
    firstPlayer: 'p1',
  });
  game.tools = ['blue', 'green', 'orange', 'pink'];
  return game;
}

/** A work phase with the given hand, compound and dice for p1. */
function work(
  patch: { hand?: BlueprintId[]; compound?: BlueprintId[]; dice?: number[] } = {},
): GameState {
  const game = deal();
  game.phase = 'work';
  game.market = null;
  for (const seat of game.seats) {
    game.players[seat]!.dice = [1, 2, 3, 5].map((value) => ({ value, place: null }));
  }
  if (patch.hand) game.hands.p1 = patch.hand;
  if (patch.compound) {
    game.players.p1!.compound = patch.compound.map((card) => ({ card, activated: false }));
  }
  if (patch.dice) game.players.p1!.dice = patch.dice.map((value) => ({ value, place: null }));
  return game;
}

const view = (game: GameState, seat: SeatId = 'p1') => viewFor(game, seat) as TableView;

const board = (shown: TableView, offer: RematchState = NO_REMATCH) => (
  <factories.Board view={shown} presence={presence} connection="online" rematch={offer} />
);
const show = (game: GameState, offer?: RematchState) => render(board(view(game), offer));

const region = (name: string | RegExp) => screen.getByRole('region', { name });
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const select = (name: string) => screen.getByRole<HTMLSelectElement>('combobox', { name });
const choose = (name: string, value: string) =>
  fireEvent.change(select(name), { target: { value } });
const options = (element: HTMLSelectElement) =>
  [...element.options].map((o) => o.value).filter(Boolean);
/** Clicks and lets the send settle, so the board stops being busy. */
const click = async (element: HTMLElement) => {
  await act(async () => {
    fireEvent.click(element);
  });
};

describe('the market phase', () => {
  it('enables nothing for a player who is not on turn', () => {
    const game = deal();
    game.market!.seat = 'p2';
    show(game);
    expect(screen.getByRole('status')).toHaveTextContent('Ben drafts a card.');
    for (const b of within(region('Marketplace')).getAllByRole('button')) expect(b).toBeDisabled();
  });

  it('takes the blueprint of each space', async () => {
    show(deal());
    const takes = screen.getAllByRole('button', { name: /^Take / });
    expect(takes).toHaveLength(4);
    for (const [position, take] of takes.entries()) {
      await click(take);
      expect(send).toHaveBeenLastCalledWith({ type: 'take-blueprint', position });
    }
    expect(button('Pass')).toBeDisabled();
  });

  it('refreshes a row for metal or energy, once, and only when payable', async () => {
    const game = deal();
    show(game);
    for (const row of ['blueprints', 'contractors'] as const) {
      for (const pay of ['metal', 'energy'] as const) {
        await click(button(`Refresh ${row} (1 ${pay})`));
        expect(send).toHaveBeenLastCalledWith({ type: 'refresh-row', row, pay });
      }
    }
    cleanup();
    game.players.p1!.metal = 0;
    show(game);
    expect(button('Refresh blueprints (1 metal)')).toBeDisabled();
    expect(button('Refresh blueprints (1 energy)')).toBeEnabled();
    cleanup();
    game.market!.refreshed = true;
    show(game);
    expect(button('Refresh blueprints (1 energy)')).toBeDisabled();
  });

  it('hires with a blueprint of the space’s tool and names the opponent', async () => {
    const game = deal();
    // Miner above the blue space; Fulfillment Center is blue, Biolab orange.
    game.marketplace.contractors = ['miner-1', 'investor-1', 'investor-2', 'investor-3'];
    game.hands.p1 = ['fulfillment-center-1', 'biolab-1'];
    show(game);
    const row = button('Hire Miner').closest('li')!;
    const discard = within(row).getByRole<HTMLSelectElement>('combobox', {
      name: 'Blueprint to discard',
    });
    expect(options(discard)).toEqual(['fulfillment-center-1']);
    expect(button('Hire Miner')).toBeDisabled();
    fireEvent.change(discard, { target: { value: 'fulfillment-center-1' } });
    // With two opponents, one must be named.
    expect(button('Hire Miner')).toBeDisabled();
    const opponent = within(row).getByRole<HTMLSelectElement>('combobox', {
      name: 'Opponent who gets the share',
    });
    expect(options(opponent)).toEqual(['p2', 'p3']);
    fireEvent.change(opponent, { target: { value: 'p3' } });
    await click(button('Hire Miner'));
    expect(send).toHaveBeenLastCalledWith({
      type: 'hire',
      position: 0,
      discard: 'fulfillment-center-1',
      opponent: 'p3',
    });
  });

  it('asks for no opponent with two players', async () => {
    const game = deal(2);
    game.marketplace.contractors[0] = 'miner-1' as ContractorId;
    game.hands.p1 = ['fulfillment-center-1'];
    show(game);
    expect(screen.queryByRole('combobox', { name: 'Opponent who gets the share' })).toBeNull();
    fireEvent.change(within(button('Hire Miner').closest('li')!).getByRole('combobox'), {
      target: { value: 'fulfillment-center-1' },
    });
    await click(button('Hire Miner'));
    expect(send).toHaveBeenLastCalledWith({
      type: 'hire',
      position: 0,
      discard: 'fulfillment-center-1',
    });
  });
});

describe('the Headquarters', () => {
  it('offers each die only the floors it may go to', async () => {
    show(work({ dice: [1, 5] }));
    const hq = region('Headquarters');
    expect(
      within(hq)
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-label')),
    ).toEqual([
      'Research: Place die 1 (1)',
      'Research: Place die 2 (5)',
      'Generate: Place die 1 (1)',
      'Mine: Place die 2 (5)',
    ]);
    await click(button('Mine: Place die 2 (5)'));
    expect(send).toHaveBeenLastCalledWith({ type: 'place-hq', die: 1, floor: 'mine' });
  });

  it('offers nothing for a placed die or a full floor', () => {
    const game = work({ dice: [1, 2, 3, 2] });
    for (const die of game.players.p1!.dice.slice(0, 3)) {
      die.place = { kind: 'hq', floor: 'generate' };
    }
    show(game);
    const hq = region('Headquarters');
    expect(
      within(hq)
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-label')),
    ).toEqual(['Research: Place die 4 (2)']);
  });
});

describe('building and activating', () => {
  it('builds once a card and a discard of its tool are chosen', async () => {
    const game = work({ hand: ['dojo-1', 'foundry-1', 'gymnasium-1'] });
    show(game);
    expect(button('Build')).toBeDisabled();
    choose('Card to build', 'dojo-1');
    expect(options(select('Blueprint to discard (same tool)'))).toEqual(['foundry-1']);
    expect(button('Build')).toBeDisabled();
    choose('Blueprint to discard (same tool)', 'foundry-1');
    await click(button('Build'));
    expect(send).toHaveBeenLastCalledWith({ type: 'build', card: 'dojo-1', discard: 'foundry-1' });
  });

  it('keeps Build off when the card cannot be paid', () => {
    const game = work({ hand: ['megalith-1', 'dojo-1', 'megalith-2'] });
    show(game);
    choose('Card to build', 'megalith-1');
    choose('Blueprint to discard (same tool)', 'megalith-2');
    expect(button('Build')).toBeDisabled();
  });

  it('activates with the chosen die', async () => {
    show(work({ compound: ['power-plant-1'] }));
    expect(button('Activate Power Plant')).toBeDisabled();
    choose('Die 1', '3');
    await click(button('Activate Power Plant'));
    expect(send).toHaveBeenLastCalledWith({ type: 'activate', card: 'power-plant-1', dice: [3] });
  });

  it('chooses among a card’s recipes and needs two different matching dice', async () => {
    show(work({ compound: ['harvester-1'], dice: [4, 4, 2] }));
    choose('Die 1', '0');
    choose('Die 2', '0');
    expect(button('Activate Harvester')).toBeDisabled();
    choose('Die 2', '2');
    expect(button('Activate Harvester')).toBeDisabled();
    choose('Die 2', '1');
    choose('Recipe', '1');
    await click(button('Activate Harvester'));
    expect(send).toHaveBeenLastCalledWith({
      type: 'activate',
      card: 'harvester-1',
      dice: [0, 1],
      option: 1,
    });
  });

  it('activates with a blueprint discarded', async () => {
    show(work({ compound: ['incinerator-1'], hand: ['dojo-1'] }));
    expect(button('Activate Incinerator')).toBeDisabled();
    choose('Discard 1', 'dojo-1');
    await click(button('Activate Incinerator'));
    expect(send).toHaveBeenLastCalledWith({
      type: 'activate',
      card: 'incinerator-1',
      dice: [],
      discard: ['dojo-1'],
    });
  });

  it('keeps an unaffordable recipe off', () => {
    const game = work({ compound: ['battery-factory-1'] });
    show(game);
    expect(button('Activate Battery Factory')).toBeDisabled();
  });

  it('shows no button for a card already used or without a recipe', () => {
    const game = work({ compound: ['power-plant-1', 'obelisk-1', 'dojo-1'] });
    game.players.p1!.compound[0]!.activated = true;
    show(game);
    expect(
      within(region('Your compound')).queryAllByRole('button', { name: /^Activate/ }),
    ).toHaveLength(0);
    expect(region('Your compound')).toHaveTextContent('Activated this round');
  });
});

describe('Done', () => {
  it('sends Done with no discard under the limits', async () => {
    show(work());
    await click(button('Done'));
    expect(send).toHaveBeenLastCalledWith({ type: 'done' });
  });

  const over = () => {
    const game = work({
      hand: Array.from({ length: 5 }, (_, i) => `obelisk-${i + 1}` as BlueprintId).concat(
        Array.from({ length: 4 }, (_, i) => `beacon-${i + 1}` as BlueprintId),
        ['foundry-1', 'dojo-1', 'dojo-2'],
      ),
    });
    Object.assign(game.players.p1!, { metal: 4, energy: 10 });
    return game;
  };

  it('fills in the discard owed over the limits', async () => {
    show(over());
    expect(screen.getByRole('alert')).toHaveTextContent('discard 2 metal or energy and 2 cards');
    await click(button('Done'));
    expect(send).toHaveBeenLastCalledWith({
      type: 'done',
      discard: { metal: 0, energy: 2, cards: ['dojo-1', 'dojo-2'] },
    });
  });

  it('lets the player change it, and stays off until it is exact', async () => {
    show(over());
    choose('Metal to discard', '1');
    expect(button('Done')).toBeDisabled();
    choose('Energy to discard', '1');
    expect(button('Done')).toBeEnabled();
    const cards = within(screen.getByRole('group', { name: 'Cards to discard' }));
    const boxes = cards.getAllByRole('checkbox');
    fireEvent.click(boxes[10]!);
    fireEvent.click(boxes[11]!);
    expect(button('Done')).toBeDisabled();
    fireEvent.click(boxes[0]!);
    fireEvent.click(boxes[1]!);
    await click(button('Done'));
    expect(send).toHaveBeenLastCalledWith({
      type: 'done',
      discard: { metal: 1, energy: 1, cards: ['obelisk-1', 'obelisk-2'] },
    });
  });

  it('offers nothing more once done', () => {
    const game = work({ compound: ['power-plant-1'], hand: ['dojo-1', 'foundry-1'] });
    game.players.p1!.done = true;
    show(game);
    expect(screen.getByText('You are done. Waiting for the others.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Place die/ })).toBeNull();
    choose('Die 1', '0');
    expect(button('Activate Power Plant')).toBeDisabled();
    choose('Card to build', 'dojo-1');
    choose('Blueprint to discard (same tool)', 'foundry-1');
    expect(button('Build')).toBeDisabled();
  });
});

describe('one move at a time, and the picks', () => {
  it('sends nothing else until the server answered', async () => {
    let answer!: (ok: boolean) => void;
    send.mockImplementationOnce(() => new Promise<boolean>((resolve) => (answer = resolve)));
    show(work());
    await click(button('Research: Place die 1 (1)'));
    expect(button('Research: Place die 2 (2)')).toBeDisabled();
    expect(button('Done')).toBeDisabled();
    fireEvent.click(button('Done'));
    expect(send).toHaveBeenCalledTimes(1);
    await act(async () => answer(false));
    expect(button('Done')).toBeEnabled();
  });

  it('keeps the picks through another player’s move, and forgets them on the player’s own', () => {
    const game = work({ hand: ['dojo-1', 'foundry-1'] });
    const first = view(game);
    const { rerender } = render(board(first));
    choose('Card to build', 'dojo-1');

    const others = structuredClone(game);
    others.players.p2!.metal += 3;
    others.players.p2!.done = true;
    others.hands.p2!.pop();
    const next = view(others);
    act(() => factories.onView!(next, first, presence));
    rerender(board(next));
    expect(select('Card to build').value).toBe('dojo-1');

    const own = structuredClone(others);
    own.players.p1!.energy += 1;
    const after = view(own);
    act(() => factories.onView!(after, next, presence));
    rerender(board(after));
    expect(select('Card to build').value).toBe('');
  });

  it('forgets them when the player leaves the room', () => {
    show(work({ hand: ['dojo-1', 'foundry-1'] }));
    choose('Card to build', 'dojo-1');
    act(() => factories.reset!());
    expect(select('Card to build').value).toBe('');
  });
});

describe('the table', () => {
  it('shows every player, their hand only as a count', () => {
    const game = work();
    show(game);
    const players = region('Players');
    expect(within(players).getByRole('listitem', { name: 'Ben' })).toHaveTextContent(
      '4 cards in hand',
    );
    expect(region('Your hand (4)')).toBeVisible();
  });

  it('warns of the last round and leaves through the platform', async () => {
    const game = work();
    game.endTriggered = 1;
    game.round = 2;
    show(game);
    expect(screen.getByText('This is the last round.')).toBeVisible();
    await click(button('Leave'));
    expect(leave).toHaveBeenCalled();
  });
});

describe('game over', () => {
  function over() {
    const game = deal();
    game.phase = 'over';
    game.market = null;
    for (const [seat, goods] of [
      ['p1', 12],
      ['p2', 12],
      ['p3', 5],
    ] as const) {
      game.players[seat]!.goods = goods;
    }
    return game;
  }

  it('shows the ranking with shared places', () => {
    show(over());
    expect(
      within(screen.getByRole('list', { name: 'Final scores' }))
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['1. Ana, Ben: 12 points (Shared place)', '3. Cy: 5 points']);
  });

  it('asks to play again, then waits for the others, or takes it back', async () => {
    const { rerender } = show(over());
    expect(screen.queryByRole('button', { name: 'Not now' })).toBeNull();
    await click(button('Play again'));
    expect(rematch).toHaveBeenCalledTimes(1);
    rerender(board(view(over()), { by: 'p1', config: {}, accepted: ['p1', 'p2'] }));
    expect(screen.getByText('Waiting for Cy.')).toBeVisible();
    expect(button('Play again')).toBeDisabled();
    await click(button('Not now'));
    expect(declineRematch).toHaveBeenCalled();
  });

  it('says who offered', () => {
    show(over(), { by: 'p2', config: {}, accepted: ['p2'] });
    expect(screen.getByText('Ben wants to play again.')).toBeVisible();
    expect(button('Play again')).toBeEnabled();
  });
});

describe('refusal texts', () => {
  const sources = import.meta.glob<string>(
    [
      '../../../../../games/fantastic-factories/rules/src/*.ts',
      '!../../../../../games/fantastic-factories/rules/src/*.test.ts',
    ],
    { query: '?raw', import: 'default', eager: true },
  );
  const codes = [
    ...new Set(
      Object.values(sources).flatMap((source) =>
        [...source.matchAll(/(?:fail\(|reason: [^'\n]*\? )'([a-z-]+)'/g)].map((m) => m[1]!),
      ),
    ),
  ];

  it('are there for every reason the rules refuse a move with', () => {
    expect(codes.length).toBeGreaterThan(25);
    const missing = codes.filter((code) => !factories.errorText!(code));
    expect(missing).toEqual([]);
    expect(factories.errorText!('no-such-code')).toBeUndefined();
  });

  it('include cannot-activate (a Monument)', () => {
    expect(factories.errorText!('cannot-activate')).toBeDefined();
  });
});

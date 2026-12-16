// Fantastic Factories' board, through its client module (as the shell loads it).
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
import {
  forgetNames,
  rememberNames,
  type PlatformApi,
  type RematchState,
  type SeatPresence,
} from '@platform/ui/game';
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

/** A dealt game, p1 first; tools fixed so it is known which cards pay for a hire. */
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
const query = (name: string | RegExp) => screen.queryByRole('button', { name });
/** The hand's cards, in hand order (two copies of a card have the same name). */
const handCards = () => within(region(/^Your hand/)).queryAllByRole<HTMLButtonElement>('button');
const handCard = (i: number) => handCards()[i]!;
/** A built card of the player's compound, by name. */
const built = (name: string) =>
  within(region('Your compound')).getByRole<HTMLButtonElement>('button', {
    name: new RegExp(`^${name} · `),
  });
/** A die of the tray (not yet placed). */
const trayDie = (n: number) => button(new RegExp(`^Die ${n}: `));
/** The marketplace's blueprint (0) or contractor (1) spaces. */
const space = (row: 0 | 1, position: number) =>
  within(
    within(within(region('Marketplace')).getAllByRole('list')[row]!).getAllByRole('listitem')[
      position
    ]!,
  ).getByRole<HTMLButtonElement>('button');
/** Shows `after` in place of `before`, as a new view from the server does. */
const next = (
  rerender: (ui: ReturnType<typeof board>) => void,
  before: TableView,
  after: TableView,
) => {
  act(() => factories.onView!(after, before, presence));
  rerender(board(after));
};
/** Clicks and lets the send settle, so the board stops being busy. */
const click = async (element: HTMLElement) => {
  await act(async () => {
    fireEvent.click(element);
  });
};

describe('the top bar', () => {
  it('shows the round, the phase, whose turn it is, who goes first and the end condition', () => {
    show(deal());
    expect(screen.getByText('Round 1')).toBeVisible();
    const phases = screen.getByRole('list', { name: 'Phases' });
    expect(within(phases).getByText('1 Market')).toHaveAttribute('aria-current', 'step');
    expect(within(phases).getByText('2 Work')).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Your turn: take one blueprint or hire one contractor.',
    );
    expect(screen.getByText('First player: Ana')).toBeVisible();
    expect(screen.getByText('Ends at 12 goods or 10 built')).toBeVisible();
  });

  it('names who is still working', () => {
    const game = work();
    game.players.p2!.done = true;
    show(game);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Everyone works at the same time. Still working: Ana, Cy.',
    );
  });

  it('puts the final round banner in the place of the end condition', () => {
    const game = work();
    game.endTriggered = 1;
    show(game);
    expect(screen.getByText('The game ends after round 2.')).toBeVisible();
    expect(screen.queryByText(/^Ends at/)).toBeNull();
    cleanup();
    game.round = 2;
    show(game);
    expect(screen.getByText('This is the last round.')).toBeVisible();
  });

  it('opens the short rules, and leaves through the platform', async () => {
    show(work());
    await click(button('Rules'));
    const rules = screen.getByRole('dialog', { name: 'Rules in short' });
    expect(rules).toHaveTextContent('Keep at most 12 metal and energy together and 10 cards.');
    expect(rules).toHaveTextContent('Once a player has 12 goods or 10 cards built');
    await click(within(rules).getByRole('button', { name: 'Close' }));
    await click(button('Leave'));
    const confirm = screen.getByRole('dialog', { name: 'Leave the game?' });
    await click(within(confirm).getByRole('button', { name: 'Leave' }));
    expect(leave).toHaveBeenCalled();
  });
});

describe('the market phase', () => {
  it('enables nothing for a player who is not on turn', () => {
    const game = deal();
    game.market!.seat = 'p2';
    show(game);
    expect(screen.getByRole('status')).toHaveTextContent('Ben is choosing a card.');
    const market = region('Marketplace');
    expect(market).toHaveTextContent('Ben is choosing.');
    for (const b of within(market).getAllByRole('button')) expect(b).toBeDisabled();
    for (const b of handCards()) expect(b).toBeDisabled();
  });

  it('takes the blueprint of each space: pick it, then "Take"', async () => {
    show(deal());
    expect(button('Take')).toBeDisabled();
    for (let position = 0; position < 4; position++) {
      await click(space(0, position));
      expect(space(0, position)).toHaveAttribute('aria-pressed', 'true');
      await click(button(/^Take /));
      expect(send).toHaveBeenLastCalledWith({ type: 'take-blueprint', position });
    }
    expect(query('Pass')).toBeNull();
  });

  it('refreshes a row for metal or energy, once, and only when payable', async () => {
    const game = deal();
    show(game);
    const newRow = (i: number) => screen.getAllByRole('button', { name: 'New row for 1' })[i]!;
    for (const [i, row] of (['blueprints', 'contractors'] as const).entries()) {
      for (const pay of ['metal', 'energy'] as const) {
        await click(newRow(i));
        await click(button(`Refresh ${row} (1 ${pay})`));
        expect(send).toHaveBeenLastCalledWith({ type: 'refresh-row', row, pay });
        expect(query(`Refresh ${row} (1 ${pay})`)).toBeNull();
      }
    }
    cleanup();
    game.players.p1!.metal = 0;
    show(game);
    await click(newRow(0));
    expect(button('Refresh blueprints (1 metal)')).toBeDisabled();
    expect(button('Refresh blueprints (1 energy)')).toBeEnabled();
    cleanup();
    game.market!.refreshed = true;
    show(game);
    expect(newRow(0)).toBeDisabled();
    expect(newRow(1)).toBeDisabled();
  });

  it('counts both decks and opens a discard pile to show every card', async () => {
    const game = deal();
    game.blueprintDiscard = [game.blueprintDeck.shift()!, game.blueprintDeck.shift()!];
    show(game);
    const market = within(region('Marketplace'));
    expect(market.getByText(`Deck ${game.blueprintDeck.length},`)).toBeVisible();
    expect(market.getByText(`Deck ${game.contractorDeck.length},`)).toBeVisible();
    expect(button('discard 0')).toBeDisabled();
    await click(button('discard 2'));
    const pile = screen.getByRole('dialog', { name: 'Discarded blueprints (2)' });
    expect(within(pile).getAllByRole('listitem')).toHaveLength(2);
  });

  it('hires: the contractor, a hand card of the space’s tool, the opponent', async () => {
    const game = deal();
    // Miner above the blue space; Fulfillment Center is blue, Biolab orange.
    game.marketplace.contractors = ['miner-1', 'investor-1', 'investor-2', 'investor-3'];
    game.hands.p1 = ['fulfillment-center-1', 'biolab-1'];
    show(game);
    expect(space(1, 0)).toHaveAccessibleName(
      'Miner: Gain 3 metal. Pick an opponent to gain 1. Hired with a blue blueprint.',
    );
    await click(space(1, 0));
    expect(button('Hire Miner')).toBeDisabled();
    expect(region('Marketplace')).toHaveTextContent(
      'Hire the Miner: pick a blue card in your hand to discard.',
    );
    expect(region(/^Your hand/)).toHaveTextContent('Only blue cards can pay for the Miner.');
    expect(handCard(0)).toBeEnabled();
    expect(handCard(1)).toBeDisabled();
    await click(handCard(0));
    expect(handCard(0)).toHaveAttribute('aria-pressed', 'true');
    // With two opponents, one must be named.
    expect(button('Hire Miner')).toBeDisabled();
    const opponents = within(screen.getByRole('group', { name: 'Opponent who gets the share' }));
    expect(opponents.getAllByRole('button').map((b) => b.textContent)).toEqual(['Ben', 'Cy']);
    await click(opponents.getByRole('button', { name: 'Cy' }));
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
    await click(space(1, 0));
    await click(handCard(0));
    expect(screen.queryByRole('group', { name: 'Opponent who gets the share' })).toBeNull();
    await click(button('Hire Miner'));
    expect(send).toHaveBeenLastCalledWith({
      type: 'hire',
      position: 0,
      discard: 'fulfillment-center-1',
    });
  });

  it('offers "Pass" only when nothing can be taken or hired', async () => {
    const game = deal();
    game.marketplace.blueprints = [null, null, null, null];
    game.marketplace.contractors = [null, null, null, null];
    show(game);
    expect(region('Marketplace')).toHaveTextContent('There is nothing to take or hire.');
    expect(within(region('Marketplace')).getAllByText('Empty')).toHaveLength(8);
    await click(button('Pass'));
    expect(send).toHaveBeenLastCalledWith({ type: 'pass' });
  });

  it('shows the player’s resources above the compound', () => {
    show(deal());
    const mine = within(screen.getByRole('list', { name: 'Your resources' }));
    expect(mine.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '1metal',
      '2energy',
      '0goods',
    ]);
  });
});

describe('the Headquarters', () => {
  const spaces = () =>
    within(region('Headquarters'))
      .queryAllByRole('button')
      .map((b) => b.getAttribute('aria-label'));

  it('lights the rooms that take the picked die, with the gain in the next space', async () => {
    show(work({ dice: [1, 5] }));
    expect(trayDie(1)).toHaveAttribute('aria-pressed', 'true');
    expect(spaces()).toEqual(['Research: Place die 1 (1)', 'Generate: Place die 1 (1)']);
    await click(trayDie(2));
    expect(spaces()).toEqual(['Research: Place die 2 (5)', 'Mine: Place die 2 (5)']);
    expect(button('Mine: Place die 2 (5)')).toHaveTextContent('+1');
    await click(button('Mine: Place die 2 (5)'));
    expect(send).toHaveBeenLastCalledWith({ type: 'place-hq', die: 1, floor: 'mine' });
  });

  it('counts the matching bonus in the next space and in the room’s total', () => {
    const game = work({ dice: [3, 3] });
    game.players.p1!.dice[0]!.place = { kind: 'hq', floor: 'generate' };
    show(game);
    expect(button('Generate: Place die 2 (3)')).toHaveTextContent('+4');
    expect(region('Headquarters')).not.toHaveTextContent('Match');
    cleanup();
    game.players.p1!.dice[1]!.place = { kind: 'hq', floor: 'generate' };
    show(game);
    expect(region('Headquarters')).toHaveTextContent('7');
    expect(region('Headquarters')).toHaveTextContent('Match +1');
    expect(screen.getByText('All your dice are placed.')).toBeVisible();
  });

  it('offers nothing in a full room', () => {
    const game = work({ dice: [1, 2, 3, 2] });
    for (const die of game.players.p1!.dice.slice(0, 3)) {
      die.place = { kind: 'hq', floor: 'generate' };
    }
    show(game);
    expect(spaces()).toEqual(['Research: Place die 4 (2)']);
  });

  it('says what the last placement brought', () => {
    const game = work({ dice: [5, 1] });
    const before = view(game);
    const { rerender } = render(board(before));
    const after = structuredClone(game);
    after.players.p1!.dice[0]!.place = { kind: 'hq', floor: 'mine' };
    after.players.p1!.metal += 1;
    next(rerender, before, view(after));
    expect(region('Your dice and resources')).toHaveTextContent('You gained 1 metal.');
  });

  it('shows the marketplace read only when asked', async () => {
    show(work());
    expect(screen.queryByRole('region', { name: 'Marketplace' })).toBeNull();
    await click(button('Show marketplace'));
    const market = within(region('Marketplace'));
    expect(market.getAllByRole('listitem')).toHaveLength(8);
    expect(market.queryByRole('button')).toBeNull();
    await click(button('Hide marketplace'));
    expect(screen.queryByRole('region', { name: 'Marketplace' })).toBeNull();
  });
});

describe('building', () => {
  it('builds: the card, then another of its tool to discard', async () => {
    show(work({ hand: ['dojo-1', 'foundry-1', 'gymnasium-1'] }));
    expect(region(/^Your hand/)).toHaveTextContent('3 of 10 cards.');
    // Gymnasium is the only pink card: nothing can pay for it.
    expect(handCard(2)).toBeDisabled();
    await click(handCard(0));
    expect(handCard(0)).toHaveAttribute('aria-pressed', 'true');
    expect(region(/^Your hand/)).toHaveTextContent(
      'Build Dojo: pays 1 metal and 1 energy. Now pick another orange card to discard.',
    );
    // While a card is being built, no room takes the die.
    expect(within(region('Headquarters')).queryAllByRole('button')).toHaveLength(0);
    await click(handCard(1));
    expect(send).toHaveBeenLastCalledWith({ type: 'build', card: 'dojo-1', discard: 'foundry-1' });
  });

  it('lets the card be put back', async () => {
    show(work({ hand: ['dojo-1', 'foundry-1'] }));
    await click(handCard(0));
    await click(handCard(0));
    expect(handCard(0)).toHaveAttribute('aria-pressed', 'false');
    expect(send).not.toHaveBeenCalled();
  });

  it('dims a card that cannot be paid', () => {
    show(work({ hand: ['megalith-1', 'megalith-2'] }));
    expect(handCard(0)).toBeDisabled();
    expect(handCard(1)).toBeDisabled();
  });
});

describe('activating', () => {
  it('runs a one-die card at once with the picked die', async () => {
    show(work({ compound: ['power-plant-1'] }));
    await click(trayDie(3));
    await click(built('Power Plant'));
    expect(send).toHaveBeenLastCalledWith({ type: 'activate', card: 'power-plant-1', dice: [2] });
  });

  it('runs a card without a die at once', async () => {
    const game = work({ compound: ['battery-factory-1'] });
    game.players.p1!.energy = 4;
    show(game);
    await click(built('Battery Factory'));
    expect(send).toHaveBeenLastCalledWith({
      type: 'activate',
      card: 'battery-factory-1',
      dice: [],
    });
  });

  it('fills two dice and chooses the recipe before "Activate"', async () => {
    show(work({ compound: ['harvester-1'], dice: [4, 4, 2] }));
    await click(built('Harvester'));
    expect(region('Your compound')).toHaveTextContent('put 1 more die on it.');
    expect(button('Activate Harvester')).toBeDisabled();
    // The die on the card left the tray; the 2 does not match.
    expect(query(/^Die 1: /)).toBeNull();
    await click(trayDie(3));
    expect(built('Harvester')).toBeDisabled();
    await click(trayDie(2));
    await click(built('Harvester'));
    expect(region('Your compound')).toHaveTextContent('choose what it makes.');
    expect(button('Activate Harvester')).toBeDisabled();
    await click(button('7 energy'));
    await click(button('Activate Harvester'));
    expect(send).toHaveBeenLastCalledWith({
      type: 'activate',
      card: 'harvester-1',
      dice: [0, 1],
      option: 1,
    });
  });

  it('can be canceled', async () => {
    show(work({ compound: ['harvester-1'], dice: [4, 4] }));
    await click(built('Harvester'));
    await click(button('Cancel'));
    expect(query('Activate Harvester')).toBeNull();
    expect(trayDie(1)).toBeEnabled();
    expect(send).not.toHaveBeenCalled();
  });

  it('picks the blueprint a card discards from the hand', async () => {
    show(work({ compound: ['incinerator-1'], hand: ['dojo-1'] }));
    await click(built('Incinerator'));
    expect(region('Your compound')).toHaveTextContent('pick 1 card in your hand to discard.');
    expect(button('Activate Incinerator')).toBeDisabled();
    await click(handCard(0));
    await click(button('Activate Incinerator'));
    expect(send).toHaveBeenLastCalledWith({
      type: 'activate',
      card: 'incinerator-1',
      dice: [],
      discard: ['dojo-1'],
    });
  });

  it('keeps an unaffordable card and a Monument off', () => {
    show(work({ compound: ['battery-factory-1', 'obelisk-1'] }));
    expect(built('Battery Factory')).toBeDisabled();
    expect(built('Obelisk')).toBeDisabled();
  });

  it('shows a used card with its die and what it made', () => {
    const game = work({ compound: ['power-plant-1'] });
    game.players.p1!.compound[0] = { card: 'power-plant-1', activated: true, made: { energy: 5 } };
    game.players.p1!.dice = [{ value: 5, place: { kind: 'card', card: 'power-plant-1' } }];
    show(game);
    const card = built('Power Plant');
    expect(card).toBeDisabled();
    expect(card).toHaveAccessibleName(/Activated this round/);
    expect(within(card).getByRole('img', { name: 'Red die showing 5' })).toBeInTheDocument();
    expect(card).toHaveTextContent('Made:+5');
  });

  it('counts the built cards and groups them by type', () => {
    show(work({ compound: ['obelisk-1', 'foundry-1', 'biolab-1'] }));
    expect(region('Your compound')).toHaveTextContent('3 of 10 built');
    expect(
      within(region('Your compound'))
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-label')!.split(' · ')[0]),
    ).toEqual(['Biolab', 'Foundry', 'Obelisk']);
  });
});

describe('Done', () => {
  it('warns of the unplaced dice and sends Done with no discard under the limits', async () => {
    show(work());
    await click(button('Done, leave 4 dice'));
    expect(send).toHaveBeenLastCalledWith({ type: 'done' });
    cleanup();
    show(work({ dice: [] }));
    expect(button('Done')).toBeEnabled();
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
  const prompt = () => within(screen.getByRole('dialog', { name: 'Discard before you finish' }));

  it('opens the discard prompt with the default filled in', async () => {
    show(over());
    await click(button('Done, leave 4 dice'));
    expect(send).not.toHaveBeenCalled();
    expect(prompt().getByText('Metal and energy to discard: 2 of 2')).toBeVisible();
    expect(prompt().getByText('Cards to discard: 2 of 2')).toBeVisible();
    await click(prompt().getByRole('button', { name: 'Discard and finish' }));
    expect(send).toHaveBeenLastCalledWith({
      type: 'done',
      discard: { metal: 0, energy: 2, cards: ['dojo-1', 'dojo-2'] },
    });
  });

  it('lets the player change it, and stays off until it is exact', async () => {
    show(over());
    await click(button('Done, leave 4 dice'));
    const confirm = () => prompt().getByRole('button', { name: 'Discard and finish' });
    const cards = () =>
      prompt()
        .getAllByRole('button')
        .filter((b) => b.hasAttribute('aria-pressed'));
    await click(prompt().getByRole('button', { name: 'Discard less energy' }));
    expect(confirm()).toBeDisabled();
    await click(prompt().getByRole('button', { name: 'Discard more metal' }));
    expect(confirm()).toBeEnabled();
    await click(cards()[10]!);
    await click(cards()[11]!);
    expect(confirm()).toBeDisabled();
    await click(cards()[0]!);
    await click(cards()[1]!);
    await click(confirm());
    expect(send).toHaveBeenLastCalledWith({
      type: 'done',
      discard: { metal: 1, energy: 1, cards: ['obelisk-1', 'obelisk-2'] },
    });
  });

  it('waits once done, with nothing left to do', () => {
    const game = work({ compound: ['power-plant-1'], hand: ['dojo-1', 'foundry-1'] });
    game.players.p1!.done = true;
    show(game);
    expect(button('Waiting')).toBeDisabled();
    expect(screen.getByText('You are done. Waiting for the others.')).toBeVisible();
    expect(trayDie(1)).toBeDisabled();
    expect(within(region('Headquarters')).queryAllByRole('button')).toHaveLength(0);
    expect(built('Power Plant')).toBeDisabled();
    for (const b of handCards()) expect(b).toBeDisabled();
  });
});

describe('one move at a time, and the picks', () => {
  it('sends nothing else until the server answered', async () => {
    let answer!: (ok: boolean) => void;
    send.mockImplementationOnce(() => new Promise<boolean>((resolve) => (answer = resolve)));
    show(work());
    await click(button('Research: Place die 1 (1)'));
    expect(button('Research: Place die 1 (1)')).toBeDisabled();
    expect(button(/^Done/)).toBeDisabled();
    fireEvent.click(button(/^Done/));
    expect(send).toHaveBeenCalledTimes(1);
    await act(async () => answer(false));
    expect(button(/^Done/)).toBeEnabled();
  });

  it('keeps the picks through another player’s move, and forgets them on the player’s own', async () => {
    const game = work({ hand: ['dojo-1', 'foundry-1'] });
    const first = view(game);
    const { rerender } = render(board(first));
    await click(handCard(0));

    const others = structuredClone(game);
    others.players.p2!.metal += 3;
    others.players.p2!.done = true;
    others.hands.p2!.pop();
    const second = view(others);
    next(rerender, first, second);
    expect(handCard(0)).toHaveAttribute('aria-pressed', 'true');

    const own = structuredClone(others);
    own.players.p1!.energy += 1;
    next(rerender, second, view(own));
    expect(handCard(0)).toHaveAttribute('aria-pressed', 'false');
  });

  it('forgets them when the player leaves the room', async () => {
    show(work({ hand: ['dojo-1', 'foundry-1'] }));
    await click(handCard(0));
    act(() => factories.reset!());
    expect(handCard(0)).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('the opponents column', () => {
  const opponent = (name: string) => within(region('Players')).getByRole('listitem', { name });

  it('shows each opponent, not the viewer, with counts, dice and 10 spaces', () => {
    const game = work();
    Object.assign(game.players.p2!, { metal: 3, energy: 4, goods: 5 });
    game.players.p2!.dice = [
      { value: 2, place: null },
      { value: 6, place: { kind: 'hq', floor: 'mine' } },
    ];
    game.players.p3!.done = true;
    show(game);
    expect(within(region('Players')).queryByRole('listitem', { name: 'Ana' })).toBeNull();
    const ben = opponent('Ben');
    expect(ben).toHaveTextContent('Working');
    expect(ben).toHaveTextContent('5/12');
    expect(ben).toHaveTextContent('0 of 10 built');
    expect(within(ben).getByRole('img', { name: 'cards in hand' }).parentElement).toHaveTextContent(
      '4',
    );
    const dice = within(within(ben).getByRole('list', { name: 'Dice' })).getAllByRole('img');
    expect(dice.map((d) => d.getAttribute('aria-label'))).toEqual([
      'Blue die showing 2',
      'Blue die showing 6',
    ]);
    expect(dice[0]).not.toHaveClass('opacity-40');
    expect(dice[1]).toHaveClass('opacity-40');
    expect(
      within(within(ben).getByRole('list', { name: 'Compound' })).getAllByRole('listitem'),
    ).toHaveLength(10);
    expect(opponent('Cy')).toHaveTextContent('Done');
  });

  it('says what each did on the market turn', () => {
    const game = deal();
    game.players.p2!.drafted = 'took';
    game.players.p3!.drafted = 'hired';
    show(game);
    expect(opponent('Ben')).toHaveTextContent('Took a card');
    expect(opponent('Cy')).toHaveTextContent('Hired');
    cleanup();
    delete game.players.p2!.drafted;
    game.players.p3!.drafted = 'passed';
    show(game);
    expect(opponent('Ben')).toHaveTextContent('Waiting');
    expect(opponent('Cy')).toHaveTextContent('Passed');
  });

  it('shows a building’s full card on hover, focus and click', async () => {
    const game = work();
    game.players.p2!.compound = ['beacon-1', 'beacon-2'].map((card) => ({
      card: card as BlueprintId,
      activated: false,
    }));
    show(game);
    const [first, second] = within(opponent('Ben')).getAllByRole('button');
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.mouseEnter(second!);
    // The second Beacon built is worth 3.
    expect(screen.getByRole('tooltip')).toHaveTextContent('Beacon');
    expect(screen.getByRole('tooltip')).toHaveTextContent('3');
    fireEvent.mouseLeave(second!);
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.focus(first!);
    expect(first).toHaveAccessibleDescription(/Beacon/);
    fireEvent.keyDown(first!, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();
    await click(first!);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    fireEvent.blur(first!);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });
});

describe('game over', () => {
  function over(metal: [number, number, number] = [1, 1, 1]) {
    const game = deal();
    game.phase = 'over';
    game.market = null;
    for (const [i, seat] of (['p1', 'p2', 'p3'] as const).entries()) {
      game.players[seat]!.goods = [12, 12, 5][i]!;
      game.players[seat]!.metal = metal[i]!;
    }
    return game;
  }
  const scores = () => screen.getByRole('dialog', { name: 'Final scores' });
  const lines = () =>
    within(scores())
      .getAllByRole('listitem')
      .map((li) => [...li.children].map((child) => child.textContent));

  it('shows the ranking with shared places', () => {
    show(over());
    // Every line holding a shared place says so, the first one too.
    expect(lines()).toEqual([
      ['1.Ana12 points', '12 goods + 0 prestige', 'Shared place'],
      ['1.Ben12 points', '12 goods + 0 prestige', 'Shared place'],
      ['3.Cy5 points', '5 goods + 0 prestige'],
    ]);
  });

  it('names the tie break used', () => {
    show(over([1, 3, 0]));
    expect(lines()[0]![0]).toBe('1.Ben12 points');
    expect(lines()[1]).toEqual([
      '2.Ana12 points',
      '12 goods + 0 prestige',
      'Tie broken by metal: 1',
    ]);
  });

  it('can be closed and reopened', async () => {
    show(over());
    await click(button('Close'));
    expect(screen.queryByRole('dialog')).toBeNull();
    await click(button('Final scores'));
    expect(scores()).toBeVisible();
  });

  it('asks to play again, then waits for the others, or takes it back', async () => {
    const { rerender } = show(over());
    expect(query('Not now')).toBeNull();
    await click(button('Play again'));
    expect(rematch).toHaveBeenCalledTimes(1);
    rerender(board(view(over()), { by: 'p1', config: {}, accepted: ['p1', 'p2'] }));
    expect(screen.getByText('Waiting for Cy.')).toBeVisible();
    expect(button('Play again')).toBeDisabled();
    await click(button('Not now'));
    expect(declineRematch).toHaveBeenCalled();
  });

  it('keeps a leaver’s name in the scores and waits only for those still seated', () => {
    const left: SeatPresence = { you: 'p1', p1: presence.p1!, p3: presence.p3! };
    rememberNames(presence);
    render(
      <factories.Board
        view={view(over())}
        presence={left}
        connection="online"
        rematch={{ by: 'p1', config: {}, accepted: ['p1'] }}
      />,
    );
    expect(lines()[1]![0]).toBe('1.Ben12 points');
    expect(screen.getByText('Waiting for Cy.')).toBeVisible();
    forgetNames();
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
    // `not-machine-turn` only refuses the platform's own move (The Machine's turn): no player is
    // ever shown it, so it has no text.
    const missing = codes.filter(
      (code) => code !== 'not-machine-turn' && !factories.errorText!(code),
    );
    expect(missing).toEqual([]);
    expect(factories.errorText!('no-such-code')).toBeUndefined();
  });

  it('include cannot-activate (a Monument)', () => {
    expect(factories.errorText!('cannot-activate')).toBeDefined();
  });
});

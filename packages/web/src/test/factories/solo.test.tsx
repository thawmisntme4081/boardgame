// Fantastic Factories solo mode (phase 08): the lobby's choice of The Machine and its difficulty,
// The Machine's box on the board, the player's white dice, and the game-over result (win, lose,
// equal points are a loss), in English, Vietnamese and French.
import factories from '@factories/client';
import {
  blueprintOf,
  createGame,
  kindOf,
  machineScoreOf,
  viewFor,
  type BlueprintId,
  type GameState,
  type TableView,
} from '@factories/rules';
import type { PlatformApi, RematchState, SeatPresence } from '@platform/ui/game';
import { setLanguage } from '@platform/ui/i18n';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../../api';
import { usePlatform } from '../../store';
import { renderAt, resetStore } from '../fixtures';
import en from '../../../../../games/fantastic-factories/client/src/locales/en.json';
import fr from '../../../../../games/fantastic-factories/client/src/locales/fr.json';
import vi_ from '../../../../../games/fantastic-factories/client/src/locales/vi.json';

vi.mock('../../api', async (actual) => ({
  ...(await actual<typeof import('../../api')>()),
  createRoom: vi.fn(async () => true),
}));

const NO_REMATCH: RematchState = { by: null, config: null, accepted: [] };
const presence: SeatPresence = {
  you: 'p1',
  p1: { name: 'Ana', online: true, creator: true },
};
const rematch = vi.fn(async () => true);

beforeEach(() => {
  resetStore();
  vi.clearAllMocks();
  rematch.mockClear();
  factories.reset?.();
  factories.connect({
    send: vi.fn(async () => true),
    rematch,
    declineRematch: vi.fn(async () => true),
    leave: vi.fn(async () => {}),
  } as unknown as PlatformApi<unknown, unknown> as never);
});
afterEach(() => {
  cleanup();
  setLanguage('en');
});

describe('the lobby’s Machine option', () => {
  const mode = () => screen.findByRole('radiogroup', { name: 'Opponent' });

  it('offers other players (the default) or The Machine, and hides the count in solo', async () => {
    await renderAt('/play/fantastic-factories');
    const group = await mode();
    expect(
      within(group)
        .getAllByRole('radio')
        .map((r) => r.textContent),
    ).toEqual(['Other players', 'The Machine (solo)']);
    expect(within(group).getByRole('radio', { name: 'Other players' })).toBeChecked();
    expect(screen.getByRole('radiogroup', { name: 'Players' })).toBeVisible();
    expect(screen.queryByRole('radiogroup', { name: 'Difficulty' })).toBeNull();

    await userEvent.click(within(group).getByRole('radio', { name: 'The Machine (solo)' }));
    expect(screen.queryByRole('radiogroup', { name: 'Players' })).toBeNull();
    const difficulty = screen.getByRole('radiogroup', { name: 'Difficulty' });
    expect(
      within(difficulty)
        .getAllByRole('radio')
        .map((r) => r.textContent),
    ).toEqual(['Easy', 'Medium', 'Hard', 'Insane']);
    expect(within(difficulty).getByRole('radio', { name: 'Easy' })).toBeChecked();
  });

  it.each(['Easy', 'Medium', 'Hard', 'Insane'])(
    'creates a solo game at %s difficulty',
    async (name) => {
      await renderAt('/play/fantastic-factories');
      await userEvent.click(
        within(await mode()).getByRole('radio', { name: 'The Machine (solo)' }),
      );
      await userEvent.click(screen.getByRole('radio', { name }));
      expect(screen.getByRole('radio', { name })).toBeChecked();
      await userEvent.type(screen.getByLabelText('Your name'), 'Ana');
      await userEvent.click(screen.getByRole('button', { name: 'Create a game' }));
      expect(api.createRoom).toHaveBeenCalledWith('Ana', 'fantastic-factories', {
        solo: name.toLowerCase(),
      });
    },
  );

  it('goes back to a game with players, with the player count again', async () => {
    await renderAt('/play/fantastic-factories');
    const group = await mode();
    await userEvent.click(within(group).getByRole('radio', { name: 'The Machine (solo)' }));
    await userEvent.click(within(group).getByRole('radio', { name: 'Other players' }));
    await userEvent.click(screen.getByRole('radio', { name: '4' }));
    await userEvent.type(screen.getByLabelText('Your name'), 'Ana');
    await userEvent.click(screen.getByRole('button', { name: 'Create a game' }));
    expect(api.createRoom).toHaveBeenCalledWith('Ana', 'fantastic-factories', { players: 4 });
  });

  it('shows a solo game at once (no waiting room)', async () => {
    const game = createGame({ seats: ['p1'], seed: 1, firstPlayer: 'p1', solo: 'easy' });
    usePlatform.setState({
      session: { code: 'ABCD', game: 'fantastic-factories', token: 't', seat: 'p1', name: 'Ana' },
      presence: { you: 'p1', p1: { name: 'Ana', online: true, creator: true } },
      match: { matchId: 'ABCD-1', version: 0, seat: 'p1', view: viewFor(game, 'p1') },
    });
    await renderAt('/r/ABCD');
    expect(await screen.findByRole('region', { name: 'Marketplace' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: /^Waiting for/ })).toBeNull();
    expect(screen.getByRole('listitem', { name: 'The Machine' })).toBeVisible();
  });
});

/** A solo game, medium (3 cards), p1 first. */
function solo(patch?: (game: GameState) => void): GameState {
  const game = createGame({ seats: ['p1'], seed: 1, firstPlayer: 'p1', solo: 'medium' });
  game.tools = ['blue', 'green', 'orange', 'pink'];
  patch?.(game);
  return game;
}
const viewOf = (game: GameState) => viewFor(game, 'p1') as TableView;
const board = (view: TableView, offer: RematchState = NO_REMATCH) => (
  <factories.Board view={view} presence={presence} connection="online" rematch={offer} />
);
const show = (game: GameState) => render(board(viewOf(game)));
const machineBox = () => screen.getByRole('listitem', { name: 'The Machine' });
const cardNames = (cards: readonly BlueprintId[]) => cards.map((c) => en.cards[kindOf(c)]);

describe('The Machine on the board', () => {
  it('shows its difficulty, goods, cards and points before its first turn', () => {
    const game = solo();
    show(game);
    const box = machineBox();
    expect(within(box).getByText('Medium')).toBeVisible();
    expect(box).toHaveTextContent('0/12');
    expect(box).toHaveTextContent('3 cards');
    expect(box).toHaveTextContent(`${machineScoreOf(game.machine!)} points`);
    expect(within(box).getByText('It plays after your work phase.')).toBeVisible();
    expect(within(box).queryByText(/^Its turn in round/)).toBeNull();
    expect(within(box).queryByText('made 1 good')).toBeNull();
    // Its three cards are there, by name.
    const buttons = within(within(box).getByRole('list', { name: "The Machine's compound" }))
      .getAllByRole('button')
      .map((button) => button.textContent);
    expect([...buttons].sort()).toEqual(cardNames(game.machine!.compound).sort());
  });

  it('is the only opponent, and the first player is not named', () => {
    show(solo());
    expect(screen.queryByText(/^First player/)).toBeNull();
    const players = screen.getByRole('region', { name: 'Players' });
    // The Machine's box is the only opponent: no seat of another player.
    expect(within(players).getAllByRole('listitem', { name: 'The Machine' })).toHaveLength(1);
    expect(screen.getByText('Ends at 12 goods or 10 built')).toBeVisible();
  });

  it('shows its five dice, what they made and what the green die took', () => {
    const game = solo((g) => {
      const machine = g.machine!;
      machine.dice = [
        { color: 'red', value: 4 },
        { color: 'blue', value: 1 },
        { color: 'purple', value: 6 },
        { color: 'yellow', value: 2 },
        { color: 'green', value: 5 },
      ];
      machine.goods = 2;
      machine.last = {
        round: 3,
        took: 'dojo-1',
        discarded: 'blueprints',
        made: ['blue', 'yellow'],
      };
    });
    show(game);
    const box = machineBox();
    for (const label of ['Blue die showing 1', 'Yellow die showing 2', 'Green die showing 5']) {
      expect(within(box).getByRole('img', { name: label })).toBeVisible();
    }
    // Dice of types it has cards of are shown beside those types; at least the made ones.
    expect(within(box).getAllByRole('img', { name: 'made 1 good' }).length).toBeGreaterThan(0);
    expect(within(box).getByRole('status')).toHaveTextContent('Took Dojo');
    expect(within(box).getByRole('status')).toHaveTextContent('Discarded the blueprints');
    expect(within(box).getByRole('status')).toHaveTextContent('Its turn in round 3');
    expect(box).toHaveTextContent('2/12');
    expect(within(box).queryByText('It plays after your work phase.')).toBeNull();
  });

  it('says it discarded the contractors, or took no blueprint', () => {
    const contractors = solo((g) => {
      g.machine!.dice = [{ color: 'green', value: 6 }];
      g.machine!.last = { round: 1, took: 'dojo-1', discarded: 'contractors', made: [] };
    });
    const { rerender } = show(contractors);
    expect(within(machineBox()).getByRole('status')).toHaveTextContent('Discarded the contractors');
    const nothing = solo((g) => {
      g.machine!.dice = [{ color: 'green', value: 3 }];
      g.machine!.last = { round: 1, took: null, discarded: null, made: [] };
    });
    rerender(board(viewOf(nothing)));
    expect(within(machineBox()).getByRole('status')).toHaveTextContent('Took no blueprint');
  });

  it('counts a Monument as 2 points and any other card as 1 in the card’s tooltip', () => {
    const game = solo((g) => {
      g.machine!.compound = ['dojo-1', 'obelisk-1'];
      g.machine!.goods = 3;
    });
    show(game);
    const box = machineBox();
    // 3 goods + 2 cards + 1 Monument bonus.
    expect(box).toHaveTextContent('6 points');
    const buttons = within(box)
      .getByRole('list', { name: "The Machine's compound" })
      .querySelectorAll('button');
    const by = (name: string) => [...buttons].find((b) => b.textContent === name)!;
    fireEvent.mouseEnter(by('Obelisk'));
    expect(screen.getByRole('tooltip')).toHaveTextContent('Counts 2 points for The Machine');
    fireEvent.mouseLeave(by('Obelisk'));
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.mouseEnter(by('Dojo'));
    expect(screen.getByRole('tooltip')).toHaveTextContent('Counts 1 point for The Machine');
    expect(blueprintOf('obelisk-1').type).toBe('monument');
  });

  it('has no Machine box in a game of several players', () => {
    const game = createGame({ seats: ['p1', 'p2'], seed: 1, firstPlayer: 'p1' });
    render(
      <factories.Board
        view={viewFor(game, 'p1') as TableView}
        presence={{ ...presence, p2: { name: 'Ben', online: true, creator: false } }}
        connection="online"
        rematch={NO_REMATCH}
      />,
    );
    expect(screen.queryByRole('listitem', { name: 'The Machine' })).toBeNull();
    expect(screen.getByText('First player: Ana')).toBeVisible();
  });
});

describe('the player’s dice in a solo game', () => {
  const work = (game: GameState) => {
    game.phase = 'work';
    game.market = null;
    game.players.p1!.dice = [2, 4, 5, 6].map((value) => ({ value, place: null }));
    return game;
  };

  it('are white, since The Machine has the colored ones', () => {
    show(work(solo()));
    const tray = screen.getByRole('list', { name: 'Your dice' });
    const dice = within(tray).getAllByRole('img');
    expect(dice.map((die) => die.getAttribute('aria-label'))).toEqual([
      'White die showing 2',
      'White die showing 4',
      'White die showing 5',
      'White die showing 6',
    ]);
  });

  it('stay in the player’s color in a game of several players', () => {
    const game = work(createGame({ seats: ['p1', 'p2'], seed: 1, firstPlayer: 'p1' }));
    game.players.p2!.dice = [{ value: 1, place: null }];
    render(
      <factories.Board
        view={viewFor(game, 'p1') as TableView}
        presence={{ ...presence, p2: { name: 'Ben', online: true, creator: false } }}
        connection="online"
        rematch={NO_REMATCH}
      />,
    );
    const tray = screen.getByRole('list', { name: 'Your dice' });
    for (const die of within(tray).getAllByRole('img')) {
      expect(die.getAttribute('aria-label')).toMatch(/^Red die/);
    }
  });
});

describe('game over against The Machine', () => {
  /** Finished, The Machine on `theirs` points (its 3 start cards + goods). */
  function over(mine: number, theirs: number): GameState {
    return solo((game) => {
      game.phase = 'over';
      game.market = null;
      game.players.p1!.goods = mine;
      game.machine!.goods = theirs - game.machine!.compound.length;
    });
  }
  const scores = () => screen.getByRole('dialog', { name: 'Final scores' });
  const lines = () =>
    within(within(scores()).getByRole('list', { name: 'Final scores' }))
      .getAllByRole('listitem')
      .map((li) => [...li.children].map((child) => child.textContent));

  it('says the player beat The Machine with MORE points', () => {
    show(over(13, 12));
    expect(within(scores()).getByRole('status')).toHaveTextContent('You beat The Machine!');
    expect(lines()).toEqual([
      ['1.Ana13 points', '13 goods + 0 prestige'],
      ['2.The Machine12 points', '9 goods + 3 for its compound'],
    ]);
  });

  it('says The Machine wins with fewer points', () => {
    show(over(11, 12));
    expect(within(scores()).getByRole('status')).toHaveTextContent('The Machine wins.');
    expect(lines().map((line) => line[0])).toEqual(['1.The Machine12 points', '2.Ana11 points']);
  });

  it('says equal points are a loss for the player, with no shared place or tie break', () => {
    const game = over(12, 12);
    // More metal and energy change nothing: there is no tie break against The Machine.
    game.players.p1!.metal = 9;
    game.players.p1!.energy = 9;
    show(game);
    expect(within(scores()).getByRole('status')).toHaveTextContent(
      'Equal points: The Machine wins.',
    );
    expect(lines()).toEqual([
      ['1.The Machine12 points', '9 goods + 3 for its compound'],
      ['2.Ana12 points', '12 goods + 0 prestige'],
    ]);
    expect(scores()).not.toHaveTextContent('Shared place');
    expect(scores()).not.toHaveTextContent('Tie broken');
  });

  it('shows no result line in a game of several players', () => {
    const game = createGame({ seats: ['p1', 'p2'], seed: 1, firstPlayer: 'p1' });
    game.phase = 'over';
    game.market = null;
    render(
      <factories.Board
        view={viewFor(game, 'p1') as TableView}
        presence={{ ...presence, p2: { name: 'Ben', online: true, creator: false } }}
        connection="online"
        rematch={NO_REMATCH}
      />,
    );
    expect(within(scores()).queryByRole('status')).toBeNull();
  });

  it('offers "Play again" to the player alone, once', async () => {
    show(over(13, 12));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Play again' }));
    });
    expect(rematch).toHaveBeenCalledTimes(1);
  });
});

describe.each([
  ['Vietnamese', 'vi', vi_],
  ['French', 'fr', fr],
] as const)('solo in %s', (_name, language, tree) => {
  beforeEach(() => setLanguage(language));

  it('words all three results, each different from the other two', () => {
    const { win, lose, loseTie } = tree.gameOver.result;
    expect(new Set([win, lose, loseTie]).size).toBe(3);
    for (const text of [win, lose, loseTie]) expect(text.trim()).not.toBe('');
    expect(new Set([en.gameOver.result.win, en.gameOver.result.lose]).size).toBe(2);
  });

  it.each([
    ['win', 13, 12],
    ['lose', 11, 12],
    ['loseTie', 12, 12],
  ] as const)('shows the %s result', (key, mine, theirs) => {
    const game = solo((g) => {
      g.phase = 'over';
      g.market = null;
      g.players.p1!.goods = mine;
      g.machine!.goods = theirs - g.machine!.compound.length;
    });
    show(game);
    const dialog = screen.getByRole('dialog', { name: tree.gameOver.title });
    expect(within(dialog).getByRole('status').textContent).toBe(tree.gameOver.result[key]);
    expect(dialog.textContent).toContain(tree.gameOver.machine);
  });

  it('shows The Machine’s box in the language', () => {
    show(solo());
    const box = screen.getByRole('listitem', { name: tree.machine.name });
    expect(box.textContent).toContain(tree.machine.difficulty.medium);
    expect(box.textContent).toContain(tree.machine.notYet);
  });
});

describe('the solo texts', () => {
  it('give the equal-points loss its own text in every language', () => {
    expect(en.gameOver.result.loseTie).toBe('Equal points: The Machine wins.');
    expect(vi_.gameOver.result.loseTie).not.toBe(en.gameOver.result.loseTie);
    expect(fr.gameOver.result.loseTie).not.toBe(en.gameOver.result.loseTie);
  });
});

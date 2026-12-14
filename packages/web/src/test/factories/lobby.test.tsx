// Fantastic Factories in the shell: the picker, the lobby's options and the waiting room.
import { createGame, viewFor } from '@factories/rules';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../../api';
import { usePlatform } from '../../store';
import { renderAt, resetStore } from '../fixtures';

vi.mock('../../api', async (actual) => ({
  ...(await actual<typeof import('../../api')>()),
  createRoom: vi.fn(async () => true),
}));

beforeEach(() => {
  resetStore();
  vi.clearAllMocks();
});

describe('Fantastic Factories in the shell', () => {
  it('is on the picker', async () => {
    await renderAt('/');
    expect(screen.getByRole('link', { name: 'fantastic-factories' })).toHaveAttribute(
      'href',
      '/play/fantastic-factories',
    );
  });

  it('creates a game for the chosen number of players', async () => {
    await renderAt('/play/fantastic-factories');
    const group = await screen.findByRole('radiogroup', { name: 'Players' });
    expect(
      within(group)
        .getAllByRole('radio')
        .map((r) => r.textContent),
    ).toEqual(['2', '3', '4', '5']);
    expect(within(group).getByRole('radio', { name: '2' })).toBeChecked();
    await userEvent.click(within(group).getByRole('radio', { name: '5' }));
    await userEvent.type(screen.getByLabelText('Your name'), 'Ana');
    await userEvent.click(screen.getByRole('button', { name: 'Create a game' }));
    expect(api.createRoom).toHaveBeenCalledWith('Ana', 'fantastic-factories', { players: 5 });
  });

  it('waits with five seats listed until all are taken', async () => {
    const seat = (name: string, online = true) => ({ name, online, creator: false });
    usePlatform.setState({
      session: {
        code: 'ABCD',
        game: 'fantastic-factories',
        token: 't',
        seat: 'p1',
        name: 'Ana',
      },
      presence: {
        you: 'p1',
        p1: seat('Ana'),
        p2: seat('Ben'),
        p3: seat('Cy', false),
        p4: null,
        p5: null,
      },
      match: {
        matchId: 'ABCD-1',
        version: 0,
        seat: 'p1',
        view: { phase: 'waiting', you: 'p1', seated: ['p1', 'p2', 'p3'], players: 5 },
      },
    });
    await renderAt('/r/ABCD');
    expect(
      await screen.findByRole('heading', { name: 'Waiting for 2 more players' }),
    ).toBeVisible();
    expect(screen.getByText('A game for 5 players')).toBeVisible();
    const items = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(items).toHaveLength(5);
    expect(items[0]).toContain('Ana');
    expect(items[2]).toContain('Cy');
  });

  it('says a seat left mid-game waits for a player (the game has no heading then)', async () => {
    const seat = (name: string) => ({ name, online: true, creator: false });
    usePlatform.setState({
      session: { code: 'ABCD', game: 'fantastic-factories', token: 't', seat: 'p1', name: 'Ana' },
      presence: { you: 'p1', p1: seat('Ana'), p2: seat('Ben'), p3: null },
      match: {
        matchId: 'ABCD-1',
        version: 9,
        seat: 'p1',
        // Only `phase` matters: the game's own heading speaks about a table still waiting.
        view: { phase: 'work', you: 'p1', seats: ['p1', 'p2', 'p3'] },
      },
    });
    await renderAt('/r/ABCD');
    expect(
      await screen.findByRole('heading', { name: 'Waiting for a player to take the empty seat' }),
    ).toBeVisible();
    expect(screen.getByText('Players (2 of 3)')).toBeVisible();
  });

  it('keeps the board, not the invite screen, when a player left a finished game', async () => {
    const seat = (name: string) => ({ name, online: true, creator: false });
    const game = createGame({ seats: ['p1', 'p2', 'p3'], seed: 1, firstPlayer: 'p1' });
    game.phase = 'over';
    game.market = null;
    usePlatform.setState({
      session: { code: 'ABCD', game: 'fantastic-factories', token: 't', seat: 'p1', name: 'Ana' },
      // What the server sends then: the seat given up is left out.
      presence: { you: 'p1', p1: seat('Ana'), p3: seat('Cy') },
      match: { matchId: 'ABCD-1', version: 9, seat: 'p1', view: viewFor(game, 'p1') },
    });
    await renderAt('/r/ABCD');
    expect(await screen.findByRole('button', { name: 'Play again' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: /^Waiting for/ })).toBeNull();
  });
});

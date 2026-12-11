// Can a player really use their role from the board? The powers the other client tests do not
// click through: Operations Expert, Contingency Planner, Scientist, Researcher, Dispatcher, Medic,
// the Relocation Specialist's Airlift and the Teacher's pawn choice.
import {
  applyMove,
  createGame,
  viewFor,
  type CityId,
  type GameState,
  type HandCard,
  type PandemicMove,
  type RoleId,
  type SeatId,
} from '@pandemic/rules';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Board } from './Board';
import { ActionBar } from './components/ActionBar';
import { MoveMenu } from './components/MoveMenu';
import { Prompts } from './components/Prompts';
import { usePandemic } from './store';

const send = vi.fn<(move: PandemicMove) => Promise<void>>(() => Promise.resolve());
vi.mock('./platform', () => ({ platform: () => ({ send }) }));

const presence = {
  p1: { name: 'Ana', online: true, creator: true },
  p2: { name: 'Ben', online: true, creator: false },
  p3: { name: 'Cleo', online: true, creator: false },
};

const cards = (...ids: CityId[]): HandCard[] => ids.map((city) => ({ kind: 'city', city }));

/** A 3-player game, Ana (p1, holding `role`) to move; everyone in Atlanta, no cubes, no cards. */
function table(role: RoleId): GameState {
  const g = createGame({ seats: ['p1', 'p2', 'p3'], epidemics: 4, seed: 1 });
  g.roles = { p1: role, p2: 'generalist', p3: 'crisis-mitigator' };
  g.hands = { p1: [], p2: [], p3: [] };
  g.pawns = { p1: 'atlanta', p2: 'atlanta', p3: 'atlanta' };
  for (const id of Object.keys(g.cubes) as CityId[]) {
    g.cubes[id] = { blue: 0, yellow: 0, black: 0, red: 0 };
  }
  g.stations = ['atlanta'];
  g.pending = null;
  g.playerDiscard = [];
  g.turn = { ...g.turn, seat: 'p1', pawn: 'p1', actionsLeft: 4, step: 'actions' };
  return g;
}

const bar = (g: GameState, seat: SeatId = 'p1') =>
  render(<ActionBar view={viewFor(g, seat)} presence={presence} />);

const menu = (g: GameState, city: CityId, pawn?: 'p1' | 'p2') =>
  render(
    <svg>
      <MoveMenu
        view={viewFor(g, 'p1')}
        you="p1"
        pawn={pawn}
        city={city}
        presence={presence}
        onDone={() => {}}
      />
    </svg>,
  );

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const noButton = (name: string | RegExp) =>
  expect(screen.queryByRole('button', { name })).toBeNull();

beforeEach(() => {
  send.mockClear();
  usePandemic.getState().reset();
});

describe('Operations Expert on the board', () => {
  it('builds with no card in hand', () => {
    const g = table('operations-expert');
    g.stations = [];
    bar(g);
    fireEvent.click(button('Build a research station'));
    expect(send).toHaveBeenCalledWith({ type: 'build' });
  });

  it('offers the flight in the move menu, one per card, once a turn', () => {
    const g = table('operations-expert');
    g.hands.p1 = cards('paris', 'lima');
    const { unmount } = menu(g, 'tokyo');
    expect(screen.getAllByRole('button', { name: /Operations flight/ })).toHaveLength(2);
    fireEvent.click(button(/Operations flight.*Paris/));
    expect(send).toHaveBeenCalledWith({ type: 'ops-flight', to: 'tokyo', card: 'paris' });
    unmount();
    g.turn.flightUsed = true;
    menu(g, 'tokyo');
    noButton(/Operations flight/);
  });
});

describe('Contingency Planner on the board', () => {
  it('takes a discarded event, and no more once one is stored', () => {
    const g = table('contingency-planner');
    g.playerDiscard = [{ kind: 'event', event: 'airlift' }];
    const { unmount } = bar(g);
    fireEvent.click(button('Take Airlift from the discard pile'));
    expect(send).toHaveBeenCalledWith({ type: 'take-event', event: 'airlift' });
    unmount();
    g.contingency = 'forecast';
    bar(g);
    noButton(/from the discard pile/);
  });
});

describe('Scientist on the board', () => {
  it('cures with 4 cards at one press, and picks 4 of 5', () => {
    const g = table('scientist');
    g.hands.p1 = cards('chicago', 'essen', 'london', 'madrid');
    const { unmount } = bar(g);
    fireEvent.click(button('Cure: Blue'));
    expect(send).toHaveBeenCalledWith({
      type: 'cure',
      color: 'blue',
      cards: ['chicago', 'essen', 'london', 'madrid'],
    });
    unmount();

    g.hands.p1 = cards('chicago', 'essen', 'london', 'madrid', 'milan');
    bar(g);
    fireEvent.click(button('Cure: Blue'));
    for (const name of ['Chicago', 'Essen', 'London']) fireEvent.click(button(name));
    expect(button('Discover the cure')).toBeDisabled();
    fireEvent.click(button('Milan'));
    expect(button('Discover the cure')).toBeEnabled();
  });
});

describe('Researcher on the board', () => {
  it('gives a card of another city, asking which player when several are there', () => {
    const g = table('researcher');
    g.hands.p1 = cards('tokyo');
    bar(g);
    fireEvent.click(button('Give Tokyo'));
    fireEvent.click(button('Generalist'));
    expect(send).toHaveBeenCalledWith({
      type: 'share-offer',
      direction: 'give',
      with: 'p2',
      city: 'tokyo',
    });
  });

  /** Ana (p1) to move, Ben (p2) the Researcher in her city holding Tokyo. */
  function takeFromBen(): GameState {
    const g = table('medic');
    g.roles.p2 = 'researcher';
    g.hands.p2 = cards('tokyo');
    return g;
  }

  it('lets another player take any of its cards on their turn', () => {
    bar(takeFromBen());
    fireEvent.click(button('Take Tokyo from Researcher'));
    expect(send).toHaveBeenCalledWith({
      type: 'share-offer',
      direction: 'take',
      with: 'p2',
      city: 'tokyo',
    });
  });

  it('offers no such take from another role, nor from a Researcher in another city', () => {
    const other = takeFromBen();
    other.roles.p2 = 'scientist';
    const { unmount } = bar(other);
    noButton(/Take Tokyo/);
    unmount();
    const away = takeFromBen();
    away.pawns.p2 = 'chicago';
    bar(away);
    noButton(/Take Tokyo/);
  });

  it('asks the Researcher to accept or decline; the taker can cancel', () => {
    const offered = applyMove(takeFromBen(), 'p1', {
      type: 'share-offer',
      direction: 'take',
      with: 'p2',
      city: 'tokyo',
    });
    const prompt = (seat: SeatId) =>
      render(<Prompts view={viewFor(offered, seat)} presence={presence} />);
    const ben = prompt('p2');
    fireEvent.click(button('Accept'));
    expect(send).toHaveBeenLastCalledWith({ type: 'share-accept' });
    fireEvent.click(button('Decline'));
    expect(send).toHaveBeenLastCalledWith({ type: 'share-decline' });
    ben.unmount();
    const ana = prompt('p1');
    noButton('Accept');
    fireEvent.click(button('Cancel the offer'));
    expect(send).toHaveBeenLastCalledWith({ type: 'share-cancel' });
    ana.unmount();
    prompt('p3');
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('offers a Teacher’s student the take in the student’s city', () => {
    const g = takeFromBen();
    g.roles.p1 = 'teacher';
    g.pawns.p1 = 'tokyo';
    g.pawns['p1-s1'] = 'atlanta';
    g.turn.pawn = 'p1-s1';
    bar(g);
    expect(button('Take Tokyo from Researcher')).toBeInTheDocument();
  });
});

describe('Dispatcher on the board', () => {
  it('moves the chosen pawn with its own cards, and can send one to another pawn', () => {
    const g = table('dispatcher');
    g.pawns.p2 = 'chicago';
    g.hands.p1 = cards('chicago', 'tokyo');
    const { unmount } = menu(g, 'tokyo', 'p2');
    expect(screen.getByRole('menu', { name: 'Move Ben to Tokyo' })).toBeInTheDocument();
    fireEvent.click(button(/Charter Flight.*Chicago/));
    expect(send).toHaveBeenLastCalledWith({ type: 'charter', to: 'tokyo', pawn: 'p2' });
    fireEvent.click(button(/Direct Flight.*Tokyo/));
    expect(send).toHaveBeenLastCalledWith({ type: 'direct', to: 'tokyo', pawn: 'p2' });
    unmount();

    menu(g, 'atlanta', 'p2');
    fireEvent.click(button('To a pawn there'));
    expect(send).toHaveBeenLastCalledWith({ type: 'join', to: 'atlanta', pawn: 'p2' });
  });

  it('asks the owner to accept or decline, and lets the Dispatcher cancel', () => {
    const g = table('dispatcher');
    const offered = applyMove(g, 'p1', { type: 'drive', to: 'chicago', pawn: 'p2' });
    const { unmount } = render(<Prompts view={viewFor(offered, 'p2')} presence={presence} />);
    fireEvent.click(button('Accept'));
    expect(send).toHaveBeenLastCalledWith({ type: 'move-accept' });
    fireEvent.click(button('Decline'));
    expect(send).toHaveBeenLastCalledWith({ type: 'move-decline' });
    unmount();
    render(<Prompts view={viewFor(offered, 'p1')} presence={presence} />);
    noButton('Accept');
    fireEvent.click(button('Cancel the offer'));
    expect(send).toHaveBeenLastCalledWith({ type: 'move-cancel' });
  });

  it('has no pawn chooser for another role', () => {
    bar(table('medic'));
    expect(screen.queryByRole('group', { name: 'Pawn to move' })).toBeNull();
  });
});

describe('Medic on the board', () => {
  it('treats through the same button', () => {
    const g = table('medic');
    g.cubes.atlanta.blue = 3;
    bar(g);
    fireEvent.click(button('Treat Blue'));
    expect(send).toHaveBeenCalledWith({ type: 'treat', color: 'blue' });
  });
});

describe('Relocation Specialist playing Airlift on itself', () => {
  it('sends the cubes chosen with the card, on another player’s turn too', () => {
    const g = table('generalist');
    g.roles.p2 = 'relocation-specialist';
    g.hands.p2 = [{ kind: 'event', event: 'airlift' }];
    g.cubes.atlanta.blue = 2;
    const view = viewFor(g, 'p2');
    const { container } = render(
      <Board
        view={view}
        presence={presence}
        connection="online"
        rematch={{ by: null, config: null, accepted: [] }}
      />,
    );
    fireEvent.click(button('Play Airlift'));
    fireEvent.click(button('Ben (in Atlanta)'));
    const along = screen.getByRole('group', { name: 'Take along' });
    fireEvent.click(within(along).getByRole('button', { name: 'One more Blue cube' }));
    fireEvent.click(container.querySelector('[data-city="tokyo"]')!);
    expect(send).toHaveBeenCalledWith({
      type: 'play-event',
      event: 'airlift',
      pawn: 'p2',
      to: 'tokyo',
      carry: { cubes: ['blue'] },
    });
  });
});

describe('Teacher pawn choice', () => {
  function choosing(): GameState {
    const g = table('teacher');
    g.pawns['p1-s1'] = 'chicago';
    g.turn.pawn = null;
    return g;
  }
  const pawnButtons = () => screen.getAllByRole('button', { name: /^(Teacher pawn|Student 1) in/ });

  it('is on when nothing is pending', () => {
    bar(choosing());
    expect(pawnButtons()).toHaveLength(2);
    for (const pawn of pawnButtons()) expect(pawn).toBeEnabled();
  });

  it.each([
    ['a Forecast', { kind: 'forecast', seat: 'p2', count: 1, cards: ['paris'] }],
    ['a discard owed', { kind: 'discard', seat: 'p3' }],
    [
      'a move offer',
      {
        kind: 'move',
        by: 'p2',
        pawn: 'p3',
        move: { type: 'play-event', event: 'airlift', pawn: 'p3', to: 'tokyo' },
      },
    ],
  ] as const)('is off while %s waits', (_name, pending) => {
    const g = choosing();
    g.pending = structuredClone(pending) as GameState['pending'];
    bar(g);
    expect(pawnButtons()).toHaveLength(2);
    for (const pawn of pawnButtons()) expect(pawn).toBeDisabled();
  });
});

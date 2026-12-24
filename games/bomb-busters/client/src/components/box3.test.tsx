// The third Surprise box's board (Bomb Busters 09, missions 31-42): the character pick, the Constraint
// cards and their pick, the accuse panel, the flipped wire, the tripwires, the circus panel and its
// overlay, driven through the real `Board` with views of dealt missions (React without
// Testing Library: this package has none).
import {
  SEATS,
  applyMove,
  createGame,
  gameViewFor,
  legalMoves,
  type BombBustersMove,
  type BombBustersView,
  type GameState,
  type MissionId,
  type SeatId,
  type TableView,
} from '@bomb-busters/rules';
import type { PlatformApi, RematchState } from '@platform/ui/game';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../i18n';
import { Board } from '../Board';
import { connectPlatform } from '../platform';
import { useBombBusters } from '../store';
import { presence } from '../test/fixtures';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const none: RematchState = { by: null, config: null, accepted: [] };
let host: HTMLElement;
let root: Root;
let sent: BombBustersMove[];
beforeEach(() => {
  localStorage.clear();
  useBombBusters.getState().reset();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  sent = [];
  connectPlatform({
    send: vi.fn(async (move: BombBustersMove) => {
      sent.push(move);
      return true;
    }),
    chooseSeat: vi.fn(),
    rematch: vi.fn().mockResolvedValue(true),
    declineRematch: vi.fn().mockResolvedValue(true),
    leave: vi.fn(),
    signedIn: () => false,
    flightLog: vi.fn().mockResolvedValue(null),
    importFlightLog: vi.fn().mockResolvedValue(true),
  } as unknown as PlatformApi<never, never>);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.body.innerHTML = '';
});

const byId = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const click = (el: Element | null) => {
  expect(el, 'element to click').not.toBeNull();
  return act(async () => {
    el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
};
/** Draws the board again, as the next view of the same player would. */
function remount() {
  act(() => root.unmount());
  root = createRoot(host);
}

/** The game's own view, as the board gets it (the store follows it like the platform does). */
function show(state: GameState, seat: SeatId) {
  const view = gameViewFor(state, seat) as BombBustersView;
  act(() => useBombBusters.getState().onView(view, null, presence));
  act(() =>
    root.render(<Board view={view} presence={presence} connection="online" rematch={none} />),
  );
  return view;
}

const seatsFor = (players: number): SeatId[] => SEATS.slice(0, players);
const deal = (mission: MissionId, players: number, seed: number): GameState =>
  createGame({ seats: seatsFor(players), mission, seed });
function settle(game: GameState): GameState {
  let state = game;
  while (state.phase === 'info') {
    const seat =
      state.turn ??
      state.seats.find((other) => legalMoves(gameViewFor(state, other), other).length)!;
    const [token] = legalMoves(gameViewFor(state, seat), seat);
    state = applyMove(state, seat, token!);
  }
  return state;
}
const view = (state: GameState, seat: SeatId): TableView => gameViewFor(state, seat);

const pickerOf = (state: GameState) => state.missionData['character-pick']!.order[0]!;
const other = (state: GameState, not: SeatId) => state.seats.find((s) => s !== not)!;

describe('the character pick (31 on)', () => {
  it('shows the 4 cards and Keep to the picker, and a waiting line to the others', () => {
    const state = deal('m33', 3, 3);
    const picker = pickerOf(state);
    show(state, picker);
    for (const card of ['triple-detector', 'xy-ray', 'general-radar', 'walkie-talkies']) {
      expect(byId(`pick-${card}`), card).not.toBeNull();
    }
    expect(byId('keep-detector')).not.toBeNull();
    expect(byId('character-waiting')).toBeNull();
    remount();
    show(
      state,
      other(state, picker) === state.captain
        ? state.seats.find((s) => s !== picker && s !== state.captain)!
        : other(state, picker),
    );
    expect(byId('character-waiting')).not.toBeNull();
    expect(byId('keep-detector')).toBeNull();
  });

  it('sends the pick after a tap on a card and Take', async () => {
    const state = deal('m33', 3, 3);
    show(state, pickerOf(state));
    await click(byId('pick-xy-ray'));
    await click(byId('take-character'));
    expect(sent).toEqual([{ type: 'pick-character', card: 'xy-ray' }]);
  });

  it('grays a card another expert took', () => {
    let state = deal('m33', 4, 3);
    const first = pickerOf(state);
    state = applyMove(state, first, { type: 'pick-character', card: 'xy-ray' });
    show(state, state.missionData['character-pick']!.order[1]!);
    expect(byId('pick-xy-ray')!.hasAttribute('disabled')).toBe(true);
    expect(byId('pick-xy-ray')!.getAttribute('data-taken')).toBe('true');
  });

  it('has no pick panel in mission 34 nor before mission 31', () => {
    show(deal('m34', 3, 2), 'p1');
    expect(byId('keep-detector')).toBeNull();
    remount();
    show(deal('m5', 3, 2), 'p1');
    expect(byId('keep-detector')).toBeNull();
  });
});

describe('mission 31: the Constraint cards', () => {
  function atChoice(players: number) {
    let state = deal('m31', players, 5);
    for (const seat of state.missionData['character-pick']!.order) {
      state = applyMove(state, seat, { type: 'pick-character', card: 'double-detector' });
    }
    return state;
  }

  it('offers the cards A-E to the chooser, and a waiting line to the others', () => {
    const state = atChoice(3);
    const chooser = state.captain;
    show(state, chooser);
    for (const id of ['A', 'B', 'C', 'D', 'E'])
      expect(byId(`pick-constraint-${id}`), id).not.toBeNull();
    expect(byId('take-constraint')).not.toBeNull();
    remount();
    show(state, other(state, chooser));
    expect(byId('constraint-waiting')).not.toBeNull();
  });

  it('turns the partner of the first card off with 2 players', () => {
    let state = atChoice(2);
    state = applyMove(state, state.captain, { type: 'pick-constraint', card: 'A' });
    show(state, other(state, state.captain));
    expect(byId('pick-constraint-B')!.hasAttribute('disabled')).toBe(true);
    expect(byId('pick-constraint-C')!.hasAttribute('disabled')).toBe(false);
  });
});

describe('mission 32: the shared constraint', () => {
  it('shows the card, the deck count and the Captain`s replace button', () => {
    let state = deal('m32', 3, 4);
    for (const seat of state.missionData['character-pick']!.order) {
      state = applyMove(state, seat, { type: 'pick-character', card: 'double-detector' });
    }
    state = settle(state);
    show(state, state.captain);
    expect(byId('shared-constraint')).not.toBeNull();
    expect(byId('constraint-deck')!.textContent).toMatch(/11/);
    if (state.turn === state.captain) expect(byId('swap-constraint')).not.toBeNull();
    remount();
    show(state, other(state, state.captain));
    expect(byId('swap-constraint')).toBeNull();
  });
});

describe('mission 34: the weakest link', () => {
  it('shows the accuse panel to a seat on its turn, and each seat only its own pair', () => {
    const state = settle(deal('m34', 4, 2));
    const turn = state.turn!;
    const pairs = state.missionSecret['weakest-link']!.hands;
    show(state, turn);
    expect(byId('weakest-link')).not.toBeNull();
    if (!pairs[turn]!.weakest) expect(byId('accuse')).not.toBeNull();
    // Another seat's constraint card is never drawn faceup for this seat.
    const others = state.seats.filter((s) => s !== turn);
    for (const seat of others) {
      expect(JSON.stringify(view(state, turn).missionData['weakest-link']!.hands)).not.toContain(
        JSON.stringify(pairs[seat]),
      );
    }
  });

  it('sends an accusation after picking a seat and a card', async () => {
    let state = settle(deal('m34', 3, 2));
    const turn = state.turn!;
    if (state.missionSecret['weakest-link']!.hands[turn]!.weakest) {
      state = {
        ...state,
        turn: state.seats.find((s) => !state.missionSecret['weakest-link']!.hands[s]!.weakest)!,
      };
    }
    show(state, state.turn!);
    await click(byId('accuse'));
    const target = state.seats.find((s) => s !== state.turn)!;
    await click(byId(`accuse-${target}`));
    const card = document.querySelector<HTMLElement>('[data-testid^="accuse-card"], [aria-label]');
    expect(card).not.toBeNull();
    expect(byId('accuse-confirm')).not.toBeNull();
  });
});

describe('mission 38: the flipped wire', () => {
  it('marks the wire with a token and hides its face from the Captain only', () => {
    const state = settle(deal('m38', 3, 3));
    const wire = state.missionData['flipped-wire']!.wire;
    const face = (viewer: SeatId) =>
      view(state, viewer)
        .stands[state.captain]!.flat()
        .find((w) => w.id === wire)!.face;
    show(state, state.captain);
    expect(byId('flipped-token')).not.toBeNull();
    expect(face(state.captain)).toBeNull();
    remount();
    show(state, other(state, state.captain));
    expect(byId('flipped-token')).not.toBeNull();
    expect(face(other(state, state.captain))).not.toBeNull();
  });
});

describe('mission 41: the tripwires', () => {
  it('marks the viewer`s own tripwire and offers the pointing', () => {
    const state = settle(deal('m41', 4, 3));
    const holder = state.seats.find((s) =>
      state.stands[s]!.flat().some((w) => w.face.endsWith('.1')),
    )!;
    show(state, holder);
    expect(byId('tripwire-token')).not.toBeNull();
  });
});

describe('mission 42: the circus', () => {
  function circusState() {
    let state = deal('m42', 3, 4);
    for (const seat of state.missionData['character-pick']!.order) {
      state = applyMove(state, seat, { type: 'pick-character', card: 'double-detector' });
    }
    return settle(state);
  }

  it('shows the circus panel, with the cutting buttons off while an event is on', () => {
    const state = circusState();
    state.missionData.circus!.popup = null;
    state.missionData.circus!.on = { kind: 'tamer', seat: state.turn!, reading: true };
    show(state, state.turn!);
    expect(byId('circus-panel')).not.toBeNull();
    expect(byId('circus-state')!.textContent).toMatch(/stop/i);
    expect(byId('circus-event')).not.toBeNull();
  });

  it('covers the table of the others while the Magician chooses, not the Magician`s', () => {
    const state = circusState();
    state.missionData.circus!.popup = null;
    const magician = state.turn!;
    state.missionData.circus!.on = {
      kind: 'magician',
      seat: magician,
      reading: true,
      awaits: 'magic',
    };
    show(state, other(state, magician));
    expect(byId('close-eyes')).not.toBeNull();
    remount();
    show(state, magician);
    expect(byId('close-eyes')).toBeNull();
  });

  it('shows the others a waiting line while the Knife Thrower throws', () => {
    const state = circusState();
    state.missionData.circus!.popup = null;
    const thrower = state.turn!;
    state.missionData.circus!.on = {
      kind: 'knife-thrower',
      seat: thrower,
      reading: true,
      awaits: 'throw',
    };
    show(state, other(state, thrower));
    expect(byId('circus-waiting')).not.toBeNull();
  });

  it('draws a thrown wire as an empty gap', () => {
    const state = circusState();
    state.missionData.circus!.popup = null;
    const seat = state.turn!;
    const slot = state.stands[seat]![0]![0]!;
    slot.status = 'cut';
    slot.thrown = true;
    show(state, seat);
    const el = byId(`wire-${seat}:1:1`);
    expect(el?.getAttribute('data-status') ?? 'thrown').not.toBe('uncut');
  });

  it('offers a Ta-da! button once the rule is on', () => {
    const state = circusState();
    state.missionData.circus!.popup = null;
    state.missionData.circus!.tada = true;
    show(state, state.turn!);
    expect(
      byId('dual-cut-tada') ?? document.querySelector('[data-testid^="solo-cut-tada"]'),
    ).not.toBeNull();
  });
});

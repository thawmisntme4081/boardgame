// The second Surprise box's board (Bomb Busters 08, missions 20-29): X tokens, the even / odd and
// x1-x3 tokens, the tokens beside the stands and the negatives panel, the token round, "Cut the 4
// wires", the clue cards and the aloud warning, the Number cards of missions 26 and 29, Captain
// Careless's reminder, driven through the real `Board` with views of dealt missions (React without
// Testing Library: this package has none).
import {
  SEATS,
  applyMove,
  canActInView,
  clueById,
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
const all = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
const withPrefix = (prefix: string) => [
  ...document.querySelectorAll<HTMLElement>(`[data-testid^="${prefix}"]`),
];
const text = () => document.body.textContent ?? '';
const click = (el: Element | null) => {
  expect(el, 'element to click').not.toBeNull();
  return act(async () => {
    el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
};
const labels = () =>
  [...document.querySelectorAll<HTMLElement>('[aria-label]')].map((el) =>
    el.getAttribute('aria-label')!,
  );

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

/** The first uncut wire of `seat` that is not red, with its id. */
const ownWire = (state: GameState, seat: SeatId, ok: (face: string) => boolean = () => true) => {
  for (const [s, stand] of state.stands[seat]!.entries()) {
    for (const [p, slot] of stand.entries()) {
      if (slot.status === 'uncut' && !slot.face.endsWith('.5') && ok(slot.face)) {
        return `${seat}:${s + 1}:${p + 1}`;
      }
    }
  }
  throw new Error('no wire');
};

describe('mission 20: the X tokens', () => {
  it('draws an X token in front of each X wire, in every seat`s view', () => {
    for (const players of [2, 4]) {
      const state = settle(deal('m20', players, 3));
      const wires = state.missionData['x-wires']!.wires;
      expect(wires.length).toBeGreaterThan(0);
      for (const seat of [state.turn!, state.seats.find((s) => s !== state.turn)!]) {
        show(state, seat);
        expect(all('x-token')).toHaveLength(wires.length);
        expect(all('x-token')[0]!.getAttribute('aria-label')).toMatch(/not in order/);
        remount();
      }
    }
  });

  it('draws no X token in another mission, nor after the wire is cut', () => {
    show(settle(deal('m1', 3, 1)), 'p1');
    expect(all('x-token')).toHaveLength(0);
    remount();
    const state = settle(deal('m20', 3, 3));
    const wires = state.missionData['x-wires']!.wires;
    const gone = {
      ...state,
      missionData: { ...state.missionData, 'x-wires': { wires: wires.slice(1) } },
    } as GameState;
    show(gone, state.turn!);
    expect(all('x-token')).toHaveLength(wires.length - 1);
  });
});

describe('missions 21 and 24: the tokens that are not numbers', () => {
  it('draws even and odd tokens in words, with a readable label', () => {
    const state = settle(deal('m21', 3, 1));
    show(state, state.turn!);
    const tokens = labels().filter((label) => /^Info token: (even|odd)/.test(label));
    expect(tokens.length).toBeGreaterThan(0);
    // No token is drawn with a bare number in this mission.
    expect(labels().filter((label) => /^Info token \d/.test(label))).toEqual([]);
  });

  it('draws the count tokens x1, x2 and x3', () => {
    const state = settle(deal('m24', 3, 1));
    show(state, state.turn!);
    const tokens = labels().filter((label) => /^Count token x[123]/.test(label));
    expect(tokens.length).toBeGreaterThan(0);
  });

  it('says which token a wire takes before it is placed (mission 21, then mission 24)', async () => {
    for (const mission of ['m21', 'm24'] as const) {
      const state = deal(mission, 3, 1);
      expect(state.phase).toBe('info');
      const seat = state.turn!;
      show(state, seat);
      expect(byId('token-hint')).toBeNull();
      const id = ownWire(state, seat);
      await click(byId(`wire-${id}`));
      const hint = byId('token-hint');
      expect(hint, mission).not.toBeNull();
      expect(hint!.textContent).toMatch(mission === 'm21' ? /Even|Odd/ : /x[123]|no token/);
      remount();
      useBombBusters.getState().reset();
    }
  });

  it('gives no hint in a mission with plain number tokens', async () => {
    const state = deal('m1', 3, 1);
    const seat = state.turn!;
    show(state, seat);
    await click(byId(`wire-${ownWire(state, seat)}`));
    expect(byId('token-hint')).toBeNull();
  });
});

describe('mission 22: the negative tokens and the exchange', () => {
  it('asks each expert for the numbers they do not hold, and sends them', async () => {
    const state = deal('m22', 3, 1);
    expect(state.phase).toBe('info');
    const seat = state.turn!;
    show(state, seat);
    const chips = withPrefix('negative-');
    expect(chips.length).toBeGreaterThan(0);
    const place = byId('place-negatives') as HTMLButtonElement;
    expect(place.disabled).toBe(true);
    const need = Number(/Choose (\d+)/.exec(text())![1]);
    expect(need).toBeGreaterThan(0);
    for (const chip of chips.slice(0, need)) await click(chip);
    expect(byId('negatives-picked')!.textContent).toMatch(new RegExp(`${need} of ${need}`));
    expect((byId('place-negatives') as HTMLButtonElement).disabled).toBe(false);
    await click(byId('place-negatives'));
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ type: 'place-negatives' });
    expect((sent[0] as { values: unknown[] }).values).toHaveLength(need);
  });

  it('shows a teammate who is placing, and no panel to choose from', () => {
    const state = deal('m22', 3, 1);
    show(
      state,
      state.seats.find((seat) => seat !== state.turn)!,
    );
    expect(byId('info-waiting')).not.toBeNull();
    expect(withPrefix('negative-')).toHaveLength(0);
  });

  it('draws the negative tokens beside the stands, as "none of these in hand"', () => {
    const state = settle(deal('m22', 3, 1));
    show(state, state.turn!);
    expect(all('stand-tokens').length).toBeGreaterThan(0);
    const beside = labels().filter((label) =>
      /beside the stand: none of these in hand/.test(label),
    );
    expect(beside.length).toBeGreaterThan(0);
  });

  /** The state when the exchange begins: `seat` must give a token. */
  const exchange = (seed = 1): GameState => {
    const state = settle(deal('m22', 3, seed));
    return {
      ...state,
      missionData: {
        ...state.missionData,
        'token-gift': { started: true, choosing: [state.captain], placing: null, beside: [] },
      },
    } as GameState;
  };

  it('asks the awaited expert for a token to give, and sends it', async () => {
    const state = exchange();
    const seat = state.captain;
    show(state, seat);
    expect(byId('give-token')).not.toBeNull();
    expect((byId('give-token') as HTMLButtonElement).disabled).toBe(true);
    // Any token 1-12 or yellow may be given.
    expect(withPrefix('token-value-')).toHaveLength(13);
    await click(byId('token-value-5'));
    expect((byId('give-token') as HTMLButtonElement).disabled).toBe(false);
    await click(byId('give-token'));
    expect(sent).toEqual([{ type: 'give-token', value: 5 }]);
  });

  it('tells the others who must give, and offers them nothing else', () => {
    const state = exchange();
    const other = state.seats.find((seat) => seat !== state.captain)!;
    show(state, other);
    expect(byId('token-waiting')!.textContent).toMatch(/choose a token to give/i);
    expect(byId('give-token')).toBeNull();
    expect(byId('dual-cut')).toBeNull();
  });

  it('lets the receiver place the token on a wire, or on a stand when none fits', async () => {
    const state = settle(deal('m22', 3, 1));
    const giver = state.captain;
    const receiver = state.seats[(state.seats.indexOf(giver) + 1) % 3]!;
    // A value that none of the receiver's wires has: the token goes beside a stand.
    const held = new Set(
      state.stands[receiver]!.flat().flatMap((slot) =>
        slot.status === 'uncut' ? [slot.face] : [],
      ),
    );
    const absent = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].find(
      (value) => ![...held].some((face) => Math.floor(Number(face)) === value),
    );
    expect(absent).toBeDefined();
    const placing = {
      ...state,
      missionData: {
        ...state.missionData,
        'token-gift': {
          started: true,
          choosing: [],
          placing: { seat: receiver, by: giver, value: absent! },
          beside: [],
        },
      },
    } as GameState;
    show(placing, receiver);
    expect(byId('place-token-hint')!.textContent).toMatch(/no wire|beside/i);
    expect(withPrefix('token-stand-').length).toBeGreaterThan(0);
    await click(byId('token-stand-1'));
    expect(sent).toEqual([{ type: 'place-token', stand: 1 }]);
    remount();
    show(placing, giver);
    expect(byId('token-waiting')!.textContent).toMatch(/place/i);
    expect(withPrefix('token-stand-')).toHaveLength(0);
  });
});

describe('mission 27: the token line', () => {
  const line = (): GameState => {
    const state = settle(deal('m27', 3, 1));
    return {
      ...state,
      missionData: {
        ...state.missionData,
        'token-line': {
          started: true,
          choosing: [state.captain],
          placing: null,
          beside: [],
          line: [3, 'yellow', 7],
        },
      },
    } as GameState;
  };

  it('shows the faceup line and sends the token taken', async () => {
    const state = line();
    show(state, state.captain);
    expect(byId('token-line')!.textContent).toMatch(/3/);
    expect(byId('token-line')!.textContent).toMatch(/7/);
    expect(byId('take-token')).not.toBeNull();
    expect(withPrefix('token-value-').map((el) => el.dataset.testid)).toEqual([
      'token-value-3',
      'token-value-yellow',
      'token-value-7',
    ]);
    await click(byId('token-value-7'));
    await click(byId('take-token'));
    expect(sent).toEqual([{ type: 'take-token', value: 7 }]);
  });

  it('shows the others the line and who takes', () => {
    const state = line();
    show(
      state,
      state.seats.find((seat) => seat !== state.captain)!,
    );
    expect(byId('token-line')).not.toBeNull();
    expect(byId('token-waiting')!.textContent).toMatch(/take a token/i);
    expect(byId('take-token')).toBeNull();
  });

  it('has no Double Detector in the mission (no detector control, a note instead)', () => {
    const state = settle(deal('m27', 3, 1));
    show(state, state.turn!);
    expect(byId('no-detector')).not.toBeNull();
  });
});

describe('mission 23: Cut the 4 wires', () => {
  it('shows the Number card, the deck and the rule, and offers the special action', () => {
    const state = settle(deal('m23', 3, 1));
    show(state, state.turn!);
    expect(byId('cut-four')).not.toBeNull();
    const data = state.missionData['cut-four']!;
    expect(byId('cut-four-card')).not.toBeNull();
    expect(byId('cut-four')!.textContent).toContain(String(data.value));
    expect(byId('cut-four')!.textContent).toMatch(/explodes/);
    expect(byId('cut-four-discard')!.textContent).toMatch(/Discarded/i);
  });

  it('picks 4 wires on any stand, then sends the special action', async () => {
    const state = settle(deal('m23', 3, 1));
    show(state, state.turn!);
    const start = document.querySelector<HTMLButtonElement>('button[data-testid="cut-four"]')!;
    expect(start.disabled).toBe(false);
    await click(start);
    expect(byId('cut-reds-confirm')).not.toBeNull();
    expect((byId('cut-reds-confirm') as HTMLButtonElement).disabled).toBe(true);
    const wires = [...document.querySelectorAll<HTMLButtonElement>('button[data-testid^="wire-"]')]
      .filter((wire) => !wire.disabled && wire.dataset.status === 'uncut')
      .slice(0, 5);
    expect(wires.length).toBe(5);
    for (const wire of wires.slice(0, 4)) await click(wire);
    expect(byId('cut-reds-picked')!.textContent).toMatch(/Picked 4 of 4/);
    expect((byId('cut-reds-confirm') as HTMLButtonElement).disabled).toBe(false);
    await click(byId('cut-reds-confirm'));
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ type: 'cut-four' });
    expect((sent[0] as { wires: string[] }).wires).toEqual(
      wires.slice(0, 4).map((wire) => wire.dataset.testid!.slice('wire-'.length)),
    );
  });

  it('is not offered to a teammate, in another mission, nor once it is done', () => {
    const state = settle(deal('m23', 3, 1));
    show(
      state,
      state.seats.find((seat) => seat !== state.turn)!,
    );
    expect((byId('cut-four') as HTMLButtonElement | null)?.disabled ?? true).toBe(true);
    remount();
    show(settle(deal('m1', 3, 1)), 'p1');
    expect(byId('cut-four')).toBeNull();
    remount();
    const done = {
      ...state,
      missionData: {
        ...state.missionData,
        'cut-four': { ...state.missionData['cut-four']!, done: true },
      },
    } as GameState;
    show(done, done.turn!);
    expect(document.querySelector('button[data-testid="cut-four"]')).toBeNull();
    expect(byId('cut-four')!.textContent).toMatch(/done|faceup|ready/i);
  });
});

describe('mission 25: the clue cards', () => {
  it('shows the offer of clue cards, and number buttons that look as usual', () => {
    const state = settle(deal('m25', 3, 1));
    show(state, state.turn!);
    expect(byId('clue-offer')).not.toBeNull();
    expect(byId('no-numbers-aloud')).toBeNull();
    const chips = [...document.querySelectorAll('button[data-testid^="value-"]')];
    expect(chips.length).toBeGreaterThan(0);
    for (const chip of chips) expect(chip.textContent).not.toContain('+1');
  });

  it('shows no clue offer in a mission without clues', () => {
    const state = settle(deal('m1', 3, 1));
    show(state, state.turn!);
    expect(byId('clue-offer')).toBeNull();
    expect(byId('dual-cut-own')).not.toBeNull();
  });

  it('never writes a number in a clue card text or label', () => {
    const state = settle(deal('m25', 3, 1));
    show(state, state.turn!);
    const cards = [
      ...document.querySelectorAll<HTMLElement>('[data-testid="clue-offer"] [aria-label]'),
    ];
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) {
      const id = card.getAttribute('data-testid')?.replace('clue-', '');
      const kind = id ? clueById(id)?.kind : undefined;
      // A text clue is a sentence: no digit in it. A drawing is named by its kind only.
      if (kind === 'text') expect(card.getAttribute('aria-label')).not.toMatch(/\d/);
    }
  });

  it('shows no warning when a number is named without a clue, and sends it with a clue silently', async () => {
    const state = settle(deal('m25', 3, 1));
    const seat = state.turn!;
    show(state, seat);
    const own = ownWire(state, seat, (face) => !face.endsWith('.1'));
    const value = Math.floor(Number(state.stands[seat]![0]![Number(own.split(':')[2]) - 1]!.face));
    await click(byId(`wire-${own}`));
    const teammate = state.seats.find((other) => other !== seat)!;
    await click(byId(`wire-${ownWire(state, teammate)}`));
    // Name a number: no warning is shown, the rule just applies.
    await click(byId(`value-${value}`));
    expect(byId('aloud-warning')).toBeNull();
    expect(byId(`value-${value}`)!.getAttribute('aria-pressed')).toBe('true');
    // The Dual Cut button keeps its color and its plain name; no line names the own wire.
    expect(byId('dual-cut')!.className).toContain('bg-bb-wire-blue');
    expect(byId('dual-cut')!.textContent).toBe('Dual Cut');
    expect(byId('dual-cut-own')).toBeNull();
    const offered = state.missionData.clues!.offered;
    const clue = offered.find((id) => clueById(id)!.value === value)!;
    await click(byId(`clue-${clue}`));
    expect(byId('aloud-warning')).toBeNull();
    // The clue is picked, not its number, and the cut may be sent.
    expect(byId(`clue-${clue}`)!.getAttribute('aria-pressed')).toBe('true');
    expect(byId(`value-${value}`)!.getAttribute('aria-pressed')).toBe('false');
    expect(byId('dual-cut')!.textContent).toBe('Dual Cut');
    expect((byId('dual-cut') as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('mission 26: the flipping Number cards', () => {
  it('draws the 12 cards, faceup, facedown or out, and the reminder', () => {
    const state = settle(deal('m26', 3, 1));
    show(state, state.turn!);
    expect(withPrefix('flip-')).toBeTruthy();
    for (let value = 1; value <= 12; value++) expect(byId(`flip-${value}`)).not.toBeNull();
    const data = state.missionData['flip-numbers']!;
    for (const value of data.faceup) expect(byId(`flip-${value}`)!.dataset.state).toBe('faceup');
    for (const value of data.facedown) {
      expect(byId(`flip-${value}`)!.dataset.state).toBe('facedown');
    }
    expect(byId('flip-reminder')).not.toBeNull();
  });

  it('shows removed cards greyed out and the skipped experts', () => {
    const state = settle(deal('m26', 3, 1));
    const data = state.missionData['flip-numbers']!;
    const patched = {
      ...state,
      missionData: {
        ...state.missionData,
        'flip-numbers': {
          ...data,
          removed: [...data.removed, 12],
          faceup: data.faceup.filter((v) => v !== 12),
          facedown: data.facedown.filter((v) => v !== 12),
          opening: { returned: true, skipped: ['p2'] },
        },
      },
    } as GameState;
    show(patched, patched.turn!);
    expect(byId('flip-12')!.dataset.state).toBe('removed');
    expect(byId('flip-returned')).not.toBeNull();
    expect(byId('flip-skipped-p2')!.textContent).toMatch(/Ben|skipped|no wire/i);
  });

  it('draws no flipping panel in another mission', () => {
    show(settle(deal('m1', 3, 1)), 'p1');
    expect(byId('flip-1')).toBeNull();
  });
});

describe('mission 28: Captain Careless', () => {
  it('reminds the Captain, and only the Captain', () => {
    const state = settle(deal('m28', 3, 1));
    const captain = state.captain;
    expect(state.characters[captain]!.role).toBe('careless');
    if (state.turn === captain) {
      show(state, captain);
      expect(byId('careless-reminder')).not.toBeNull();
      expect(byId('careless-reminder')!.textContent).toMatch(/explodes/);
      remount();
    }
    show(
      state,
      state.seats.find((seat) => seat !== captain)!,
    );
    expect(byId('careless-reminder')).toBeNull();
  });

  it('has the Captain without a Double Detector', () => {
    const state = settle(deal('m28', 3, 1));
    show(state, state.captain);
    expect(byId('no-detector')).not.toBeNull();
  });
});

describe('mission 29: the guessing', () => {
  /** A position where the guesser is asked for a card. */
  const owed = (seed = 1): GameState => settle(deal('m29', 3, seed));

  it('shows only your own cards, the counts, the deck and the discard pile', () => {
    const state = owed();
    const seat = state.seats.find((s) => s === state.missionData.guessing!.guesser)!;
    const other = state.seats.find((s) => s !== seat)!;
    show(state, other);
    expect(byId('guessing')).not.toBeNull();
    const own = view(state, other).missionData.guessing!.hands![other]!;
    expect(withPrefix('guess-card-').map((el) => el.dataset.testid)).toEqual(
      expect.arrayContaining(own.map((value) => `guess-card-${value}`)),
    );
    for (const s of state.seats) expect(byId(`guessing-count-${s}`)).not.toBeNull();
    expect(byId('guessing-deck')).not.toBeNull();
    expect(byId('guessing-discard')).not.toBeNull();
    // The guesser's cards are not drawn for anyone else.
    const guesserCards = state.missionSecret.guessing!.hands[seat]!.filter((v) => !own.includes(v));
    for (const value of guesserCards) expect(byId(`guess-card-${value}`)).toBeNull();
  });

  it('asks the guesser to put a card down: pick a card, confirm, and the move goes', async () => {
    const state = owed();
    const guesser = state.missionData.guessing!.guesser!;
    show(state, guesser);
    expect(byId('guessing-put')).not.toBeNull();
    const picks = withPrefix('guess-pick-');
    expect(picks.length).toBeGreaterThan(1);
    expect((byId('guess-confirm') as HTMLButtonElement).disabled).toBe(true);
    const value = Number(picks[0]!.dataset.testid!.slice('guess-pick-'.length));
    await click(picks[0]!);
    expect(picks[0]!.getAttribute('aria-pressed')).toBe('true');
    expect((byId('guess-confirm') as HTMLButtonElement).disabled).toBe(false);
    // A second tap takes the pick back.
    await click(picks[0]!);
    expect((byId('guess-confirm') as HTMLButtonElement).disabled).toBe(true);
    await click(picks[0]!);
    await click(byId('guess-confirm'));
    expect(sent).toEqual([{ type: 'put-number', card: value }]);
  });

  it('tells the others who is choosing, and offers them no card to pick', () => {
    const state = owed();
    const guesser = state.missionData.guessing!.guesser!;
    const other = state.seats.find((seat) => seat !== guesser)!;
    show(state, other);
    expect(byId('guessing-waiting')).not.toBeNull();
    expect(byId('guess-confirm')).toBeNull();
    expect(withPrefix('guess-pick-')).toHaveLength(0);
  });

  it('shows the card lying facedown, its value to the guesser only', () => {
    const owedState = owed();
    const guesser = owedState.missionData.guessing!.guesser!;
    const card = owedState.missionSecret.guessing!.hands[guesser]![0]!;
    const down = applyMove(owedState, guesser, { type: 'put-number', card });
    show(down, guesser);
    expect(byId('guessing-down')).not.toBeNull();
    expect(byId('guessing-down')!.textContent).toMatch(new RegExp(String(card)));
    expect(byId('guessing-put')).toBeNull();
    remount();
    const other = down.seats.find((seat) => seat !== guesser)!;
    show(down, other);
    expect(byId('guessing-down')).not.toBeNull();
    expect(labels()).toContain('A facedown Number card');
    expect(labels().filter((label) => label.endsWith('facedown'))).toEqual([]);
    expect(byId('guessing-down')!.textContent).not.toMatch(new RegExp(`\\b${card}\\b`));
  });

  it('shows the reveal after the cut, with where the card went', () => {
    const state = owed();
    const guesser = state.missionData.guessing!.guesser!;
    const card = state.missionSecret.guessing!.hands[guesser]![0]!;
    const down = applyMove(state, guesser, { type: 'put-number', card });
    const active = down.turn!;
    const view_ = view(down, active);
    const legal = legalMoves(view_, active).find((m) => canActInView(view_, active, m));
    expect(legal).toBeDefined();
    const after = applyMove(down, active, legal!);
    if (after.phase === 'over') return;
    show(
      after,
      after.seats.find((seat) => seat !== guesser)!,
    );
    const reveal = byId('guessing-reveal');
    expect(reveal).not.toBeNull();
    expect(['missed', 'advanced', 'skull']).toContain(reveal!.dataset.result);
    expect(reveal!.textContent).toContain(String(card));
  });
});

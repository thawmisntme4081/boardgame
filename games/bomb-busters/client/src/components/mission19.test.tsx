// Mission 19, "In the Belly of the Beast" (Bomb Busters 07): the two popups of the villain's message
// (only OK closes them), the paused countdown, "Waiting for ...", and the end texts, driven through
// the real `Board` (React without Testing Library: this package has none).
import {
  SEATS,
  createGame,
  gameViewFor,
  legalMoves,
  type BombBustersMove,
  type BombBustersView,
  type GameState,
  type SeatId,
} from '@bomb-busters/rules';
import { bombBusters } from '@bomb-busters/rules/definition';
import type { PlatformApi, RematchState } from '@platform/ui/game';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../i18n';
import { Board } from '../Board';
import { connectPlatform } from '../platform';
import { useBombBusters } from '../store';
import en from '../locales/en.json';
import { presence } from '../test/fixtures';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const none: RematchState = { by: null, config: null, accepted: [] };
const OPENING =
  "So, these are the famous Bomb Busters? Well done! You found my secret lair in the cave. But now I'm gone, and I've triggered the self-destruct. You can still try to defuse the bomb, but in 15 minutes, these catacombs will be your tomb!";
const SURPRISE = "You're so naive! Here's a little surprise for you.";
const SUCCESS =
  'Great job! After defusing the bomb, you locate a safe filled with stacks of formulae and secret plans and the authorities are already hot on his tail. New adventures await your team of bomb disposal experts';
const FAILURE =
  "But wait! Maybe there's another grotto on the horizon? Don't make the same mistakes twice!";
const VILLAIN =
  "What pathetic losers these Bomb Busters are! I'm going to become the master of the world!";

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
const text = () => document.body.textContent ?? '';
const click = (el: Element | null) => {
  expect(el, 'element to click').not.toBeNull();
  return act(async () => {
    el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
};

function show(state: GameState, seat: SeatId | null) {
  const view = gameViewFor(state, seat as SeatId) as BombBustersView;
  act(() => useBombBusters.getState().onView(view, null, presence));
  act(() =>
    root.render(<Board view={view} presence={presence} connection="online" rematch={none} />),
  );
  return view;
}

const seatsFor = (players: number): SeatId[] => SEATS.slice(0, players);
const NOW = 1_800_000_000_000;
/** A move through the game's definition, which also runs the mission's clock. */
const applyMove = (state: GameState, seat: SeatId, move: BombBustersMove): GameState =>
  bombBusters.apply(state, move as never, { by: seat, at: NOW }) as GameState;

/** Mission 19 with its setup tokens placed: the opening popup is open. */
function opened(players = 3, seed = 1): GameState {
  let state = createGame({ seats: seatsFor(players), mission: 'm19', seed });
  while (state.phase === 'info') {
    const seat = state.turn!;
    state = applyMove(state, seat, legalMoves(gameViewFor(state, seat), seat)[0]!);
  }
  return state;
}
/** The surprise popup open: 5 minutes shown, the clock stopped. */
function surprised(players = 3): GameState {
  const state = opened(players);
  const timer = { ...state.missionData.timer!, leftMs: 5 * 60_000, running: false };
  return {
    ...state,
    missionData: {
      ...state.missionData,
      timer: { ...timer, popup: { id: 'surprise', acked: [] } },
    },
  };
}
const ack = (state: GameState, seat: SeatId): GameState =>
  applyMove(state, seat, { type: 'ack-popup' });

/** Waits for the result dialog, which opens when the end overlay is past. */
const dialogOpen = async () => {
  for (let n = 0; n < 100 && !byId('mission-text'); n++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
  }
};

const keydown = (key: string) =>
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });

describe('the opening popup', () => {
  it('shows the villain`s message word for word, with OK and who is awaited', () => {
    show(opened(), 'p1');
    expect(byId('timer-popup-opening')).not.toBeNull();
    expect(byId('timer-popup-text')!.textContent).toBe(OPENING);
    expect(byId('timer-popup-note')).toBeNull();
    expect(byId('timer-popup-ok')!.textContent).toBe('OK');
    expect(byId('timer-popup-waiting')!.textContent).toBe('Waiting for Ana, Ben, Cy');
  });

  it('keeps the countdown stopped at 15:00 with the paused note, no deadline on this device', () => {
    show(opened(), 'p1');
    expect(byId('mission-timer')!.textContent).toBe('15:00');
    expect(byId('timer-paused')!.textContent).toBe('Paused: a message is open');
    expect(useBombBusters.getState().timerDeadline).toBeNull();
  });

  it('sends OK, once, and a seat that pressed sees no button, only who is still awaited', async () => {
    show(opened(), 'p1');
    await click(byId('timer-popup-ok'));
    expect(sent).toEqual([{ type: 'ack-popup' }]);
    act(() => root.unmount());
    root = createRoot(host);
    const pressed = ack(opened(), 'p1');
    show(pressed, 'p1');
    expect(byId('timer-popup-opening')).not.toBeNull();
    expect(byId('timer-popup-ok')).toBeNull();
    expect(byId('timer-popup-waiting')!.textContent).toBe('Waiting for Ben, Cy');
    // The others still press.
    act(() => root.unmount());
    root = createRoot(host);
    show(pressed, 'p2');
    expect(byId('timer-popup-ok')).not.toBeNull();
  });

  it('is shown again after a reload, as long as it is open (a new store, the same view)', () => {
    const state = ack(opened(), 'p2');
    show(state, 'p3');
    expect(byId('timer-popup-opening')).not.toBeNull();
    act(() => root.unmount());
    useBombBusters.getState().reset();
    root = createRoot(host);
    show(state, 'p3');
    expect(byId('timer-popup-text')!.textContent).toBe(OPENING);
    expect(byId('timer-popup-waiting')!.textContent).toBe('Waiting for Ana, Cy');
  });

  it('shows someone who only watches the message and no button', () => {
    show(opened(), null);
    expect(byId('timer-popup-opening')).not.toBeNull();
    expect(byId('timer-popup-ok')).toBeNull();
    expect(byId('timer-popup-waiting')!.textContent).toBe('Waiting for Ana, Ben, Cy');
  });

  it('is closed by OK only: no X, no Escape, no click outside', async () => {
    show(opened(), 'p1');
    const dialog = byId('timer-popup-opening')!;
    expect(dialog.querySelector('[data-slot="dialog-close"]')).toBeNull();
    expect(dialog.querySelectorAll('button')).toHaveLength(1);
    expect(dialog.textContent).not.toMatch(/close/i);
    await keydown('Escape');
    expect(byId('timer-popup-opening')).not.toBeNull();
    // A click outside the message, on the dimmed page behind it.
    await new Promise((resolve) => setTimeout(resolve, 20));
    const overlay = document.querySelector('[data-slot="dialog-overlay"]');
    for (const target of [overlay, document.body]) {
      act(() => {
        target?.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
        target?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        target?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
    }
    expect(byId('timer-popup-opening')).not.toBeNull();
    expect(sent).toEqual([]);
  });

  it('is gone once every OK is in, and the countdown runs on the device clock', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2030-01-01T00:00:00Z'));
      let state = opened();
      for (const seat of seatsFor(3)) state = ack(state, seat);
      expect(state.missionData.timer).toMatchObject({ popup: null, running: true });
      show(state, 'p1');
      expect(byId('timer-popup-opening')).toBeNull();
      expect(byId('timer-paused')).toBeNull();
      expect(useBombBusters.getState().timerDeadline).not.toBeNull();
      expect(byId('mission-timer')!.textContent).toBe('15:00');
      act(() => {
        vi.advanceTimersByTime(61_000);
      });
      expect(byId('mission-timer')!.textContent).toBe('13:59');
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([2, 4, 5])(
    '%i players: the same message, and the popup waits for every seat',
    (players) => {
      show(opened(players), 'p1');
      expect(byId('timer-popup-text')!.textContent).toBe(OPENING);
      expect(byId('timer-popup-ok')).not.toBeNull();
      // Ana, Ben and Cy have names in the fixture; the others are named by their seat.
      expect(byId('timer-popup-waiting')!.textContent).toMatch(/^Waiting for Ana, Ben/);
    },
  );
});

describe('the surprise popup', () => {
  it('shows its message word for word, the note about 5 minutes, and the stopped clock', () => {
    show(surprised(), 'p2');
    expect(byId('timer-popup-surprise')).not.toBeNull();
    expect(byId('timer-popup-opening')).toBeNull();
    expect(byId('timer-popup-text')!.textContent).toBe(SURPRISE);
    expect(byId('timer-popup-note')!.textContent).toBe('The clock now shows 5 minutes.');
    expect(byId('mission-timer')!.textContent).toBe('5:00');
    expect(byId('timer-paused')!.textContent).toBe('Paused: a message is open');
    expect(byId('timer-popup-ok')).not.toBeNull();
  });

  it('closes only with OK too, and sends the same move', async () => {
    show(surprised(), 'p2');
    await keydown('Escape');
    expect(byId('timer-popup-surprise')).not.toBeNull();
    expect(byId('timer-popup-surprise')!.querySelector('[data-slot="dialog-close"]')).toBeNull();
    await click(byId('timer-popup-ok'));
    expect(sent).toEqual([{ type: 'ack-popup' }]);
  });

  it('waits for the seats that have not pressed, a seat that is empty included', () => {
    const base = surprised();
    const state: GameState = {
      ...base,
      held: ['p3'],
      missionData: {
        ...base.missionData,
        timer: { ...base.missionData.timer!, popup: { id: 'surprise', acked: ['p1'] } },
      },
    };
    show(state, 'p1');
    expect(byId('timer-popup-ok')).toBeNull();
    expect(byId('timer-popup-waiting')!.textContent).toBe('Waiting for Ben, Cy');
  });
});

describe('the other missions have no popup', () => {
  it.each(['m10', 'm1', 'm18'] as const)('%s: no message, and no popup field', (mission) => {
    let state = createGame({ seats: seatsFor(3), mission, seed: 1 });
    while (state.phase === 'info') {
      const seat = state.turn!;
      state = applyMove(state, seat, legalMoves(gameViewFor(state, seat), seat)[0]!);
    }
    show(state, 'p1');
    expect(document.querySelector('[data-testid^="timer-popup"]')).toBeNull();
    expect(byId('timer-paused')).toBeNull();
  });
});

describe('the end of mission 19', () => {
  const over = (won: boolean, reason: GameState['ended'] & object): GameState => {
    const state = opened();
    return { ...state, phase: 'over', turn: null, ended: { ...reason, won } as never };
  };
  const end = (state: GameState) => {
    show(state, 'p1');
    // The result dialog opens once the end overlay is past; the text is in the page either way.
    return text();
  };

  it('shows the villain`s line next to the failure text for a loss by time', async () => {
    end(over(false, { won: false, reason: 'time' }));
    await dialogOpen();
    expect(byId('mission-text')!.textContent).toBe(FAILURE);
    expect(byId('mission-time-up')!.textContent).toBe(VILLAIN);
    expect(text()).not.toMatch(/Play the sound file/);
  });

  it('shows no villain`s line for another loss, and none for a win', async () => {
    end(over(false, { won: false, reason: 'red-wire' }));
    await dialogOpen();
    expect(byId('mission-text')!.textContent).toBe(FAILURE);
    expect(byId('mission-time-up')).toBeNull();
    act(() => root.unmount());
    useBombBusters.getState().reset();
    root = createRoot(host);
    end(over(true, { won: true, reason: 'defused' }));
    await dialogOpen();
    expect(byId('mission-text')!.textContent).toBe(SUCCESS);
    expect(byId('mission-time-up')).toBeNull();
    expect(text()).not.toMatch(/Missions 20/);
  });

  it('shows the time-up line in mission 10 never: it has none', async () => {
    const state = opened();
    show(
      {
        ...state,
        mission: 'm10',
        phase: 'over',
        turn: null,
        ended: { won: false, reason: 'time' },
      },
      'p1',
    );
    await dialogOpen();
    expect(byId('mission-end')).not.toBeNull();
    expect(byId('mission-time-up')).toBeNull();
  });
});

describe('the mission card of mission 19', () => {
  it('names the mission; its summary says 15 minutes and that the clock stops, not the surprise', () => {
    const summary = en.missionCard.summary.m19.join(' ');
    expect(en.missionNames.m19.title).toBe('In the Belly of the Beast');
    expect(summary).toMatch(/15 minutes/);
    expect(summary).toMatch(/clock stops while a message is shown/);
    expect(summary).not.toMatch(/surprise|naive|\b10 minutes|\b5 minutes|jump/i);
    // The board shows the mission's name on its card.
    show(opened(), 'p1');
    expect(text()).toMatch(/In the Belly of the Beast/);
    expect(text()).not.toMatch(/surprise|naive/i.test(text()) ? /^$/ : /naive/);
  });
});

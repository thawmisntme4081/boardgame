// The first Surprise box's board (Bomb Busters 07, missions 9-18): the Number cards, locked
// values, Equipment row, timer and Snip!, "Cut the 3 red wires", Rhett's fake tokens, the radar's
// indicate panel, driven through the real `Board` with views of dealt missions (React without
// Testing Library: this package has none).
import {
  SEATS,
  applyMove,
  canActInView,
  createGame,
  gameViewFor,
  legalMoves,
  lockedValues,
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
const text = () => document.body.textContent ?? '';
const click = (el: Element | null) => {
  expect(el, 'element to click').not.toBeNull();
  return act(async () => {
    el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
};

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
    // Mission 13's red wire stand is chosen first (nobody is active then).
    const seat =
      state.turn ??
      state.seats.find((other) => legalMoves(gameViewFor(state, other), other).length)!;
    const [token] = legalMoves(gameViewFor(state, seat), seat);
    state = applyMove(state, seat, token!);
  }
  return state;
}
/** The first dealt mission (past its setup tokens) a check accepts: seeds are fixed. */
function find(
  mission: MissionId,
  players: number,
  ok: (state: GameState) => boolean,
  setup = true,
): GameState {
  for (let seed = 1; seed < 400; seed++) {
    const state = setup ? settle(deal(mission, players, seed)) : deal(mission, players, seed);
    if (ok(state)) return state;
  }
  throw new Error(`no ${mission} deal for ${players} players found`);
}
const view = (state: GameState, seat: SeatId): TableView => gameViewFor(state, seat);

describe('mission 9 and 16: the Sequence card', () => {
  it('shows the cards a, b, c with the next one marked, and the rule of its side', () => {
    const state = settle(deal('m9', 3, 1));
    show(state, state.turn!);
    const panel = byId('sequence')!;
    expect(panel).not.toBeNull();
    const data = state.missionData.sequence!;
    for (const [i, letter] of (['a', 'b', 'c'] as const).entries()) {
      expect(byId(`sequence-${letter}`)!.textContent).toBe(String(data.cards[i]));
    }
    expect(all('sequence-card')).toHaveLength(1);
    expect(panel.textContent).toMatch(/2 wires|2 /);
  });

  it('turns done cards facedown (no value) once their wires are cut', () => {
    const state = settle(deal('m9', 3, 1));
    const done = {
      ...state,
      missionData: {
        ...state.missionData,
        sequence: { ...state.missionData.sequence!, done: 1 },
      },
    };
    show(done, done.turn!);
    expect(byId('sequence-a')!.dataset.down).toBe('true');
    expect(byId('sequence-a')!.textContent).toBe('');
    expect(byId('sequence-b')!.dataset.down).toBeUndefined();
  });

  it('draws side B of mission 16 with its own rule', () => {
    const state = settle(deal('m16', 3, 1));
    show(state, state.turn!);
    expect(byId('sequence')).not.toBeNull();
    expect(state.missionData.sequence!.side).toBe('B');
  });

  it('marks a locked value chip (and only a locked one) and still lets it be picked', () => {
    // A seat that holds a value the Sequence card still locks.
    const state = find('m9', 3, (s) => {
      const locked = lockedValues(view(s, s.turn!));
      return locked.some((v) =>
        view(s, s.turn!)
          .stands[s.turn!]!.flat()
          .some((w) => Number(w.face) === v),
      );
    });
    const seat = state.turn!;
    show(state, seat);
    const locked = lockedValues(view(state, seat));
    const chips = [...document.querySelectorAll<HTMLElement>('[data-testid^="value-"]')];
    const valueOf = (chip: HTMLElement) => Number(chip.dataset.testid!.slice('value-'.length));
    expect(chips.length).toBeGreaterThan(0);
    const marked = chips.filter((chip) => chip.dataset.locked === 'true');
    expect(marked.length).toBeGreaterThan(0);
    for (const chip of marked) expect(locked).toContain(valueOf(chip));
    for (const chip of chips.filter((c) => c.dataset.locked !== 'true')) {
      expect(locked).not.toContain(valueOf(chip));
    }
    // The lock is explained to a screen reader and a tooltip.
    const lockedChip = marked[0]!;
    expect(lockedChip.title).toMatch(/explodes the bomb/);
    expect(lockedChip.textContent).toMatch(/Locked/);
  });
});

describe('the other Number-card panels', () => {
  it('mission 11 shows the red value, and the wires of that value carry the red marker', () => {
    const state = settle(deal('m11', 3, 2));
    const seat = state.turn!;
    show(state, seat);
    const value = state.missionData['red-value']!.value;
    expect(byId('red-value')!.textContent).toContain(String(value));
    const ids = view(state, seat).stands[seat]!.flatMap((stand, s) =>
      stand.flatMap((slot, p) =>
        Number(slot.face) === value ? [`${seat}:${s + 1}:${p + 1}`] : [],
      ),
    );
    // Whatever of the value the seat holds acts as red on the board, and nothing else does.
    expect(ids.length).toBeGreaterThan(0);
    expect(all('acts-red-' + ids[0]).length).toBe(1);
    for (const id of ids) expect(byId(`acts-red-${id}`)).not.toBeNull();
    expect(document.querySelectorAll('[data-testid^="acts-red-"]')).toHaveLength(ids.length);
    // The panels of other missions are absent.
    expect(byId('sequence')).toBeNull();
    expect(byId('facedown-deck')).toBeNull();
    expect(byId('bat-radar')).toBeNull();
  });

  it('mission 15 shows the faceup card and the deck count, never an id of a facedown card', () => {
    const state = settle(deal('m15', 3, 1));
    show(state, state.turn!);
    const data = state.missionData['facedown-equipment']!;
    expect(byId('facedown-deck')).not.toBeNull();
    expect(byId('deck-card')!.textContent).toBe(String(data.card));
    // The row shows the facedown cards as backs, left of the faceup ones.
    expect(all('equipment-facedown')).toHaveLength(data.facedown);
    for (const facedown of all('equipment-facedown')) {
      expect(facedown.dataset.card).toBeUndefined();
    }
    const secret = state.missionSecret['facedown-equipment'] as { cards?: unknown } | undefined;
    for (const card of (secret?.cards ?? []) as { id?: string }[]) {
      // The facedown cards' identities are not in the page at all.
      expect(document.body.innerHTML).not.toContain(`data-card="${card.id}"`);
    }
  });

  it('mission 18 shows the revealed card, the deck count, and the radar answers of this turn', () => {
    const state = settle(deal('m18', 3, 1));
    show(state, state.turn!);
    const data = state.missionData['bat-radar']!;
    expect(byId('bat-radar')).not.toBeNull();
    expect(byId('radar-card')!.textContent).toBe(String(data.card));
    expect(data.answers).not.toBeNull();
    expect(byId('radar-answers')!.textContent).toMatch(/yes/i);
    expect(byId('radar-answers')!.textContent).toMatch(/no/i);
  });
});

describe('the Equipment row of the box', () => {
  it('mission 12 puts a Number card on each Equipment card and strikes it out when discarded', () => {
    const state = settle(deal('m12', 3, 1));
    show(state, state.turn!);
    const badges = all('equipment-number-card');
    expect(badges.length).toBe(state.equipment.length);
    for (const badge of badges) expect(badge.dataset.discarded).toBeUndefined();
    // A locked card with a different Number card names both pairs it needs.
    const needs = all('equipment').filter((li) => li.dataset.numberCard !== undefined);
    expect(needs.length).toBe(state.equipment.length);
    const discarded = {
      ...state,
      equipment: state.equipment.map((card, i) =>
        i === 0 && card.number ? { ...card, number: { ...card.number, discarded: true } } : card,
      ),
    };
    show(discarded, discarded.turn!);
    expect(all('equipment-number-card').filter((b) => b.dataset.discarded === 'true')).toHaveLength(
      1,
    );
  });

  it('shows a locked False Bottom as "+2" with its yellow-wire need', () => {
    const state = settle(deal('m1', 3, 1));
    const withBottom = {
      ...state,
      equipment: [
        ...state.equipment,
        { id: 'false-bottom' as const, unlocked: false, used: false, usedBy: null },
      ],
    } as GameState;
    show(withBottom, withBottom.turn!);
    const card = all('equipment').find((li) => li.dataset.card === 'false-bottom')!;
    expect(card.dataset.number).toBe('+2');
    expect(card.textContent).toMatch(/2 yellow wires/);
    expect(card.dataset.ready).toBe('false');
  });

  it('shows a False Bottom with a Number card (mission 12) with both needs', () => {
    const state = settle(deal('m12', 3, 1));
    const withBottom = {
      ...state,
      equipment: [
        ...state.equipment,
        {
          id: 'false-bottom' as const,
          unlocked: false,
          used: false,
          usedBy: null,
          number: { value: 7, discarded: false },
        },
      ],
    } as GameState;
    show(withBottom, withBottom.turn!);
    const card = all('equipment').find((li) => li.dataset.card === 'false-bottom')!;
    expect(card.textContent).toMatch(/2 yellow wires and a pair of 7/);
    expect(card.dataset.numberCard).toBe('7');
  });

  it('mission 18 draws General Radar as always ready, never a button', () => {
    const state = settle(deal('m18', 3, 1));
    show(state, state.turn!);
    const card = all('equipment').find((li) => li.dataset.card === 'general-radar')!;
    expect(card.dataset.alwaysReady).toBe('true');
    expect(byId('use-general-radar')).toBeNull();
  });
});

/** Mission 10 with its clock started, as the definition's `clock` does when play begins. */
const ticking = (state: GameState): GameState => ({
  ...state,
  missionData: {
    ...state.missionData,
    timer: { ...state.missionData.timer!, running: true },
  },
});

describe('mission 10: the timer and Snip!', () => {
  it('shows the time left from the view, 15 minutes at the start (12 with 2 players)', () => {
    const state = ticking(settle(deal('m10', 3, 1)));
    show(state, 'p1');
    expect(byId('mission-timer')!.textContent).toBe('15:00');
    expect(byId('mission-timer')!.getAttribute('aria-label')).toMatch(/15:00/);
    expect(useBombBusters.getState().timerDeadline).not.toBeNull();
    expect(byId('timer-paused')).toBeNull();
    act(() => root.unmount());
    root = createRoot(host);
    const two = ticking(settle(deal('m10', 2, 1)));
    show(two, 'p1');
    expect(byId('mission-timer')!.textContent).toBe('12:00');
  });

  it('counts down on the device clock from the moment the view arrived', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2030-01-01T00:00:00Z'));
      const state = ticking(settle(deal('m10', 3, 1)));
      show(state, 'p1');
      expect(byId('mission-timer')!.textContent).toBe('15:00');
      act(() => {
        vi.advanceTimersByTime(61_000);
      });
      expect(byId('mission-timer')!.textContent).toBe('13:59');
      // The last minute is red.
      act(() => {
        vi.advanceTimersByTime(13 * 60_000);
      });
      expect(byId('mission-timer')!.className).toMatch(/bg-red-600/);
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows no timer in the other missions, nor after the mission is over', () => {
    const state = settle(deal('m1', 3, 1));
    show(state, 'p1');
    expect(byId('mission-timer')).toBeNull();
    expect(useBombBusters.getState().timerDeadline).toBeNull();
  });

  it('freezes the clock with a note while a seat is empty, and the store stops its deadline', () => {
    const state = settle(deal('m10', 3, 1));
    const held = {
      ...state,
      held: ['p2'] as SeatId[],
      missionData: {
        ...state.missionData,
        timer: { ...state.missionData.timer!, running: false, leftMs: 600_000 },
      },
    } as GameState;
    show(held, 'p1');
    expect(byId('timer-paused')).not.toBeNull();
    expect(byId('mission-timer')!.textContent).toBe('10:00');
    expect(useBombBusters.getState().timerDeadline).toBeNull();
  });

  it('has nobody active at the start: only Snip! is offered, and it sends the move', async () => {
    const state = settle(deal('m10', 3, 1));
    expect(state.turn).toBeNull();
    show(state, 'p1');
    expect(byId('snip-status')).not.toBeNull();
    expect(byId('dual-cut')).toBeNull();
    const snip = byId('snip') as HTMLButtonElement;
    expect(snip.disabled).toBe(false);
    await click(snip);
    expect(sent).toEqual([{ type: 'snip' }]);
  });

  it('hides Snip! once an expert snipped, and names who is active', () => {
    const start = settle(deal('m10', 3, 1));
    const taken = applyMove(start, 'p2', { type: 'snip' });
    expect(taken.turn).toBe('p2');
    // p2 is now active: the others see who snipped, not the Snip! panel.
    show(taken, 'p1');
    expect(byId('snip')).toBeNull();
    expect(byId('turn-status')!.textContent).toMatch(/Ben/);
  });
});

describe('mission 13: Cut the 3 red wires', () => {
  it('offers the special action to the active expert only, and not in other missions', () => {
    const state = settle(deal('m13', 3, 1));
    show(state, state.turn!);
    expect(byId('cut-reds')).not.toBeNull();
    act(() => root.unmount());
    root = createRoot(host);
    const other = state.seats.find((seat) => seat !== state.turn)!;
    show(state, other);
    expect(byId('cut-reds')).toBeNull();
    act(() => root.unmount());
    root = createRoot(host);
    const plain = settle(deal('m1', 3, 1));
    show(plain, plain.turn!);
    expect(byId('cut-reds')).toBeNull();
  });

  it('picks 3 wires on any stand, then sends the special action', async () => {
    const state = settle(deal('m13', 3, 1));
    const seat = state.turn!;
    show(state, seat);
    expect((byId('cut-reds') as HTMLButtonElement).disabled).toBe(false);
    await click(byId('cut-reds'));
    expect(byId('cut-reds-confirm')).not.toBeNull();
    expect((byId('cut-reds-confirm') as HTMLButtonElement).disabled).toBe(true);
    expect(byId('cut-reds-picked')!.textContent).toMatch(/No wire picked/);
    const wires = [...document.querySelectorAll<HTMLButtonElement>('button[data-testid^="wire-"]')]
      .filter((wire) => !wire.disabled && wire.dataset.status === 'uncut')
      .slice(0, 4);
    expect(wires.length).toBe(4);
    // Own wires and a teammate's both count: 3 can be picked, a fourth cannot.
    for (const wire of wires.slice(0, 3)) await click(wire);
    expect(byId('cut-reds-picked')!.textContent).toMatch(/Picked 3 of 3/);
    const fourth = document.querySelector<HTMLButtonElement>(
      `button[data-testid="${wires[3]!.dataset.testid}"]`,
    )!;
    expect(fourth.disabled).toBe(true);
    expect((byId('cut-reds-confirm') as HTMLButtonElement).disabled).toBe(false);
    // A pick can be taken back.
    await click(wires[0]!);
    expect(byId('cut-reds-picked')!.textContent).toMatch(/Picked 2 of 3/);
    await click(wires[0]!);
    await click(byId('cut-reds-confirm'));
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ type: 'cut-reds' });
    // The wire taken back and picked again goes last.
    expect((sent[0] as { wires: string[] }).wires).toEqual(
      [1, 2, 0].map((i) => wires[i]!.dataset.testid!.slice('wire-'.length)),
    );
  });

  it('cancels the action and forgets the picks', async () => {
    const state = settle(deal('m13', 3, 1));
    show(state, state.turn!);
    await click(byId('cut-reds'));
    const wire = [
      ...document.querySelectorAll<HTMLButtonElement>('button[data-testid^="wire-"]'),
    ].find((w) => !w.disabled && w.dataset.status === 'uncut')!;
    await click(wire);
    expect(byId('cut-reds-picked')!.textContent).toMatch(/Picked 1/);
    await click(byId('cut-reds-cancel'));
    expect(byId('cut-reds-confirm')).toBeNull();
    expect(byId('dual-cut')).not.toBeNull();
    expect(useBombBusters.getState().choices).toEqual({});
  });
});

describe('mission 13: the stand of a single red wire (Q63)', () => {
  it('asks the 3-player Captain for a stand, and tells the others only who chooses', async () => {
    const state = deal('m13', 3, 1);
    expect(state.turn).toBeNull();
    show(state, state.captain);
    expect(byId('turn-status')!.textContent).toBe('Choose the stand for your red wire');
    expect(byId('red-stand-1')).not.toBeNull();
    expect(byId('red-stand-3')).toBeNull();
    await click(byId('red-stand-2'));
    expect(sent).toEqual([{ type: 'choose-red-stand', stand: 2 }]);
    act(() => root.unmount());
    root = createRoot(host);
    const other = state.seats.find((seat) => seat !== state.captain)!;
    show(state, other);
    expect(byId('red-stand-1')).toBeNull();
    expect(byId('red-stand-waiting')!.textContent).toMatch(/chooses which stand/);
    expect(byId('turn-status')!.textContent).toMatch(/chooses the stand of their red wire/);
  });
});

describe('mission 17: Rhett chooses the value after the X or Y Ray (Q66)', () => {
  it('taps the wire, then a value button sends the value chosen', async () => {
    const dealt = settle(deal('m17', 3, 1));
    const rhett = dealt.captain;
    expect(dealt.characters[rhett]!.role).toBe('rhett');
    const by = dealt.seats.find((seat) => seat !== rhett)!;
    const wire = `${rhett}:1:1` as const;
    const state: GameState = {
      ...dealt,
      pending: {
        kind: 'detector',
        seat: rhett,
        by,
        wires: [wire],
        value: 1,
        ray: 2,
        prompt: 'choose-info',
        own: `${by}:1:1`,
        rayOwn: `${by}:1:2`,
      },
    };
    show(state, rhett);
    // No button per wire: the wire is tapped on the stand, then a value button sends.
    expect(byId(`answer-${wire}`)).toBeNull();
    expect(text()).toMatch(/You are Rhett/);
    await click(byId(`wire-${wire}`));
    expect(sent).toEqual([]);
    expect(byId('answer-value-1')!.textContent).toBe('1');
    await click(byId('answer-value-2'));
    expect(sent).toEqual([{ type: 'choose-info', wire, value: 2 }]);
  });
});

describe('mission 17: Rhett places fake tokens (a wire, then a value)', () => {
  it("asks the Captain for a wire, then a value that is not the wire's own", async () => {
    const state = deal('m17', 3, 1);
    const seat = state.turn!;
    expect(state.phase).toBe('info');
    expect(state.characters[seat]!.role).toBe('rhett');
    show(state, seat);
    expect(byId('info-pick')!.textContent).toMatch(/pick one of your blue wires/i);
    // No value can be picked before a wire.
    const values = [
      ...document.querySelectorAll<HTMLButtonElement>('[data-testid^="fake-value-"]'),
    ];
    expect(values).toHaveLength(12);
    expect(values.every((chip) => chip.disabled)).toBe(true);
    expect((byId('place-info') as HTMLButtonElement).disabled).toBe(true);

    const wire = document.querySelector<HTMLButtonElement>(
      `button[data-testid^="wire-${seat}:"]:not(:disabled)`,
    )!;
    expect(wire).not.toBeNull();
    const id = wire.dataset.testid!.slice('wire-'.length);
    await click(wire);
    expect(useBombBusters.getState().choices.info).toBe(id);
    // Only values the rules allow after this wire: never the wire's own value.
    const own = view(state, seat)
      .stands[seat]!.flat()
      .find((_slot, i) => `${seat}:1:${i + 1}` === id)!;
    const enabled = [
      ...document.querySelectorAll<HTMLButtonElement>('[data-testid^="fake-value-"]'),
    ]
      .filter((chip) => !chip.disabled)
      .map((chip) => Number(chip.dataset.testid!.slice('fake-value-'.length)));
    expect(enabled.length).toBeGreaterThan(0);
    expect(enabled).not.toContain(Number(own.face));
    expect((byId('place-info') as HTMLButtonElement).disabled).toBe(true);

    await click(byId(`fake-value-${enabled[0]}`));
    expect((byId('place-info') as HTMLButtonElement).disabled).toBe(false);
    await click(byId('place-info'));
    expect(sent).toEqual([{ type: 'place-info', wire: id, value: enabled[0] }]);
  });

  it('a seat without fake tokens is not asked for a value', () => {
    const state = deal('m1', 3, 1);
    show(state, state.turn!);
    expect(document.querySelector('[data-testid^="fake-value-"]')).toBeNull();
    expect(byId('place-info')).not.toBeNull();
  });

  it('a teammate sees the Captain placing the tokens, not the value chips', () => {
    const state = deal('m17', 3, 1);
    const other = state.seats.find((seat) => seat !== state.turn)!;
    show(state, other);
    expect(byId('info-waiting')).not.toBeNull();
    expect(document.querySelector('[data-testid^="fake-value-"]')).toBeNull();
  });
});

describe('mission 18: indicate, then cut', () => {
  /** A deal where the active expert may indicate a seat. */
  const indicatable = () =>
    find(
      'm18',
      3,
      (s) =>
        s.turn !== null &&
        s.missionData['bat-radar']!.card !== null &&
        s.missionData['bat-radar']!.indicated === null &&
        s.seats.some((seat) => canActInView(view(s, s.turn!), s.turn!, { type: 'indicate', seat })),
    );

  it('asks the active expert to indicate who cuts the revealed value', async () => {
    const state = indicatable();
    const seat = state.turn!;
    show(state, seat);
    const buttons = all('indicate-p1').concat(all('indicate-p2'), all('indicate-p3'));
    expect(buttons).toHaveLength(3);
    expect(byId('dual-cut')).toBeNull();
    const target = state.seats.find((other) =>
      canActInView(view(state, seat), seat, { type: 'indicate', seat: other }),
    )!;
    // Those who cannot be indicated are disabled.
    for (const other of state.seats) {
      const ok = canActInView(view(state, seat), seat, { type: 'indicate', seat: other });
      expect((byId(`indicate-${other}`) as HTMLButtonElement).disabled).toBe(!ok);
    }
    await click(byId(`indicate-${target}`));
    expect(sent).toEqual([{ type: 'indicate', seat: target }]);
  });

  it('shows the others who must indicate, and no indicate panel', () => {
    const state = indicatable();
    const other = state.seats.find((seat) => seat !== state.turn)!;
    show(state, other);
    expect(document.querySelector('[data-testid^="indicate-"]')).toBeNull();
    expect(byId('dual-cut')!.hasAttribute('disabled')).toBe(true);
    expect(text()).toMatch(/indicate/i);
  });

  it('the indicated player cuts the value only: it is named for them', () => {
    const start = indicatable();
    const active = start.turn!;
    const target = start.seats.find((seat) =>
      canActInView(view(start, active), active, { type: 'indicate', seat }),
    )!;
    const state = applyMove(start, active, { type: 'indicate', seat: target });
    const card = state.missionData['bat-radar']!.card!;
    expect(state.turn).toBe(target);
    show(state, target);
    expect(byId('radar-fixed')!.textContent).toContain(String(card));
    expect(byId('radar-indicated')).not.toBeNull();
    // Only that value is offered, and it is already chosen.
    const chips = [...document.querySelectorAll<HTMLElement>('[data-testid^="value-"]')];
    expect(chips.map((chip) => chip.dataset.testid)).toEqual([`value-${card}`]);
    expect(useBombBusters.getState().choices.value).toBe(String(card));
    expect(useBombBusters.getState().choices.own).toBeTruthy();
  });
});

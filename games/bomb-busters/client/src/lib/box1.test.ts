// The client's logic for the first Surprise box (Bomb Busters 07, missions 9-18): the picks of
// "Cut the 3 red wires" and of Rhett's fake tokens, the timer's deadline and the toasts of the
// facedown Equipment cards in the store, and the Mission record's new end reasons.
import {
  SEATS,
  applyMove,
  createGame,
  gameViewFor,
  legalMoves,
  type BombBustersView,
  type GameState,
  type MissionId,
  type SeatId,
  type TableView,
} from '@bomb-busters/rules';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import '../i18n';
import { useBombBusters } from '../store';
import { presence } from '../test/fixtures';
import {
  canPickRed,
  canPlaceInfoOn,
  canStartCutReds,
  cutRedsOf,
  cutRedsOn,
  infoMoveOf,
  redsOf,
  toggleRed,
} from './picks';
import { recordFor } from './record';

vi.mock('sonner', () => ({ toast: { message: vi.fn(), error: vi.fn() } }));

const deal = (mission: MissionId, players: number, seed: number): GameState =>
  createGame({ seats: SEATS.slice(0, players), mission, seed });
function settle(game: GameState): GameState {
  let state = game;
  while (state.phase === 'info') {
    // Mission 13's red wire stand is chosen first (nobody is active then).
    const seat =
      state.turn ??
      state.seats.find((other) => legalMoves(gameViewFor(state, other), other).length)!;
    state = applyMove(state, seat, legalMoves(gameViewFor(state, seat), seat)[0]!);
  }
  return state;
}
const view = (state: GameState, seat: SeatId): TableView => gameViewFor(state, seat);

beforeEach(() => {
  useBombBusters.getState().reset();
  vi.mocked(toast.message).mockClear();
});

describe('Cut the 3 red wires: the picks', () => {
  it('toggles wires in the order picked, and only 3 make the move', () => {
    expect(cutRedsOn({})).toBe(false);
    expect(cutRedsOn({ cutReds: '1' })).toBe(true);
    let reds: string | null = null;
    for (const wire of ['p1:1:1', 'p2:1:2', 'p3:1:3']) {
      reds = toggleRed(reds ? { reds } : {}, wire);
    }
    expect(redsOf({ reds: reds! })).toEqual(['p1:1:1', 'p2:1:2', 'p3:1:3']);
    expect(cutRedsOf({ reds: reds! })).toEqual({
      type: 'cut-reds',
      wires: ['p1:1:1', 'p2:1:2', 'p3:1:3'],
    });
    expect(toggleRed({ reds: reds! }, 'p2:1:2')).toBe('p1:1:1,p3:1:3');
    expect(cutRedsOf({ reds: 'p1:1:1,p3:1:3' })).toBeNull();
    expect(cutRedsOf({})).toBeNull();
    expect(toggleRed({ reds: 'p1:1:1' }, 'p1:1:1')).toBeNull();
  });

  it('lets a wire be picked only while the action is on, uncut, and fewer than 3 are picked', () => {
    const state = settle(deal('m13', 3, 1));
    const seat = state.turn!;
    const v = view(state, seat);
    const wires = v.seats.flatMap((s) =>
      v.stands[s]!.flatMap((stand, i) => stand.map((_slot, p) => `${s}:${i + 1}:${p + 1}`)),
    );
    expect(canPickRed(v, wires[0]!, {})).toBe(false);
    const on = { cutReds: '1' };
    expect(canPickRed(v, wires[0]!, on)).toBe(true);
    const three = { ...on, reds: wires.slice(0, 3).join(',') };
    expect(canPickRed(v, wires[3]!, three)).toBe(false);
    // A picked wire can always be taken back.
    expect(canPickRed(v, wires[0]!, three)).toBe(true);
    expect(canPickRed(v, 'p9:1:1', on)).toBe(false);
  });

  it('is startable only by the active expert of mission 13', () => {
    const state = settle(deal('m13', 3, 1));
    const seat = state.turn!;
    expect(canStartCutReds(view(state, seat), seat)).toBe(true);
    const other = state.seats.find((s) => s !== seat)!;
    expect(canStartCutReds(view(state, other), other)).toBe(false);
    const plain = settle(deal('m1', 3, 1));
    expect(canStartCutReds(view(plain, plain.turn!), plain.turn!)).toBe(false);
  });
});

describe("Rhett's fake tokens: the picks", () => {
  it('needs a value with the wire, and refuses the wire own value', () => {
    const state = deal('m17', 3, 1);
    const seat = state.turn!;
    const v = view(state, seat);
    const wire = `${seat}:1:1`;
    const own = Number(v.stands[seat]![0]![0]!.face);
    expect(infoMoveOf(v, seat, wire)).toBeNull();
    expect(infoMoveOf(v, seat, wire, own)).toBeNull();
    const other = own === 1 ? 2 : 1;
    expect(infoMoveOf(v, seat, wire, other)).toEqual({ type: 'place-info', wire, value: other });
    expect(canPlaceInfoOn(v, seat, wire, true)).toBe(true);
  });

  it('a true token for a seat that is not Rhett has no value', () => {
    const state = deal('m1', 3, 1);
    const seat = state.turn!;
    const move = infoMoveOf(view(state, seat), seat, `${seat}:1:1`);
    expect(move).toEqual({ type: 'place-info', wire: `${seat}:1:1` });
  });
});

describe('the store follows the box', () => {
  it('keeps the timer deadline on this device from the time left, none when it does not run', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(1_000_000);
      const state = settle(deal('m10', 3, 1));
      const running = {
        ...state,
        missionData: {
          ...state.missionData,
          timer: { ...state.missionData.timer!, running: true },
        },
      };
      useBombBusters.getState().onView(view(running, 'p1'), null, presence);
      expect(useBombBusters.getState().timerDeadline).toBe(1_000_000 + 15 * 60_000);
      useBombBusters.getState().onView(view(state, 'p1'), view(running, 'p1'), presence);
      expect(useBombBusters.getState().timerDeadline).toBeNull();
      useBombBusters.getState().onView(view(running, 'p1'), null, presence);
      useBombBusters.getState().reset();
      expect(useBombBusters.getState().timerDeadline).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('tells a Number card that was discarded, and an Equipment card that flipped (mission 15)', () => {
    const before = settle(deal('m15', 3, 1));
    const log = [{ kind: 'flip', seat: 'p2', number: 5, card: 'rewinder' }] as const;
    const after = {
      ...before,
      missionData: {
        ...before.missionData,
        'facedown-equipment': { ...before.missionData['facedown-equipment']!, log: [...log] },
      },
    } as GameState;
    useBombBusters.getState().onView(view(before, 'p1'), null, presence);
    vi.mocked(toast.message).mockClear();
    useBombBusters.getState().onView(view(after, 'p1'), view(before, 'p1'), presence);
    expect(toast.message).toHaveBeenCalledTimes(1);
    expect(vi.mocked(toast.message).mock.calls[0]![0]).toMatch(/Ben/);
    expect(vi.mocked(toast.message).mock.calls[0]![0]).toMatch(/Rewinder/i);
  });

  it('tells nothing for the view a reconnect brings', () => {
    const before = settle(deal('m15', 3, 1));
    const after = {
      ...before,
      missionData: {
        ...before.missionData,
        'facedown-equipment': {
          ...before.missionData['facedown-equipment']!,
          log: [{ kind: 'discard', number: 5 }],
        },
      },
    } as GameState;
    useBombBusters.getState().setStale();
    useBombBusters.getState().onView(view(after, 'p1'), view(before, 'p1'), presence);
    expect(toast.message).not.toHaveBeenCalled();
  });

  it('mission 18: the indicated player gets the radar value and a wire named at once, only on their turn', () => {
    const start = settle(deal('m18', 3, 1));
    const active = start.turn!;
    const [target] = start.seats.filter((seat) =>
      legalMoves(view(start, active), active).some((m) => m.type === 'indicate' && m.seat === seat),
    );
    const state = applyMove(start, active, { type: 'indicate', seat: target! });
    const card = state.missionData['bat-radar']!.card!;
    // A teammate is not given the choice.
    const other = state.seats.find((s) => s !== target)!;
    useBombBusters.getState().onView(view(state, other), view(start, other), presence);
    expect(useBombBusters.getState().choices.value).toBeUndefined();
    useBombBusters.getState().onView(view(state, target!), view(start, target!), presence);
    expect(useBombBusters.getState().choices.value).toBe(String(card));
    expect(useBombBusters.getState().choices.own).toMatch(new RegExp(`^${target}:`));
  });
});

describe('the Mission record keeps the new end reasons', () => {
  const ended = (mission: MissionId, reason: string): [BombBustersView, BombBustersView] => {
    const state = settle(deal(mission, 3, 1));
    const over = {
      ...state,
      phase: 'over',
      turn: null,
      ended: { won: false, reason },
    } as unknown as GameState;
    return [view(state, 'p1'), view(over, 'p1')];
  };

  it.each([
    ['m9', 'locked'],
    ['m16', 'locked'],
    ['m10', 'time'],
    ['m14', 'rookie'],
  ] as const)(
    '%s lost for "%s" is recorded once, on the change from playing to over',
    (mission, reason) => {
      const [before, over] = ended(mission, reason);
      const record = recordFor(before, over, presence, 5);
      expect(record).toMatchObject({ mission, result: 'lost', reason, seat: 'p1', at: 5 });
      expect(recordFor(over, over, presence, 6)).toBeNull();
    },
  );
});

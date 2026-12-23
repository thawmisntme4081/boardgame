// The Equipment flows of the board, turned into moves: every answer comes from the shared rules
// run on the player's own view (`canActInView`).
import {
  charactersFor,
  dialStart,
  tileOf,
  viewFor,
  type BoardEquipment,
  type EquipmentId,
  type GameState,
  type SeatId,
  type StateSlot,
  type TableView,
} from '@bomb-busters/rules';
import { describe, expect, it } from 'vitest';
import {
  canPickFlowSeat,
  canPickFlowWire,
  canRadar,
  cardUsable,
  dualCutCardReady,
  flowMove,
  flowSeats,
  isDualCutCard,
  legalFlowMove,
  newFlow,
  pickFlowSeat,
  pickFlowWire,
} from './equipment';

const entry = (id: EquipmentId, unlocked = true, used = false): BoardEquipment => ({
  id,
  unlocked,
  used,
  usedBy: used ? 'p1' : null,
});
const viewOf = (state: GameState, seat: string): TableView => viewFor(state, seat) as TableView;

/** A mission in play from faces (p1 on turn), like the rules' test helper. */
function board(hands: Record<string, string[][]>, patch: Partial<GameState>): GameState {
  const seats = Object.keys(hands).sort() as SeatId[];
  const stands: GameState['stands'] = {};
  for (const seat of seats) {
    stands[seat] = hands[seat]!.map((stand) =>
      stand.map((face): StateSlot => ({ face, status: 'uncut', info: null })),
    );
  }
  const blue = new Set<number>();
  for (const seat of seats) {
    for (const slot of stands[seat]!.flat()) {
      const value = tileOf(slot.face).value;
      if (typeof value === 'number') blue.add(value);
    }
  }
  return {
    phase: 'playing',
    mission: 'm5',
    seats,
    held: [],
    captain: 'p1',
    turn: 'p1',
    stands,
    markers: [],
    inPlay: { blue: [...blue], red: 0, yellow: 1 },
    validated: [],
    dial: dialStart(seats.length),
    lastAction: null,
    ended: null,
    characters: charactersFor(seats, 'p1'),
    pending: null,
    stabilized: false,
    equipment: [],
    labels: [],
    equipmentLog: [],
    missionData: {},
    setAside: [],
    equipmentDeck: [],
    missionSecret: {},
    rngState: 1,
    ...patch,
  };
}

const state = (): GameState =>
  board(
    { p1: [['1', '2', '2', '3.1']], p2: [['3', '4']], p3: [['5']] },
    {
      dial: 3,
      equipment: [
        entry('label-not-equal'),
        entry('label-equal'),
        entry('post-it'),
        entry('rewinder'),
        entry('triple-detector'),
        entry('coffee-mug'),
        entry('walkie-talkies'),
        entry('general-radar'),
        entry('emergency-batteries', false),
      ],
    },
  );

describe('which cards a player may use now', () => {
  it('lets any seat use an any-time card and only the turn`s seat a your-turn card', () => {
    const game = state();
    expect(cardUsable(viewOf(game, 'p1'), 'p1', 'rewinder')).toBe(true);
    expect(cardUsable(viewOf(game, 'p3'), 'p3', 'rewinder')).toBe(true);
    expect(cardUsable(viewOf(game, 'p1'), 'p1', 'coffee-mug')).toBe(true);
    expect(cardUsable(viewOf(game, 'p3'), 'p3', 'coffee-mug')).toBe(false);
    expect(cardUsable(viewOf(game, 'p1'), 'p1', 'triple-detector')).toBe(true);
    expect(cardUsable(viewOf(game, 'p2'), 'p2', 'triple-detector')).toBe(false);
  });

  it('refuses locked and used cards, and everything while an answer is pending', () => {
    const game = state();
    expect(cardUsable(viewOf(game, 'p1'), 'p1', 'emergency-batteries')).toBe(false);
    game.equipment.find((c) => c.id === 'rewinder')!.used = true;
    expect(cardUsable(viewOf(game, 'p1'), 'p1', 'rewinder')).toBe(false);
    const pending = {
      ...state(),
      pending: { kind: 'swap', seat: 'p2', by: 'p1', give: 'p1:1:1', prompt: 'choose-swap' },
    } as GameState;
    expect(cardUsable(viewOf(pending, 'p3'), 'p3', 'post-it')).toBe(false);
  });

  it('knows the cards named in a Dual Cut', () => {
    expect(
      ['triple-detector', 'super-detector', 'x-or-y-ray'].every((c) =>
        isDualCutCard(c as EquipmentId),
      ),
    ).toBe(true);
    expect(isDualCutCard('rewinder')).toBe(false);
    expect(dualCutCardReady(viewOf(state(), 'p1'), 'p1', 'triple-detector')).toBe(true);
    expect(dualCutCardReady(viewOf(state(), 'p2'), 'p2', 'triple-detector')).toBe(false);
  });
});

describe('a flow becomes a move', () => {
  it('waits for every choice, then builds the use-equipment move', () => {
    const view = viewOf(state(), 'p1');
    const label = newFlow('label-equal');
    expect(flowMove(label)).toBeNull();
    const picked = pickFlowWire(pickFlowWire(label, 'p1:1:2'), 'p1:1:3');
    expect(flowMove(picked)).toEqual({
      type: 'use-equipment',
      card: 'label-equal',
      params: { wires: ['p1:1:2', 'p1:1:3'] },
    });
    expect(legalFlowMove(view, 'p1', picked)).not.toBeNull();
    // Wires that are not equal: the flow's move is built but the rules refuse it.
    const wrong = pickFlowWire(pickFlowWire(label, 'p1:1:1'), 'p1:1:2');
    expect(flowMove(wrong)).not.toBeNull();
    expect(legalFlowMove(view, 'p1', wrong)).toBeNull();
    expect(flowMove(newFlow('rewinder'))).toEqual({
      type: 'use-equipment',
      card: 'rewinder',
      params: {},
    });
    expect(flowMove({ ...newFlow('general-radar'), value: 4 })).toEqual({
      type: 'use-equipment',
      card: 'general-radar',
      params: { value: 4 },
    });
    expect(flowMove(pickFlowSeat(newFlow('coffee-mug'), 'p2'))).toMatchObject({
      params: { next: 'p2' },
    });
    expect(
      flowMove({ ...pickFlowWire(newFlow('walkie-talkies'), 'p1:1:1'), seats: ['p3'] }),
    ).toEqual({
      type: 'use-equipment',
      card: 'walkie-talkies',
      params: { give: 'p1:1:1', with: 'p3' },
    });
    expect(flowMove(newFlow('post-it'))).toBeNull();
  });

  it('picks at most 2 wires for a Label and one for the others, and unpicks a repeated click', () => {
    let flow = newFlow('label-not-equal');
    for (const wire of ['p1:1:1', 'p1:1:2', 'p1:1:3']) flow = pickFlowWire(flow, wire);
    expect(flow.wires).toEqual(['p1:1:2', 'p1:1:3']);
    expect(pickFlowWire(flow, 'p1:1:2').wires).toEqual(['p1:1:3']);
    const post = pickFlowWire(pickFlowWire(newFlow('post-it'), 'p1:1:1'), 'p1:1:2');
    expect(post.wires).toEqual(['p1:1:2']);
  });

  it('picks 1 or 2 character cards for the batteries, and one seat for the others', () => {
    let flow = newFlow('emergency-batteries');
    for (const seat of ['p1', 'p2', 'p3'] as const) flow = pickFlowSeat(flow, seat);
    expect(flow.seats).toEqual(['p2', 'p3']);
    expect(pickFlowSeat(flow, 'p2').seats).toEqual(['p3']);
    expect(pickFlowSeat(pickFlowSeat(newFlow('coffee-mug'), 'p2'), 'p3').seats).toEqual(['p3']);
  });
});

describe('what may be picked in a flow', () => {
  const view = viewOf(state(), 'p1');

  it('offers only wires the rules accept for each card', () => {
    const post = newFlow('post-it');
    expect(canPickFlowWire(view, 'p1', post, 'p1:1:1')).toBe(true);
    expect(canPickFlowWire(view, 'p1', post, 'p1:1:4')).toBe(false);
    expect(canPickFlowWire(view, 'p1', post, 'p2:1:1')).toBe(false);
    const equal = newFlow('label-equal');
    expect(canPickFlowWire(view, 'p1', equal, 'p1:1:2')).toBe(true);
    expect(canPickFlowWire(view, 'p1', equal, 'p1:1:1')).toBe(false);
    expect(canPickFlowWire(view, 'p1', pickFlowWire(equal, 'p1:1:2'), 'p1:1:3')).toBe(true);
    expect(canPickFlowWire(view, 'p1', pickFlowWire(equal, 'p1:1:2'), 'p1:1:4')).toBe(false);
    const walkie = newFlow('walkie-talkies');
    expect(canPickFlowWire(view, 'p1', walkie, 'p1:1:4')).toBe(true);
    expect(canPickFlowWire(view, 'p1', walkie, 'p2:1:1')).toBe(false);
    expect(canPickFlowWire(view, 'p1', newFlow('rewinder'), 'p1:1:1')).toBe(false);
  });

  it('offers the seats a card may name, and the numbers the Radar may ask', () => {
    expect(flowSeats(view, 'p1', 'coffee-mug')).toEqual(['p2', 'p3']);
    expect(flowSeats(view, 'p1', 'walkie-talkies')).toEqual(['p2', 'p3']);
    expect(flowSeats(view, 'p1', 'emergency-batteries')).toEqual(['p1', 'p2', 'p3']);
    expect(flowSeats(view, 'p1', 'rewinder')).toEqual([]);
    expect(canPickFlowSeat(view, 'p1', newFlow('coffee-mug'), 'p2')).toBe(true);
    expect(canPickFlowSeat(view, 'p1', newFlow('coffee-mug'), 'p1')).toBe(false);
    expect(canPickFlowSeat(view, 'p1', newFlow('walkie-talkies'), 'p2')).toBe(true);
    // No character card is used yet: the batteries cannot name any.
    expect(canPickFlowSeat(view, 'p1', newFlow('emergency-batteries'), 'p1')).toBe(false);
    expect(canRadar(view, 'p1', 8)).toBe(true);
    expect(canRadar(view, 'p1', 0)).toBe(false);
    expect(canRadar(view, 'p1', 13)).toBe(false);
  });
});

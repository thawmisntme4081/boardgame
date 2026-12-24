// The Equipment cards on the board, as the client uses them: whether a card may be used now, the
// choices of a card's flow (the store's `flow`) turned into a `use-equipment` move, and which
// wires and seats may be picked in it. Every answer comes from the shared rules, run on the view
// (`canActInView`, `checkCardReady`, `equipmentCandidates`); nothing here decides a rule.
import {
  CHARACTER_CARDS,
  CHARACTER_MOMENTS,
  DUAL_CUT_CARDS,
  EQUIPMENT,
  canActInView,
  characterOf,
  checkConstrainedCard,
  checkCardReady,
  checkCharacterReady,
  checkPersonalInCut,
  equipmentCandidates,
  handOf,
  ignoresEquipment,
  missionCheckEquipment,
  missionWaitsFor,
  parseWireId,
  wireId,
  type DetectorKind,
  type EquipmentId,
  type EquipmentMoment,
  type NewCharacter,
  type SeatId,
  type TableView,
  type UseEquipmentMove,
  type WireId,
} from '@bomb-busters/rules';

/** The cards named inside a Dual Cut (`DUAL_CUT_CARDS` in the rules). */
export type DualCutCard = 'triple-detector' | 'super-detector' | 'x-or-y-ray';

/** A card whose flow runs in the action panel (not one named inside a Dual Cut). */
export type FlowCard = Exclude<EquipmentId, DualCutCard>;

/** A card being used: its choices so far (own wires, seats, a number). */
export interface Flow {
  card: FlowCard;
  /** The player's own wires picked, in the order picked. */
  wires: string[];
  /** The seats picked (character cards, the next expert, the teammate to swap with). */
  seats: SeatId[];
  /** The General Radar's number. */
  value: number | null;
  /** The clue card the General Radar's number is named with (mission 25); none: said aloud. */
  clue: string | null;
  /** The player's own character card (missions 31 on), not the Equipment card. */
  personal?: boolean;
}

export const newFlow = (card: FlowCard, personal = false): Flow => ({
  card,
  ...(personal && { personal }),
  wires: [],
  seats: [],
  value: null,
  clue: null,
});

export const isDualCutCard = (card: EquipmentId): card is DualCutCard =>
  DUAL_CUT_CARDS.includes(card);

/** The detector each Dual Cut card stands for (`null` for the X or Y Ray). */
export const DETECTOR_OF: Partial<Record<EquipmentId, DetectorKind>> = {
  'triple-detector': 'triple',
  'super-detector': 'super',
};

/** Whether a Dual Cut card is ready to be named in the player's Dual Cut now. */
export function dualCutCardReady(view: TableView, you: SeatId, card: EquipmentId): boolean {
  // A mission may refuse the card to this seat (Rhett's Dual Cut cards, mission 17).
  const refused = !missionCheckEquipment(view, you, {
    type: 'use-equipment',
    card,
    params: {},
  } as UseEquipmentMove).ok;
  // So may the player's Constraint card (G).
  const allowed = checkConstrainedCard(view, you, card).ok;
  return (
    view.phase === 'playing' &&
    view.turn === you &&
    !view.pending &&
    !missionWaitsFor(view) &&
    !refused &&
    allowed &&
    checkCardReady(view, card).ok
  );
}

/**
 * Whether `you` may use `card` now: a Dual Cut card on your turn while it is ready; any other
 * card when at least one of its choices passes the rules.
 */
export function cardUsable(view: TableView, you: SeatId, card: EquipmentId): boolean {
  if (isDualCutCard(card)) return dualCutCardReady(view, you, card);
  if (view.phase !== 'playing' || view.pending || !checkCardReady(view, card).ok) return false;
  return equipmentCandidates(view, you).some(
    (move) => move.card === card && !isPersonal(move) && canActInView(view, you, move),
  );
}

/** Whether a move uses the player's own character card. */
const isPersonal = (move: UseEquipmentMove): boolean => 'personal' in move && !!move.personal;

/** The part of a flow's move that says whose card it is. */
const ownerOf = (personal: boolean | undefined) => (personal ? { personal: true as const } : {});

/** The player's new character (missions 31 on), or `null` with the Double Detector or no power. */
export function newCharacterOf(view: TableView, seat: SeatId): NewCharacter | null {
  const equipment = view.characters[seat]?.equipment;
  return equipment === undefined || equipment === 'none' || equipment === 'double-detector'
    ? null
    : equipment;
}

/** Whether `you` may use their own new character now (the same questions as `cardUsable`). */
export function characterUsable(view: TableView, you: SeatId): boolean {
  const character = newCharacterOf(view, you);
  if (!character || view.phase !== 'playing' || view.pending) return false;
  const card = CHARACTER_CARDS[character];
  if (card === 'triple-detector' || card === 'x-or-y-ray') {
    return (
      view.turn === you &&
      checkPersonalInCut(view, you, card).ok &&
      checkConstrainedCard(view, you, 'character').ok
    );
  }
  return equipmentCandidates(view, you).some(
    (move) => move.card === card && isPersonal(move) && canActInView(view, you, move),
  );
}

/** When a flow's card may be used (a character's own moment for a personal one). */
export function flowMoment(flow: Flow): EquipmentMoment {
  const character = flow.personal ? characterOf(flow.card) : null;
  return character ? CHARACTER_MOMENTS[character] : EQUIPMENT[flow.card].moment;
}

/** Whether a flow's card is still there and unused (used meanwhile, its flow ends). */
export const flowReady = (view: TableView, flow: Flow): boolean =>
  flow.personal
    ? !!view.you && checkCharacterReady(view, view.you, flow.card).ok
    : view.equipment.some((card) => card.id === flow.card && !card.used);

/** The `use-equipment` move a flow describes, once every choice it needs is made. */
export function flowMove(flow: Flow): UseEquipmentMove | null {
  const [first, second] = flow.wires as WireId[];
  const seat = flow.seats[0];
  switch (flow.card) {
    case 'label-not-equal':
    case 'label-equal':
      return first && second
        ? { type: 'use-equipment', card: flow.card, params: { wires: [first, second] } }
        : null;
    case 'post-it':
      return first ? { type: 'use-equipment', card: 'post-it', params: { wire: first } } : null;
    case 'rewinder':
    case 'stabilizer':
      return { type: 'use-equipment', card: flow.card, params: {} };
    case 'emergency-batteries':
      return flow.seats.length > 0
        ? {
            type: 'use-equipment',
            card: 'emergency-batteries',
            params: { characters: [...flow.seats] },
          }
        : null;
    case 'coffee-mug':
      return seat ? { type: 'use-equipment', card: 'coffee-mug', params: { next: seat } } : null;
    case 'general-radar':
      return flow.value !== null
        ? {
            type: 'use-equipment',
            card: 'general-radar',
            params: { value: flow.value, ...(flow.clue && { clue: flow.clue }) },
            ...ownerOf(flow.personal),
          }
        : null;
    case 'walkie-talkies':
      return first && seat
        ? {
            type: 'use-equipment',
            card: 'walkie-talkies',
            params: { give: first, with: seat },
            ...ownerOf(flow.personal),
          }
        : null;
  }
}

/** The legal move of a flow, or `null` while it is incomplete or refused. */
export function legalFlowMove(view: TableView, you: SeatId, flow: Flow): UseEquipmentMove | null {
  const move = flowMove(flow);
  return move && canActInView(view, you, move) ? move : null;
}

/** Whether the flow picks wires of the player's own stand. */
export const picksWires = (card: FlowCard): boolean =>
  card === 'label-not-equal' ||
  card === 'label-equal' ||
  card === 'post-it' ||
  card === 'walkie-talkies';

/** The other seats a card's flow chooses among (character cards: every seat). */
export function flowSeats(view: TableView, you: SeatId, card: FlowCard): SeatId[] {
  if (card === 'emergency-batteries') return view.seats;
  if (card === 'coffee-mug' || card === 'walkie-talkies') {
    return view.seats.filter((seat) => seat !== you);
  }
  return [];
}

/** The wire next to `id` on its stand, on the left (`-1`) or the right (`1`). */
const besides = (id: string, step: -1 | 1): WireId | null => {
  const place = parseWireId(id);
  if (!place || place.position + step < 1) return null;
  return wireId(place.seat, place.stand, place.position + step);
};

/** Whether one of the player's own wires may be picked (or unpicked) in the flow. */
export function canPickFlowWire(view: TableView, you: SeatId, flow: Flow, wire: string): boolean {
  if (flow.wires.includes(wire)) return true;
  const id = wire as WireId;
  switch (flow.card) {
    case 'label-not-equal':
    case 'label-equal': {
      const card = flow.card;
      const label = (pair: [WireId, WireId]) =>
        canActInView(view, you, { type: 'use-equipment', card, params: { wires: pair } });
      if (flow.wires.length >= 2) return false;
      if (flow.wires.length === 1) return label([flow.wires[0] as WireId, id]);
      return ([-1, 1] as const).some((step) => {
        const other = besides(id, step);
        return !!other && label([id, other]);
      });
    }
    case 'post-it':
      return canActInView(view, you, {
        type: 'use-equipment',
        card: 'post-it',
        params: { wire: id },
      });
    case 'walkie-talkies': {
      const teammates = flow.seats.length > 0 ? flow.seats : flowSeats(view, you, flow.card);
      return teammates.some((seat) =>
        canActInView(view, you, {
          type: 'use-equipment',
          card: 'walkie-talkies',
          params: { give: id, with: seat },
          ...ownerOf(flow.personal),
        }),
      );
    }
    default:
      return false;
  }
}

/** The flow after a click on one of the player's own wires. */
export function pickFlowWire(flow: Flow, wire: string): Flow {
  if (flow.wires.includes(wire)) return { ...flow, wires: flow.wires.filter((w) => w !== wire) };
  const max = flow.card === 'label-not-equal' || flow.card === 'label-equal' ? 2 : 1;
  const wires = max === 1 ? [wire] : [...flow.wires, wire].slice(-max);
  return { ...flow, wires };
}

/** Whether a seat may be picked (or unpicked) in the flow. */
export function canPickFlowSeat(view: TableView, you: SeatId, flow: Flow, seat: SeatId): boolean {
  if (flow.seats.includes(seat)) return true;
  const legal = (move: UseEquipmentMove) => canActInView(view, you, move);
  switch (flow.card) {
    case 'emergency-batteries':
      return (
        flow.seats.length < 2 &&
        legal({
          type: 'use-equipment',
          card: 'emergency-batteries',
          params: { characters: [...flow.seats, seat] },
        })
      );
    case 'coffee-mug':
      return legal({ type: 'use-equipment', card: 'coffee-mug', params: { next: seat } });
    case 'walkie-talkies': {
      const give = flow.wires[0] as WireId | undefined;
      if (give) {
        return legal({
          type: 'use-equipment',
          card: 'walkie-talkies',
          params: { give, with: seat },
          ...ownerOf(flow.personal),
        });
      }
      return seat !== you && handOf(view, seat).some(({ id }) => !ignoresEquipment(view, id));
    }
    default:
      return false;
  }
}

/** The flow after a click on a seat. */
export function pickFlowSeat(flow: Flow, seat: SeatId): Flow {
  if (flow.seats.includes(seat)) return { ...flow, seats: flow.seats.filter((s) => s !== seat) };
  const seats = flow.card === 'emergency-batteries' ? [...flow.seats, seat].slice(-2) : [seat];
  return { ...flow, seats };
}

/** Whether the General Radar may name `value`. */
export const canRadar = (
  view: TableView,
  you: SeatId,
  value: number,
  personal?: boolean,
): boolean =>
  canActInView(view, you, {
    type: 'use-equipment',
    card: 'general-radar',
    params: { value },
    ...ownerOf(personal),
  });

/** The card's printed value (its number on the board). */
export const valueOfCard = (card: EquipmentId): number => EQUIPMENT[card].value;

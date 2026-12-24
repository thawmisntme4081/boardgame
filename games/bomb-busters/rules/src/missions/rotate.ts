// The stands move one seat round the table (mission 42's Tamer and Hop; Q146): people keep their seat,
// character card, Constraint card, used Equipment, turn and Captain role; what stands in front of them
// changes, so a seat may now have two stands and the Captain one (a Captain's 2 stands move together).
//
// A wire is named by its place (`WireId`: seat, stand, position), so every id in the state is relabeled:
// the Label tokens, the Equipment log, the modules' data. Info tokens and `thrown` are on the slots and
// move with them. `lastAction` is cleared: it tells of the table as it stood. A pending answer must have
// been canceled before (`cancelAnswer`).
import {
  parseWireId,
  wireId,
  type GameState,
  type PerSeat,
  type SeatId,
  type StateSlot,
} from '../types';

/** `value` with every wire id in it renamed by `rename` (plain JSON; keys are left alone). */
function relabel<T>(value: T, rename: (seat: SeatId) => SeatId): T {
  if (typeof value === 'string') {
    const place = parseWireId(value);
    return place ? (wireId(rename(place.seat), place.stand, place.position) as T) : value;
  }
  if (Array.isArray(value)) return value.map((entry) => relabel(entry, rename)) as T;
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, relabel(entry, rename)]),
  ) as T;
}

/**
 * Moves every seat's stands (on a draft): `left`, each seat takes the stands of the next one clockwise;
 * `right`, of the previous one. Data a module keeps by seat about a stand (none in mission 42) would be
 * its own to move.
 */
export function rotateStands(state: GameState, side: 'left' | 'right'): void {
  const { seats } = state;
  const step = side === 'left' ? -1 : 1;
  /** Who gets the stands of `seat`. */
  const newOwner = (seat: SeatId): SeatId =>
    seats[(seats.indexOf(seat) + step + seats.length) % seats.length]!;
  const bySeat = <T>(entries: PerSeat<T>): PerSeat<T> =>
    Object.fromEntries(
      Object.entries(entries).map(([seat, entry]) => [newOwner(seat as SeatId), entry]),
    );

  state.stands = bySeat<StateSlot[][]>(state.stands);
  // A Label token lies in front of a stand: its `seat` is the stand's owner.
  state.labels = relabel(state.labels, newOwner).map((label) => ({
    ...label,
    seat: newOwner(label.seat),
  }));
  state.equipmentLog = relabel(state.equipmentLog, newOwner).map((entry) =>
    // General Radar's answers are about the stands, not the people (`seat`, who used the card, stays).
    entry.card === 'general-radar' ? { ...entry, answers: bySeat(entry.answers) } : entry,
  );
  state.missionData = relabel(state.missionData, newOwner);
  state.missionSecret = relabel(state.missionSecret, newOwner);
  state.lastAction = null;
}

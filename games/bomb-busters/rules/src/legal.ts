// The moves a seat could make now (for random play, tests and the client's highlights), on the
// state or on the seat's own view. Every move listed passes `checkMove`. A Dual Cut is listed
// once per wire pointed at and value named, with the player's first wire of that value (that the
// mission lets them cut) as the one to cut: the player's other wires of the same value give the same cut. The Double Detector's
// cuts come next, once per pair of one teammate's wires (left to right) and value named. Then the
// cuts with the Equipment cards that change a Dual Cut, a sample (every choice would be thousands):
// the Triple Detector on 3 wires next to each other in a teammate's hand, the Super Detector on
// each teammate's stand, the X or Y Ray on every wire with every pair of values, and with each
// detector on those same wires (the Double Detector on 2 wires next to each other); a seat's own
// character card (`personal`: the Triple Detector or the X or Y Ray) as the card. The Equipment
// cards a seat may use come last: any seat's `any-time` cards, and the turn's seat's others too; a
// card whose effect is not written is left out. The mission's own moves (mission 10's Snip!, any
// seat while nobody is active; mission 18's indicate, the active expert; a sample of mission 13's
// "cut the 3 red wires", the turn's seat's own red wires completed with teammates' wires; a sample
// of missions 23 and 39's "cut the 4 wires", the wires its seat knows first) come first. While a popup is
// open (mission 19), the only move is its OK, from each seat that has not pressed; while a mission module waits for a seat (mission 22's tokens, mission 29's guess), the awaited move, from that
// seat. While a teammate's answer is pending, only that teammate has moves: the answers that
// pass (a matching wire to cut, a wire that is not red for the Info token, with each value named
// when Rhett chooses it, or any uncut wire of theirs to give back for the Walkie-Talkies). Mission
// 30's signals and reports, once an expert is mute, are listed at any time, for the seats that may send
// them. In a
// mission that offers clues (mission 25), the plain Dual Cuts, the Solo Cuts and General Radar's
// questions are listed twice, the number said aloud and named with the clue offered; the cuts with a
// detector or the X or Y Ray only aloud (`withClues` in `naming.ts` gives the other one). A seat with a wire
// it does not see (mission 38) also has its plain Dual Cuts with that wire, for every value it may have, and
// the Solo Cuts that add it. Once a mission lets a cut be announced with "Ta-da!" (mission 42), the plain
// Dual Cuts and the Solo Cuts are listed twice, without it and with it.
import { checkPersonalInCut } from './characters';
import { checkConstraints } from './constraints';
import { infoChoices } from './detector';
import { checkCardReady } from './equipment';
import { equipmentCandidates } from './equipmentUse';
import { blindWireOf, handOf, heldOf, ignoresEquipment, namedValuesIn } from './hand';
import { infoMoves } from './info';
import {
  missionCheckAction,
  missionCheckTada,
  missionMoves,
  missionPopup,
  missionWaitsFor,
} from './missions/modules';
import { checkMove, type BombBustersMove, type DualCutMove } from './moves';
import { withClues } from './naming';
import type { Board, DetectorKind, SeatId, WireId } from './types';
import type { NamedValue } from './wires';

export function legalMoves(board: Board, seat: SeatId): BombBustersMove[] {
  if (!board.seats.includes(seat)) return [];
  // Only the OK while a popup is open, and only the awaited move while a module waits for a seat (the
  // sampled cuts below skip `checkMove`).
  if (missionPopup(board) || missionWaitsFor(board)) {
    return missionMoves(board, seat).filter((move) => checkMove(board, seat, move).ok);
  }
  const pending = board.pending;
  if (pending) {
    // What may be sent at any time (mission 30's signals and reports); the rest is refused.
    const signals = missionMoves(board, seat).filter((move) => checkMove(board, seat, move).ok);
    if (pending.seat !== seat || !pending.prompt || board.phase !== 'playing') return signals;
    // The Walkie-Talkies: any of the teammate's uncut wires goes back (not one that ignores Equipment).
    if (pending.kind === 'swap') {
      const swaps = handOf(board, seat)
        .map(({ id }): BombBustersMove => ({ type: 'choose-swap', wire: id }))
        .filter((move) => checkMove(board, seat, move).ok);
      return [...swaps, ...signals];
    }
    const prompt = pending.prompt;
    // The red wire of a `choose-info` is not a legal answer (`info-on-red`); an owner who chooses
    // the token's value (mission 17's Rhett after the X or Y Ray) answers with each value named.
    const values = (prompt === 'choose-info' && infoChoices(board, pending)) || [undefined];
    const answers = pending.wires
      .flatMap((wire) =>
        values.map((value): BombBustersMove =>
          value === undefined ? { type: prompt, wire } : { type: 'choose-info', wire, value },
        ),
      )
      .filter((move) => checkMove(board, seat, move).ok);
    return [...answers, ...signals];
  }
  const free = [...missionMoves(board, seat), ...equipmentCandidates(board, seat)].filter(
    (move) => checkMove(board, seat, move).ok,
  );
  const equipment = [...free, ...cluedMoves(board, free)];
  if (board.turn !== seat) return equipment;
  const moves: BombBustersMove[] = [];
  if (board.phase === 'info') {
    // A true token on each blue wire, or a fake one with each other value (mission 17's Rhett).
    moves.push(...infoMoves(board, seat));
  } else if (board.phase === 'playing') {
    moves.push({ type: 'reveal-red' });
    const values = namedValuesIn(board, seat);
    const blind = blindWireOf(board, seat)?.wire;
    for (const value of values) {
      moves.push({ type: 'solo-cut', value });
      if (blind) moves.push({ type: 'solo-cut', value, blind: true });
    }
    const targets = board.seats
      .filter((other) => other !== seat)
      .flatMap((other) => handOf(board, other));
    const ownAllowed = (value: NamedValue, own: WireId) =>
      targets.some(
        ({ id: target }) =>
          missionCheckAction(board, seat, { type: 'dual-cut', target, value, own }).ok,
      );
    for (const value of values) {
      // The first one a mission lets them cut (mission 35: not an X wire at first).
      const held = heldOf(board, seat, value);
      const own = held.find(({ id }) => ownAllowed(value, id)) ?? held[0];
      if (!own) continue;
      for (const target of targets) {
        moves.push({ type: 'dual-cut', target: target.id, value, own: own.id });
      }
    }
    if (blind) {
      for (const value of [...board.inPlay.blue, 'yellow' as const]) {
        for (const { id } of targets) {
          moves.push({ type: 'dual-cut', target: id, value, own: blind });
        }
      }
    }
  }
  const legal = moves.filter((move) => checkMove(board, seat, move).ok);
  // The cuts sampled without `checkMove` are legal by construction, but a mission may refuse the cards
  // (mission 17: Rhett uses none), and so may the seat's Constraint cards.
  const allowed = (move: DualCutMove) =>
    missionCheckAction(board, seat, move).ok && checkConstraints(board, seat, move).ok;
  // The cards change only a cut with an own wire the seat sees (mission 38).
  const unseen = blindWireOf(board, seat)?.wire;
  const plain = legal.filter((move) => !(move.type === 'dual-cut' && move.own === unseen));
  return [
    ...legal,
    ...cluedMoves(board, legal),
    ...tadaMoves(board, legal),
    ...doubleDetectorCuts(board, seat, plain).filter(allowed),
    ...equipmentCuts(board, seat, plain).filter(allowed),
    ...equipment,
  ];
}

/**
 * The moves of `moves` that name a value, named with the clues offered instead (none in a mission
 * without clues). Legal as the moves they come from.
 */
function cluedMoves(board: Board, moves: readonly BombBustersMove[]): BombBustersMove[] {
  return moves.flatMap((move) => {
    const names =
      move.type === 'dual-cut' ||
      move.type === 'solo-cut' ||
      (move.type === 'use-equipment' && move.card === 'general-radar');
    const clued = names ? withClues(board, move) : null;
    return clued ? [clued] : [];
  });
}

/** The cuts of `moves` announced with "Ta-da!" (none unless the mission allows it now). Legal as they are. */
function tadaMoves(board: Board, moves: readonly BombBustersMove[]): BombBustersMove[] {
  if (!missionCheckTada(board, true).ok) return [];
  return moves.flatMap((move) =>
    move.type === 'dual-cut' || move.type === 'solo-cut' ? [{ ...move, tada: true as const }] : [],
  );
}

/** The wires in `other`'s hand a detector or the X or Y Ray may point at. */
const pointableOf = (board: Board, other: SeatId): WireId[] =>
  handOf(board, other)
    .map(({ id }) => id)
    .filter((id) => !ignoresEquipment(board, id));

/**
 * The Double Detector's cuts, built from the plain Dual Cuts already found legal: each value
 * named and each pair of one teammate's wires in hand. With the card unused they pass
 * `checkMove` by construction (two different uncut wires of one teammate, a value and own wire
 * already accepted; wires that ignore Equipment left out), so they are not checked one by one: a
 * hand gives hundreds of pairs.
 */
function doubleDetectorCuts(
  board: Board,
  seat: SeatId,
  legal: readonly BombBustersMove[],
): DualCutMove[] {
  const character = board.characters[seat];
  if (board.phase !== 'playing' || !character || character.used) return [];
  if (character.equipment !== 'double-detector') return [];
  const cuts: DualCutMove[] = [];
  const named = new Map<string, DualCutMove>();
  for (const move of legal) {
    if (move.type === 'dual-cut' && !named.has(String(move.value))) {
      named.set(String(move.value), move);
    }
  }
  for (const plain of named.values()) {
    for (const other of board.seats) {
      if (other === seat) continue;
      const hand = pointableOf(board, other);
      for (let i = 0; i < hand.length; i++) {
        for (let j = i + 1; j < hand.length; j++) {
          const cut: DualCutMove = {
            type: 'dual-cut',
            target: hand[i]!,
            value: plain.value,
            own: plain.own,
            detector: 'double',
            second: hand[j]!,
          };
          cuts.push(cut);
        }
      }
    }
  }
  return cuts;
}

/** Where a sampled Dual Cut points: a detector (or none) and its wires. */
interface Pointing {
  detector?: DetectorKind;
  target: WireId;
  second?: WireId;
  third?: WireId;
  personal?: true;
}

/** The card a sampled cut uses: the Equipment card, or the seat's own character card. */
type CardSource = { personal?: true };

/** Where `seat` may take the Triple Detector or the X or Y Ray from now: the board, its own card. */
const sourcesOf = (
  board: Board,
  seat: SeatId,
  card: 'triple-detector' | 'x-or-y-ray',
): CardSource[] => [
  ...(checkCardReady(board, card).ok ? [{}] : []),
  ...(checkPersonalInCut(board, seat, card).ok ? [{ personal: true as const }] : []),
];

/**
 * The sampled cuts with the Triple and Super Detectors and the X or Y Ray (see the top of the
 * file), built from the plain Dual Cuts already found legal (a value held and its own wire). Legal
 * by construction while their cards are ready: wires in a teammate's hand that do not ignore
 * Equipment, all different, no yellow with the Triple or Super Detector, two different values held
 * with the X or Y Ray.
 */
function equipmentCuts(
  board: Board,
  seat: SeatId,
  legal: readonly BombBustersMove[],
): DualCutMove[] {
  if (board.phase !== 'playing') return [];
  const owns = new Map<NamedValue, WireId>();
  for (const move of legal) {
    if (move.type === 'dual-cut' && !owns.has(move.value as NamedValue)) {
      owns.set(move.value as NamedValue, move.own);
    }
  }
  const triples = sourcesOf(board, seat, 'triple-detector');
  const superDetector = checkCardReady(board, 'super-detector').ok;
  const rays = sourcesOf(board, seat, 'x-or-y-ray');
  const ray = rays.length > 0;
  const personal = board.characters[seat];
  const double = personal?.used === false && personal.equipment === 'double-detector';
  if (owns.size === 0 || !(triples.length > 0 || superDetector || ray)) return [];
  const pointings: Pointing[] = [];
  for (const other of board.seats) {
    if (other === seat) continue;
    const hand = pointableOf(board, other);
    hand.forEach((target, i) => {
      const [second, third] = [hand[i + 1], hand[i + 2]];
      if (ray) pointings.push({ target });
      if (ray && double && second) pointings.push({ detector: 'double', target, second });
      if (second && third) {
        for (const source of triples) {
          pointings.push({ detector: 'triple', target, second, third, ...source });
        }
      }
    });
    if (superDetector) {
      const stands = new Set<string>();
      for (const target of hand) {
        const stand = target.slice(0, target.lastIndexOf(':'));
        if (!stands.has(stand)) pointings.push({ detector: 'super', target });
        stands.add(stand);
      }
    }
  }
  const values = [...owns.entries()];
  const cuts: DualCutMove[] = [];
  for (const pointing of pointings) {
    const noYellow = pointing.detector === 'triple' || pointing.detector === 'super';
    const allowed = values.filter(([value]) => !noYellow || value !== 'yellow');
    // A detector alone (the plain cut and the Double Detector alone are listed already).
    if (noYellow) {
      for (const [value, own] of allowed) cuts.push({ type: 'dual-cut', ...pointing, value, own });
    }
    // One character card: it is the Triple Detector or the X or Y Ray, never both.
    for (let i = 0; i < allowed.length; i++) {
      for (let j = i + 1; j < allowed.length; j++) {
        const [[value, own], [second, secondOwn]] = [allowed[i]!, allowed[j]!];
        for (const source of rays) {
          cuts.push({
            type: 'dual-cut',
            ...pointing,
            value,
            own,
            ray: { value: second, own: secondOwn, ...source },
          });
        }
      }
    }
  }
  return cuts;
}

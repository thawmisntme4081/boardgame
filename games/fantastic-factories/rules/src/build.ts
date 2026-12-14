// Building (rulebook page 5): a card from the hand goes to the compound; the player discards
// another blueprint of the same tool and pays the card's metal and energy. One card per name,
// except Beacon and Obelisk; Megalith costs 1 metal less per Monument already built.
import {
  BEACON_PRESTIGE,
  blueprintOf,
  kindOf,
  type BlueprintId,
  type BlueprintKind,
} from './cards';
import { checkWorking } from './work';
import {
  fail,
  ok,
  type Board,
  type BuiltCard,
  type Check,
  type GameState,
  type PlayerState,
  type SeatId,
} from './types';

export type BuildMove = { type: 'build'; card: BlueprintId; discard: BlueprintId };

/** Whether a compound already holds a card of `kind`. */
export const hasBuilt = (compound: readonly BuiltCard[], kind: BlueprintKind): boolean =>
  compound.some((built) => kindOf(built.card) === kind);

/** Monuments in a compound. */
export const monumentsIn = (compound: readonly BuiltCard[]): number =>
  compound.filter((built) => blueprintOf(built.card).type === 'monument').length;

/** What building `card` costs a player now (Megalith's discount, never below 0). */
export function buildCost(
  compound: readonly BuiltCard[],
  card: BlueprintId,
): { metal: number; energy: number } {
  const data = blueprintOf(card);
  const discount = data.monumentDiscount ? monumentsIn(compound) : 0;
  return { metal: Math.max(0, data.metal - discount), energy: data.energy };
}

/** The prestige of each card of a compound, in order (Beacon's by its place among Beacons). */
export function prestigeOf(compound: readonly BuiltCard[]): number[] {
  let beacons = 0;
  return compound.map((built) => {
    if (kindOf(built.card) !== 'beacon') return blueprintOf(built.card).prestige;
    const prestige = BEACON_PRESTIGE[beacons] ?? BEACON_PRESTIGE[BEACON_PRESTIGE.length - 1] ?? 0;
    beacons += 1;
    return prestige;
  });
}

/** Whether `card` may be built into `compound` at all (one per name, Beacon and Obelisk apart). */
export function checkBuildable(compound: readonly BuiltCard[], card: BlueprintId): Check {
  const data = blueprintOf(card);
  return !data.multiple && hasBuilt(compound, data.id) ? fail('already-built') : ok;
}

export function checkBuild(board: Board, seat: SeatId, move: BuildMove): Check {
  const working = checkWorking(board, seat);
  if (!working.ok) return working;
  const hand = board.hands[seat] ?? [];
  if (!hand.includes(move.card) || !hand.includes(move.discard)) return fail('not-in-hand');
  if (move.card === move.discard) return fail('same-card');
  if (blueprintOf(move.card).tool !== blueprintOf(move.discard).tool) return fail('wrong-tool');
  const player = board.players[seat] as PlayerState;
  const buildable = checkBuildable(player.compound, move.card);
  if (!buildable.ok) return buildable;
  const cost = buildCost(player.compound, move.card);
  return player.metal >= cost.metal && player.energy >= cost.energy ? ok : fail('cannot-pay');
}

/** Builds a card (it must be legal: see `checkBuild`) on a draft. */
export function build(state: GameState, seat: SeatId, move: BuildMove): void {
  const player = state.players[seat] as PlayerState;
  const hand = state.hands[seat] as BlueprintId[];
  const cost = buildCost(player.compound, move.card);
  hand.splice(hand.indexOf(move.card), 1);
  hand.splice(hand.indexOf(move.discard), 1);
  state.blueprintDiscard.push(move.discard);
  player.metal -= cost.metal;
  player.energy -= cost.energy;
  player.compound.push({ card: move.card, activated: false });
}

// The cards that trigger on their own, with no move (rulebook pages 11-12): Scrap Yard gives 1
// metal and Solar Array 2 energy after their player builds another card; Laboratory draws a
// blueprint after its player gains goods (from any activation, Replicator's copies included).
// Each at most once per round: a card that triggered is marked `activated`, with what it gave in
// `made`, until the round ends. A card never triggers on its own build.
import { blueprintOf, type BlueprintId, type CardTrigger } from './cards';
import { drawBlueprint } from './setup';
import type { GameState, Made, PlayerState, SeatId, Triggered } from './types';

/** Fires `seat`'s unused triggers of kind `on`, except `except`'s (on a draft); what they gave. */
function fire(
  state: GameState,
  seat: SeatId,
  on: CardTrigger['on'],
  except?: BlueprintId,
): Triggered[] {
  const player = state.players[seat] as PlayerState;
  const fired: Triggered[] = [];
  for (const built of player.compound) {
    const trigger = blueprintOf(built.card).trigger;
    if (!trigger || trigger.on !== on || built.activated || built.card === except) continue;
    const made: Made = {};
    const { metal = 0, energy = 0, draw = 0 } = trigger.gain;
    if (metal > 0) {
      player.metal += metal;
      made.metal = metal;
    }
    if (energy > 0) {
      player.energy += energy;
      made.energy = energy;
    }
    for (let i = 0; i < draw; i++) {
      const card = drawBlueprint(state);
      if (!card) break;
      (state.hands[seat] as BlueprintId[]).push(card);
      // Only Laboratory draws: one card per round, marked "New" in its player's hand.
      state.laboratoryDraws = { ...state.laboratoryDraws, [seat]: card };
      made.draw = (made.draw ?? 0) + 1;
    }
    // A trigger that found nothing to draw still counts as used this round.
    built.activated = true;
    built.made = made;
    fired.push({ card: built.card, made });
  }
  return fired;
}

/** After `seat` built `card` (on a draft): Scrap Yard and Solar Array, not `card` itself. */
export const afterBuild = (state: GameState, seat: SeatId, card: BlueprintId): Triggered[] =>
  fire(state, seat, 'build', card);

/** After `seat` gained goods (on a draft): Laboratory. */
export const afterGoods = (state: GameState, seat: SeatId): Triggered[] =>
  fire(state, seat, 'goods');

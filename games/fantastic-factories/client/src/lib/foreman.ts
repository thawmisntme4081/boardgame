// Foreman's dice as set so far, read from the store's choices (`foreman` = `6,,4,`; an empty
// entry is rolled). Whether the move is allowed comes from the rules.
import {
  canActInView,
  FOREMAN_ROLL,
  type ChooseDiceMove,
  type SeatId,
  type TableView,
} from '@factories/rules';
import { useFactories } from '../store';

function valuesOf(choice: string | undefined): (number | null)[] {
  const parts = (choice ?? '').split(',');
  return Array.from({ length: FOREMAN_ROLL }, (_, i) => Number(parts[i]) || null);
}

/** The move as it stands, and whether the player is to choose their dice now. */
export function useForeman(view: TableView, you: SeatId) {
  const choice = useFactories((s) => s.choices['foreman']);
  const values = valuesOf(choice);
  const move: ChooseDiceMove = { type: 'choose-dice', values };
  const choosing = canActInView(view, you, { type: 'choose-dice', values: valuesOf('') });
  return { choosing, values, move };
}

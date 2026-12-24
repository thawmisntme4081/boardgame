import type { WireView } from '@bomb-busters/rules';

/** Every wire cut or revealed (public): the player is skipped in the turn order. */
export const noWiresLeft = (wires: WireView[]): boolean =>
  wires.length > 0 && wires.every((w) => w.status !== 'uncut');

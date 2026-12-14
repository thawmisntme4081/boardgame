// What the player has picked on the board, read from the store's choices; a pick that no longer
// fits is ignored. Display only: what may be done comes from the rules.
import {
  blackMarketSplits,
  blueprintOf,
  copiedCard,
  isMarketMove,
  legalMoves,
  MEGA_FACTORY_DICE,
  powerOf,
  type ActivateMove,
  type BlueprintId,
  type CardPower,
  type FactoriesMove,
  type MarketMove,
  type PlayerState,
  type SeatId,
  type Split,
  type TableView,
} from '@factories/rules';

/** A comma-separated choice as a list. */
const list = (value: string | undefined): string[] => (value ? value.split(',') : []);

/** The marketplace position picked for Replicator. */
export const copyOf = (choices: Record<string, string>): number | null =>
  choices['act:copy'] ? Number(choices['act:copy']) : null;

/**
 * The card whose activation is being set up: the card itself, or the one Replicator copies.
 * `null` when no card is open, or Replicator has no card to copy yet.
 */
export function actSource(view: TableView, choices: Record<string, string>): BlueprintId | null {
  const card = choices['act:card'] as BlueprintId | undefined;
  if (!card) return null;
  if (!blueprintOf(card).copier) return card;
  const copy = copyOf(choices);
  if (copy === null) return null;
  const copied = copiedCard(view, copy);
  return copied.ok ? copied.card : null;
}

/** The die spaces a power fills on the card itself (the others take their dice in the tray). */
export const slotsOnCard = (power: CardPower): number =>
  power === 'mega-factory' ? MEGA_FACTORY_DICE : power === 'black-market' ? 1 : 0;

/** The dice put on the card being activated: they leave the tray. Training's dice stay there. */
export function diceOnCard(view: TableView, choices: Record<string, string>): number[] {
  const source = actSource(view, choices);
  if (!source) return [];
  const power = powerOf(source);
  return !power || slotsOnCard(power) > 0 ? list(choices['act:dice']).map(Number) : [];
}

/**
 * The unplaced die a click on a space would use: the one clicked in the tray, else the first.
 * None while a card is being built, while the tray's dice or a value are picked for a power, or
 * once "Done".
 */
export function pickedDie(
  view: TableView,
  you: SeatId,
  choices: Record<string, string>,
): number | null {
  const player = view.players[you] as PlayerState;
  if (view.phase !== 'work' || player.done || choices['build:card'] || choices['act:take']) {
    return null;
  }
  const onCard = diceOnCard(view, choices);
  const source = actSource(view, choices);
  const power = source && powerOf(source);
  if (power && onCard.length >= slotsOnCard(power)) return null;
  const free = (i: number) => {
    const die = player.dice[i];
    return !!die && !die.place && !onCard.includes(i);
  };
  const chosen = Number(choices['die'] ?? -1);
  if (free(chosen)) return chosen;
  const first = player.dice.findIndex((_, i) => free(i));
  return first < 0 ? null : first;
}

/**
 * The choices of a card being activated (`act:card`, `act:dice`, `act:discard`, `act:option`,
 * `act:value`, Replicator's `act:copy`, Black Market's `act:metal`), and `act:take` while
 * Specialist's die is being taken.
 */
export const ACT_FIELDS = [
  'act:card',
  'act:dice',
  'act:discard',
  'act:option',
  'act:value',
  'act:copy',
  'act:metal',
  'act:take',
] as const;

/** The player's legal activations now (none outside their work phase). */
export const activateMoves = (view: TableView, you: SeatId): ActivateMove[] =>
  view.phase === 'work'
    ? legalMoves(view, you).flatMap((m) => (m.type === 'activate' ? [m] : []))
    : [];

/** Whether a legal activation uses (at least) these dice and discards, and this option. */
function fits(
  move: ActivateMove,
  dice: readonly number[],
  discard: readonly BlueprintId[],
  option: number | null,
): boolean {
  return (
    dice.every((die) => move.dice.includes(die)) &&
    discard.every((card) => (move.discard ?? []).includes(card)) &&
    (option === null || (move.option ?? 0) === option)
  );
}

/** The moves that start activating `card` with the picked die (any die when it takes none). */
export function startMoves(
  moves: readonly ActivateMove[],
  card: BlueprintId,
  die: number | null,
): ActivateMove[] {
  const own = moves.filter((m) => m.card === card);
  if (!own.some((m) => m.dice.length > 0)) return own;
  return die === null ? [] : own.filter((m) => m.dice.includes(die));
}

/**
 * The single move a click on `card` makes at once: one die space (or none), nothing to discard
 * and nothing to choose. `null` when the player has to fill the card and confirm.
 */
export function immediateMove(
  moves: readonly ActivateMove[],
  card: BlueprintId,
  die: number | null,
): ActivateMove | null {
  const start = startMoves(moves, card, die);
  const only = start.length === 1 ? (start[0] as ActivateMove) : null;
  return only && only.dice.length <= 1 && !only.discard?.length ? only : null;
}

/** Replicator while its marketplace card is still to be picked; `null` otherwise. */
export function choosingCopy(
  view: TableView,
  you: SeatId,
  choices: Record<string, string>,
): BlueprintId | null {
  const card = choices['act:card'] as BlueprintId | undefined;
  if (!card || !blueprintOf(card).copier || copyOf(choices) !== null) return null;
  return activateMoves(view, you).some((m) => m.card === card) ? card : null;
}

export interface Activation {
  card: BlueprintId;
  /** Replicator: the marketplace position it copies. */
  copy: number | null;
  /** The dice put on the card so far (indexes into the player's dice). */
  dice: number[];
  discard: BlueprintId[];
  option: number | null;
  /** The recipes still possible: more than one asks the player to choose. */
  options: number[];
  diceSlots: number;
  discardSlots: number;
  /** The move, once everything it needs is picked. */
  move: ActivateMove | null;
  canAddDie: (die: number) => boolean;
  canAddDiscard: (card: BlueprintId) => boolean;
}

/** The card being activated with what was put on it; `null` when none is. */
export function activation(
  moves: readonly ActivateMove[],
  choices: Record<string, string>,
): Activation | null {
  const card = choices['act:card'] as BlueprintId | undefined;
  const copy = copyOf(choices);
  const own = moves.filter((m) => m.card === card && (m.copy ?? null) === copy);
  if (!card || own.length === 0) return null;
  const dice = list(choices['act:dice']).map(Number);
  const discard = list(choices['act:discard']) as BlueprintId[];
  const option = choices['act:option'] ? Number(choices['act:option']) : null;
  const matching = own.filter((m) => fits(m, dice, discard, option));
  const options = [
    ...new Set(own.filter((m) => fits(m, dice, discard, null)).map((m) => m.option ?? 0)),
  ];
  const complete = matching.filter(
    (m) => m.dice.length === dice.length && (m.discard?.length ?? 0) === discard.length,
  );
  return {
    card,
    copy,
    dice,
    discard,
    option,
    options,
    diceSlots: Math.max(0, ...matching.map((m) => m.dice.length)),
    discardSlots: Math.max(0, ...matching.map((m) => m.discard?.length ?? 0)),
    move: complete.length === 1 ? (complete[0] as ActivateMove) : null,
    canAddDie: (die) =>
      !dice.includes(die) && own.some((m) => fits(m, [...dice, die], discard, option)),
    canAddDiscard: (added) =>
      !discard.includes(added) && own.some((m) => fits(m, dice, [...discard, added], option)),
  };
}

/** A card power being set up, or Specialist's die being taken. */
export interface PowerPick {
  power: CardPower | 'specialist';
  /** `null` for Specialist. */
  card: BlueprintId | null;
  /** The card whose power it is: `card`, or the one Replicator copies. */
  source: BlueprintId | null;
  /** Replicator: the marketplace position it copies. */
  copy: number | null;
  /** The dice picked: Training's in the tray, Mega Factory's and Black Market's on the card. */
  dice: number[];
  /** Black Market's card from the hand. */
  discard: BlueprintId[];
  /** Black Market: the metal and energy taken, when the discarded card asks for a split. */
  split: Split | null;
  /** The value picked for an extra die. */
  value: number | null;
}

/** The move for a power, with other dice or another value if given; it may not be legal (yet). */
export function powerMove(
  pick: PowerPick,
  dice: number[] = pick.dice,
  value: number | null = pick.value,
): FactoriesMove {
  const { card, discard, split, copy } = pick;
  if (!card) return { type: 'take-extra-die', value: value ?? 0 };
  return {
    type: 'activate',
    card,
    dice,
    ...(discard.length > 0 && { discard }),
    ...(value !== null && { value }),
    ...(split && { split }),
    ...(copy !== null && { copy }),
  };
}

/** The power being set up, from the choices; `null` when none is. */
export function powerPick(
  view: TableView,
  you: SeatId,
  choices: Record<string, string>,
): PowerPick | null {
  if (view.phase !== 'work') return null;
  const value = choices['act:value'] ? Number(choices['act:value']) : null;
  if (choices['act:take']) {
    return legalMoves(view, you).some((m) => m.type === 'take-extra-die')
      ? {
          power: 'specialist',
          card: null,
          source: null,
          copy: null,
          dice: [],
          discard: [],
          split: null,
          value,
        }
      : null;
  }
  const card = choices['act:card'] as BlueprintId | undefined;
  const copy = copyOf(choices);
  const source = actSource(view, choices);
  const power = source && powerOf(source);
  if (!card || !power) return null;
  // Robot on its own card runs at once; only a copy of it is confirmed.
  if (!activateMoves(view, you).some((m) => m.card === card && (m.copy ?? null) === copy)) {
    return null;
  }
  const discard = list(choices['act:discard']) as BlueprintId[];
  const splits = power === 'black-market' && discard[0] ? blackMarketSplits(discard[0]) : [];
  const split = splits.find((s) => String(s.metal) === choices['act:metal']) ?? splits[0] ?? null;
  return {
    power,
    card,
    source,
    copy,
    dice: list(choices['act:dice']).map(Number),
    discard,
    split,
    value,
  };
}

/** Whether the pick now asks for an extra die's value (Mega Factory once its dice are on it). */
export const asksValue = (pick: PowerPick): boolean =>
  pick.power === 'golem' ||
  pick.power === 'specialist' ||
  (pick.power === 'mega-factory' && pick.dice.length === MEGA_FACTORY_DICE);

/** Whether the pick now asks for Black Market's split (its die and card are picked). */
export const asksSplit = (pick: PowerPick): boolean =>
  pick.split !== null && pick.dice.length === 1;

/** The player's market moves allowed now (none when it is not their market turn). */
export const marketMoves = (view: TableView, you: SeatId | null): MarketMove[] =>
  you && view.phase === 'market' ? legalMoves(view, you).filter(isMarketMove) : [];

export interface MarketPick {
  row: 'blueprints' | 'contractors';
  position: number;
  /** The hand cards that can be discarded to hire the picked contractor. */
  payable: BlueprintId[];
  pay: BlueprintId | null;
  /** The opponents to choose among; empty when none is asked for. */
  opponents: SeatId[];
  opponent: SeatId | null;
  /** The move, once everything it needs is picked. */
  move: MarketMove | null;
}

/** The marketplace card picked (`market:pick` = `contractors:2`), with its payment. */
export function marketPick(
  moves: MarketMove[],
  choices: Record<string, string>,
): MarketPick | null {
  const [row, at] = (choices['market:pick'] ?? '').split(':');
  if (row !== 'blueprints' && row !== 'contractors') return null;
  const position = Number(at);
  if (row === 'blueprints') {
    const move = moves.find((m) => m.type === 'take-blueprint' && m.position === position);
    if (!move) return null;
    return { row, position, move, payable: [], pay: null, opponents: [], opponent: null };
  }
  const hires = moves.flatMap((m) => (m.type === 'hire' && m.position === position ? [m] : []));
  if (hires.length === 0) return null;
  const payable = [...new Set(hires.map((m) => m.discard))];
  const opponents = [...new Set(hires.flatMap((m) => (m.opponent ? [m.opponent] : [])))];
  const pay = payable.find((card) => card === choices['market:pay']) ?? null;
  const opponent = opponents.find((seat) => seat === choices['market:to']) ?? null;
  const move =
    hires.find((m) => m.discard === pay && (opponents.length === 0 || m.opponent === opponent)) ??
    null;
  return { row, position, payable, pay, opponents, opponent, move };
}

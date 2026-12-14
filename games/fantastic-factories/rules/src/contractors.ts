// The contractor cards (17 cards of 8 kinds, rulebook page 13). The tool needed to hire one is
// the tool token above its marketplace space, not printed on the card.

export const CONTRACTOR_KINDS = [
  'architect',
  'electrician',
  'engineer',
  'foreman',
  'hired-hands',
  'investor',
  'miner',
  'specialist',
] as const;
export type ContractorKind = (typeof CONTRACTOR_KINDS)[number];

export interface ContractorKindData {
  id: ContractorKind;
  name: string;
  copies: number;
  /** Paid on top of the blueprint discarded to hire it (top left of the card). */
  energy: number;
  /** Gives something to an opponent the hiring player picks. */
  opponent?: boolean;
}

export const CONTRACTORS: Readonly<Record<ContractorKind, ContractorKindData>> = {
  architect: { id: 'architect', name: 'Architect', copies: 2, energy: 0, opponent: true },
  electrician: { id: 'electrician', name: 'Electrician', copies: 2, energy: 0, opponent: true },
  engineer: { id: 'engineer', name: 'Engineer', copies: 1, energy: 4 },
  foreman: { id: 'foreman', name: 'Foreman', copies: 1, energy: 2 },
  'hired-hands': { id: 'hired-hands', name: 'Hired Hands', copies: 3, energy: 3 },
  investor: { id: 'investor', name: 'Investor', copies: 3, energy: 0 },
  miner: { id: 'miner', name: 'Miner', copies: 2, energy: 0, opponent: true },
  specialist: { id: 'specialist', name: 'Specialist', copies: 3, energy: 0 },
};

/**
 * The contractors whose effect is written so far: only these are in the contractor deck (a
 * development step, not a rule; phases 04 and 05 add the others).
 */
export const CONTRACTORS_IN_PLAY: readonly ContractorKind[] = [
  'architect',
  'electrician',
  'foreman',
  'hired-hands',
  'investor',
  'miner',
  'specialist',
];

/** One contractor card: its kind and its copy number, as `miner-2`. */
export type ContractorId = `${ContractorKind}-${number}`;

/** Every contractor card (17). */
export const CONTRACTOR_IDS: readonly ContractorId[] = CONTRACTOR_KINDS.flatMap((kind) =>
  idsOf(kind),
);

/** The cards of the contractor deck: every copy of each kind in play. */
export const contractorDeck = (
  kinds: readonly ContractorKind[] = CONTRACTORS_IN_PLAY,
): ContractorId[] => kinds.flatMap((kind) => idsOf(kind));

function idsOf(kind: ContractorKind): ContractorId[] {
  return Array.from(
    { length: CONTRACTORS[kind].copies },
    (_, i): ContractorId => `${kind}-${i + 1}`,
  );
}

const KIND_OF = new Map<string, ContractorKind>(
  CONTRACTOR_KINDS.flatMap((kind) => idsOf(kind).map((id) => [id, kind] as const)),
);

export const isContractorId = (value: string): value is ContractorId => KIND_OF.has(value);

export function contractorKindOf(card: ContractorId): ContractorKind {
  const kind = KIND_OF.get(card);
  if (!kind) throw new Error(`unknown contractor ${card}`);
  return kind;
}

export const contractorOf = (card: ContractorId): ContractorKindData =>
  CONTRACTORS[contractorKindOf(card)];

/** The checks the contractor data must pass: 17 cards, 16 of them in play so far. */
export const CONTRACTOR_TOTALS = { cards: 17, inPlay: 16 } as const;

// Mission 25 clue list (Q83, Q84 c): fixed data, for the user to review. Several clues per value 1-12.
// `id` is neutral (shuffled, never the number or its order); `kind` is how the client draws it:
// `text` (a fact, its sentence in en.json under `clues.<id>`), `fingers` (a hand or two holding up
// `value` fingers, values 1-10) or `dice` (pips totalling `value`: one die up to 6, two dice above).
// A text never contains the number as a digit or a word, and names one value only.
export type ClueKind = 'text' | 'fingers' | 'dice';

export interface Clue {
  id: string;
  value: number;
  kind: ClueKind;
}

export const CLUES: readonly Clue[] = [
  { id: 'c11', value: 1, kind: 'text' },
  { id: 'c12', value: 1, kind: 'text' },
  { id: 'c13', value: 1, kind: 'text' },
  { id: 'c19', value: 1, kind: 'fingers' },
  { id: 'c25', value: 1, kind: 'text' },
  { id: 'c52', value: 1, kind: 'dice' },
  { id: 'c05', value: 2, kind: 'text' },
  { id: 'c07', value: 2, kind: 'fingers' },
  { id: 'c29', value: 2, kind: 'text' },
  { id: 'c40', value: 2, kind: 'text' },
  { id: 'c41', value: 2, kind: 'text' },
  { id: 'c66', value: 2, kind: 'dice' },
  { id: 'c28', value: 3, kind: 'text' },
  { id: 'c35', value: 3, kind: 'fingers' },
  { id: 'c38', value: 3, kind: 'text' },
  { id: 'c39', value: 3, kind: 'text' },
  { id: 'c49', value: 3, kind: 'dice' },
  { id: 'c57', value: 3, kind: 'text' },
  { id: 'c10', value: 4, kind: 'text' },
  { id: 'c27', value: 4, kind: 'fingers' },
  { id: 'c44', value: 4, kind: 'text' },
  { id: 'c51', value: 4, kind: 'dice' },
  { id: 'c61', value: 4, kind: 'text' },
  { id: 'c71', value: 4, kind: 'text' },
  { id: 'c08', value: 5, kind: 'text' },
  { id: 'c21', value: 5, kind: 'fingers' },
  { id: 'c23', value: 5, kind: 'dice' },
  { id: 'c30', value: 5, kind: 'text' },
  { id: 'c31', value: 5, kind: 'text' },
  { id: 'c34', value: 5, kind: 'text' },
  { id: 'c06', value: 6, kind: 'text' },
  { id: 'c20', value: 6, kind: 'text' },
  { id: 'c22', value: 6, kind: 'text' },
  { id: 'c36', value: 6, kind: 'dice' },
  { id: 'c42', value: 6, kind: 'fingers' },
  { id: 'c58', value: 6, kind: 'text' },
  { id: 'c09', value: 7, kind: 'text' },
  { id: 'c16', value: 7, kind: 'dice' },
  { id: 'c24', value: 7, kind: 'text' },
  { id: 'c33', value: 7, kind: 'fingers' },
  { id: 'c45', value: 7, kind: 'text' },
  { id: 'c50', value: 7, kind: 'text' },
  { id: 'c46', value: 8, kind: 'text' },
  { id: 'c55', value: 8, kind: 'text' },
  { id: 'c67', value: 8, kind: 'text' },
  { id: 'c68', value: 8, kind: 'fingers' },
  { id: 'c70', value: 8, kind: 'text' },
  { id: 'c72', value: 8, kind: 'dice' },
  { id: 'c02', value: 9, kind: 'text' },
  { id: 'c15', value: 9, kind: 'text' },
  { id: 'c26', value: 9, kind: 'text' },
  { id: 'c32', value: 9, kind: 'dice' },
  { id: 'c47', value: 9, kind: 'text' },
  { id: 'c63', value: 9, kind: 'fingers' },
  { id: 'c04', value: 10, kind: 'text' },
  { id: 'c43', value: 10, kind: 'text' },
  { id: 'c48', value: 10, kind: 'text' },
  { id: 'c54', value: 10, kind: 'dice' },
  { id: 'c56', value: 10, kind: 'fingers' },
  { id: 'c65', value: 10, kind: 'text' },
  { id: 'c01', value: 11, kind: 'text' },
  { id: 'c03', value: 11, kind: 'text' },
  { id: 'c18', value: 11, kind: 'text' },
  { id: 'c37', value: 11, kind: 'text' },
  { id: 'c59', value: 11, kind: 'dice' },
  { id: 'c62', value: 11, kind: 'text' },
  { id: 'c14', value: 12, kind: 'text' },
  { id: 'c17', value: 12, kind: 'text' },
  { id: 'c53', value: 12, kind: 'text' },
  { id: 'c60', value: 12, kind: 'dice' },
  { id: 'c64', value: 12, kind: 'text' },
  { id: 'c69', value: 12, kind: 'text' },
];

export function clueById(id: string): Clue | undefined {
  return CLUES.find((c) => c.id === id);
}

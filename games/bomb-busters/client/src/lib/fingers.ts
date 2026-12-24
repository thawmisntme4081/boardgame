// Mission 25's finger clues as emoji: as many raised fingers as the clue's value.

/** One hand per count, as emoji. There is none with exactly four fingers up: two hands show it. */
const HANDS = ['', '☝️', '✌️', '🤟', '✌️✌️', '🖐️'] as const;

/** `value` raised fingers, 1-10: a full hand first above 5. */
export const fingersFor = (value: number): string =>
  value > 5 ? HANDS[5] + HANDS[value - 5]! : HANDS[value]!;

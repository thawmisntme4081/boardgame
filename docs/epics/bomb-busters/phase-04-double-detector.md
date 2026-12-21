# Bomb Busters 04: Character cards, the Double Detector

[← Bomb Busters epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: ✅ Done** · Effort: **medium**

Needs [Bomb Busters 03](phase-03-board-and-client.md) and product decision 11 (character cards). Rules and UI together; the game's first teammate answer in the middle of a turn (`prompt` actor). Rules reference: [Character cards and the Double Detector](../../reference/bomb-busters-rules.md#character-cards-and-the-double-detector-page-7).

## Goals

- Every player's Double Detector, usable once per mission: a Dual Cut that points at 2 wires of one teammate, with the teammate's answer when the rules give them a choice.

## Feature scope

- **In:** the character cards in play (the Captain card to the Captain, the others as product decision 11 says); the Double Detector as an option of the Dual Cut; success when either wire matches; the teammate's choice when both match; failure with the dial and the teammate's choice of where the Info token goes; the red-wire exception (exactly one red: no explosion, the token on the other wire); once per mission, the card shown facedown afterwards; the views (the teammate's answer shows only what the rules show).
- **Out:** Equipment cards, including the Triple and Super Detector and the X or Y Ray (05); other personal equipment from later boxes (08+).

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review.

**Rules**

- [x] 1. **L** Character cards in the state and views: each seat's card (the Captain's marked) and whether its personal equipment is used; assigned as product decision 11 says (a pick step only if the cards differ, Q4).
- [x] 2. **M** `dual-cut` with `detector: 'double'` and two wires in one teammate's stand; refused when used already (`detector-used`) or when the wires are not in the same teammate's hand; success with one match cuts it (and the player's own wire); both match: a pending answer where the teammate chooses the wire to cut (`choose-cut`); neither: the dial advances 1 space and the teammate chooses which of the two gets an Info token (`choose-info`), forced to the wire that is not red when exactly one is red, with no explosion (Q11).
- [x] 3. **L** `actors` during the answer: the teammate as `{ kind: 'prompt', prompt: 'choose-cut' | 'choose-info' }`; every other move refused with `answer-first` (Q12); the turn passes once answered.
- [x] 4. **L** Views and the leak check: while the answer is pending, only the teammate sees why there is a choice (both match, or which wire is red); the others see the two wires pointed at and, afterwards, the result only; the random player and the engine kit use the Double Detector.

**Client**

- [x] 5. **M** On the board: the Double Detector on the player's character card (a toggle before pointing), two wires of one teammate pointed at, the value confirmed; the teammate's answer panel (choose the wire to cut, or the wire for the token) with the others waiting; the card turned facedown; toasts for the others.
- [x] 6. **L** Playwright: a Double Detector where both wires match (the teammate chooses), and a failure where one of the two wires is red (no explosion, the token on the other).

**Final check**

- [x] 7. **M** Write the phase's tests and run the full suite: every Double Detector case (one match, both, neither, one red, used twice), the answer in a 4-seat room through the server (a `prompt` answered by a seat that is not the turn's; any platform change recorded in the proposal), the views; then `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks).

## Checklist

- [x] Every Double Detector case tested, legal and illegal
- [x] The teammate's answer as a `prompt` tested through the server
- [x] No view shows more than the rules show
- [x] Double Detector controls on the board, tested

## Settled with the user (2026-12-21)

- **Q4:** every base character card is a Double Detector; new characters come only from mission 31 on. So no pick step: the Captain card goes to the Captain, the others by seat (product decision 11).
- **Q11:** both wires red: the bomb explodes. Naming "yellow" is allowed. The failure token shows the real value of the wire it is placed in front of. One wire matches and the other is red: success, the matching wire is cut.
- **Q12:** while the teammate's answer is pending, nothing else may happen (no other move, no Equipment).
- **Exactly one red wire (2026-12-21):** the teammate is always asked after a Double Detector that is not a plain success by one match (unless the bomb explodes or the dial reaches the skull), so nobody can tell from whether a prompt appears that a wire was red; with exactly one red wire the only legal `choose-info` answer is the other wire (the red one is refused with `info-on-red`), and the dial still moves when the token is placed.

**Done when:** every player can use their Double Detector once per mission from the board, the teammate answers when the rules give a choice, and every case is tested. ✅ Verified 2026-12-21: `pnpm test` 1960 passed, `pnpm e2e` (Bomb Busters, Desktop Chrome) 10/10, typecheck, lint, format:check and build pass.

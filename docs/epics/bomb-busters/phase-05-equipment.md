# Bomb Busters 05: Equipment cards

[← Bomb Busters epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: ⏳ Not started** · Effort: **medium-high**

Needs [Bomb Busters 03](phase-03-board-and-client.md) (and [04](phase-04-double-detector.md) for the cards that combine with the Double Detector). Rules and UI together; the game's moves outside a player's turn. Rules reference: [Equipment cards](../../reference/bomb-busters-rules.md#equipment-cards-pages-4-6).

The rulebook prints none of the 12 cards' texts: this phase starts with the user reading them out (Q3). The effect tasks below are cut by thirds of the card list; once the texts are known, task 1 regroups them by kind (tokens, detectors, swaps, protection…), still low or medium each.

## Goals

- The Equipment cards of a mission on the board, unlocked when 2 wires of their value are cut, each used once, by anyone, at the moments its text allows.

## Feature scope

- **In:** the 12 cards' data (value, name, text, when it may be used, its effect) from the physical cards; as many cards on the board as players, chosen as Q2 says, or none when the mission says so; unlocking the first time 2 wires of a card's value are cut; one use per card, shown facedown afterwards; `use-equipment` from any seat (allowed by `validate`, not listed in `actors`), several in a row; the cards that change a Dual Cut (Triple Detector, Super Detector, X or Y Ray, Stabilizer, as their texts say) and their combinations; the "=" and "≠" tokens; the views.
- **Out:** equipment from the Surprise boxes (08+).

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review.

**Rules**

- [ ] 1. **M** `equipment.ts`: the 12 cards as data from the user's reading (Q3), with each card's moment (any time, own turn, before a Dual Cut…) and effect kind; the cards put on the board at setup (count = players, chosen per Q2, none when the mission says so, Q18); regroup tasks 3-5 by effect kind.
- [ ] 2. **M** Unlocking (the first time 2 wires of the card's value are cut; Q21 for values that are not blue), `use-equipment { card, … }` from any seat at the moments its text allows, refused while an answer is pending (Q12), once per card; two players using equipment at the same moment: the first move the server receives wins (as Pandemic's events).
- [ ] 3. **M** Effects, first third of the card list (by value), with their checks and reason codes.
- [ ] 4. **M** Effects, second third.
- [ ] 5. **M** Effects, last third, and the combinations the rulebook names (X or Y Ray with the Double, Triple or Super Detector: two values along with several wires); the views and the leak check for every card that shows something to one player only.

**Client**

- [ ] 6. **M** The Equipment row on the board (locked, usable with its checkmark, used facedown), the unlock shown when it happens, each card's flow from any seat (targets on the stands, a dialog where a card needs a choice), toasts for the others.
- [ ] 7. **L** Playwright: a card used outside its user's turn, and a card that changes a Dual Cut.

**Final check**

- [ ] 8. **M** Write the phase's tests and run the full suite: every card legal and illegal, unlocking, one use, out of turn, the combinations, the views; the random player using equipment in the engine kit; then `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks).

## Checklist

- [ ] Card data matches the user's cards
- [ ] Every card tested, out of turn included, and refused at the forbidden moments
- [ ] Combinations tested
- [ ] Equipment controls on the board, tested

## Open questions

- **Q2. Which cards go on the board (to confirm).** The rulebook says "Take as many Equipment cards as there are bomb disposal experts" (page 4) but not which. Assumption: drawn at random (seeded) from the 12, unless the mission card says otherwise. Known from the Mission cards (the user's reading, 2026-12-15; recorded as `equipment` in `missions.ts`, for task 1): missions 1 and 2 have none; mission 3: "randomly deal a number of Equipment cards on the board equal to the number of players. If Equipment 2 (Walkie-Talkies) or 12 (Label =) is drawn, discard it and replace it with a new card", the replacement on mission 3 only (settled with the user); mission 4 on: at random, as many as players, none replaced unless the card says so (mission 5's card says nothing about Equipment; the same is assumed).
- **Q3. The 12 cards (needed from the cards).** Please read out, for each card: the value in the top-left corner, the name, the full text and the line at the bottom (e.g. "Can be used at any time", "To use on your turn"). The rulebook's pictures show only fragments of four cards (Label ≠, Walkie-Talkies, Triple Detector, Stabilizer) and name two more (X or Y Ray, Super Detector); see the reference.
- **Q12. Equipment while an answer is pending** (from phase 04). Assumption: refused until the teammate has answered.
- **Q21. Card values (to confirm).** Assumption: every card's value is a blue value 1-12 and it unlocks when 2 blue wires of that value are cut (by a Dual Cut, a Solo Cut, or equipment). If a card shows yellow or something else, its rule comes with the card's text.
- **Walkie-Talkies and sorting (to confirm with its text).** If a card moves wires between stands, do the stands stay sorted or keep the swapped positions? Answer with Q3.

**Done when:** every Equipment card works from the board for any player at the moments its text allows, and every card is tested.

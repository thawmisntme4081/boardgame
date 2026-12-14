# Fantastic Factories 04: Training and extra dice

[← Fantastic Factories epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: ✅ Done** · Effort: **medium-high**

Needs [Fantastic Factories 03](phase-03-board-and-client.md). Independent of [05](phase-05-special-cards.md).

## Goals

- The cards that change dice: the four Training cards, the three cards that give an extra die, and the three contractors that act at the start of the next work phase, with their rules and UI together.

## Feature scope

- **In:** Dojo (flip an unplaced die to 7 − its value), Fitness Center (−1, not on a 1), Gymnasium (+1, not on a 6), Temp Agency (reroll 1 or more unplaced dice), each for 1 energy; Golem (X energy → an extra die of value X), Robot (1 metal → roll an extra die), Mega Factory (X=X=X → 2 goods and an extra die of any value); extra dice are white and discarded at the end of the round; Foreman (2 energy: choose up to 4 dice values instead of rolling, roll the rest), Hired Hands (3 energy: roll 2 extra dice), Specialist (an extra die of any value at any time in the work phase), as effects waiting for the work phase; the contractor deck grows to 16 cards.
- **Out:** Scrap Yard, Solar Array, Laboratory, Black Market, Replicator, Engineer (05).

## Design (approved by the user, 2026-12-14)

Draft: the "Phase 4" page of the [design canvas](https://claude.ai/artifact/QhqhLjKkrdkK8JvYszn7p1). Everything else follows the [board design of 03](phase-03-board-and-client.md#design-approved-by-the-user-2026-12-14).

- **Dojo, Fitness Center, Gymnasium:** click the lit card, then an unplaced die. The new value shows beside the die, and a strip says what happens and what it costs ("Flip 2 to 5 for 1 energy") with "Cancel" and a confirm button ("Flip", "-1", "+1").
- **Temp Agency:** click the card, then any number of unplaced dice; the strip counts them and has "Cancel" and "Reroll N for 1 energy".
- **Value picker (Golem, Mega Factory, Specialist):** six white dice, 1-6. Golem shows the energy price under each and says how much the player has; the other two have no price. "Cancel" and "Take die".
- **Extra dice:** white, in the tray after the player's own. From 6 dice on, the dice shrink from 56px to 44px so the tray stays on one row.
- **Foreman:** in place of the roll, one box per die with "-" and "+"; up to 4 values may be set and a die left at "?" is rolled. "Set and roll".
- **Waiting contractor effects:** a yellow label from hiring until it is used, beside the player's own name and each opponent's ("Hired Hands: +2 dice next work", "Foreman: chooses dice next work"). Specialist's has the "Take extra die" button on the player's own side.

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review.

**Rules**

- [x] 1. **M** Training: `activate` for Dojo, Fitness Center, Gymnasium (one unplaced die) and Temp Agency (a set of unplaced dice, seeded reroll); their limits and reason codes.
- [x] 2. **M** Extra dice: Golem, Robot and Mega Factory's die; white dice in the player's state, usable like their own, removed at the end of the round.
- [x] 3. **M** Contractors with a waiting effect: Foreman, Hired Hands, Specialist added to `CONTRACTORS_IN_PLAY`; the effect kept on the player until their work phase; Foreman's `choose-dice` move before the roll; Specialist's `take-extra-die` move at any time in that work phase.

**Client**

- [x] 4. **M** Training from the dice tray: pick the Training card, then the die (or the dice for Temp Agency), see the new value; the card marked as used.
- [x] 5. **M** Extra dice: white dice in the tray; a value picker for Golem (with the energy it costs), Mega Factory and Specialist; Foreman's picker before the roll; at 1280px, with 6 or more dice, the dice shrink so the tray stays on one row (no page scroll).
- [x] 6. **L** Each player's waiting contractor effect shown beside them (marketplace and opponents), until it is used.

**Final check**

- [x] 7. **M** Write the phase's tests and run the full suite: each card and contractor legal and illegal, extra dice gone at the end of the round, the engine kit with the new cards; `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks).

## Checklist

- [x] Four Training cards, three extra-die cards and three contractors tested
- [x] Extra dice are discarded at the end of the round
- [x] Random play still ends every game

## Settled with the user (2026-12-14)

- **Golem's X:** any value from 1 to 6 (paying 1 to 6 energy).
- **Training on extra dice:** Training cards may change an extra (white) die like the player's own, as long as it is unplaced.
- **Temp Agency:** it may reroll any unplaced die, extra dice included, and the 1 energy is paid once however many dice are rerolled.
- **Foreman with extra dice:** with more than 4 dice, the player chooses which four get chosen values and rolls the rest. With the current cards this cannot happen: Foreman acts before the roll, and Hired Hands cannot be hired in the same round (a player hires once per market phase). The rule stays.
- **Specialist's die:** taken at any moment of that work phase, with its value chosen when it is taken; if never taken, it is lost at the end of the round.
- **Mega Factory's die:** its value is chosen when Mega Factory is activated, and it is usable in the same work phase.
- **Robot:** pay 1 metal to roll one extra die; once per round, like every card.
- **Dice tray at 1280px:** with 6 or more dice, the dice shrink so the tray stays on one row (no page scroll).

## Open questions

None.

**Done when:** a full game with every Training card, extra-die card and the three contractors in play finishes in Playwright, and their rules are tested. ✅ Verified 2026-12-14 (Playwright, Desktop Chrome: three players finish a game from a prepared position with all of them).

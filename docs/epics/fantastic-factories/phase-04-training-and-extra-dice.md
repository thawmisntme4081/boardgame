# Fantastic Factories 04: Training and extra dice

[← Fantastic Factories epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: ⏳ Not started** · Effort: **medium-high**

Needs [Fantastic Factories 03](phase-03-board-and-client.md). Independent of [05](phase-05-special-cards.md).

## Goals

- The cards that change dice: the four Training cards, the three cards that give an extra die, and the three contractors that act at the start of the next work phase, with their rules and UI together.

## Feature scope

- **In:** Dojo (flip an unplaced die to 7 − its value), Fitness Center (−1, not on a 1), Gymnasium (+1, not on a 6), Temp Agency (reroll 1 or more unplaced dice), each for 1 energy; Golem (X energy → an extra die of value X), Robot (1 metal → roll an extra die), Mega Factory (X=X=X → 2 goods and an extra die of any value); extra dice are white and discarded at the end of the round; Foreman (2 energy: choose up to 4 dice values instead of rolling, roll the rest), Hired Hands (3 energy: roll 2 extra dice), Specialist (an extra die of any value at any time in the work phase), as effects waiting for the work phase; the contractor deck grows to 14 cards.
- **Out:** Scrap Yard, Solar Array, Laboratory, Black Market, Replicator, Engineer (05).

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review.

**Rules**

- [ ] 1. **M** Training: `activate` for Dojo, Fitness Center, Gymnasium (one unplaced die) and Temp Agency (a set of unplaced dice, seeded reroll); their limits and reason codes.
- [ ] 2. **M** Extra dice: Golem, Robot and Mega Factory's die; white dice in the player's state, usable like their own, removed at the end of the round.
- [ ] 3. **M** Contractors with a waiting effect: Foreman, Hired Hands, Specialist added to `CONTRACTORS_IN_PLAY`; the effect kept on the player until their work phase; Foreman's `choose-dice` move before the roll; Specialist's `take-extra-die` move at any time in that work phase.

**Client**

- [ ] 4. **M** Training from the dice tray: pick the Training card, then the die (or the dice for Temp Agency), see the new value; the card marked as used.
- [ ] 5. **M** Extra dice: white dice in the tray; a value picker for Golem (with the energy it costs), Mega Factory and Specialist; Foreman's picker before the roll.
- [ ] 6. **L** Each player's waiting contractor effect shown beside them (marketplace and opponents), until it is used.

**Final check**

- [ ] 7. **M** Write the phase's tests and run the full suite: each card and contractor legal and illegal, extra dice gone at the end of the round, the engine kit with the new cards; `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks).

## Checklist

- [ ] Four Training cards, three extra-die cards and three contractors tested
- [ ] Extra dice are discarded at the end of the round
- [ ] Random play still ends every game

## Open questions

1. **Golem's X:** any value from 1 to 6 (paying 1 to 6 energy). Assumption (to confirm).
2. **Training on extra dice:** Training cards may change an extra (white) die like the player's own, as long as it is unplaced. Assumption (to confirm).
3. **Temp Agency:** a rerolled die may be any unplaced die, extra dice included, and the 1 energy is paid once however many dice are rerolled (the rulebook says so for the player's dice). Assumption (to confirm) for extra dice.
4. **Foreman with extra dice:** the player chooses which four dice get chosen values when they have more than 4 (with Hired Hands this is not possible in the same round, since a player hires once per market phase). Assumption (to confirm).
5. **Specialist's die:** taken at any moment of that work phase, with its value chosen when it is taken; if never taken, it is lost at the end of the round. Assumption (to confirm).
6. **Mega Factory's die:** chosen when Mega Factory is activated and usable in the same work phase. Assumption (to confirm).
7. **Robot:** pay 1 metal to roll one extra die (the card shows the metal, the text says "Pay 1 metal"); once per round, like every card. Assumption (to confirm).

**Done when:** a full game with every Training card, extra-die card and the three contractors in play finishes in Playwright, and their rules are tested.

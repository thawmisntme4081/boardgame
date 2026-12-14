# Fantastic Factories 05: Special cards and the last contractor

[← Fantastic Factories epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: ✅ Done** · Effort: **medium-high**

Needs [Fantastic Factories 03](phase-03-board-and-client.md). Independent of [04](phase-04-training-and-extra-dice.md). After this phase every blueprint can be activated and the contractor deck holds all 17 cards.

## Goals

- The cards with their own effects: the three that trigger on their own (Scrap Yard, Solar Array, Laboratory), Black Market, Replicator, and the Engineer contractor, with their rules and UI together.

## Feature scope

- **In:** Scrap Yard (1 metal after building a card) and Solar Array (2 energy after building a card), once per round, not when the card itself is built; Laboratory (draw a blueprint when gaining a good, at most 1 per round); Black Market (any die + a blueprint discarded → its build cost in metal and energy, at most 4, the player's choice if it costs more; Megalith's discount ignored); Replicator (1 energy → use a marketplace blueprint's activation as if it were in the compound, dice placed on Replicator, its costs paid); Engineer (4 energy: reveal a blueprint and build it for free, revealing again while it cannot be built; the triggers above apply, still once per round).
- **Out:** solo mode (08).

## Design (approved by the user, 2026-12-14)

Draft: the "Phase 5" page of the [design canvas](https://claude.ai/artifact/QhqhLjKkrdkK8JvYszn7p1). Everything else follows the [board design of 03](phase-03-board-and-client.md#design-approved-by-the-user-2026-12-14).

- **Black Market:** put any die on the card, then click a hand card to discard. When that card's build cost is over 4, "-" and "+" split 4 between metal and energy; the strip names the card and its cost, with "Cancel" and "Take 4". A cost of 4 or less needs no split.
- **Replicator, picking:** clicking Replicator opens the marketplace row; cards that cannot be copied (Monuments, Laboratory, Scrap Yard, Solar Array) are dimmed. A strip says "Pick a card to copy for 1 energy", with "Cancel".
- **Replicator, filling:** the copied card's recipe is used on the player's own Replicator ("Copying", "Its recipe"), with dice, discards and choices as on their own card, and a strip with both costs, "Cancel" and "Activate".
- **Triggers:** they happen on their own. The card that gave something turns gray and says what it gave ("+1 metal", "+2 energy", "Drew a card"); a card drawn by Laboratory is marked "New" in the hand; opponents see the same on that building's full card.
- **Engineer:** a box shown to every player: who hired it, the revealed cards in order, those that could not be built dimmed and marked "Already built", the built one "Built for free", what the triggers gave, and "Close".

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review.

**Rules**

- [x] 1. **M** Triggers: a hook in `build` (Scrap Yard, Solar Array) and in every gain of goods (Laboratory), each once per round, never for the card that was just built; the triggers happen on their own (no move).
- [x] 2. **M** Black Market: the discarded blueprint's full cost, capped at 4, with the player's split in the move when it costs more.
- [x] 3. **M** Replicator: `activate` naming a marketplace position, then the copied card's own dice, costs and choices; no Monuments, Laboratory, Scrap Yard or Solar Array; a kind the player has already built is allowed.
- [x] 4. **M** Engineer: added to `CONTRACTORS_IN_PLAY` (now all 17); its additional cost, the reveal-and-build loop, the build triggers in the market phase.

**Client**

- [x] 5. **M** What the triggers gave, shown on the card that gave it (and to the others), the Laboratory draw in the hand.
- [x] 6. **M** Black Market's split picker; Replicator: pick a marketplace blueprint, then put dice on it as on your own card.
- [x] 7. **L** Engineer: the revealed cards (and those discarded because they could not be built) shown to every player, then the built card in the compound.

**Final check**

- [x] 8. **M** Write the phase's tests and run the full suite: each card legal and illegal, the once-per-round limits, Engineer's loop, the engine kit with the full decks; `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks).

## Checklist

- [x] Every blueprint can be activated; the contractor deck has all 17 cards
- [x] The three triggers fire once per round at most, and never on their own build
- [x] Random play with the full decks ends every game

## Settled with the user (2026-12-14)

- **Replicator and Monuments:** a Monument in the marketplace cannot be copied (it has no activation).
- **Replicator and the cards that trigger on their own** (Laboratory, Scrap Yard, Solar Array): they cannot be copied (they have no activation to use).
- **Replicator and a copied card's limit:** each player's Replicator may copy the same marketplace card; the copy counts as Replicator's one activation of the round.
- **Replicator and cards already built:** Replicator may copy a marketplace blueprint of a kind the player has already built (the rulebook does not forbid it).
- **Laboratory:** at most 1 card per round (one copy per name, so it cannot be built twice). It draws after the good is gained, also when the good comes from Replicator or a copied card.
- **Laboratory card text:** the card's "Max 1 card per turn" and the appendix's "per round" mean the same thing (one work phase).
- **Engineer's free build:** "for free" means no resource cost **and** no tool discard.
- **Engineer and Megalith:** a revealed Megalith is built at no cost when the player has none yet, and is discarded (reveal again) when they have one.
- **Engineer's discarded reveals:** they go to the blueprint discard pile, and all reveals are shown to every player.
- **Black Market's die:** any die, its value ignored. Black Market's discarded card is not a "draw" and does not trigger anything.
- **Replicator copying a Replicator:** a Replicator in the marketplace cannot be copied (it has no activation of its own; the copy would only cost 1 more energy for the same effect).
- **Engineer when the deck runs out:** the cards revealed and not built are held aside until the loop ends, then discarded, so a deck made again from the discard pile never shows them twice (otherwise the loop might never end); with the deck and the discard pile both empty, nothing is built (the 4 energy and the tool card are still spent).
- **Laboratory with nothing to draw** (deck and discard pile empty): it draws nothing and still counts as used that round.

## Open questions

None.

**Done when:** a full game with every card and contractor in the decks finishes in Playwright, and every card's rules are tested. ✅ Verified 2026-12-14 (rules tests and the engine kit with the full decks; Playwright, Desktop Chrome: the new cards and the Engineer from a prepared position to the final scores).

# Fantastic Factories 05: Special cards and the last contractor

[← Fantastic Factories epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: ⏳ Not started** · Effort: **medium-high**

Needs [Fantastic Factories 03](phase-03-board-and-client.md). Independent of [04](phase-04-training-and-extra-dice.md). After this phase every blueprint can be activated and the contractor deck holds all 17 cards.

## Goals

- The cards with their own effects: the three that trigger on their own (Scrap Yard, Solar Array, Laboratory), Black Market, Replicator, and the Engineer contractor, with their rules and UI together.

## Feature scope

- **In:** Scrap Yard (1 metal after building a card) and Solar Array (2 energy after building a card), once per round, not when the card itself is built; Laboratory (draw a blueprint when gaining a good, at most 1 per round); Black Market (any die + a blueprint discarded → its build cost in metal and energy, at most 4, the player's choice if it costs more; Megalith's discount ignored); Replicator (1 energy → use a marketplace blueprint's activation as if it were in the compound, dice placed on Replicator, its costs paid); Engineer (4 energy: reveal a blueprint and build it for free, revealing again while it cannot be built; the triggers above apply, still once per round).
- **Out:** solo mode (08).

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review.

**Rules**

- [ ] 1. **M** Triggers: a hook in `build` (Scrap Yard, Solar Array) and in every gain of goods (Laboratory), each once per round, never for the card that was just built; the triggers happen on their own (no move).
- [ ] 2. **M** Black Market: the discarded blueprint's full cost, capped at 4, with the player's split in the move when it costs more.
- [ ] 3. **M** Replicator: `activate` naming a marketplace position, then the copied card's own dice, costs and choices; which cards may be copied, per the open question.
- [ ] 4. **M** Engineer: added to `CONTRACTORS_IN_PLAY` (now all 17); its additional cost, the reveal-and-build loop, the build triggers in the market phase.

**Client**

- [ ] 5. **M** What the triggers gave, shown on the card that gave it (and to the others), the Laboratory draw in the hand.
- [ ] 6. **M** Black Market's split picker; Replicator: pick a marketplace blueprint, then put dice on it as on your own card.
- [ ] 7. **L** Engineer: the revealed cards (and those discarded because they could not be built) shown to every player, then the built card in the compound.

**Final check**

- [ ] 8. **M** Write the phase's tests and run the full suite: each card legal and illegal, the once-per-round limits, Engineer's loop, the engine kit with the full decks; `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks).

## Checklist

- [ ] Every blueprint can be activated; the contractor deck has all 17 cards
- [ ] The three triggers fire once per round at most, and never on their own build
- [ ] Random play with the full decks ends every game

## Open questions

1. **Replicator and Monuments:** a Monument in the marketplace cannot be copied (it has no activation). Assumption (to confirm).
2. **Replicator and the cards that trigger on their own** (Laboratory, Scrap Yard, Solar Array): can they be copied, and what would that mean? Assumption (to confirm): they cannot (they have no activation to use).
3. **Replicator and a copied card's limit:** each player's Replicator may copy the same marketplace card; the copy counts as Replicator's one activation of the round. Assumption (to confirm).
4. **Laboratory with two copies built:** impossible (one copy per name), so at most 1 card per round. Laboratory draws after the good is gained, also when the good comes from Replicator or a copied card. Assumption (to confirm).
5. **Laboratory card text:** the card says "Max 1 card per turn", the appendix "per round"; read as the same thing (one work phase). Assumption (to confirm).
6. **Engineer's free build:** "for free" means no resource cost **and** no tool discard. Assumption (to confirm).
7. **Engineer and Megalith:** a revealed Megalith is built at no cost when the player has none yet, and is discarded (reveal again) when they have one. Assumption (to confirm).
8. **Engineer's discarded reveals:** they go to the blueprint discard pile, and all reveals are shown to every player. Assumption (to confirm).
9. **Black Market's die:** any die, its value ignored. Black Market's discarded card is not a "draw" and does not trigger anything. Assumption (to confirm).

**Done when:** a full game with every card and contractor in the decks finishes in Playwright, and every card's rules are tested.

# Fantastic Factories 03: Board and client

[← Fantastic Factories epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: ⏳ Not started** · Effort: **high**

Needs [Fantastic Factories 02](phase-02-walking-skeleton.md) and the epic's [product decisions](EPIC.md#product-decisions). Custom components (Tailwind + SVG) for the cards, dice and boards; shadcn only for dialogs, toasts, popovers.

## Goals

- The real board replacing the skeleton: a player's Headquarters, dice, hand and compound, the shared marketplace and the other players, acting by tapping dice and cards, on desktop only.

## Feature scope

- **In:** every card drawn in SVG from its data (banner by type, name, tool, cost, prestige, worker slots, recipe in symbols, copies), no pictures from the rulebook; the symbols (metal, energy, goods, prestige, blueprint, contractor, the four tools, die faces, X conditions); the dice tray; the Headquarters board; the marketplace with its tool tokens, deck counts and refresh; the hand and building; the compound with activation (dice on slots, choices, "activated" mark, goods on the card); the other players; the round and phase status, the market turn, the "final round" banner; "Done" and the end-of-round discard; the game-over dialog with the ranking and "Play again"; server error codes as toasts (`errorText`).
- **Out:** controls for the cards of 04 and 05; lobby options and history (06); translations beyond English (07).

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review.

**Drawing**

- [ ] 1. **M** Symbols in SVG: metal, energy, goods (1 and 2), prestige, blueprint, contractor, the four tools, die faces 1–6, "X", "X=X", "?", "+1" / "−1", the arrow.
- [ ] 2. **M** `BlueprintCard` and `ContractorCard` drawn from the card data (any size, a compact form for the compound and the opponents); a test that all 32 blueprint kinds and 8 contractor kinds render.
- [ ] 3. **L** Dice in each player's color (white for extra dice), placed and unplaced states.

**Playing**

- [ ] 4. **M** Headquarters board: three floors with three slots, the values each floor accepts, the matching bonus shown as it happens; tap a die then a slot (legal slots highlighted with `canActInView`).
- [ ] 5. **M** Marketplace: 4 blueprints, 4 contractors with their tool tokens, deck counts, discard piles that open to show every card; on your market turn take a blueprint or hire (the blueprints of the right tool highlighted, then the opponent to pick when needed), refresh a row (pay metal or energy).
- [ ] 6. **M** Hand and building: select a card, see the blueprints of the same tool to discard and the cost; build; cards you cannot build marked.
- [ ] 7. **M** Compound: built cards grouped by type, activation by putting dice on a card's slots then confirming (choices for Manufactory and Harvester; discards for Incinerator, Refinery, Recycling Plant, Trash Compactor), the "activated" mark, goods on the card that made them.
- [ ] 8. **M** Other players: name, compound (compact), resources, goods, hand count, placed dice, done or not; shown live.
- [ ] 9. **L** Status: round, phase, first player, whose market turn, who is still working, the "final round" banner once the end is triggered.
- [ ] 10. **M** "Done" (a warning when dice are left unplaced) and the end-of-round discard prompt (choose resources and cards down to 12 and 10).

**Layout and end**

- [ ] 11. **M** Desktop layout only (one centered container); the board fits without page scroll.
- [ ] 12. **L** Game-over dialog: ranking, each player's goods and prestige, the tie breaks used, "Play again"; `errorText` for the game's reason codes.
- [ ] 13. **M** Playwright on the real board: three players play a round on Desktop Chrome, from a prepared position.

**Final check**

- [ ] 14. **M** Write the phase's tests and run the full suite: `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks).

## Checklist

- [ ] Every card kind drawn from its data, no rulebook pictures
- [ ] Every action of 01 reachable from the board, legal targets highlighted
- [ ] Desktop layout checked
- [ ] Game over shows the ranking and offers "Play again"

## Settled with the user (2026-12-14)

- The tools are named by their colors (blue, green, orange, pink), as in [phase 01](phase-01-rules-core.md#settled-with-the-user-2026-12-14).

## Open questions

None.

**Done when:** three browsers play a full game on the real board on desktop, from the first market turn to the game-over dialog, with the cards of 01.

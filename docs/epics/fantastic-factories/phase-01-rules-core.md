# Fantastic Factories 01: Rules core

[← Fantastic Factories epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: ✅ Done** · Effort: **high**

Needs the [Platform epic](../platform/EPIC.md) and the epic's [product decisions](EPIC.md#product-decisions). Copy the layout of `games/pandemic/rules`. No UI in this phase. Rules reference: [`fantastic-factories-rules.md`](../../reference/fantastic-factories-rules.md).

## Goals

- The base game for 2–5 players as pure functions in `games/fantastic-factories/rules`, and its `GameDefinition` passing the engine test kit: a full game (market phase, work phase, end of round, game end, scoring) is playable through moves with the cards written so far.

## Feature scope

- **In:** the data of all 32 blueprint kinds (74 cards) and all 8 contractor kinds (17 cards); seeded setup (decks, hands, resources, marketplace, tool order, first player); the market phase (gain a blueprint, refresh a row, hire a contractor) with Architect, Electrician, Miner and Investor; the work phase: the roll, the Headquarters (Research, Generate, Mine, matching bonus), building (tool discard, cost, one copy per name, Beacon's and Megalith's rules), activating the plain recipe cards (all Production and Utility cards except Mega Factory and Black Market), "done", the end-of-round discard to 12 resources and 10 cards; the first player token; the end trigger and the extra round; scoring and tie breaks as a competitive `outcome`; views that hide hands, deck order and the seed; the engine kit and random play; `canActInView` for the client.
- **Out:** Training cards, Golem, Robot, Mega Factory, Foreman, Hired Hands, Specialist (04); Scrap Yard, Solar Array, Laboratory, Black Market, Replicator, Engineer (05); lobby options beyond the number of players and the first-player choice (06); solo mode (08); any UI (02, 03).
- **Cards not written yet:** the blueprints of 04 and 05 stay in the deck (they can be drafted, paid with and built for their prestige, but not activated); the contractor deck holds only Architect, Electrician, Miner and Investor (9 cards) until 04 and 05 add theirs. This is a development step, not a rule.

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review.

**Package and data**

- [x] 1. **L** Scaffold `games/fantastic-factories/rules` (`@factories/rules`, package.json, tsconfig, Vitest project, workspace entry); no dependency on the server or the web packages.
- [x] 2. **M** `cards.ts`: the 32 blueprint kinds (id, type, tool, metal and energy cost, prestige, copies, recipe as data, "more than one may be built", "only one" for Megalith) from the reference's table; the totals (74 cards; 25 / 14 / 10 / 13 / 12 by type; 18 / 18 / 19 / 19 by tool) as a check; read from the rulebook's pictures, then checked by the user against the physical cards.
- [x] 3. **L** `contractors.ts`: the 8 contractor kinds (copies, additional cost, effect id); `CONTRACTORS_IN_PLAY` (the ones written so far) that builds the contractor deck.
- [x] 4. **L** `types.ts`: `GameState` (seats in table order, phase `market` / `work` / `over`, round, first player, market turn, both decks and discard piles, the marketplace rows and the tool order, per player: hand, compound with each card's state this round, metal, energy, goods, dice with value and place, done; the end trigger and the extra round), card instance ids, `SeatId` (`p1`–`p5`).
- [x] 5. **M** `setup.ts`: `createGame({ seats, seed, firstPlayer? })` with `nextRandom` from `@platform/engine`: both decks shuffled, 4 blueprints per hand, 1 metal and 2 energy, 4 dice each, marketplace of 4 + 4, a seeded tool order; `drawBlueprint` / `drawContractor` that reshuffle the discard pile when a deck is empty.

**Market phase**

- [x] 6. **M** `market.ts`: the market turn in table order from the first player: `take-blueprint` (a marketplace position; refill), `refresh-row` (blueprints or contractors, 1 metal or 1 energy, once per turn, before the choice), reason codes (`not-your-turn`, `already-refreshed`, `cannot-pay`, …); the work phase starts after the last market turn.
- [x] 7. **M** `hire` (a contractor position and the blueprint to discard, whose tool must match that position's tool; additional cost; the effect; the contractor discarded, the row refilled) with Architect, Electrician and Miner (the opponent named in the move, automatic with two players) and Investor (reveal, gain exactly the full build cost, discard).

**Work phase**

- [x] 8. **M** `work.ts`: everyone's dice rolled when the work phase starts (seeded); `place-hq` (a die, a floor): Research draws 1, Generate (1–3) gives energy equal to the value, Mine (4–6) gives 1 metal; three slots per floor; the matching bonus (+1 for a matching die, +2 in all when the floor's three dice match).
- [x] 9. **M** `build.ts`: `build` (a card in hand, another card of the same tool to discard, its cost paid), one copy per name except Beacon and Obelisk, Megalith's discount (1 metal less per Monument already in the compound) and its "only one", Beacon's prestige by build order (2, 3, 4, 5).
- [x] 10. **M** `recipes.ts`: one recipe engine for the card data: dice conditions (one die of given values, any die, X=X, X=X=X, three consecutive values, three dice summing to 14+), costs (energy, metal, X-dependent amounts, blueprints discarded), gains (goods, metal, energy, blueprints drawn), a choice of gains; `activate` (the card, the dice, the blueprints to discard, the chosen gain), once per card per round, placed dice stay on the card; cards with no recipe yet refused (`not-available-yet`).
- [x] 11. **M** The Production recipes: Aluminum Factory, Assembly Line, Battery Factory, Biolab, Concrete Plant, Fulfillment Center, Manufactory, Nuclear Plant, Recycling Plant, Trash Compactor, Warehouse.
- [x] 12. **L** The Utility recipes: Foundry, Harvester, Incinerator, Motherlode, Power Plant, Refinery.
- [x] 13. **M** `endRound.ts`: `done` (a seat ends its work phase; a `discard` choice of resources and cards when over 12 / 10, as part of `done`), the end of the work phase once every seat is done, the first player token to the next seat, the next market phase.
- [x] 14. **L** `outcome.ts`: the end trigger (12 goods or 10 cards in a compound) and the one extra round; the final score (goods + prestige), tie breaks (metal, energy, blueprints in hand) and shared places, as `{ kind: 'competitive', ranking, scores }`.

**Engine adapter**

- [x] 15. **M** `definition.ts`: `meta` (seats `p1`–`p5`, 2–5 players, `competitive`, `leave: 'hold'`), `configSchema` (`players`), `moveSchema`, `setup` with a waiting table until the chosen number is seated (copy Pandemic's `table.ts`), `actors` (the market seat as `turn`; every seat not done as `simultaneous`, `committed` = done; no discard prompt: what is owed is part of "Done"), `validate`, `apply`, `started`, `outcome`.
- [x] 16. **M** `views.ts`: `viewFor(state, viewer)`: the viewer's own hand; each other hand as a count; decks as counts; both discard piles in full; every compound, die, resource and good open (others\' moves are shown live); no deck order, no seed.
- [x] 17. **M** `definition.test.ts` running the engine kit (`checkGame`, `checkReplay`) for 2, 3, 4 and 5 seats; `random-play.ts` (an agent that prefers useful moves, so games end) and the `random-play` script.
- [x] 18. **L** `canActInView(view, seat, move)` (the same checks on a view, for the client's highlights) and `legalMoves` for the agent; update the reference's "Files" table.

**Final check**

- [x] 19. **M** Write the phase's tests and run the full suite: card data totals, setup per player count, every market move, the Headquarters and the matching bonus (the rulebook's three examples, page 6), building (tool, cost, duplicates, Megalith, Beacon), each recipe card legal and illegal, the end of round and the discard, the end trigger and the extra round, scoring and every tie break, views without hidden data; then `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks).

## Checklist

- [x] Card data matches the appendix (74 blueprints, 17 contractors) and the user has checked it against the cards
- [x] Every market move, Headquarters floor, build rule and recipe card tested, legal and illegal cases
- [x] End trigger, extra round, scoring and tie breaks tested
- [x] Engine kit passes for 2–5 seats; 1000 random games end without an error
- [x] View tests: no other hand, no deck order, no seed
- [x] Rules built as settled with the user (below)

## Settled with the user (2026-12-14)

**Card data**

- The costs, tools and prestige are the ones in the reference, read from the rulebook pictures (pages 10–12).

**Table and setup**

- The first player is drawn at random (the seeded draw). The rulebook gives the token to "the player who used a tool most recently", which does not work online.
- "Clockwise" is the seat order `p1`, `p2`, … in which players joined.
- The tools are named by color: blue, green, orange, pink.

**Open information**

- Both discard piles are open to everyone: every card in them, for both decks.
- Every player's dice values are open to everyone, as at the table.

**Decks and the market phase**

- A draw that finds both the deck and its discard pile empty gives nothing, and the marketplace space stays empty.
- A player who can take no blueprint (an empty marketplace row) and hire no contractor passes.
- A refresh puts the 4 discarded cards on that deck's discard pile, and the player who refreshed must still take or hire afterwards.
- Architect, Electrician and Miner ("pick an opponent"): the hiring player names the opponent in the same move.

**Headquarters**

- At most three workers per floor.
- The matching bonus is +1 when the floor holds two dice of the same value and +2 when all three match, whatever the order of placement (2, 3, 2 gives +1; 2, 2, 3 gives +1).
- The bonus applies on Research too: dice match by face value even though the value does not matter for the draw (the purple example, page 6, gives 4 blueprints for 3, 6, 3).

**Work phase and building**

- Cards are built and activated only in the work phase (Engineer, phase 05, excepted), never in the market phase.
- A player may press "Done" with dice left unplaced (a die may have no legal place once the floors are full); those dice are simply not used.
- A second copy of a card already built may stay in hand and be discarded to pay a tool cost, but it cannot be built.
- Megalith's discount counts the Monuments already in the compound when Megalith is built; its metal cost never goes below 0.

**End of round**

- The 12-resource and 10-card limits apply only at the end of the work phase, never during the round.
- The player chooses which resources and which cards to discard, as part of "Done".

**Game end**

- Goods are never spent in the base game, so "manufactured 12 goods" means the goods a player holds.
- Reaching 12 goods or 10 cards again during the extra round changes nothing; the game ends after it.

## Open questions

None.

**Done when:** `definition.test.ts` passes the engine kit for 2–5 seats, random games reach the end trigger and a ranking, and nothing outside `games/fantastic-factories` changed except the workspace config. ✅ Verified: `definition.test.ts` runs the engine kit for 2–5 seats, 1000 random games end with a ranking (`random.test.ts`), and outside the package only the workspace config and docs changed.

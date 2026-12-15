# Bomb Busters 01: Rules core

[← Bomb Busters epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: 🚧 In progress (tasks 1-13 and 15 done; 14 partly; 16 after the review)** · Effort: **high**

Needs the [Platform epic](../platform/EPIC.md). Uses the epic's settled [product decisions](EPIC.md#product-decisions) 6 (a held seat) and 14 (packages). Copy the layout of `games/fantastic-factories/rules` (and its waiting table, `table.ts`). No UI in this phase. Rules reference: [`bomb-busters-rules.md`](../../reference/bomb-busters-rules.md).

## Goals

- The base rules for 2-5 players as pure functions in `games/bomb-busters/rules`, and its `GameDefinition` passing the engine test kit: a mission is playable through moves from the deal to success or explosion.

## Feature scope

- **In:** the 70 wire tiles; the mission data format, with each training mission's setup and special rules added as the user provides it (Q18); seeded setup for 2-5 players (Captain, stands per player count, red and yellow wires drawn with their markers, "1 out of 2" / "1 out of 3" / "2 out of 3" with the tile set aside, the deal, sorting each stand); the setup Info tokens from the Captain clockwise; the turn order with skipped players; Dual Cut, Solo Cut, Reveal Your Red Wires; yellow and red wires; Info tokens on failed cuts; Validation tokens; the detonator dial and the skull; success and failure as a `coop` outcome; views that hide every uncut wire from everyone but its owner, the set-aside tiles and the seed; the engine kit with per-viewer leak checks; random play; `canActInView`.
- **Out:** the Double Detector (04); Equipment cards (05); the lobby's mission choice, the Captain's rotation across missions, the Flight Log (06); any UI (02, 03); missions 9 and later (08+).
- **Mission data arrives one mission at a time** (settled, see below). This phase is not blocked on it: it builds the format and the generic rules with a development mission (all 48 blue wires, 1 red, 2 yellow), marked as development data, not a rule, and adds each training mission that has arrived by then (its data, and any special rule it brings, with a test). Missions that arrive later are added the same way, in whichever phase is running. Nobody has a Double Detector before 04 and no Equipment card is on the board before 05.

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review.

**Package and data**

- [x] 1. **L** Scaffold `games/bomb-busters/rules` (`@bomb-busters/rules`, package.json, tsconfig, Vitest project, workspace entry); no dependency on the server or the web packages.
- [x] 2. **L** `wires.ts`: the 70 tiles (48 blue "1"-"12", 4 of each; 11 red "1.5"-"11.5"; 11 yellow "1.1"-"11.1"), each with its sort key and its play value (a number, `'yellow'` or `'red'`); the totals as a check.
- [x] 3. **M** `missions.ts`: the mission data format (blue values used, red and yellow counts with the "x out of y" forms, the 2-player changes, Equipment on the board or none, the mission's special rules, the success and failure texts) and the development mission. Each training mission is added when the user gives it (Q18), with its special rules if the generic rules do not cover them; the missions added so far are listed in the reference.
- [x] 4. **M** `types.ts`: `SeatId` (`p1`-`p5`), `GameState` (seats in table order, Captain, phase `info` / `playing` / `over`, turn seat, each seat's stands as ordered lists of slots (tile, cut or not, Info token), the board's markers (value, red or yellow, blank or "?"), Validation tokens, the dial's section, the set-aside tiles, the RNG, the last action, the outcome reason), positional wire ids (`p2:1:4` = seat, stand, position) that never name the tile.

**Setup**

- [x] 5. **M** `setup.ts`: `createGame({ seats, mission, seed, captain? })` with `nextRandom` from `@platform/engine`: the Captain drawn at random (seeded) unless given; stands per player count (2: two each; 3: two for the Captain, one for the others; 4-5: one each); red and yellow wires drawn at random, their markers blank side up; the "x out of y" forms (reveal y, "?" markers on their values, x shuffled in, the rest set aside unrevealed); everything shuffled and dealt one tile at a time from the Captain's first stand, clockwise (the first stands get one more); each stand sorted by the tiles' sort keys; the dial on the player count's section (sections: 5, 4, 3, 2, empty, skull).
- [x] 6. **L** `info.ts`: the setup Info tokens: `place-info` (one of the player's own blue wires; the token shows its value), one per player even with two stands, in turn from the Captain in seat order; no yellow token; a player with no blue wire places none; play starts with the Captain after the last token.

**Actions**

- [x] 7. **M** `dualCut.ts`: `dual-cut` (the teammate's wire, the value named: a number or `'yellow'`, and the player's own wire to cut on success). Checks with reason codes (`not-your-turn`, `not-a-teammate`, `already-cut`, `value-not-in-hand`, `cannot-name-red`, …); a wire with an Info token may be pointed at. Success: both wires cut at their positions. Failure: a red wire explodes the bomb; a blue or yellow wire moves the dial 1 section and gets an Info token with its real value (a yellow token for a yellow wire), unless the dial reaches the skull: then the mission ends at once with no token.
- [x] 8. **L** `soloCut.ts`: `solo-cut` (a value): allowed only when every remaining wire of that value is in the player's hand (both stands); cuts all of them (2 or 4; never 2 of 4); yellow: the player holds every remaining yellow wire, whether 1, 2 or 3.
- [x] 9. **L** `revealRed.ts`: `reveal-red`, allowed only when every uncut wire in the player's hand is red; they are revealed (not cut, no explosion).
- [x] 10. **M** `turns.ts`: the next turn in seat order, skipping players whose stands are empty and players with no allowed action; Validation tokens when the 4th wire of a value is cut; success when every stand is empty; failure with its reason (`red-wire`, `detonator`).

**Engine adapter**

- [x] 11. **M** `definition.ts`: `meta` (seats `p1`-`p5`, 2-5 players, `coop`, `leave: 'hold'`), `configSchema` (`players`, `mission`), `moveSchema`, `setup` with a waiting table until the chosen number is seated (as Fantastic Factories), `actors` (the seat placing its setup token, then the turn seat, as `turn`), `validate`, `apply`, `started` (true once the wires are dealt), `outcome` (`{ kind: 'coop', won, reasons }`).
- [x] 12. **M** `views.ts`: `viewFor(state, viewer)`: the viewer's own stands with every value; each teammate's stands as slots (hidden, cut with its value, or with an Info token), never an uncut value while the mission goes on (every wire may be shown once it is over); the board's markers, Validation tokens, dial, the turn, the last action (who, which wire, the value named, the result); no set-aside tile, no seed; a spectator sees no hand.
- [x] 13. **M** `moves.ts` (`BombBustersMove`, `checkMove` / `applyMove`, `canActInView` on a view, for the client's highlights) and `legal.ts` (`legalMoves` of a seat, on a state or a view).
- [x] 14. **M** `definition.test.ts` running the engine kit (`checkGame`, `checkReplay`) for 2, 3, 4 and 5 seats, with `findLeaks` per viewer (no teammate's uncut value during play, no set-aside tile, no tile identity in a wire id); `random-play.ts` (an agent that prefers Solo Cut and Reveal Red when allowed, then Dual Cuts that its own view makes likely, then a guess) and the `random-play` script. *Done: `definition.test.ts` runs the kit for 2-5 seats with per-viewer leak checks; `random-play` ran 2000 missions without an error.*
- [x] 15. **L** Update the reference's "Files" table.

**Final check**

- [x] 16. **M** Write the phase's tests and run the full suite: tile totals; setup for each player count (stands, tile counts per stand and the deal order, sorting, the "x out of y" forms and their markers, the dial's start); the setup tokens (order, blue only, one per player); each action legal and illegal; yellow (1, 2 and 3 left) and red wires; Info tokens; the dial (the Nth mistake explodes with N players, no token at the skull); Validation tokens; skipped players; success and both failures; each training mission added so far; views without hidden data; then `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks). *Done; `pnpm e2e` not run: this phase has no client yet.*

## Checklist

- [x] Tile data matches the rulebook (70 tiles); every mission added matches the user's card (70 tiles tested; training missions 1-5 added and tested: wires, red and yellow pools, "2 out of 3" (mission 5), the "2 players" lines, the engine kit; their Equipment is data only until 05)
- [x] Every action tested, legal and illegal, for one and two stands
- [x] Dial, skull, red wire, success and skipped players tested
- [x] Engine kit passes for 2-5 seats; 1000 random games end without an error
- [x] Leak tests per viewer: no teammate's uncut value, no set-aside tile, no seed
- [x] Rules built as settled with the user (below)

## Settled with the user (2026-12-15)

- **The detonator dial (Q1):** clockwise, the 5-bunny section, then 4, 3, 2, one empty section, and the skull (from the user's photo of the board). The needle starts on the section for the player count and moves 1 section per failed cut, so with N players the Nth mistake explodes: with 2 players it starts on "2", the 1st mistake moves it to the empty section, the 2nd loses the mission at once.
- **Info tokens (Q5):** unlimited online; a token is always placed.
- **The deal (Q6):** one tile at a time from the Captain's first stand, clockwise; the first stands get one more when the tiles do not divide evenly.
- **The deal with two stands (Q22):** one tile at a time to every player's first stand, from the Captain clockwise, then to every second stand, each round starting with the Captain again; so the Captain's stands get the extra tiles first, then clockwise.
- **Naming red (Q7):** a Dual Cut may not name "red"; red wires leave a hand only through Reveal Your Red Wires.
- **A wire with an Info token (Q8):** a Dual Cut may point at it.
- **Solo Cut (Q9):** it cuts every remaining wire of the value (2 or 4); a player holding all 4 cannot cut only 2.
- **Yellow Solo Cut (Q10):** allowed when the player holds all the remaining yellow wires, whether 1, 2 or 3 (with 3 split 2 + 1, a player Dual Cuts two first and the holder of the last one Solo Cuts it); yellow counts are normally even.
- **No legal action (Q13):** the player is skipped, like a player with an empty stand.
- **Clockwise and "to the left" (Q14):** the seat order `p1`, `p2`, … in which players joined; the Captain passes to the next seat in that order.
- **No blue wire at setup (Q15):** that player places no setup Info token.
- **The active player's own wire (Q16):** the active player chooses which of their identical wires is cut and names it in the `dual-cut` move (used only on success; nothing about it is shown on failure).
- **The skull (Q17):** when the needle reaches the skull the mission ends at once and no Info token is placed; the end screen may reveal every wire.
- **Missions (Q18, the way of working):** every mission has its own setup and its own special rules; the user gives them one mission at a time, and each is added when it arrives. This phase does not wait for all eight.
- **Mission 3's Equipment replacement:** a drawn Equipment card 2 (Walkie-Talkies) or 12 (Label =) is discarded and replaced on mission 3 only; from mission 4 on the cards are dealt at random, as many as players, with no card replaced unless the mission's card says so (recorded as data in `missions.ts`; dealt in phase 05).

## Open questions

- **Q18. Training mission data (needed from the cards, one mission at a time).** Missions 1-5 are given (2026-12-15) and added as `m1`-`m5` (see the reference's "Missions added"); their success and failure texts are not given yet, nor mission 5's back (its special rules, if any); mission 5's blue wires (all 48) and Equipment (one per player, none replaced) are inferred from mission 4, not printed on its card. Still needed for missions 6-8: the blue values used, the red and yellow counts and their "x out of y" forms (and any pool the tiles are drawn from), the "2 players" line, whether Equipment cards are on the board, the special rules on the back, and the success and failure texts; and the success and failure texts of missions 1-5. Not blocking this phase: missions missing at its end are added later.

**Done when:** `definition.test.ts` passes the engine kit for 2-5 seats with the per-viewer leak checks, random games reach success and both failures, every training mission given so far plays, and nothing outside `games/bomb-busters` changed except the workspace config.

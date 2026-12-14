# Epic: Fantastic Factories

[← Master plan](../../PLAN.md) · **Status: 🚧 In progress (01 rules core done; next 02)** · Effort: **high overall; every task low or medium**

## Goal

Fantastic Factories on the platform: 2–5 players race to build the most efficient set of factories. Each round, players take turns drafting one card from a shared marketplace (a blueprint, or a contractor they hire), then everyone rolls their own dice **at the same time**, places them as workers on their Headquarters and on the cards in their compound, builds blueprints from their hand and manufactures goods. The game ends one round after a player reaches 12 goods or 10 buildings; goods plus prestige wins. The rulebook also has a solo mode against an automated opponent, "The Machine" (phase 08, only if wanted).

The rules reference, written from the rulebook, is [`docs/reference/fantastic-factories-rules.md`](../../reference/fantastic-factories-rules.md).

**What it adds to the platform:**

- **The first competitive game**: an `outcome` of kind `competitive` (a ranking with scores and shared places on a tie), shown at game over and saved in the match log. Sky Team and Pandemic are both cooperative.
- **Up to 5 seats** (Pandemic stops at 4).
- **A long simultaneous phase**: in the work phase every player makes many moves at once (place a die, build, activate a card, draw from the shared deck), each seat ending with its own "done" (`simultaneous` actors, `committed` = done). Isle of Skye's secret pricing is one commit per seat; here the moves of several seats interleave, and the server's order decides who draws which card from the shared deck.
- **Hidden information**: each hand, the order of both decks, the seed. Dice are open at the table.
- **Optional, phase 08: one player against a non-seat opponent** (a 1-seat room, and an outcome where the player wins or loses against The Machine).

**Licensing:** a published, trademarked game (Metafactory Games). Fine for the private, invite-only site; a public site needs the publisher's permission or an original game. The cards are drawn in SVG from their data (as Pandemic 08 did). We do not use the rulebook's pictures (see the [product decisions](#product-decisions)).

**Epic done when:** 2–5 players finish a game on desktop, with every blueprint and contractor in play and all rules tested (phases 01–07). Solo mode (08) is on hold, for later.

## Phases

**How the phases are cut** (the [game epic template](../../PLAN.md#game-epic-template)): rules core first, then a walking skeleton (the platform's first competitive game with 5 seats, plus a plain client, so three players finish a basic game early), then features as slices with their rules and UI together. Until phase 05, the blueprints whose card effect is not written yet stay in the deck: they can be drafted, discarded to pay a tool cost and built (their prestige counts), but they cannot be activated yet. The contractor deck holds only the contractors written so far (9 cards after 01, 14 after 04, all 17 after 05). A phase may be large; each of its tasks is **low or medium** effort (about one sitting).

| # | Phase | Status | Effort | Tasks |
| --- | --- | --- | --- | --- |
| 01 | [Rules core](phase-01-rules-core.md): card data, setup, market phase, Headquarters, building, the plain recipe cards and monuments, four contractors, end of round, game end, scoring, `GameDefinition`, engine kit | ✅ Done | High | 19 |
| 02 | [Platform changes and walking skeleton](phase-02-walking-skeleton.md): 5 seats, the first competitive outcome, a simultaneous phase with many moves per seat, a plain client; 3 players finish a basic game | ⏳ Not started | Medium-high | 11 |
| 03 | [Board and client](phase-03-board-and-client.md): drawn cards, dice tray, Headquarters, marketplace, hand, compound, opponents, end of round, game over | ⏳ Not started | High | 14 |
| 04 | [Training and extra dice](phase-04-training-and-extra-dice.md): Dojo, Fitness Center, Gymnasium, Temp Agency, Golem, Robot, Mega Factory; Foreman, Hired Hands, Specialist | ⏳ Not started | Medium-high | 7 |
| 05 | [Special cards and the last contractor](phase-05-special-cards.md): Scrap Yard, Solar Array, Laboratory, Black Market, Replicator; Engineer | ⏳ Not started | Medium-high | 8 |
| 06 | [Setup and variants](phase-06-setup-and-variants.md): lobby, first player, rematch, the optional learning variant; the epic's check | ⏳ Not started | Medium | 5 |
| 07 | [Translations](phase-07-translations.md): EN, VI, FR | ⏳ Not started | Medium | 5 |
| 08 | [Solo mode: The Machine](phase-08-solo-mode.md) (optional, only if wanted) | ⏸ On hold | Medium-high | 8 |

The rulebook is the spec (`docs/rulebooks/fantastic-factories.pdf`, 16 pages, kept out of git). Every unclear rule goes into the phase file's Open questions, marked "Assumption (to confirm)". The product questions are answered below.

## Order and dependencies

- Needs the [Platform epic](../platform/EPIC.md) (done) and the [Pandemic epic](../pandemic/EPIC.md) (its base game is done; it proved N seats). It comes before Isle of Skye and Twilight Struggle in the [master plan](../../PLAN.md#order).
- Phases run in order 01 → 07; 04 and 05 are independent of each other once 03 is done; 08 needs 06 (lobby options) and adds its own texts in the three languages.
- Layout (as Pandemic): `games/fantastic-factories/rules` (its `GameDefinition`, imported only as `<rules package>/definition`) and `games/fantastic-factories/client` (a `GameClientModule`, lazy chunk `assets/fantastic-factories-*.js`), registered in `packages/server/src/games.ts` and `packages/web/src/games.ts`, plus `games.fantastic-factories` in the platform texts and an `@import` / `@source` in `packages/web/src/index.css`. The packages are `@factories/rules` and `@factories/client`.
- Epic done when also: no Fantastic Factories code in the platform packages.

## Product decisions

Settled with the user (2026-12-14):

1. **Devices:** desktop only, like Pandemic: no phone or tablet layout, no iPhone or Pixel runs.
2. **Solo mode** against The Machine: later; phase 08 is on hold.
3. **Flight Log:** none for now.
4. **Languages:** EN, VI and FR.
5. **A player who leaves mid-game:** the seat is held (`meta.leave: 'hold'`).
6. **Undo:** none in the first version.
7. **Others' work phase:** shown live as it happens.
8. **Work-phase timer:** none.
9. **Card art:** drawn in SVG from the card data, no rulebook pictures.
10. **Packages:** `@factories/rules` and `@factories/client`.

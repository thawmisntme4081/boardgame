# Fantastic Factories: rules reference

[← Master plan](../PLAN.md) · [Fantastic Factories epic](../epics/fantastic-factories/EPIC.md)

Written from the rulebook `docs/rulebooks/fantastic-factories.pdf` (Metafactory Games, 16 pages, kept out of git) before any code exists. It records only what the rulebook says; card data was read from the pictures of the appendix (pages 10–13) and was confirmed by the user (2026-12-14). Every point the rulebook leaves open is listed in the phase files' Open questions, marked "Assumption (to confirm)"; a few are repeated here under "Not settled by the rulebook". The "Files" table lists the code (phase 01).

## Files (`games/fantastic-factories/rules/src`)

| File | Contents |
| --- | --- |
| `cards.ts` | The 32 blueprint kinds (`BLUEPRINTS`: name, type, tool, metal and energy cost, prestige, copies, `multiple` for Beacon and Obelisk, `monumentDiscount` for Megalith), `BEACON_PRESTIGE`, the plain recipes as data (`RECIPES`: dice condition, cost, gain; one entry per option), the powers (`POWERS`: Training cards, Golem, Robot, Mega Factory, Black Market), the cards that trigger on their own (`TRIGGERS`: Laboratory, Scrap Yard, Solar Array), `copier` for Replicator, card ids (`beacon-3`: `BLUEPRINT_IDS`, `kindOf`, `blueprintOf`), `BLUEPRINT_TOTALS` |
| `contractors.ts` | The 8 contractor kinds (`CONTRACTORS`: copies, additional energy cost, `opponent`), `CONTRACTORS_IN_PLAY` (all 8 since phase 05), `contractorDeck`, card ids (`miner-2`), `CONTRACTOR_TOTALS` |
| `types.ts` | `SeatId` (`p1`–`p5`), the rulebook's numbers, `Floor`, `Die` and `DiePlace`, `BuiltCard`, `PlayerState`, `Marketplace`, `MarketTurn`, `EngineerReveal` (`Board.engineer`, open to all), `Triggered`; `Board` (what the move checks read: a state or a view), `GameState` (with `laboratoryDraws`, hidden), `WaitingState`, `Check`, `nextSeat` |
| `setup.ts` | `createGame({ seats, seed, firstPlayer? })`, the seeded `shuffle` and `rollDie`, `drawBlueprint` / `drawContractor` (the discard pile reshuffled when a deck is empty; `null` when both are), `drawInto` |
| `market.ts` | The market phase: `take-blueprint`, `refresh-row`, `hire` (Architect, Electrician, Miner, Investor, Engineer; Foreman, Hired Hands and Specialist set the player's `waiting` effect), `pass`; `checkMarketMove`, `playMarketMove`, `hasMarketChoice` |
| `work.ts` | The work phase's start (`startWork`: every die rolled, Hired Hands' two extra dice, none yet with Foreman), the Headquarters (`place-hq`, `FLOOR_VALUES`, `matchingBonus`), `checkDie`, `checkWorking` (`choose-dice-first` while Foreman waits), `newDie` |
| `powers.ts` | The cards with a power (`CardPower` in `cards.ts`), used through `activate`: Dojo, Fitness Center, Gymnasium, Temp Agency (unplaced dice changed, extra dice included), Golem, Robot, Mega Factory (an extra white die, `Die.extra`), Black Market (`blackMarketValue`, `blackMarketSplits`, the move's `split`); `checkPower`, `usePower`, `changedValue` |
| `triggers.ts` | The cards that trigger on their own, with no move, once per round (marked `activated`, what they gave in `made`): `afterBuild` (Scrap Yard, Solar Array; never on their own build), `afterGoods` (Laboratory; its card in `laboratoryDraws`) |
| `waiting.ts` | The contractors whose effect waits for the work phase (`PlayerState.waiting`): Foreman's `choose-dice` (before any other work move), Specialist's `take-extra-die`; Hired Hands is rolled by `startWork` |
| `build.ts` | `build`: tool, cost (`buildCost`, Megalith's discount), one per name (`checkBuildable`), `prestigeOf` (Beacon by build order), `addToCompound` (with the build triggers), `engineerBuild` (Engineer's reveal-and-build loop) |
| `recipes.ts` | The recipe engine: `activate` (`checkActivate`), `meetsCondition`, `diceNeeded`, `xOf`, `recipeOption` (cards with a power go to `powers.ts`; `cannot-activate` for Monuments and the cards that trigger on their own); Replicator (`copy` in the move, `REPLICATOR_ENERGY`, `canBeCopied`, `copiedCard`, `sourceOf`, `BuiltCard.copied`) |
| `endRound.ts` | `done` with its discard to 12 resources and 10 cards (`checkDone`, `discardOwed`); the end of the work phase, the first player token, the next round |
| `outcome.ts` | The end trigger (`noteEndTrigger`, `meetsEndTrigger`, `isLastRound`), `scoreOf`, `standingsOf` (the final lines with the tie break used), `outcome(state)` (ranking with tie breaks and shared places, scores) |
| `moves.ts` | `FactoriesMove`, `checkMove` / `applyMove` (one entry for every move), `canActInView` (the client's copy of the checks, read from a view) |
| `legal.ts` | `legalMoves` (every legal move of a seat, on a state or a view), `defaultDiscard`, `combinations` |
| `views.ts` | `TableView` (with `engineer` and the viewer's own `laboratoryDraw`), `WaitingView`, `viewFor(state, viewer)` |
| `table.ts` | The table before the game: `openTable`, `checkJoin`, `seatJoined`, `seatLeft` |
| `definition.ts` | `fantasticFactories`, the `GameDefinition` (imported only as `@factories/rules/definition`), `factoriesMoveSchema`, `factoriesConfigSchema`, `factoriesLobbySchema` |
| `random-play.ts` | `agentMove`, a random player with a taste for useful moves (imported as `@factories/rules/random-play`); used by the engine kit and `pnpm --filter @factories/rules random-play` |

## Components (page 2)

| Component | Count |
| --- | --- |
| Dice: red, blue, green, purple, yellow (one color per player) | 4 each |
| Frosted white dice (extra dice beyond a player's 4) | 8 |
| Energy tokens | 54 |
| Metal tokens | 42 |
| Goods tokens: 1-good and 2-goods | 42 + 42 |
| Tool label tokens (four tool symbols) | 4 |
| Blueprint cards | 74 |
| Contractor cards | 17 |
| First player token | 1 |
| Headquarters boards, player aid cards | 5 + 5 |
| Solo player aid card | 1 |

**Unlimited supply:** there is no limit to resources and dice; the token counts are not a rule.

**Tools:** every blueprint has one of four tool symbols. The rulebook shows them only as icons, never by name: a blue one, a green one (a wrench), an orange one (a gear) and a pink one. This reference names them by color: `blue`, `green`, `orange`, `pink`.

## Setup (pages 2–3)

- The first player token goes to "the player who used a tool most recently". Shuffle the blueprint deck and the contractor deck separately.
- Each player chooses a color (not white) and gets: 4 dice of that color, a Headquarters board, a player aid card, **1 metal and 2 energy**, and **4 random blueprints** as their hand (hidden from the others).
- The marketplace: **4 blueprints** and **4 contractors** dealt face up, and a tool label token above each contractor space. The order of the tools does not matter but stays the same for the whole game.
- Supply: metal, energy, goods and the white dice.
- Each player's **compound** is the area in front of them, where their built cards go.

## Score and goal (page 4)

Score = goods manufactured + the prestige printed on each card in the compound.

## A round (pages 4–7)

Each round has a **market phase**, then a **work phase**.

### Market phase (page 4)

Players take turns in order, starting with the first player and going clockwise. On their turn a player:

1. **Optional:** pays 1 metal **or** 1 energy to discard either all 4 blueprints or all 4 contractors in the marketplace (not both) and reveal 4 new ones from that deck. Once per turn.
2. Must choose one of:
   - **A. Gain a blueprint:** take 1 of the 4 marketplace blueprints into the hand, free; refill from the blueprint deck.
   - **B. Hire a contractor:** discard a blueprint from the hand with the same tool as the token above that contractor, pay its additional cost if any (top left of the card), carry out its instructions, discard it; refill from the contractor deck.

During the market phase a player may never draw a blueprint from the deck (page 14). Once every player has had a turn, the work phase begins.

### Work phase (pages 5–7)

All players play at the same time (the rulebook suggests playing one at a time for the first round or two when someone is new). Everyone rolls their dice, then, in any order:

- **Build** a card from the hand: discard **another** blueprint with the same tool from the hand and pay the card's resource cost (metal and/or energy). No limit on builds per round, but a player cannot build a second card with the same name unless its text says so (Beacon, Obelisk).
- **Place workers** on the Headquarters (below).
- **Activate** a card in the compound, even one built this round: pay everything left of the arrow (dice placed on its worker slots, resources, cards), gain everything right of it at once. **Each card at most once per round.** Cards may be activated in any order.

**Workers:** each die is used for one action only. Placed dice stay where they are until the end of the work phase.

**Drawing cards:** during the work phase every draw comes from the top of the blueprint deck, never from the marketplace. When a deck is empty, its discard pile is shuffled into a new deck.

**Ending the work phase:** once every player has placed all their workers and finished their actions, each discards down to **12 resources** (metal and energy together) and **10 cards** in hand. The first player token passes to the next player clockwise, and a new round starts.

### Headquarters (pages 5–6)

Three floors, each with three worker slots on the board:

| Floor | Die values allowed | Gain per worker |
| --- | --- | --- |
| Research | any (the value does not matter) | 1 blueprint drawn from the deck |
| Generate | 1, 2 or 3 | energy equal to the die's value |
| Mine | 4, 5 or 6 | 1 metal |

**Matching bonus:** when a worker placed on a floor matches (same value) a worker already placed on that floor, the player gains one extra of that floor's gain; when all three workers on the floor match, the bonus is two extra instead. The dice need not be placed at the same time. The rulebook's examples: Generate with 2, 2, 2 gives 8 energy (6 + 2); Mine with 4, 4 gives 3 metal; Research with 3, 6, 3 gives 4 blueprints.

## Game end and scoring (page 7)

- The end is triggered as soon as any player has manufactured **12 or more goods** or has **10 or more cards in their compound** (prestige does not count toward either). Players finish the current round, then play **one more round** (market and work phase).
- Final score: goods + prestige of the cards in the compound. Highest score wins.
- **Ties:** most metal, then most energy, then most blueprints in hand; still tied, the players share the victory.

## Card anatomy and types (pages 5, 10)

A blueprint shows: name, tool and build cost (top left: tool, metal, energy), prestige (top right), worker slots (on the picture), type (banner color), recipe (bottom), and the number of copies (dots at the bottom).

| Type | Banner | What it does |
| --- | --- | --- |
| Production | blue | manufactures goods |
| Utility | yellow / orange | produces resources |
| Training | red | changes the values of unplaced dice |
| Special | purple | unique effects |
| Monument | gray | cannot be activated; extra prestige |

## Blueprints (74 cards, pages 10–12)

Cost: M = metal, E = energy. Dice: "X=X" two dice of the same value, "X=X=X" three, "any" a die of any value.

| Card | Copies | Type | Tool | Cost | Prestige | Recipe (rulebook text) |
| --- | --- | --- | --- | --- | --- | --- |
| Aluminum Factory | 2 | Production | pink | 2M 2E | 1 | X=X + 5E → 2 goods + 1M |
| Assembly Line | 2 | Production | orange | 2M 1E | 1 | 3 dice of consecutive values (X, X+1, X+2) → 2 goods |
| Battery Factory | 2 | Production | green | 2M 1E | 1 | 4E → 1 good |
| Beacon | 4 | Monument | pink | 2M 4E | 2 / 3 / 4 / 5 | the 1st Beacon built is worth 2, the 2nd 3, the 3rd 4, the 4th 5 (14 in all); more than one may be built |
| Biolab | 2 | Production | orange | 1M 3E | 1 | a die of value 1 + 1E → 1 good |
| Black Market | 2 | Utility | orange | 3M 2E | 1 | any die + discard a blueprint → resources (M + E) matching that blueprint's build cost, at most 4 (choose which 4 if it costs more); Megalith's discount ignored |
| Concrete Plant | 2 | Production | pink | 2M 2E | 1 | X=X + X metal → 2 goods (e.g. two 3s and 3 metal) |
| Dojo | 2 | Training | orange | 1M 1E | 0 | 1E → flip an unplaced die to its opposite side (the two sides add up to 7) |
| Fitness Center | 3 | Training | green | 1M | 0 | 1E → an unplaced die −1 (not on a 1) |
| Foundry | 2 | Utility | orange | 2M 1E | 1 | a die X + X energy → X metal |
| Fulfillment Center | 2 | Production | blue | 2M 1E | 1 | a die of value 4 + 2E → 1 good + 1M |
| Golem | 2 | Special | blue | 4M | 1 | X energy → an extra die of value X, discarded at the end of the round |
| Gymnasium | 3 | Training | pink | 1M | 0 | 1E → an unplaced die +1 (not on a 6) |
| Harvester | 2 | Utility | blue | 1M 2E | 1 | X=X → 4M, or X=X → 7E |
| Incinerator | 2 | Utility | pink | 2M 1E | 1 | discard a blueprint + 1M → 6E |
| Laboratory | 2 | Special | green | 1M 4E | 1 | draw a blueprint when gaining a good; at most 1 card per round |
| Manufactory | 2 | Production | green | 2M 3E | 1 | X=X → 1 good and either 2M, 3E or 2 blueprints drawn |
| Mega Factory | 2 | Production | orange | 3M 2E | 1 | X=X=X → 2 goods + an extra die of any value (chosen), discarded at the end of the round |
| Megalith | 3 | Monument | green | 5M 2E | 3 | costs 1 metal less per Monument card in the compound; a player may build only one |
| Motherlode | 2 | Utility | pink | 1M 3E | 1 | a die of 1, 2 or 3 → 1M, or a die of 4, 5 or 6 → 2M |
| Nuclear Plant | 2 | Production | green | 2M 2E | 1 | a die of value 6 → 1 good + 1E |
| Obelisk | 5 | Monument | blue | 3M 1E | 2 | more than one may be built |
| Power Plant | 2 | Utility | orange | 3M | 1 | a die X → X energy |
| Recycling Plant | 3 | Production | orange | 2M | 1 | discard 2 blueprints + 2E → 1 good + draw 1 blueprint |
| Refinery | 2 | Utility | green | 1M 3E | 1 | discard a blueprint + 3E → 3M |
| Replicator | 2 | Special | pink | 2M 2E | 1 | 1E → activate a blueprint in the marketplace as if it were in the compound; its dice go on Replicator; its activation costs still apply |
| Robot | 3 | Special | blue | 1M 1E | 0 | 1M → roll an extra die, discarded at the end of the round |
| Scrap Yard | 2 | Special | green | 1M 2E | 0 | gain 1M after building a card; not when Scrap Yard itself is built; once per round |
| Solar Array | 2 | Special | orange | 1M 2E | 0 | gain 2E after building a card; not when Solar Array itself is built; once per round |
| Temp Agency | 2 | Training | blue | 1M | 0 | 1E → reroll 1 or more unplaced dice |
| Trash Compactor | 2 | Production | pink | 2M 1E | 1 | X=X + discard 2 blueprints → 2 goods |
| Warehouse | 2 | Production | blue | 3M 2E | 1 | 3 dice summing to 14 or more → 2 goods + 2E |

Totals (checks for the data): 74 cards; by type 25 Production, 14 Utility, 10 Training, 13 Special, 12 Monument; by tool 18 blue, 18 green, 19 orange, 19 pink.

## Contractors (17 cards, page 13)

The tool needed to hire a contractor is the token above its marketplace space, not printed on the card.

| Contractor | Copies | Additional cost | Effect |
| --- | --- | --- | --- |
| Architect | 2 | — | draw 3 blueprints, then pick an opponent to draw 1 |
| Electrician | 2 | — | gain 5E, then pick an opponent to gain 2E |
| Engineer | 1 | 4E | draw and reveal a blueprint and build it at once for free; if it cannot be built (a second copy not allowed), discard it and reveal another; cards that trigger on building (Solar Array, Scrap Yard) do, still only once per round |
| Foreman | 1 | 2E | at the start of the next work phase, instead of rolling, choose the values of up to 4 dice; with more than 4 dice, choose four first, then roll the rest |
| Hired Hands | 3 | 3E | roll 2 extra dice at the start of the next work phase; discarded at the end of the round |
| Investor | 3 | — | draw and reveal a blueprint, gain exactly its build cost in metal and energy (full cost, Megalith's discount ignored), then discard it |
| Miner | 2 | — | gain 3M, then pick an opponent to gain 1M |
| Specialist | 3 | — | gain an extra die of any value at any time during the next work phase (the other dice may be rolled first); discarded at the end of the round |

## Solo mode (pages 8–9)

- The player uses 4 white dice and plays against "The Machine". Contractor instructions that give resources or cards to opponents are ignored.
- **Setup:** The Machine's compound starts with blueprints dealt face up: Easy 2, Medium 3, Hard 4, Insane 5. Monument cards dealt there are discarded and replaced until it has that many non-Monument cards. Its compound is grouped by type.
- **Round:** the player plays the market phase and the work phase alone, then The Machine takes its turn: it rolls one red, blue, purple, yellow and green die.
  - **Market (green die):** 1–4 take the marketplace blueprint at that position (1 = left-most) into its compound; 5 reveal the top blueprint of the deck into its compound, then discard all marketplace blueprints; 6 the same, then discard all marketplace contractors. Then refill the marketplace.
  - **Work (other dice):** red = Training, blue = Production, purple = Special, yellow = Utility. For each, if the value is at most the number of cards of that type in its compound, The Machine manufactures 1 good.
- **End:** the player triggers the end as usual (12 goods or 10 cards); The Machine only with 12 goods. Both then play one more round.
- **Score:** the player as usual. The Machine: 1 per good, 1 per card in its compound (prestige ignored), 1 more per Monument card. The player wins with **more** points than The Machine; equal points are a loss for the player, with no tie break (settled with the user).

## Settled with the user (2026-12-14)

- Headquarters: at most three workers per floor; the matching bonus is +1 for two equal dice on a floor and +2 for three, in any order, on Research too (by face value).
- A player may press "Done" with dice left unplaced.
- The limits (12 resources, 10 cards) apply only at the end of the work phase; the player chooses what to discard, as part of "Done".
- The first player is drawn at random; "clockwise" is the seat order.
- Both discard piles are open to everyone, all cards.
- A draw that finds the deck and the discard pile empty gives nothing.
- A player with no legal market choice passes. A refresh puts the 4 cards on the discard pile, and the player still takes or hires.
- "Pick an opponent": named by the hiring player in the same move.
- Cards are built and activated only in the work phase (Engineer excepted).
- Reaching the end trigger again in the extra round changes nothing. Goods are never spent.
- A second copy of a built card may stay in hand as a tool payment. Megalith's discount counts the Monuments already built; the metal cost never goes below 0.
- Every die is open to all players. The tools are named by color: blue, green, orange, pink.
- Replicator: no Monuments, nor the cards that trigger on their own (Laboratory, Scrap Yard, Solar Array); a kind already built may be copied; several players may copy the same marketplace card; the copy is Replicator's one activation of the round (1 energy, then the copied card's dice, placed on Replicator, costs and choices).
- Laboratory: at most 1 card per round, drawn after the good is gained, also from Replicator or a copied card. Its card text's "per turn" means per round.
- Engineer: "for free" is no resource cost and no tool discard; a revealed Megalith is built when the player has none, else discarded; the discarded reveals go to the blueprint discard pile, and all reveals are shown to every player.
- Black Market: any die, its value ignored; its discarded card is not a draw and triggers nothing.
- Replicator cannot copy a Replicator in the marketplace (it has no activation of its own; the copy would only cost 1 more energy for the same effect).
- Engineer when the deck runs out: the cards revealed and not built are held aside until the loop ends, then discarded, so a deck made again from the discard pile never shows them twice (without this the loop could never end); with the deck and the discard pile both empty, nothing is built (the cost is still paid).
- A Laboratory that triggers with the deck and the discard pile both empty draws nothing and still counts as used that round.

## Not settled by the rulebook

None.

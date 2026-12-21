# Bomb Busters 05: Equipment cards

[← Bomb Busters epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: ✅ Done** · Effort: **medium-high**

Needs [Bomb Busters 03](phase-03-board-and-client.md) (and [04](phase-04-double-detector.md) for the cards that combine with the Double Detector). Rules and UI together; the game's moves outside a player's turn. Rules reference: [Equipment cards](../../reference/bomb-busters-rules.md#equipment-cards-pages-4-6).

The rulebook prints none of the 12 cards' texts: their texts are in "Settled" below (read from the user's photo, 2026-12-21). The effect tasks below are cut by thirds of the card list; once the texts are known, task 1 regroups them by kind (tokens, detectors, swaps, protection…), still low or medium each.

## Goals

- The Equipment cards of a mission on the board, unlocked when 2 wires of their value are cut, each used once, by anyone, at the moments its text allows.

## Feature scope

- **In:** the 12 cards' data (value, name, text, when it may be used, its effect) from the physical cards; as many cards on the board as players, chosen as Q2 says, or none when the mission says so; unlocking the first time 2 wires of a card's value are cut; one use per card, shown facedown afterwards; `use-equipment` from any seat (allowed by `validate`, not listed in `actors`), several in a row; the cards that change a Dual Cut (Triple Detector, Super Detector, X or Y Ray, Stabilizer, as their texts say) and their combinations; the "=" and "≠" tokens; the views.
- **Out:** equipment from the Surprise boxes (08+).

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review.

**Rules**

- [x] 1. **M** `equipment.ts`: the 12 cards as data (value, name, moment, effect kind), the cards put on the board at setup (count = players, drawn at random per Q2, none when the mission says so, Q18), unlocking when 2 blue wires of the value are cut, `use-equipment { card, ... }` from any seat at the moments the card allows, refused while an answer is pending (Q12), once per card, shown facedown; two players using equipment at the same moment: the first move the server receives wins (as Pandemic's events).
- [x] 2. **M** Tokens: Label ≠ and Label = (the token goes in front of 2 adjacent wires, the rules for yellow and red counting as identical, cut wires allowed), Post-It (an info token on one of your blue wires); the views.
- [x] 3. **M** Rewinder (dial back 1), Emergency Batteries (1 or 2 used character cards flip faceup, so their Double Detector is usable again), Coffee Mug (skip your turn, choose the next expert, the game continues clockwise from them), General Radar (a number 1-12, each seat answers yes/no per stand, public).
- [x] 4. **M** Detectors: Triple Detector (3 wires), Super Detector (a teammate's whole stand), X or Y Ray (2 values on 1 wire, both values in your hand, yellow allowed), Stabilizer (flip before a Dual Cut: no dial move on a failure, no explosion on a red wire, the teammate still places the info token), and their combinations with the Double Detector as the texts say; the views and leak check.
- [x] 5. **M** Walkie-Talkies (each side puts 1 uncut wire facedown in front of the other, the new wire goes to its sorted place, a player with 2 stands puts it in the stand the wire came from, everyone sees where swapped wires come from and go); the views and the leak check.

**Client**

- [x] 6. **M** The Equipment row on the board (locked, usable with its checkmark, used facedown), the unlock shown when it happens, each card's flow from any seat (targets on the stands, a dialog where a card needs a choice), toasts for the others.
- [x] 7. **L** Playwright: a card used outside its user's turn, and a card that changes a Dual Cut.

**Final check**

- [x] 8. **M** Write the phase's tests and run the full suite: every card legal and illegal, unlocking, one use, out of turn, the combinations, the views; the random player using equipment in the engine kit; then `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks).

## Checklist

- [x] Card data matches the user's cards
- [x] Every card tested, out of turn included, and refused at the forbidden moments
- [x] Combinations tested
- [x] Equipment controls on the board, tested

## Settled with the user (2026-12-21)

- **Q2:** the cards on the board are drawn at random (seeded), as many as players, unless the mission card says otherwise (missions 1 and 2 none; mission 3 redraws 11 and 12; mission 4 on none replaced).
- **Q21:** every numbered card's value is a blue value 1-12 and unlocks when 2 blue wires of that value are cut (all 12 cards show a number 1-12).
- **Q12:** while a teammate's answer is pending, nothing else may happen, no Equipment either.
- **Q24:** False Bottom (no number) only appears from mission 9 on (Surprise boxes): out of scope here, not in the data; the deck is the 12 numbered cards.
- **Q25:** after Walkie-Talkies, a new wire goes to its sorted place in the stand.
- **Q3 (read from the user's photo of the cards; text in small print is the "fine print"):**

| Value | Name | Text | Moment |
| ----- | ---- | ---- | ------ |
| 1 | Label ≠ | Put the ≠ token in front of 2 adjacent wires of different values. Fine print: the 2 may already be cut; any 2 yellow or any 2 red wires count as identical, so they cannot be "different". | Any time |
| 2 | Walkie-Talkies | Swap 2 wires: take 1 of your uncut wires and put it facedown in front of a teammate; that teammate does the same to you; each player puts the new wire on their stand. Fine print (partly blurred): If a bomb disposal expert has 2 stands, they put the new wire in the stand they took the wire from; any uncut wire can be swapped; everyone sees where swapped wires come from and go. | Any time |
| 3 | Triple Detector | During a Dual Cut action, you can state a value (not yellow) and point at 3 wires on a teammate's stand. Works like the Double Detector with 3 wires. | Your turn |
| 4 | Post-It | Put 1 info token in front of 1 of your blue wires. | Any time |
| 5 | Super Detector | During a Dual Cut action, you can state a value (not yellow) and point at your teammate's whole tile stand. Works like the Double Detector with ALL wires of the stand. | Your turn |
| 6 | Rewinder | Move the detonator dial back 1 space. | Any time |
| 7 | Emergency Batteries | Choose 1 or 2 character cards that were already used and flip them faceup; their personal equipment can be used again this mission. | Any time |
| 8 | General Radar | State a number from 1 to 12. Every expert (you included) says "Yes" if they have 1 or more uncut blue wires of that value on their stand; an expert with 2 stands answers per stand. | Any time |
| 9 | Stabilizer | Flip it facedown BEFORE a Dual Cut. During that turn: if the action fails the dial does not move; if a red wire is cut the bomb does not explode. Fine print: if you pointed at a wrong wire, your teammate still puts an info token (number or yellow) in front of it. | Start of your turn |
| 10 | X or Y Ray | During a Dual Cut action, you can state 2 values when pointing at 1 wire (yellow wires included). You must have both values in your hand. | Your turn |
| 11 | Coffee Mug | Skip your turn and choose who the next active bomb disposal expert will be (without consulting teammates). Fine print: the game then continues clockwise from the chosen expert. | Your turn |
| 12 | Label = | Put the = token in front of 2 of your adjacent wires of the same value. Fine print: the 2 may already be cut; any 2 yellow or 2 red wires count as identical. | Any time |

**Done when:** every Equipment card works from the board for any player at the moments its text allows, and every card is tested. ✅ Verified 2026-12-21: `pnpm test` 2075 passed, Bomb Busters e2e all pass (one unrelated Sky Team iPhone test flaked under load and passed alone), typecheck, lint, format:check and build pass. Rule assumptions not confirmed against a rulebook are listed in the rules reference ("Assumptions (Bomb Busters 05)").

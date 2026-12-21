# Bomb Busters: rules reference

[← Master plan](../PLAN.md) · [Bomb Busters epic](../epics/bomb-busters/EPIC.md)

Written from the rulebook `docs/rulebooks/BombBusters.pdf` ("Complete guide to not explode", US edition v1.0, Pegasus Spiele North America with permission from Cocktail Games, © 2024; 8 pages; kept out of git) before any code exists. It records only what the rulebook says, with its page numbers. Much of the game is printed only on the cards (the 8 training Mission cards, the 12 Equipment cards, the 5 Character cards) and on the board (the detonator dial), and those are shown in the rulebook only as small pictures: what can be read in them is listed under [Read from the pictures](#read-from-the-pictures-not-data) and is **not** data until the user checks it against the physical pieces. The points the user has settled are under [Settled with the user](#settled-with-the-user-2026-12-15); every point still open is listed under [Not settled by the rulebook](#not-settled-by-the-rulebook) and in the phase files' Open questions, marked "Assumption (to confirm)" or "Question". The "Files" table is written with the code (Bomb Busters 01).

## Files (`games/bomb-busters/rules/src`)

Package `@bomb-busters/rules`; the engine adapter is imported only as `@bomb-busters/rules/definition`.

| File | What it holds |
| --- | --- |
| `wires.ts` | The 70 tiles as faces (`'7'` blue, `'3.5'` red, `'4.1'` yellow; identical tiles share a face), each with its color, sort key and play value (a number, `'yellow'` or `'red'`); `TILE_TOTALS`, checked when the module loads; `tileOf`, `sortFaces`, `isNamedValue` |
| `missions.ts` | The mission format (`MissionSetup`: blue numbers used, red and yellow `WireCount` exact or "x out of y" with an optional `pool` of the values the tiles are drawn from, Equipment `none` / `per-player` with the card numbers to replace if drawn (`redraw`, dealt by `equipment.ts`); `card` (title and subtitle as printed), `twoPlayers`, `inferred` (setup fields the card does not print), `rules`, the success and failure text keys or `null`), `MISSIONS` (the development mission `dev` and the training missions `m1`-`m5`), `setupFor(mission, players)`, `poolOf`, `checkSetup` (each setup fits the box and its pools) |
| `types.ts` | `SeatId` `p1`-`p5` (table order is clockwise), `DIAL_SECTIONS` and `dialStart`, `Slot` (face, `uncut` / `cut` / `revealed`, Info token), `WireId` (`p2:1:4` = seat, stand, position, from 1; never the tile), `Marker`, `InPlay`, `Character` (the Captain's card or not, its `equipment` `double-detector`, `used`), `DetectorKind` (`double` / `triple` / `super`), `PendingAnswer`, a union by `kind`: `PendingDetector` (`kind: 'detector'`, a detector waiting for the teammate: `seat` who answers, `by`, `detector`, the `wires` pointed at (2 or more), `value`, `ray` (the X or Y Ray's second value, if used), `prompt` `choose-cut` / `choose-info` only in the teammate's view; the state's `StatePendingDetector` adds `own`, `rayOwn`, `second`, `third`) or `PendingSwap` (`kind: 'swap'`, the Walkie-Talkies: `seat` asked, `by`, `give` the offered wire's place, `prompt: 'choose-swap'` only in the asked teammate's view); a stored pending without `kind` reads as a detector, `LastAction` (a Dual Cut with a detector adds `detector`, `second` / `third` as the move named them, `pointed` (every wire pointed at) and `wire`, the wire cut or given the token; `ray` with the X or Y Ray; `stabilized` with the Stabilizer; the result `red-stabilized` when only red wires were pointed at under the Stabilizer), `Board` (what the state and a view share, with `characters`, `pending`, `stabilized`, `equipment`, `labels`, `equipmentLog`), `GameState`, `WaitingState`, `slotAt`, `wiresOf` |
| `hand.ts` | A hand (both stands), `heldOf`, `namedValuesIn`, the public counts (`cutCount`, `inPlayCount`, `uncutElsewhere`), `checkActionTurn`, `endMission` |
| `setup.ts` | `createGame({ seats, mission, seed, captain? })`: the Captain (seeded draw unless given; `nextCaptain(seats, last)` gives a later mission's: the first seated seat after the last Captain, going round), the stands per player count, red and yellow drawn (from the mission's pool, if any) with their markers, "x out of y" with the set-aside tiles, the deal (every first stand from the Captain clockwise, then every second stand), the sorting, the dial, then the Equipment cards (a seeded shuffle of the 12 ids after the deal, so a seed deals the same wires with or without them); `charactersFor(seats, captain)`: the character cards (the Captain card to the Captain, the others by seat, no pick: every base card is a Double Detector) |
| `info.ts` | The setup Info tokens: `place-info`, from the Captain clockwise, one per player, blue only, skipping players without a blue wire |
| `equipment.ts` | The 12 numbered Equipment cards as data (`EQUIPMENT_IDS`, `EQUIPMENT`: `id`, `value` 1-12, printed `name`, `moment` `any-time` / `your-turn` / `start-of-turn`, `kind` `token` / `dial` / `turn` / `radar` / `detector` / `swap`); `BoardEquipment` (`id`, `unlocked`, `used`, `usedBy`); `equipmentOnBoard(setup, players, shuffled)` (none, or the first `players` cards of the shuffled deck skipping the mission's `redraw` values, sorted by value); `unlockEquipment` (2 cut blue wires of the value); `cutWires(state, wires)`, the one place every cut goes through (Dual Cut, detectors, Solo Cut), which unlocks the cards; `DUAL_CUT_CARDS` (Triple Detector, Super Detector, X or Y Ray: named in a `dual-cut`), `checkCardReady` (`not-on-board`, `equipment-used`, `equipment-locked`), `markCardUsed`; `EquipmentLogEntry` (the public log, one entry per card used; the Dual Cut cards and the Stabilizer log `{ card, seat }`) |
| `equipmentUse.ts` | `use-equipment { card, params }` (`UseEquipmentMove`, a union by `card`; each card's choices in `EquipmentParams`); `checkUseEquipment` (`not-on-board`, `equipment-used`, `equipment-locked`, `not-playing`, `use-in-dual-cut` for the Triple / Super Detector and the X or Y Ray, `not-your-turn` for a `your-turn` / `start-of-turn` card outside your turn, `equipment-not-ready` for a card whose effect is not written, then the card's own `check`); `playEquipment` (the card facedown with `usedBy`, then its effect; the turn does not pass); the registry `EQUIPMENT_EFFECTS[card]` (`check`, `apply`, `moves`); `equipmentCandidates` for `legalMoves` |
| `dualCut.ts` | `dual-cut { target, value, own, detector?, second?, third?, ray? }`: the checks of the values named and the player's own wires (`checkNamed`), the X or Y Ray's (`ray { value, own }`: card ready, `same-value`, the second value held), then `checkDetector`; the cut itself resolves in `detector.ts` |
| `detector.ts` | The detectors and how every Dual Cut resolves: `checkDetector` (none: no other wire; `double`: the character card unused (`detector-used`) and `second`; `triple`: the card ready, `second` and `third`; `super`: the card ready, no other wire, it points at every uncut wire of `target`'s stand; `bad-detector` for the wrong wires, `same-wire`, `not-same-teammate`, `detector-no-yellow` for yellow with the Triple or Super Detector), `pointedWires`, `resolveDualCut` (the cards turn facedown and are logged; one wire matching either value named: cut, with the own wire of its value; 2 or more: `choose-cut` pending; none: `red-wire` if every wire is red (`red-stabilized` and nothing else with the Stabilizer), `detonator` at the skull (never with the Stabilizer), else `choose-info` pending with 2 or more wires (also when only one is not red), or the token at once on a single wire; the dial moves when the token is placed, not with the Stabilizer), the answers `choose-cut { wire }` / `choose-info { wire }` (`checkAnswer`: `answer-first`, `wrong-answer`, `not-pointed`, `not-a-match`, `info-on-red`; `answer`) |
| `walkieTalkies.ts` | The Walkie-Talkies: the effect (`params { give, with }`: one of the user's uncut wires, red and yellow allowed, and a teammate with an uncut wire; `not-another-expert`, `bad-seat`, `not-your-wire`, `already-cut`, `no-uncut-wires`) starts a `PendingSwap`; the answer `choose-swap { wire }` (`checkSwapAnswer`: `answer-first`, `wrong-answer`, one of the asked teammate's own uncut wires) and `swapWires` (each wire to its sorted place in the stand the other left, right of identical ones, without its Info token; Label tokens of a moved wire, or no longer adjacent, removed, the others follow their wires; logged by places; the turn does not pass) |
| `soloCut.ts` | `solo-cut { value }`: every remaining wire of the value in the player's hand, counted from public data |
| `revealRed.ts` | `reveal-red`: every wire left in hand is red |
| `turns.ts` | `canAct`, `beginPlay`, `afterAction` (the Stabilizer ends, Validation tokens, success, the next turn skipping empty stands and players with no action), `skipTurnTo` (Coffee Mug; the Stabilizer ends too) |
| `equipmentEffects.ts` | The effects of Label ≠ / Label = (`params { wires: [a, b] }`: 2 adjacent wires of the user's own stand, cut ones allowed; yellow-yellow and red-red count as identical; `not-adjacent`, `not-different`, `not-same`; the token goes in `labels`), Post-It (`{ wire }`; `has-info`), Rewinder (`{}`; `dial-at-start`), Emergency Batteries (`{ characters: SeatId[] }`, 1 or 2 used cards flip back: `bad-cards`, `no-used-card`, `not-used-card`), Coffee Mug (`{ next }`: another seat that can play; `not-another-expert`, `cannot-play`; `skipTurnTo` in `turns.ts`) General Radar (`{ value }` 1-12; the answer per seat and stand goes in `equipmentLog`) and the Stabilizer (`{}`, the turn's seat before its action: `stabilized` until the turn ends); every use is appended to the public `equipmentLog` (`EquipmentLogEntry`) |
| `moves.ts` | `BombBustersMove`, `checkMove` / `applyMove` (while an answer is pending only the teammate's answer passes, no Equipment either (`answer-first`); `no-answer-pending` for an answer without one; the turn passes once a detector is answered, not after a swap), `canActInView` |
| `legal.ts` | `legalMoves(board, seat)` on a state or a view (one own wire listed per value in a Dual Cut; the Double Detector's cuts next, one per pair of a teammate's wires and value, while the card is unused; then a sample of the cuts with the Equipment cards once ready: the Triple Detector on 3 wires next to each other in a hand, the Super Detector on each stand, the X or Y Ray on every wire with every pair of values and with each detector on those wires; then the usable Equipment cards, from any seat for `any-time` ones; while an answer is pending, the teammate's legal answers only, every uncut wire of theirs for a swap) |
| `views.ts` | `viewFor(state, viewer)`: own faces, cut and revealed faces, Info tokens, the board, the character cards, the Equipment cards (unlocked, used, by whom), `stabilized`; a pending answer (`kind`; a detector's `detector`, `wires`, `value`, `ray`, never the active player's own wires; a swap's `give`, a place, never its value) with its `prompt` for the answering teammate only; every face once the mission is over; never the set-aside tiles or the RNG |
| `table.ts` | The waiting table until the chosen number of players is seated (as Fantastic Factories); after a mission it keeps `lastCaptain`, so the deal makes the next seat the Captain |
| `definition.ts` | `bombBusters`: `meta` (`coop`, 2-5 seats, `leave: 'hold'`), `configSchema` (`players`, `mission`), the lobby schema, `moveSchema` (`dual-cut` with `detector` `double` / `triple` / `super`, `second`, `third` as the detector needs, `ray { value, own }`; `use-equipment` a nested union by `card`, each card's `params` schema), `actors` (never anyone for Equipment; the turn seat; while a detector or the Walkie-Talkies wait, the teammate as `{ kind: 'prompt', prompt: 'choose-cut' \| 'choose-info' \| 'choose-swap' }`), `validate` / `apply`, `started`, `outcome` (lost: `red-wire` or `detonator`); `setup` with a played `previous` (Retry or Next mission, a rematch every seated player accepts) deals to whoever is still seated (2 or more) with the Captain moved to the next seat |
| `random-play.ts` | `agentMove`: plays from its own view (Solo Cut and Reveal Red first, then the likeliest Dual Cut, sometimes a guess, sometimes its likeliest cut with a detector or the X or Y Ray; now and then an Equipment card from a random seat (a card first, then one of its choices), the Stabilizer and the Walkie-Talkies included; a teammate asked to answer picks any legal wire); `scripts/random-play.ts` runs N missions |

A reading made in the code, inside what the user settled: an Info token stays in front of its wire once the wire is cut.

## Components (page 1)

| Component | Count |
| --- | --- |
| Board, with a detonator dial (installed before the first game) | 1 |
| Blue wire tiles, "1" to "12", 4 of each | 48 |
| Red wire tiles, "1.5" to "11.5" | 11 |
| Yellow wire tiles, "1.1" to "11.1" | 11 |
| Wire tiles in all | 70 |
| Tile stands | 5 |
| Equipment cards | 12 |
| Character cards (one of them the "Captain") | 5 |
| Info tokens, 2 of them yellow | 26 |
| Validation tokens | 12 |
| "=" token, "≠" token | 1 + 1 |
| Markers: 4 yellow, 3 red (one side blank, the other with a "?") | 7 |
| Large Mission cards (the training missions 1-8) | 8 |
| "Surprise" boxes, to open later | 5 |
| Resealable bags | 8 |
| Bomb Busters standee ("You will need it for mission 66!") | 1 |

The rulebook does not say how the 24 non-yellow Info tokens are numbered (the pictures show tokens "1", "6" and "10"), nor whether the token supply is a limit. Settled with the user (2026-12-15): the supply is unlimited online; a token is always placed.

## Terms

| Term | Meaning |
| --- | --- |
| Bomb disposal expert | A player. All players are one team (cooperative) |
| Captain | The player who starts; holds the "Captain" character card |
| Active bomb disposal expert | The player whose turn it is |
| Hand | The wires on a player's tile stand, or on both stands for a player with two (page 3) |
| Cut | A wire taken out of play: placed faceup in front of its stand, at its position (page 5) |
| Info token | A token in front of a wire that shows that wire's value (page 4, page 5) |
| Validation token | Placed on a number of the board once all 4 wires of that value are cut (page 6) |
| Detonator dial | The board's dial; it advances 1 space on each failed cut; the bomb explodes when it reaches the skull (page 5) |

## Aim (page 2)

Cooperative: the team defuses the mission's bomb together. The bomb explodes if a red wire is cut or if the detonator dial reaches the end (the skull).

## Setup (pages 2-4)

1. **Choose a Mission card.** Missions get harder; playing them in order is "strongly recommended" but not required (page 2). The 8 training missions: Novice 1-3 (the basics), Intermediate 4-7 (more advanced concepts), Expert 8 (the "final exam"; winning it opens the 9-19 Mission box).
2. **Captain:** at random for the first mission, then the role passes **to the left** before each later mission. The Captain takes the "Captain" character card; everyone else places a character card **of their choice** faceup in front of them (page 2).
3. The Captain reads the Mission card aloud and places it, flipped over, at the bottom left of the board. Front: the mission's setup instructions (with a line of changes to the setup for 2 players). Back: the mission's special rules; "each mission may introduce new rules not found in this rulebook" (page 2).
4. **Tile stands** by number of players (page 2):

   | Players | Stands for the Captain | Stands for each other player |
   | --- | --- | --- |
   | 2 | 2 | 2 |
   | 3 | 2 | 1 |
   | 4 | 1 | 1 |
   | 5 | 1 | 1 |

5. **Wire tiles** (page 3):
   - A. All 48 blue wires, "except for training missions 1, 2 & 3".
   - B. The number of red and yellow wires the Mission card shows, drawn at random.
   - C. Look at the red and yellow tiles drawn and place a red or yellow marker, blank side up, on the board's space for each of their values.
   - D. Shuffle all the wire tiles (blue, red, yellow) together facedown.
   - **"1 out of 2", "1 out of 3", "2 out of 3":** the wires are only partly known. For "2 out of 3 yellow": reveal 3 yellow tiles, place 3 yellow markers on their values with the "?" side up, shuffle the 3 tiles facedown, add 2 of them facedown to the blue tiles and set the third aside, out of play, unrevealed. The same for the other forms and for red (page 3).
6. **Deal** all wires facedown "as equally as possible among all the tile stands. Some stands may have more tiles than others" (page 3). Which stands get the extra tiles is not said; settled with the user (2026-12-15): the tiles are dealt one at a time to every player's first stand, starting with the Captain and going clockwise, then to every second stand, again from the Captain, round after round, so the Captain's stands get the extra tiles first, then clockwise (Q6, Q22).
7. Each player places the dealt wires in their stand, values facing themselves, **sorted left to right in ascending order**. A player with 2 stands deals, places and sorts each stand **separately**; during the game both stands together are that player's hand "for purposes of equipment, Info tokens, specific rules, etc." (page 3).
   - The decimal values of red (x.5) and yellow (x.1) wires are used only for sorting; in play they have no value and are simply "RED" or "YELLOW" (page 3).
8. **On the board** (page 4): as many Equipment cards as there are players, faceup over the checkmark (they cannot be used yet; "this is the only equipment available for this game"); the detonator dial set to the section for the number of players (see [The detonator dial](#the-detonator-dial-settled-with-the-user-2026-12-15)); all Info tokens and the 12 Validation tokens in their spaces. How the Equipment cards are chosen is not said (Q2).
9. **First Info tokens** (page 4): starting with the Captain and going clockwise, each player places an Info token of their choice in front of their stand, pointing to one of their **blue** wires with that value. Not a yellow token during setup. A player with 2 stands places only 1 token (in front of the stand and blue wire of their choice).

The rulebook has three empty frames, "A new rule will soon appear here..." marked (A) on page 2 and (B), (C) on page 4: rules added later by the Surprise boxes. Their content is unknown (Q19).

## A turn (pages 5-6)

Starting with the Captain and going clockwise, each player takes a turn. The active player **must** do one of three actions: Dual Cut, Solo Cut, or Reveal Your Red Wires (page 5).

### Dual Cut (page 5)

The active player cuts 2 identical wires: 1 of their own and 1 of a teammate's. They point to a specific wire of a teammate and state its value ("This wire is a 9"). The quick reference (page 8) adds that the value is one "on a tile in your hand".

- **Correct:** the teammate places that wire faceup in front of their stand, without changing its position; then the active player places their identical wire (or one of them, if they have several) faceup in front of their own stand.
- **Wrong:**
  - the wire pointed at is **red**: the bomb explodes, the mission fails;
  - it is **blue or yellow**: the detonator dial advances 1 space (the bomb explodes if it reaches the skull), and the teammate places an Info token in front of that wire showing its real value. The quick reference (page 8) places the token only "if it hasn't reached the skull". Settled with the user (2026-12-15): when the needle reaches the skull the mission ends at once and no Info token is placed; the end screen may reveal every wire.
- The active player does not show where in their own hand the wire they wanted to cut is.
- Settled with the user (2026-12-15): the wire pointed at may already show an Info token.
- Settled with the user (2026-12-15): when the active player holds several wires of the value named, they choose which one is cut, and name it in the Dual Cut move itself (used only on success; nothing about it is shown on failure).

### The detonator dial (settled with the user, 2026-12-15)

The rulebook does not describe the dial; the user read it from the board. Its sections, clockwise: the 5-bunny section, then 4, 3, 2, one empty section, and the skull. The needle starts on the section for the number of players. Each failed cut moves it 1 section clockwise; the bomb explodes when it reaches the skull. So with N players the Nth mistake explodes: with 2 players the needle starts on "2", the 1st mistake moves it to the empty section next to "2", and the 2nd reaches the skull and loses the mission at once; with 5 players it takes 5 mistakes.

### Solo Cut (page 6)

If the last identical wires still in the game are all in the active player's hand, they may cut them on their own, "in pairs (either 2 or 4)": all 4 at once if they hold a full set, or the remaining 2 if a pair of that value was cut already. The cut wires go faceup in front of the stand. The quick reference (page 8): "Reveal the 2 or 4 remaining wires of the same value". Whether a player holding all 4 may cut only 2 is not said; settled with the user (2026-12-15): a Solo Cut cuts every remaining wire of the value (2 or 4).

### Reveal Your Red Wires (page 6)

Only when **all** of the active player's remaining uncut wires are red: they reveal them, faceup in front of their stand.

### Yellow wires (page 6)

Cut like blue wires (Dual or Solo Cut), but every yellow wire has the same value, "YELLOW". To cut one, the active player must hold a yellow wire, point to a teammate's wire and say "This wire is yellow". Correct: both wires are cut. Wrong: as for blue, an Info token with the wire's real value is placed and the dial advances 1 space; when the wire pointed at is yellow (and was guessed wrong), the token is a yellow Info token. A Solo Cut of yellow wires needs a player who holds **all** the remaining yellow wires. Settled with the user (2026-12-15): that is so whether 1, 2 or 3 yellow wires remain (with 3 split 2 + 1, a player Dual Cuts two of them first, then the holder of the last one Solo Cuts it alone); yellow counts are normally even.

### Red wires (pages 3, 8)

All red wires have the same value, "RED". A red wire cut in a Dual Cut makes the bomb explode; a player whose wires are all red reveals them with the third action. The rulebook does not say whether a Dual Cut may name "red"; settled with the user (2026-12-15): it may not, and red wires leave a hand only through Reveal Your Red Wires.

### Validation tokens (page 6)

As soon as all 4 wires of a value are cut, place 1 Validation token on that number of the board: a reminder only.

### No more wires (page 7)

A player whose stand is empty is skipped; turns go on clockwise with the players who still have wires. Settled with the user (2026-12-15): a player left with no allowed action is skipped the same way.

### Communication (page 7)

- Forbidden: talking about the wires in one's hand, implying their value, recalling information from previous turns, sharing guesses and assumptions aloud.
- Allowed at any time: general tactics, the use of equipment, recalling special rules, reminding a teammate to use their Double Detector or other equipment.

## Equipment cards (pages 4, 6)

- As many cards as players are placed faceup over the board's checkmarks during setup; they are the only equipment of the mission (page 4).
- From the Mission cards (the user's reading, 2026-12-15): missions 1 and 2 put no Equipment card on the board ("none are available for this mission"). Mission 3's card: "From this mission forward: randomly deal a number of Equipment cards on the board equal to the number of players. If Equipment 11 (Coffee Mug) or 12 (Label =) is drawn, discard it and replace it with a new card." Mission 4's and 5's cards print nothing more about Equipment. The user settled that the replacement of cards 11 and 12 is mission 3's only: from mission 4 on, the cards are dealt at random, as many as players, with no card replaced unless that mission's card says so. This is the setup data (`equipment` in `missions.ts`); the cards are dealt by `equipment.ts` (Bomb Busters 05).
- A card becomes usable **the first time 2 wires of the value in its top-left corner have been cut**: slide it up to show the green checkmark (page 6, page 8).
- Every card is used **once**; flip it facedown afterwards.
- Each card's text says when it may be used. "Most can be used at any time by anyone, even not during their turn." A player may use several cards in a row.
- The X or Y Ray card can be combined with the Double, Triple or Super Detector "(to indicate 2 values along with several wires!)" (page 6).

The rulebook does not print the cards' texts, values or how they are chosen for the board. Settled with the user (2026-12-21, Bomb Busters 05):

- **Q2 (settled):** the cards on the board are drawn at random (seeded), as many as players, unless the mission card says otherwise (missions 1 and 2 none; mission 3 replaces 11 and 12; from mission 4 on none replaced).
- **Q3 (settled):** the 12 cards' values, names, texts and moments, read from the user's photo of the cards, are in the [phase 05 file](../epics/bomb-busters/phase-05-equipment.md#settled-with-the-user-2026-12-21) ("Settled").
- **Q21 (settled):** every numbered card's value is a blue value 1-12 and unlocks when 2 blue wires of it are cut. False Bottom (no number) comes only with the Surprise boxes (mission 9 on, Q24).
- **Q12:** while a teammate's answer is pending nothing else may happen, no Equipment either.

**The cards that change a Dual Cut** (online, Bomb Busters 05). The Triple Detector, the Super Detector and the X or Y Ray are not played with `use-equipment` (`use-in-dual-cut`) but named in the `dual-cut` move itself, on your turn, and turn facedown when it is played (each logged in `equipmentLog`); the move is legal only while the card is on the board, unlocked and unused (`not-on-board`, `equipment-locked`, `equipment-used`).

- **Triple Detector (3):** `detector: 'triple'` with `target`, `second` and `third`, 3 different uncut wires of one teammate (any of their stands, as the Double Detector); the value is not yellow (`detector-no-yellow`).
- **Super Detector (5):** `detector: 'super'` with `target`, any uncut wire of the stand pointed at: every uncut wire of that stand is pointed at; the value is not yellow.
- **X or Y Ray (10):** `ray: { value, own }`, a second value (yellow allowed, not red, not the first one: `same-value`) that the player holds too, with their own wire of it. Alone it points at 1 wire; it combines with the Double, Triple or Super Detector ("to indicate 2 values along with several wires!", page 6), so every detector reads "a wire matches" as "a wire is either value".
- **Outcome, for every detector and value count** ("works like the Double Detector with 3 / ALL wires"): exactly one wire pointed at matches a value named: success, it is cut with the player's own wire of its value, nothing is said about the others (one may be red); 2 or more match: the teammate chooses which to cut among the matching ones (`choose-cut`; another wire is refused, `not-a-match`); none matches: failure, the dial advances 1 space and, with 2 or more wires, the teammate chooses which one gets the Info token with its real value (`choose-info`, never a red wire, asked even when only one is not red); every wire pointed at red: the bomb explodes; a single wire (a plain Dual Cut, or a Super Detector on a stand with one wire left): the token goes on it at once.
- **Walkie-Talkies (2):** `use-equipment { card: 'walkie-talkies', params: { give, with } }` from any seat at any time: `give` is one of the user's uncut wires (red and yellow too; never a cut or revealed one), `with` a teammate who still has an uncut wire (not yourself: `not-another-expert`; `no-uncut-wires`). The card turns facedown and the teammate is asked like a detector's teammate (`pending { kind: 'swap', seat, by, give }`, `actors` prompt `choose-swap`, everything else refused with `answer-first`); they answer `choose-swap { wire }` with one of their own uncut wires. Both wires then change stands at once, each to its sorted place (Q25) in the stand the other one left (an expert with 2 stands keeps the stand they gave from). Nothing is cut: the dial, the turn and the unlocking do not change, and the turn does not pass. Everyone sees who swaps with whom and the places (the pending offer, then `equipmentLog { card, seat, with, gave: { from, to }, got: { from, to } }`); each of the two sees the wire received as any own wire; nobody else sees a value.
- **Stabilizer (9):** `use-equipment { card: 'stabilizer', params: {} }` by the turn's seat before its action (any moment of your turn while no answer is pending is before your action, since every action ends the turn). It sets `stabilized` until the turn ends (`afterAction`, or a Coffee Mug skipping the turn), whatever the action is; it works with every Dual Cut above. During that turn a failed Dual Cut moves no dial (so it never reaches the skull), red wires pointed at do not explode the bomb, and a wrong blue or yellow wire still gets its Info token (the teammate still chooses it with a detector).

Assumptions (Bomb Busters 05, to confirm with the user):

- **X or Y Ray failure:** a normal failed Dual Cut, read as simply as possible: the dial advances 1 space and the Info token shows the wire's real value (with a detector, on the wire the teammate chooses); a red wire explodes the bomb as usual.
- **Triple or Super Detector with the X or Y Ray:** neither value may be yellow (each card's own condition holds).
- **Super Detector with 2 stands:** it points at the one stand the move names ("your teammate's whole tile stand", "ALL wires of the stand"), not at both stands of a player who has two.
- **Walkie-Talkies and the tokens:** a wire that moves carries no Info token: the token in front of the place it left is removed (left there, it would point at another wire once the stand is sorted again). A Label token (≠ or =) one of whose wires moves is removed; the others follow their wires, and one whose 2 wires are no longer next to each other (the new wire was placed between them) is removed too.
- **Walkie-Talkies placement:** among identical wires the new one goes right of them (so it never splits an "=" pair); `lastAction` and the older `equipmentLog` entries keep the places as they were when played.
- **Stabilizer on red wires only:** no token is placed (an Info token is a number or yellow) and the red wires stay uncut in the hand; the last action says `red-stabilized`, so the table knows they are red, as it would at a real table.

## Character cards and the Double Detector (page 7)

Each player may use the personal equipment on their character card **once per mission** (the quick reference says "once per game"); flip the card facedown afterwards.

**Double Detector:** during a Dual Cut, the active player states a value and points to **2 wires in a teammate's stand** instead of 1.

- **Either wire matches:** success. If both match, the teammate shares no details and chooses which of the 2 to cut.
- **Neither matches:** failure. The dial advances 1 space and the teammate places 1 Info token in front of one of the 2 wires (their choice).
- **Exactly 1 of the 2 wires is red** (and the cut fails): the bomb does not explode; the teammate shares no details and places the Info token in front of the wire that is not red.

The rulebook describes no other personal equipment. Settled with the user (2026-12-21):

- **Every base character card is a Double Detector** (so the cards are assigned automatically: the Captain card to the Captain, the others by seat, no pick step). New characters come only from mission 31 on (later boxes, phase 08+).
- **Both wires red:** the bomb explodes (the protection is only for exactly one red wire).
- **Naming "yellow":** allowed.
- **The failure token** shows the real value of the wire it is placed in front of, as for a plain failed Dual Cut.
- **One wire matches and the other is red:** success, the matching wire is cut, nothing is said about the other.
- **While a teammate's answer is pending** nothing else may happen (no other move, no Equipment, phase 05).
- **Exactly one red wire, online:** the teammate is still asked where the Info token goes, with the wire that is not red as the only legal choice, so nobody can tell from whether a prompt appears that a wire was red (a choice of the red wire is refused, `info-on-red`).

Online (Bomb Busters 04): a Double Detector is a `dual-cut` with `detector: 'double'` and `second`, the other wire of the same teammate. When the result is not a plain success by one match and the mission goes on (both wires match, or neither does and not both are red, the dial below the skull), the answer is pending (`pending`; the engine's `actors` names the teammate as a `prompt`), and the turn passes once they answer. While it is pending, everyone sees the two wires pointed at, the value named and who answers; only the teammate sees why there is a choice; the dial of a `choose-info` failure moves when the token is placed. Afterwards everyone sees the result only: the wire cut (`wire`, with the player's own wire) or the wire given the token.

## End of the game (pages 7-8)

- **Success:** all players' tile stands are empty.
- **Failure:** a red wire is cut, or the detonator dial reaches the skull. Change the Captain and restart the mission.
- After winning mission 8, open the first Surprise box (missions 9-19); the table on the back of the box tracks wins and losses per mission (page 7).

## Missions (pages 1-3, 7-8)

- **In the base box:** the 8 training missions on large Mission cards (Novice 1-3, Intermediate 4-7, Expert 8).
- **Surprise boxes:** 5 boxes "to open later". The rulebook names the "9-19 Mission box"; the component picture shows boxes labeled "20-30", "31-42" and "55-66"; the fifth box's range is not shown (Q20). The standee is for mission 66 (page 1).
- Some Mission cards carry a QR code to an audio file (also at `www.pegasusna.com/bombbusters-en`; page 8).
- Training missions 1, 2 and 3 do not use all 48 blue wires (page 3); which ones they use is on their cards (now given: see the table below).
- Settled with the user (2026-12-15): every mission has its own setup and its own special rules. The user gives them one mission at a time; each is written here and in the mission data as it arrives (Q18 stays open until all are in).

### Missions added (`missions.ts`)

| Id | Mission | Setup | Special rules |
| --- | --- | --- | --- |
| `dev` | **Development data, not a mission of the game** (Bomb Busters 01) | All 48 blue wires, 1 red, 2 yellow (exact counts), no Equipment, no "2 players" line | None |
| `m1` | 1, "TRAINING, Day 1", "Lesson 1: How to cut a wire" | 24 blue wires (1 to 6 only), no red, no yellow, no Equipment ("none are available for this mission"), no "2 players" line | None |
| `m2` | 2, "TRAINING, Day 2", "Lesson 2: How to cut a YELLOW wire" | 32 blue wires (1 to 8 only), 2 yellow drawn at random from 1.1 to 7.1 (pool), no red, no Equipment, no "2 players" line | None (the card reminds that no yellow Info token is used during setup: the rulebook's rule) |
| `m3` | 3, "TRAINING, Day 3", "Lesson 3: How (NOT!) to cut a RED wire" | 40 blue wires (1 to 10 only), 1 red drawn at random from 1.5 to 9.5 (pool), no yellow, no "2 players" line; Equipment from this mission on: as many cards as players at random, a drawn card 11 (Coffee Mug) or 12 (Label =) discarded and replaced (this mission only, settled with the user) | None |
| `m4` | 4, "TRAINING: First Day in the Field", "Time to put theory into practice!" | All 48 blue wires ("from this mission forward, you will play with ALL of the blue wires"), 1 red, 2 yellow (no pool); 2 players: 48 blue, 1 red, 4 yellow; Equipment: as many cards as players at random, none replaced | None: its back repeats the rulebook (Equipment usable after first cutting 2 wires of the card's value; the 2 yellow wires cut together, with 2 players 4 cut 2 by 2; the red wire avoided, revealed only when it is the last wire in a hand) and ends "Reminder: as soon as you feel ready to pass the test with your team, move on to mission #8" |
| `m5` | 5, "TRAINING: Second Day in the Field", "This is a minefield, not the yellow brick road...." | 1 red; yellow "2 out of 3" (the card's footnote: before dealing, draw 3 yellow tiles at random, put the 3 yellow markers "?" side up on their values, shuffle the 3 tiles facedown, add 2 to the blue tiles and put the third out of play unrevealed); no pool; 2 players: 2 red, yellow "2 out of 3". **Inferred, not printed** (`inferred` in the data): all 48 blue wires (the card has no blue line; mission 4 said "from this mission forward") and Equipment as many cards as players at random, none replaced (the card says nothing about Equipment) | None: its back (checked on the card, 2026-12-21) only says "NEW: 2 out of 3: 2 yellow wires have to be cut together, but those 2 wires could have 3 possible values" and ends with the reminder to move on to mission #8 |
| `m6` | 6, "TRAINING: Third Day in the Field", "What is bold, yellow, and ready for a new action? 4 YELLOW wires that must be cut!" | 1 red, 4 yellow (no pool); 2 players: 2 red, 4 yellow. **Inferred, not printed**: all 48 blue wires and Equipment as many cards as players at random, none replaced | None: its back says the 4 yellow wires are one value, usually cut 2 at a time (Dual Cut) and by a Solo Cut only when a player holds ALL the remaining yellow wires (all 4, or the last 2 after 2 are cut), and ends with the reminder to move on to mission #8 |
| `m7` | 7, "TRAINING: Last Day of Class", "Looks like you're seeing double! Are you RED-y?" | 1 red "1 out of 2"; 2 players: "1 out of 3". Before dealing: draw the 2 red tiles at random, put the 2 red markers "?" side up on their board spaces, shuffle the 2 tiles facedown, one joins the blue pile and the other is out of play, both unrevealed. **Inferred, not printed**: all 48 blue wires and Equipment as many cards as players, none replaced | None: "NEW: 1 out of 2" - only one red wire is in play but it could have 2 possible values (3 with 2 players) |
| `m8` | 8, "FINAL EXAM", "Today is the big day! Your extensive bomb disposal training missions have led you here. Are you ready to face the fuse and pass the Final Exam?" | 1 red "1 out of 2", 2 yellow "2 out of 3"; 2 players: red "1 out of 3", yellow x4 (exact). **Inferred, not printed**: all 48 blue wires and Equipment as in 7 | None ("apply everything you have learned"). Success: "Well done! You are now official members of the BOMB BUSTERS brigade!" Failure: "Luckily, it was a fake bomb...study some more and retake the test!" |

Missions 1-3 were checked against photos of the cards (2026-12-21): the setup lines above match, except that the cards to replace on mission 3 are 11 (Coffee Mug) and 12 (Label =), not 2 (Walkie-Talkies) as first noted. Their backs only repeat the rulebook (mission 1: Dual Cut and Solo Cut; mission 2: yellow wires count as one value, a wrongly cut yellow gets a "yellow" Info token; mission 3: a red wire explodes the bomb, Reveal Red Wires, and the Equipment rule: cut 2 wires matching a card's value to bring it into play, one use) and end with "As soon as you feel ready to pass the test with your team, move on to mission #8!" on mission 3; **no success or failure text is printed on these three cards**. Missions 4-6 were checked on the cards too (2026-12-21; 4 and 5 already matched; 6 added, its blue wires and Equipment inferred as in 5); their backs print no success or failure text either, only the reminder to move on to mission #8. Mission 7 prints none either. So missions 1-7 have no printed texts: they share one generic success and one generic failure line (settled with the user, 2026-12-21; keys `missions.training.success` / `.failure`); mission 8 prints its own (keys `missions.m8.*`). Missions 7-8 were given on 2026-12-21; their blue wires and Equipment are inferred like missions 5-6, to confirm if a card says otherwise. The Equipment cards on the board are data only until phase 05.

## Hidden and open information

What each player sees at the table, from the rules above (the online views follow this; see Bomb Busters 01):

- **Own hand:** every uncut wire's value (decimal values of red and yellow included).
- **A teammate's hand:** the number of wires on each stand and their positions (the stands are sorted, so a position says something), which positions are cut (and their values, faceup at that position), and every Info token with the wire it points to. Never an uncut wire's value.
- **Open to all:** the Mission card, the red and yellow markers on the board (blank or "?"), the Validation tokens, the Equipment cards and which are usable or used, each character card's state, the detonator dial, the value stated in each Dual Cut and its target.
- **Hidden from all:** the tile set aside in an "x out of y" setup, the deal, the seed.

## Read from the pictures (not data)

These lines come from the small pictures in the rulebook. They are partly legible, may belong to a different printing, and must be checked by the user against the physical cards before any of them becomes data.

**Mission cards**

- Mission 1 (page 2): now given by the user (see [Missions added](#missions-added-missionsts)).
- Mission 5 (page 2): now given by the user (see [Missions added](#missions-added-missionsts)).
- A mission back (page 2) seems to read: "NEW: '2 out of 3': 2 yellow wires have to be cut together, and those 2 wires could have 3 possible values. Reminder: As soon as you feel ready to pass the test with your team, move on to mission #8!"
- A mission back (page 4), now known to be mission 4's (given by the user), seems to read: equipment "becomes possible after cutting 2 wires matching the value shown on the card"; "There are 2 yellow wires to cut together (with 2 players, there are a total of 4, to be cut 2 by 2)"; "There is 1 red wire that must be avoided and not cut during the mission. It can be revealed only when it is the last wire left in a player's hand."
- Mission 8, "FINAL EXAM" (pages 1, 3): yellow "x2 out of 3", and seemingly a red "1 out of 2"; its back mentions a FAILURE text ("Luckily, it was a fake bomb...") and a SUCCESS text that sends the team to the "Missions 9-19" box.
- Mission 9, "A Sense of Priorities" (page 3, setup example): 1 red and 2 yellow wires.

**Equipment cards** (the number is the value in the top-left corner)

- 1, "Label ≠": put the ≠ token in front of 2 adjacent wires of different values; "Can be used at any time".
- 2, "Walkie-Talkies": swap 2 wires (three numbered steps, not legible); "Can be used at any time".
- 3, "Triple Detector": during a Dual Cut, state a value (seemingly "but not a yellow") and point to 3 wires on a teammate's stand; "To use on your turn".
- 9, "Stabilizer": play it BEFORE a Dual Cut, during your turn: if the action fails, the dial does not move; if a red wire is cut, the bomb does not explode.
- Named in the text but not shown: "X or Y Ray", "Super Detector". The "=" token suggests a card that uses it.

**Character cards**

- Three cards are shown (one is the Captain); each says "Personal Equipment: Double Detector".

**Board**

- Five Equipment spaces above the number track 1-12; the dial has colored sections with player-count symbols and a skull section (its sections are now settled from the user's photo of the board: see [The detonator dial](#the-detonator-dial-settled-with-the-user-2026-12-15)).

## Settled with the user (2026-12-15)

The questions of [Bomb Busters 01](../epics/bomb-busters/phase-01-rules-core.md); the numbers stay as they were asked.

- **Q1 The detonator dial:** clockwise, the 5-bunny section, 4, 3, 2, one empty section, the skull; the needle starts on the player count's section and moves 1 section per failed cut, so the Nth mistake explodes with N players (see [The detonator dial](#the-detonator-dial-settled-with-the-user-2026-12-15)).
- **Q5 Info tokens:** the supply is unlimited online; a token is always placed. (How the physical tokens are numbered no longer matters.)
- **Q6 The deal:** one tile at a time, starting with the Captain's (first) stand and going clockwise, so the first stands get one more when the tiles do not divide evenly. With two stands per player (Q22): every player's first stand in turn, from the Captain clockwise, then every second stand, each round starting with the Captain again; so the Captain's stands get the extra tiles first, then clockwise.
- **Q7 Naming red:** a Dual Cut may not name "red".
- **Q8 A wire with an Info token:** a Dual Cut may point at it (naming the token's value then always succeeds).
- **Q9 Solo Cut:** it cuts every remaining wire of the value, 2 or 4; a player holding all 4 cannot cut only 2.
- **Q10 Yellow Solo Cut:** allowed when the player holds all the remaining yellow wires, whether 1, 2 or 3; yellow counts are normally even.
- **Q13 No legal action:** a player left with no allowed action is skipped, like a player with an empty stand.
- **Q14 Clockwise and "to the left":** clockwise is the seat order `p1`, `p2`, … in which players joined; the Captain passes to the next seat in that order.
- **Q15 No blue wire at setup:** that player places no setup Info token.
- **Q16 The active player's own wire:** the active player chooses which of their identical wires is cut and names it in the Dual Cut move.
- **Q17 The skull:** the mission ends at once and no Info token is placed; the end screen may reveal every wire.
- **Q18 Missions (partly):** every mission has its own setup and special rules; the user gives them one mission at a time, and each is added as it arrives (the data itself stays open).
- **Mission 3's Equipment replacement:** "If Equipment 11 (Coffee Mug) or 12 (Label =) is drawn, discard it and replace it" applies to mission 3 only; from mission 4 on the cards are dealt at random, as many as players, with no card replaced unless that mission's card says so.

## Not settled by the rulebook

Each question is repeated, with a recommendation, in the phase where it is needed ([01](../epics/bomb-busters/phase-01-rules-core.md), [04](../epics/bomb-busters/phase-04-double-detector.md), [05](../epics/bomb-busters/phase-05-equipment.md), [06](../epics/bomb-busters/phase-06-setup-missions-and-history.md), [08](../epics/bomb-busters/phase-08-missions-9-19.md)).

| # | Question | Where |
| --- | --- | --- |
| Q18 | The training missions' setup data and special rules (wires, red and yellow counts, "x out of y", 2-player changes, equipment, special rules), given by the user one mission at a time: missions 1-8 given (blue wires and Equipment of 5-8 inferred, not printed); only the data of the later boxes is open | 01, 06 |
| Q19 | The rules (A), (B), (C) added by the Surprise boxes | 08 |
| Q20 | The Surprise boxes: their ranges and contents | 08 |

## Outside the rulebook (unverified)

A web search (2026-12-15) found, without checking a copy: the French edition by Cocktail Games (2024, the publisher's own; the game is "Bomb Squad" in Japan), 66 missions in all (8 in the base box, 58 in the five Surprise boxes), a separate "kit" of 11 more missions, and the French rulebook as a PDF on cocktailgames.com. None of it is used as data until the user confirms it.

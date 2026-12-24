# Bomb Busters: rules reference

[← Master plan](../PLAN.md) · [Bomb Busters epic](../epics/bomb-busters/EPIC.md)

Written from the rulebook `docs/rulebooks/BombBusters.pdf` ("Complete guide to not explode", US edition v1.0, Pegasus Spiele North America with permission from Cocktail Games, © 2024; 8 pages; kept out of git) before any code exists. It records only what the rulebook says, with its page numbers. Much of the game is printed only on the cards (the 8 training Mission cards, the 12 Equipment cards, the 5 Character cards) and on the board (the detonator dial), and those are shown in the rulebook only as small pictures: what can be read in them is listed under [Read from the pictures](#read-from-the-pictures-not-data) and is **not** data until the user checks it against the physical pieces. The points the user has settled are under [Settled with the user](#settled-with-the-user-2026-12-15); every point still open is listed under [Not settled by the rulebook](#not-settled-by-the-rulebook) and in the phase files' Open questions, marked "Assumption (to confirm)" or "Question". The "Files" table is written with the code (Bomb Busters 01).

## Files (`games/bomb-busters/rules/src`)

Package `@bomb-busters/rules`; the engine adapter is imported only as `@bomb-busters/rules/definition`.

| File | What it holds |
| --- | --- |
| `wires.ts` | The 70 tiles as faces (`'7'` blue, `'3.5'` red, `'4.1'` yellow; identical tiles share a face), each with its color, sort key and play value (a number, `'yellow'` or `'red'`); `TILE_TOTALS`, checked when the module loads; `tileOf`, `sortFaces`, `isNamedValue` |
| `missions/` | The missions (Bomb Busters 07 split the old `missions.ts`): `types.ts` (`MissionSetup`: blue numbers used, red and yellow `WireCount` exact or "x out of y" with an optional `pool`, Equipment `none` / `per-player` with `redraw` and whether False Bottom is in the draw, `sequence`, `timer`; `Mission`: `box` `training` / `box-1`, `card`, `twoPlayers`, `inferred`, `rules` (the rule ids), success and failure text keys), `training.ts` (`dev`, `m1`-`m8`), `box-1.ts` (`m9`-`m19`; `m19` sets `timerMs` and `timerPopups`), `box-2.ts` (`m20`-`m30`; `m30` sets `timerMs` and only the `opening` popup; `BOX_2_IDS`, `BOX_2_MISSIONS`; `box` `box-2` in `MISSION_BOXES`), `index.ts` (`MISSIONS`, `MISSION_IDS`, `setupFor`, `poolOf`, `checkSetup`, `missionOf`, `isMissionId`) |
| `missions/modules.ts` | The `MissionModule` contract and the registry by rule id (`MISSION_RULES`); `modulesOf(board)` gives a board its modules and the core rules call only the hooks, never a mission by name. Hooks: `setup` (after the deal), `predeal` (wires a module deals itself before the shuffled deal), `holdDeal` (a setup step before the deal goes on the stands, finished with `finishDeal`), `view` (the module's open data for a viewer), `schedule` / `checkSystem` / `playSystem` (system moves such as `time-up`), `clock` (a pass after every move with its time), `rebase` (prepared positions, test routes), `nextTurn`, `startTurn`, `popup` (the seats an open message waits for; the core refuses every move but `ack-popup` with `popup-open`), `checkMove` / `playMove` / `moves` (the mission's own moves), `checkAction` (an action refused now), `canAct`, `checkEquipment`, `onNamed` (a named value explodes the bomb), `onFailedCut` (a failed Dual Cut explodes, or its Info token shows another value, or the owner chooses it among the values named), `afterCut`, `fakeInfo`, `actsAsRed`, `infoStep` (`skips`, `check`, `fakes`), `unlock`, `equipmentAdded` (False Bottom's cards). Added by Bomb Busters 08: `tokenOf` (what a true Info token shows on a wire, or that none may go there; read by `placeInfo`, `infoOn` and Post-It), `postItOnCut` (Post-It may go on the user's own cut blue wires), `layStand` (orders a stand's tiles from the deal order, in `setup.ts`), `ignoresEquipment` (a wire no Equipment can use, read through `hand.ts`), `infoStep.ownMove` (the seat's setup step is the module's own move; `place-info` refused), `waitsFor` (one seat must answer the module: `checkMove` refuses everything else with `answer-first`, `actors` lists a `prompt`, `legalMoves` gives its answers, and `afterAction` runs only once nothing is awaited), `cannotAct` (a seat `canAct` would let play may not; the turn order and the Coffee Mug follow it), `checkClue` / `clueOf` / `named` (naming with a clue, Q83-Q84; `named` is called first in `dualCut`, `soloCut` and General Radar's `apply`, and may end the mission), `endAction` (once the action is resolved, after the Validation tokens, before the next turn: mission 29's reveal). Open data is `Board.missionData[rule]` (in every view); hidden data (decks and their order, the radar log) is `GameState.missionSecret[rule]`, never in a view |
| `missions/numberCards.ts`, `shuffle.ts` | The 12 Number cards (values 1-12) and the seeded shuffle each module uses for its own deck after the deal and the Equipment draw (`shuffle.ts` is shared with `setup.ts`), so a seed's deal stays the same |
| `missions/sequence.ts` | Missions 9 and 16: 3 Number cards a, b, c and the Sequence card (side A 2 wires, side B 4); `lockedValues`, `onNamed` (reason `locked`), `afterCut` counts any cut, a player holding only wires they cannot cut explodes the bomb when their turn begins (Q60) |
| `missions/timer.ts` | The mission timer (10, 19 and 30): a stored deadline, `schedule` returns `time-up` (and, for mission 19, the system move `timer-popup` at 10 minutes left), `clock` starts it when play begins, pauses it while a seat is held or a popup is open and stops it at the end; the popups (`opening` in missions 19 and 30, `surprise` in 19) are open data `timer.popup { id, acked }` closed by the seat move `ack-popup`; the view sends the time left and whether it runs, never the deadline or whether the surprise happened |
| `missions/snip.ts` | Mission 10's `snip` move: after the setup tokens and each turn nobody is active (`turn: null`); the first `snip` received wins, later ones get `turn-taken` |
| `missions/redValue.ts` | Mission 11: one public Number card whose wires act as red (`actsAsRed`, `redValueOf`), no setup token on them (`infoStep`), none for the 2-player Captain |
| `missions/redTape.ts` | Mission 12: a Number card on each Equipment card (`BoardEquipment.number`), the `unlock` hook needs both pairs, `equipmentAdded` for False Bottom's cards |
| `missions/redAlert.ts` | Mission 13: `predeal` (the 3 red wires, one per expert), `holdDeal` and `choose-red-stand { stand }` (an expert with two stands and one red wire chooses its stand before the blue deal, Q63; `no-red-stand-choice`, `no-such-stand`; `choosing` in the open data), `infoStep` (a random drawn token per expert, `wrong-info-value`, a token with no match set aside faceup), the `cut-reds { wires }` move, `reveal-red-off`, `canAct` |
| `missions/roles.ts`, `missions/rookie.ts`, `missions/rhett.ts` | The `role` on the Captain's character card; mission 14's rookie (`onFailedCut` explodes with reason `rookie`, `rookie-no-stabilizer`); mission 17's Rhett (`infoStep.fakes`: 2 fake tokens with `place-info { wire, value }`, `fakeInfo`, `onFailedCut` puts the stated value, `rhett-no-equipment`) |
| `missions/facedownEquipment.ts` | Mission 15: the Equipment cards stay facedown (their ids only in `missionSecret`, never in `state.equipment` nor a view until flipped), the Number deck with its faceup card, `afterCut` flips the leftmost card when the 4 wires are cut, each flip and discard logged for the toasts |
| `missions/batRadar.ts` | Mission 18: General Radar always ready, the Number deck, the turn's start (`startTurn` reveals the card and runs the radar), `indicate { seat }`, `checkAction` (`indicate-first`, `must-cut-value`), `nextTurn` (the turn passes left of the active expert), `radar-automatic` (Q68). `turn` points to the indicated seat; the active expert is `missionData['bat-radar'].active`. Only the current turn's answers are in the view; the log of every turn is in `missionSecret`, not in `equipmentLog` (Q58) |
| `missions/xWires.ts`, `missions/parityTokens.ts`, `missions/countTokens.ts` | Mission 20: `layStand` puts the last tile dealt to each stand at the far right, `missionData['x-wires'].wires` keeps their ids, `afterCut` removes the token of a cut wire, `infoStep.check` refuses a setup token on one (`x-wire`), `ignoresEquipment` (no detector, X or Y Ray, Post-It or Label on it; the Super Detector skips it; General Radar does not count it). Mission 21: `InfoValue` gains `even` / `odd`, `tokenOf` gives a blue wire its parity and a yellow wire its yellow token. Mission 24: `InfoValue` gains `x1` / `x2` / `x3`, `tokenOf` counts the wires of the value on the wire's own stand, cut ones included, and gives none when 4 (`no-count-token` at setup and Post-It; a failed cut only advances the dial, `noToken` in the last action), `postItOnCut`; a swapped wire loses its token, the others stay (Q91) |
| `missions/negativeTokens.ts`, `missions/tokenGift.ts`, `missions/tokenLine.ts`, `missions/yellowTokens.ts`, `missions/standTokens.ts` | Mission 22: `place-negatives { values }` as the setup step (`infoStep.ownMove`; 2 values missing from the whole hand, or as many as are missing; `missionData['negative-tokens'].tokens`), then, once the second yellow wire is cut, `give-token { value }` to the player on the left, who answers `place-token { wire }` or `{ stand }` (`must-use-wire` when a wire fits). Mission 27: `take-token { value }` from the line (`missionData['token-line'].line`, drawn from the 26 tokens with the seed), then the same `place-token`. `yellowTokens.ts` is the shared round (`TokenRoundData`: `started`, `choosing`, `placing`, `beside`; once per mission, started by `afterCut`, awaited through `waitsFor`); `standTokens.ts` gathers the tokens beside a stand (`StandToken`: `missing` / `received`) for the client |
| `missions/careless.ts`, `missions/noDetectors.ts` | Mission 28: role `careless` on the Captain's card, equipment `none`, `onFailedCut` explodes (reason `careless`), `careless-no-equipment`. Mission 27: every card's equipment `none` (`PersonalEquipment` gains `none`; `no-detector`), no setup token for the 2-player Captain |
| `missions/cutFour.ts` | Mission 23: `missionData['cut-four']` (`value`, `deck` count, `discarded`, `done`), the 7-card facedown deck and its order in `missionSecret`, `startTurn` discards the top card at the end of a round, `onNamed` explodes on the value (`locked`), `canAct`, and the move `cut-four { wires }` (4 wires, once; all of the value: cut, no dial move, the turn ends, the deck goes faceup unlocked; else `red-wire`) |
| `missions/clues.ts`, `missions/clueList.ts`, `naming.ts` | Mission 25: `clueList.ts` is the fixed clue data (`{ id, value, kind }`, `kind` text / fingers / dice, neutral ids), `clues.ts` offers one per value 1-12, shuffled with the seed at each `startTurn` (`missionData.clues.offered`, ids only), `checkClue` (`clue-not-offered`, `wrong-clue`), `named` (a value sent without a clue was said aloud: dial +1 once per move, the skull explodes with `detonator`). The state keeps value and clue; `viewFor` strips the value where a clue was used (`withoutClued`: last action, pending detector `value` / `ray`, radar log), and one helper (`namedValues`) reads the value on a state or a view |
| `missions/flipNumbers.ts` | Mission 26: `missionData['flip-numbers']` (`faceup`, `facedown`, `removed`, `opening`: who began the turn, `returned`, `skipped`), `checkAction` (`number-facedown`), `named` flips the card, `afterCut` removes it, `nextTurn` turns the rest faceup when none is, `cannotAct` skips an expert with no wire of a faceup value |
| `missions/guessing.ts` | Mission 29: hands, the deck's order and the card put down in `missionSecret.guessing`; open data `counts`, `deck`, `discarded`, `guesser`, `down`, `reveal` (`GuessReveal`: `result` missed / advanced / skull, `to` hand / discard / deck / table); the module's `view` adds the viewer's own `hands` and, for the guesser, `card`. `startTurn` finds the guesser, `waitsFor` asks `put-number { card }`, `endAction` reveals, discards, picks up and draws (Q88, Q90); `numberHandOf` reads a seat's cards on the state or its own view |
| `missions/speedStages.ts`, `missions/speed.ts`, `missions/mute.ts`, `missions/yellowShot.ts` | Mission 30 (module `speed`, on the `timer`): `SPEED_STAGES` is the table of stops as data (time, window, cards revealed, effect), with `speedGoAt`, `SPEED_START_MS` (Q98) and `SPEED_END_MS`. `speed.ts`: the system moves `speed-stop` and `speed-go`, placed by the time left on the mission's clock; a stop closes the table (`speed-stopped`), cancels a pending answer (Q99), checks the card (`speedCardCut`, 2 wires), plays the effect and reveals the next card or cards; with three cards `speedValues` limits the cuts (`speed-values-only`), `cannotAct` skips an expert with none of them and `endAction` wins at the 12th wire. Open data `missionData.speed`: `step`, `open`, `cards`, `stops` (what each stop did), `mute`, `skipped`, `shot`, `ping`, `reports`, and in a view `leftMs`, the time left before the next step. `yellowShot.ts`: `cut-yellows { wires }`, asked through `waitsFor` (`yellow-wires`, `no-yellow-shot`; reason `yellow-shot`), `yellowsLeft`. `mute.ts`: `ping { wire }` or `{ sign }` from the mute seat (`not-mute`, `bad-ping`), `report-speech` from any other (`nobody-mute`, `you-are-mute`, `report-too-soon` for 10 seconds, until the system move `speech-ready`) |
| `types.ts` | `SeatId` `p1`-`p5` (table order is clockwise), `DIAL_SECTIONS` and `dialStart`, `Slot` (face, `uncut` / `cut` / `revealed`, Info token), `WireId` (`p2:1:4` = seat, stand, position, from 1; never the tile), `Marker`, `InPlay`, `Character` (the Captain's card or not, its `equipment` `double-detector`, `used`), `DetectorKind` (`double` / `triple` / `super`), `PendingAnswer`, a union by `kind`: `PendingDetector` (`kind: 'detector'`, a detector waiting for the teammate: `seat` who answers, `by`, `detector` (missing when the X or Y Ray alone asks Rhett for the token's value, mission 17, Q66), the `wires` pointed at (2 or more; 1 in that case), `value`, `ray` (the X or Y Ray's second value, if used), `prompt` `choose-cut` / `choose-info` only in the teammate's view; the state's `StatePendingDetector` adds `own`, `rayOwn`, `second`, `third`) or `PendingSwap` (`kind: 'swap'`, the Walkie-Talkies: `seat` asked, `by`, `give` the offered wire's place, `prompt: 'choose-swap'` only in the asked teammate's view); a stored pending without `kind` reads as a detector, `LastAction` (a Dual Cut with a detector adds `detector`, `second` / `third` as the move named them, `pointed` (every wire pointed at) and `wire`, the wire cut or given the token; `ray` with the X or Y Ray; `stabilized` with the Stabilizer; the result `red-stabilized` when only red wires were pointed at under the Stabilizer), `Board` (what the state and a view share, with `characters`, `pending`, `stabilized`, `equipment`, `labels`, `equipmentLog`), `GameState`, `WaitingState`, `slotAt`, `wiresOf` |
| `hand.ts` | A hand (both stands), `heldOf`, `namedValuesIn`, the public counts (`cutCount`, `inPlayCount`, `uncutElsewhere`), `checkActionTurn`, `endMission` |
| `setup.ts` | `createGame({ seats, mission, seed, captain? })`: the Captain (seeded draw unless given; `nextCaptain(seats, last)` gives a later mission's: the first seated seat after the last Captain, going round), the stands per player count, red and yellow drawn (from the mission's pool, if any) with their markers, "x out of y" with the set-aside tiles, the deal (every first stand from the Captain clockwise, then every second stand; `dealWires` counts a module's predealt wires as dealt, so each stand gets its usual share of all the tiles; a module may hold the deal back, `holdDeal`, and `finishDeal` puts it on the stands later), the sorting, the dial, then the Equipment cards (a seeded shuffle of the 12 ids after the deal, so a seed deals the same wires with or without them); `charactersFor(seats, captain)`: the character cards (the Captain card to the Captain, the others by seat, no pick: every base card is a Double Detector) |
| `info.ts` | The setup Info tokens: `place-info`, from the Captain clockwise, one per player, blue only, skipping players without a blue wire |
| `equipment.ts` | The 12 numbered Equipment cards as data (`EQUIPMENT_IDS`, `EQUIPMENT`: `id`, `value` 1-12, printed `name`, `moment` `any-time` / `your-turn` / `start-of-turn`, `kind` `token` / `dial` / `turn` / `radar` / `detector` / `swap`); `BoardEquipment` (`id`, `unlocked`, `used`, `usedBy`); `equipmentOnBoard(setup, players, shuffled)` (none, or the first `players` cards of the shuffled deck skipping the mission's `redraw` values, sorted by value); `unlockEquipment` (2 cut blue wires of the value); `cutWires(state, wires)`, the one place every cut goes through (Dual Cut, detectors, Solo Cut), which unlocks the cards; `DUAL_CUT_CARDS` (Triple Detector, Super Detector, X or Y Ray: named in a `dual-cut`), `checkCardReady` (`not-on-board`, `equipment-used`, `equipment-locked`), `markCardUsed`; `EquipmentLogEntry` (the public log, one entry per card used; the Dual Cut cards and the Stabilizer log `{ card, seat }`). From mission 9 the draw has 13 cards: **False Bottom** (`FALSE_BOTTOM`, no value, `instant`; unlocks once 2 yellow wires are cut, left out of the draw when the mission deals fewer than 2; `use-equipment` refuses it with `instant-effect`; `cutWires` runs it at once: 2 numbered cards not on the board, drawn from the rest of the shuffled deck, each locked or unlocked by the wires already cut, logged in `equipmentLog` as `{ card: 'false-bottom', added }`); the board holds up to 7 cards |
| `equipmentUse.ts` | `use-equipment { card, params }` (`UseEquipmentMove`, a union by `card`; each card's choices in `EquipmentParams`); `checkUseEquipment` (`not-on-board`, `equipment-used`, `equipment-locked`, `not-playing`, `use-in-dual-cut` for the Triple / Super Detector and the X or Y Ray, `not-your-turn` for a `your-turn` / `start-of-turn` card outside your turn, `equipment-not-ready` for a card whose effect is not written, then the card's own `check`); `playEquipment` (the card facedown with `usedBy`, then its effect; the turn does not pass); the registry `EQUIPMENT_EFFECTS[card]` (`check`, `apply`, `moves`); `equipmentCandidates` for `legalMoves` |
| `dualCut.ts` | `dual-cut { target, value, own, detector?, second?, third?, ray? }`: the checks of the values named and the player's own wires (`checkNamed`), the X or Y Ray's (`ray { value, own }`: card ready, `same-value`, the second value held), then `checkDetector`; the cut itself resolves in `detector.ts` |
| `detector.ts` | The detectors and how every Dual Cut resolves: `checkDetector` (none: no other wire; `double`: the character card unused (`detector-used`) and `second`; `triple`: the card ready, `second` and `third`; `super`: the card ready, no other wire, it points at every uncut wire of `target`'s stand; `bad-detector` for the wrong wires, `same-wire`, `not-same-teammate`, `detector-no-yellow` for yellow with the Triple or Super Detector), `pointedWires`, `resolveDualCut` (the cards turn facedown and are logged; one wire matching either value named: cut, with the own wire of its value; 2 or more: `choose-cut` pending; none: `red-wire` if every wire is red (`red-stabilized` and nothing else with the Stabilizer), `detonator` at the skull (never with the Stabilizer), else `choose-info` pending with 2 or more wires (also when only one is not red), or the token at once on a single wire; the dial moves when the token is placed, not with the Stabilizer), the answers `choose-cut { wire }` / `choose-info { wire, value? }` (`checkAnswer`: `answer-first`, `wrong-answer`, `not-pointed`, `not-a-match`, `info-on-red`; `value` only when the owner chooses the token's value, `infoChoices`, mission 17's Rhett after the X or Y Ray: `choose-info-value`, else `no-info-value`; `answer`) |
| `walkieTalkies.ts` | The Walkie-Talkies: the effect (`params { give, with }`: one of the user's uncut wires, red and yellow allowed, and a teammate with an uncut wire; `not-another-expert`, `bad-seat`, `not-your-wire`, `already-cut`, `no-uncut-wires`) starts a `PendingSwap`; the answer `choose-swap { wire }` (`checkSwapAnswer`: `answer-first`, `wrong-answer`, one of the asked teammate's own uncut wires) and `swapWires` (each wire to its sorted place in the stand the other left, right of identical ones, without its Info token; Label tokens of a moved wire, or no longer adjacent, removed, the others follow their wires; logged by places; the turn does not pass) |
| `soloCut.ts` | `solo-cut { value }`: every remaining wire of the value in the player's hand, counted from public data; a value whose wires act as red (mission 11) explodes the bomb (`red-wire`, Q62) |
| `revealRed.ts` | `reveal-red`: every wire left in hand is red; each revealed red wire also removes the red marker of its face from `markers` (with "?" markers only that wire's; wires that merely act as red, mission 11, have none), so every view's Number track drops it |
| `turns.ts` | `canAct`, `beginPlay`, `afterAction` (the Stabilizer ends, Validation tokens, success, the next turn skipping empty stands and players with no action), `skipTurnTo` (Coffee Mug; the Stabilizer ends too) |
| `equipmentEffects.ts` | The effects of Label ≠ / Label = (`params { wires: [a, b] }`: 2 adjacent wires of the user's own stand, cut ones allowed; yellow-yellow and red-red count as identical; `not-adjacent`, `not-different`, `not-same`; the token goes in `labels`), Post-It (`{ wire }`; `has-info`), Rewinder (`{}`; `dial-at-start`), Emergency Batteries (`{ characters: SeatId[] }`, 1 or 2 used cards flip back: `bad-cards`, `no-used-card`, `not-used-card`), Coffee Mug (`{ next }`: another seat that can play; `not-another-expert`, `cannot-play`; `skipTurnTo` in `turns.ts`) General Radar (`{ value }` 1-12; the answer per seat and stand goes in `equipmentLog`) and the Stabilizer (`{}`, the turn's seat before its action: `stabilized` until the turn ends); every use is appended to the public `equipmentLog` (`EquipmentLogEntry`) |
| `moves.ts` | `BombBustersMove`, `checkMove` / `applyMove` (while an answer is pending only the teammate's answer passes, no Equipment either (`answer-first`); `no-answer-pending` for an answer without one; the turn passes once a detector is answered, not after a swap), `canActInView`. Mission moves (`MissionMove`): `snip`, `indicate { seat }`, `cut-reds { wires }`, `cut-four { wires }`, `place-negatives { values }`, `give-token { value }`, `take-token { value }`, `place-token { wire | stand }`, `put-number { card }`, `cut-yellows { wires }`, `ping { wire | sign }`, `report-speech` (the last two at any time, `isSignalMove`); `dual-cut`, its `ray`, `solo-cut` and General Radar's `params` get an optional `clue`; `place-info` has an optional `value` (Rhett's fake tokens only); the seat move `ack-popup` (the OK of missions 19 and 30) and the system moves `time-up`, `timer-popup`, `speed-stop`, `speed-go` and `speech-ready` (only from `'system'`, when due). All are in `legalMoves`, the move schema and `canActInView`. `EndReason` adds `locked`, `rookie`, `time`, `careless` and `yellow-shot` (`END_REASONS`, read by the Mission record and the server's schema) |
| `legal.ts` | `legalMoves(board, seat)` on a state or a view (one own wire listed per value in a Dual Cut; the Double Detector's cuts next, one per pair of a teammate's wires and value, while the card is unused; then a sample of the cuts with the Equipment cards once ready: the Triple Detector on 3 wires next to each other in a hand, the Super Detector on each stand, the X or Y Ray on every wire with every pair of values and with each detector on those wires; then the usable Equipment cards, from any seat for `any-time` ones; while an answer is pending, the teammate's legal answers only, every uncut wire of theirs for a swap) |
| `views.ts` | `viewFor(state, viewer)`: own faces, cut and revealed faces, Info tokens, the board, the character cards, the Equipment cards (unlocked, used, by whom), `stabilized`; a pending answer (`kind`; a detector's `detector`, `wires`, `value`, `ray`, never the active player's own wires; a swap's `give`, a place, never its value) with its `prompt` for the answering teammate only; every face once the mission is over; never the set-aside tiles or the RNG. Mission fields: `missionData` (each module's open data), `held` (seats given up), `turn: null` (nobody active, mission 10), `Character.role` (`rookie` / `rhett` / `careless`), `infoIsFake(view, seat)` for Rhett's tokens, Number cards on Equipment cards, facedown cards counted without identity |
| `table.ts` | The waiting table until the chosen number of players is seated (as Fantastic Factories); after a mission it keeps `lastCaptain`, so the deal makes the next seat the Captain |
| `definition.ts` | `bombBusters`: `meta` (`coop`, 2-5 seats, `leave: 'hold'`), `configSchema` (`players`, `mission`), the lobby schema, `moveSchema` (`dual-cut` with `detector` `double` / `triple` / `super`, `second`, `third` as the detector needs, `ray { value, own }`; `use-equipment` a nested union by `card`, each card's `params` schema), `actors` (never anyone for Equipment; the turn seat; while a detector or the Walkie-Talkies wait, the teammate as `{ kind: 'prompt', prompt: 'choose-cut' \| 'choose-info' \| 'choose-swap' }`), `validate` / `apply`, `started`, `outcome` (lost: `red-wire` or `detonator`); `setup` with a played `previous` (Retry or Next mission, a rematch every seated player accepts) deals to whoever is still seated (2 or more) with the Captain moved to the next seat |
| `random-play.ts` | `agentMove`: plays from its own view (Solo Cut and Reveal Red first, then the likeliest Dual Cut, sometimes a guess, sometimes its likeliest cut with a detector or the X or Y Ray; now and then an Equipment card from a random seat (a card first, then one of its choices), the Stabilizer and the Walkie-Talkies included; a teammate asked to answer picks any legal wire); `scripts/random-play.ts` runs N missions. Mission moves: it indicates a seat the radar says can cut (mission 18), plays "Cut the 3 red wires" only with wires its view knows to be red (or the last 3 uncut), snips (mission 10), places Rhett's fake tokens and mission 13's drawn token, mostly avoids locked values and the red value, and reads Info tokens of a seat with `infoIsFake` as "not this value"; `scripts/random-play.ts [games] [firstSeed] [players] [mission id \| all]` takes a mission id or `all` (`dev`, `m1`-`m30`); an open popup is answered with `ack-popup` from a seat that has not pressed, first of all. Mission 30: the likeliest `cut-yellows` from its view, and now and then a `ping` or a `report-speech`. `agentMove` knows no time: `timedAgent()` (one per game, used by the script) gives each move a time and plays the scheduled system moves when due |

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

Only when **all** of the active player's remaining uncut wires are red: they reveal them, faceup in front of their stand. Settled with the user (2026-12-23): with two stands, all the wires of both stands count; one stand with only red wires does not allow it while the other still holds a non-red wire.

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

## Surprise box missions (phase 07, read from the user's photos of the cards)

**Standing rule for every Surprise box mission (2026-12-22):** unless a card says otherwise, a mission uses all 48 blue wires and one Equipment card per player (from mission 9 on drawn from 13 cards: the 12 numbered ones plus False Bottom), and uses the generic success and failure texts.

### Mission 9, "A Sense of Priorities" (first box, Novice-style card with a "#9")

- **Story:** a mad scientist has tinkered with the bomb: several wires must be cut in a specific order.
- **Setup (front):** red x1, yellow x2 (exact counts), plus two new pieces: the **Number cards** and the **Sequence card**. The card prints no blue-wire count and no Equipment line (inferred as in missions 5-8: all 48 blue wires, one Equipment card per player; to confirm). Step: shuffle the Number cards, draw 3, set them faceup in a line on the table (example: 10, 8, 2), place the Sequence card (side A) above the leftmost card. **2 players:** red x2, yellow x4.
- **Mission rules (back):** the three Number cards are called a, b, c from left to right (their printed values are the wire values concerned).
  - No b wire may be cut until at least 2 a wires have been cut.
  - No c wire may be cut until at least 2 a wires and 2 b wires have been cut.
  - The other wires (all except those of the three Number cards' values) may be cut in any order.
  - If a player only has wires they cannot cut (e.g. only c wires while no b wire is cut), BOOM: the bomb explodes.
  - Once 2 a wires have been cut, flip the a card facedown and shift the Sequence card to the next Number card (b); the same after 2 b wires have been cut.
- **Settled with the user (2026-12-22):** the Number deck is 12 cards (values 1-12); the Sequence card's side A (used here) means 2 wires per card, side B means 4 wires per card (from mission 16); deliberately trying to cut a locked wire (naming a locked value) explodes the bomb at once, found or not, and a player who holds only locked wires explodes it too; the cuts of a value are counted by any cut (Dual Cut 2 at once, Solo Cut 4, equipment); no text of its own on the back, so the generic success / failure texts apply, with all 48 blue wires and one Equipment card per player (inferred).
- **Built (Bomb Busters 07):** module `sequence` (side A), `m9`; a named locked value explodes at once (reason `locked`), a player holding only locked or red wires explodes when their turn begins (Q60); `missions/sequence.ts`.

### Mission 10, "A Rough Patch" (first box)

- **Story:** everyone is feeling the pressure because nobody bought coffee.
- **Setup (front):** red x1, yellow x4 (exact counts), a **15-minute timer**. If Equipment 11 (Coffee Mug) is drawn, discard it and replace it with a new card (`redraw: [11]`, as mission 3 does for 11 and 12). The card prints no blue-wire count (inferred: all 48). **2 players:** the timer is **12 minutes**.
- **Mission rules (back):**
  - Once setup is complete, start the timer: the bomb must be defused before time runs out (otherwise the mission is lost).
  - The players do **not** play in clockwise order: turns can be taken in any order. Once a bomb disposal expert says "Snip!", they become the active player and take a turn.
  - Important: wait until the end of the active player's turn before saying "Snip!" ("Don't panic, you are all on the same team!").
  - The same expert cannot take 2 consecutive turns, except with 2 players or when they are the only expert still in the game.
- **No text of its own on the back**, so the generic success and failure texts apply (a failure by time is a new reason).
- **Built:** modules `timer` and `snip`, `m10` (15 minutes, 2 players 12; Coffee Mug (11) redrawn, also for False Bottom's cards, Q61). The deadline is stored, paused while a seat is held, `time-up` ends the mission (reason `time`); the view sends the time left. Nobody is active after the setup tokens and after each turn (`turn: null`); `snip` claims the turn (`turn-taken` for a later one).

### Mission 11, "Blue on Red, Looks Like We Are Dead" (first box)

- **Story:** "You're asking me to cut the blue wire, Captain, but remember: I'm colorblind."
- **Setup (front):** yellow x2 (exact count), no red wire, and the Number cards. Draw a random Number card and set it faceup on the back of the mission card. The card prints no blue-wire or Equipment line (inferred: 48 blue wires, one Equipment card per player). **2 players:** yellow x4; during setup the Captain does **not** put an Info token in front of their tile stand.
- **Mission rules (back):** treat the 4 wires matching the value of the Number card as **red wires**: cutting a wire of this value detonates the bomb (the mission ends in failure); to reveal these wires on your turn they must be the only wire or wires remaining in your hand (the same process as revealing red wires).
- **Built:** module `red-value`, `m11`; the 4 wires act as red everywhere (a Dual Cut pointing at one explodes, no Info token, Reveal Your Red Wires, the detectors' red rules); naming the value is allowed for a Dual Cut (a miss on another wire is an ordinary failed cut); a Solo Cut of it is allowed (the player holds every remaining wire of the value, as for any Solo Cut) and explodes the bomb (reason `red-wire`, nothing cut, Q62); General Radar refuses it (`radar-red-value`); no setup token for the 2-player Captain.

### Mission 12, "Wrapped in Red Tape" (first box)

- **Story:** "A 27B-Stroke-6 form? Never heard of it. [...] we can't check out any bomb disposal equipment without that form?"
- **Setup (front):** red x1, yellow x4 (exact counts), and the Number cards. Place 1 Number card faceup on each Equipment card in play, leaving the equipment numbers visible along the top edge. **2 players:** red x2, yellow x4.
- **Mission rules (back):**
  - For an Equipment card to become usable, two pairs of wires must be cut: the 2 wires of the value shown on the Equipment card itself **and** 2 wires whose value matches the faceup Number card placed on it. The order of the two pairs does not matter.
  - After cutting a pair of wires matching a faceup Number card that covers an Equipment card, discard that Number card.
  - Cutting a single pair of wires is enough to unlock both the Equipment and the Number cards that match its value, if both cards are in play.
  - If the Equipment card False Bottom is used, place 1 Number card on each of the 2 new Equipment cards when they enter the game; if wires matching either Number card have already been cut successfully, immediately discard those Number cards; otherwise follow the mission rules as usual.
- **Built:** module `red-tape`, `m12`; a Number card on each Equipment card (False Bottom's new cards too), both pairs needed in any order, the card discarded once its pair is cut.

### Mission 13, "Red Alert!" (first box)

- **Story:** the mad scientist strikes again; his latest device is stuffed with a total of 3 red wires.
- **Setup (front):** red x3 (exact count), no yellow wire. The 3 red wires are **not shuffled** with the others: deal one to each player facedown, starting with the Captain and continuing clockwise (with 2 experts the Captain receives 2 and puts 1 on each tile stand); then deal the blue wires as usual. **Info tokens:** instead of choosing, everyone takes 1 at random and places it in front of their tile stand pointing at a matching tile, as usual; if they have no wire matching the token's value, set it faceup next to their hand; if a "yellow" Info token is drawn, return it to the supply and draw a replacement. **2 players:** during setup the Captain does not put an Info token in front of their tile stand.
- **Mission rules (back):** a new action on their turn, the **special action for this mission**: cut the 3 red wires at the same time. The expert must indicate the 3 red wires among ALL the wires not cut yet.
  - If at least 1 of the 3 wires is not red, the bomb explodes.
  - With 4-5 experts the action is possible even for an expert with no red wire in hand.
  - Note: an expert who has only red wires in hand MUST perform this special action and CANNOT take a Reveal Red Wires action.
- **Built:** module `red-alert`, `m13`; the 3 red wires dealt one per expert first (with 2 experts the Captain's two are one per stand); an expert with two stands who is dealt exactly one red wire (the Captain with 3 players, the other expert with 2) chooses its stand before the blue wires are dealt (`choose-red-stand { stand }`, Q63): the deal is held back (`holdDeal`; the shuffled wires and that red wire in `missionSecret`), nobody is active, only that expert has the move (the engine's actor) and no `lastAction` shows it; the blue deal counts the predealt wires as dealt (`dealWires`), so a stand's length never tells where the red wire went; then a random token per expert (a token with no match set aside faceup, no move), `cut-reds { wires }` (all red: cut, no dial move, the turn ends; any other: reason `red-wire`; the Stabilizer does not protect it, Q64); Reveal Your Red Wires refused (`reveal-red-off`).

### Mission 14, "High-Risk Bomb Disposal Expert (aka. NOOB)" (first box)

- **Story:** help the rookie; leave the easy cuts to them, as the slightest error could prove fatal.
- **Setup (front):** red x2, yellow "x2 out of 3". Shuffle the character cards facedown and deal 1 to each player; everyone reveals their card. The player with the Captain card is "the rookie" during this mission. **2 players:** red x3, yellow x4.
- **Mission rules (back):** if the rookie fails when attempting a Dual Cut action, the bomb immediately explodes. Note: the rookie cannot use equipment 9 (Stabilizer).
- **Built:** module `rookie`, `m14`; the Captain's seat is the rookie (`role` on its character card); a failed Dual Cut of the rookie explodes (reason `rookie`), the rookie may not use the Stabilizer.

### Mission 15, "Mission in НОВОСИБИРСК" (first box; "Don't worry, we can't pronounce it either...")

- **Story:** a shipping mix-up: the new tool boxes are labeled in Russian, so every tool grabbed is a surprise.
- **Setup (front):** red "x1 out of 3" (**2 players:** "x2 out of 3"), no yellow wire, and the Number cards. Shuffle and draw the standard number of Equipment cards but set them **facedown** on the board without looking at them. Shuffle the deck of 12 Number cards facedown next to the board, then flip over the top card.
- **Mission rules (back):** when all 4 wires matching the visible Number card have been cut, flip over 1 Equipment card; it is immediately usable regardless of its number (slide it up). Then flip over the next Number card, and so on. If a Number card is ever revealed but its 4 matching wires have already been cut, discard and replace that Number card (without gaining any equipment).
- **Built:** module `facedown-equipment`, `m15`; the facedown cards are kept out of `state.equipment` (only in `missionSecret` until flipped, so no view or log can carry them); the leftmost flips when the faceup Number card's 4 wires are cut, and each flip or discard is logged for the client's toasts.

### Mission 16, "Time to Reprioritize (Is this déjà vu?)" (first box)

- **Story:** days blur into the next; the same exact moment again.
- **Setup (front):** red x1, yellow "x2 out of 3", the Number cards and the Sequence card. Shuffle the Number cards, draw 3 and put them faceup in a line on the table; put the Sequence card (**side B**) above the leftmost card. **2 players:** red x2, yellow x4.
- **Mission rules (back):** as mission 9 but with all 4 wires: the three Number cards are a, b, c from left to right. The b wires cannot be cut until ALL 4 a wires have been cut; the c wires cannot be cut until ALL 4 a wires and ALL 4 b wires have been cut; the rest of the wires (all except those of the three Number cards' values) may be cut in any order. Once ALL 4 a wires have been cut, flip the a card facedown and shift the Sequence card to the next Number card; the same after ALL 4 b wires have been cut.
- **Built:** module `sequence` with side B, `m16`; everything as mission 9 with 4 wires per card.

### Mission 17, "Rhett Herrings" (first box; "The truth? You can't handle the truth!")

- **Setup (front):** red "x2 out of 3" (**2 players:** red x3), no yellow. Shuffle the character cards and deal 1 facedown to each player; each reveals theirs. The player with the Captain card is called "Rhett Herrings" in this mission. Instead of 1 Info token, Rhett **chooses and places 2** at the start. They must be FAKE: each token's value must not match the wire it points to, and they cannot go in front of a RED wire.
- **Mission rules (back):** all of Rhett's Info tokens are fake (a token means "this wire does NOT match this value"). When a Dual Cut in Rhett's hand is a failure, Rhett places an Info token matching the stated value in front of the chosen wire (false information, because the stated value did not result in a successful cut). Rhett cannot use Equipment cards, but can take part in the effects of Equipment 2 (Walkie-Talkies) and 8 (General Radar).
- **Built:** module `rhett`, `m17`; Rhett (the Captain's seat) places 2 fake tokens (`place-info { wire, value }`, Q67), every token on Rhett's stand is fake (`infoIsFake`), a teammate's failed cut puts the stated value; with the X or Y Ray Rhett chooses which of the two values the token shows (the `choose-info` answer with a `value`, asked even when the X or Y Ray points at one wire, Q66), Rhett uses no Equipment card (`rhett-no-equipment`) but may use the Double Detector (Q65) and answers truthfully to General Radar and the Walkie-Talkies.

### Mission 18, "BAT-Helping-Hand" (first box; "For this mission, there is no Equipment!")

- **Story:** our favorite vigilante and cowled crusader has loaned us his hi-tech BAT-RADAR.
- **Setup (front):** red x2 (**2 players:** red x3) and the Number cards (no yellow). Shuffle and put the deck of 12 Number cards facedown. Put Equipment 8 (General Radar) faceup on the board and no other Equipment card. In setup, no Info tokens in front of the stands.
- **Mission rules (back):** for this entire mission General Radar is available to all players, repeatedly. On their turn the active expert: (1) reveals the top Number card of the deck; (2) uses General Radar on the value of that card; (3) indicates any player (themselves included) to make a cut (SOLO or DUO) with wires of this value. When their turn is complete, the next player is the one to the left of the active expert, not the one to the left of whoever attempted the cut. When the deck is empty, shuffle the Number cards into a new deck. A Number card is discarded as soon as its 4 wires have been cut. An expert with only RED wires at the start of their turn must do the Reveal Red Wires action. Reminder: as with all missions, players cannot ask about what General Radar revealed in previous rounds.
- **Built:** module `bat-radar`, `m18`; only General Radar, always usable and run by the game at the start of each turn (Q68; `radar-automatic`); no setup tokens; `indicate { seat }`, then the indicated seat cuts the card's value. `turn` points to the indicated seat and the active expert is `missionData['bat-radar'].active`; only the current turn's radar answers are in a view, the log is in `missionSecret` and is not part of `equipmentLog` (Q58).

### Mission 19, "In the Belly of the Beast" (first box; last mission of the box)

- **Story:** you tracked the mad scientist to his secret base, a remote and ominous cave.
- **Setup (front):** red x1, yellow "x2 out of 3", and a phone (to play the sound file). **2 players:** not printed on the card (no 2-player line).
- **Mission rules (back):** "You stand at the cave entrance, prepared to meet your fate. Play the sound file Mission 19" (a QR code to `https://www.pegasusna.com/bombbusters-en`). **Failure:** "But wait! Maybe there's another grotto on the horizon? Play the sound file again and don't make the same mistakes twice!" **Success:** after defusing the bomb you find a safe with formulae and secret plans; "Open the 'Missions 20-30' box" (the printed card text; the game shows only the text up to "bomb disposal experts", Q69).
- **Rules from the sound file** (transcript given by the user, settled 2026-12-23):
  - Setup is as usual until each player has placed an Info token; then the usual clockwise turns, the Captain first (no "Snip!"). The standing rule applies, and 2 players use the same counts and the same time.
  - The recording then starts: the villain has triggered the self-destruct, and the team has **15 minutes** (every player count).
  - When 10 minutes are left, "a little surprise": the clock jumps to **5 minutes**, so the real play time is about 10 minutes. At 0 the bomb explodes (reason `time`).
  - The recording is "never counted in the overall time": the players stop, cut no wire and listen while it plays.
- **Online (settled 2026-12-23):** no sound; two text popups, one after setup and one at 10 minutes left. While a popup is open the clock is stopped and the only move is OK, which every player must press (a held seat's OK is waited for); a held seat pauses the clock as in mission 10. The recording's other time announcements and its lines after the end are not used, but a loss by time shows the villain's "What pathetic losers these Bomb Busters are! I'm going to become the master of the world!". The popup texts are in the [phase 07 file](../epics/bomb-busters/phase-07-missions-9-19.md#settled-with-the-user).
- **Built (Bomb Busters 07, tasks 33-38):** `m19` (red 1, yellow 2 out of 3, 15 minutes for every player count), mission 10's `timer` module extended with `timerPopups`; the opening popup after setup, then `timer-popup` at 10 minutes left sets 5 minutes and opens the surprise; `ack-popup` from every seat (a held seat's too) closes a popup and the clock restarts from that move. Client: `TimerPopup` (no X, Escape or outside click; "Waiting for ..."), the timer's "Paused: a message is open", and the villain's line on the end dialog for a loss by time. Tests: task 39.

### Decisions settled for missions 9-18 (phase 07, the user's answers to Q60-Q68, 2026-12-22)

- **Q60:** a player holding only wires they cannot cut (locked or red) explodes the bomb when their turn begins.
- **Q61:** a Coffee Mug (11) drawn by False Bottom in mission 10 is discarded and replaced too.
- **Q62 (changed from the first build):** a Solo Cut of mission 11's red value is allowed and explodes the bomb (reason `red-wire`), as pointing at one of those wires does; the usual Solo Cut rules still apply (every remaining wire of the value in the player's hand).
- **Q63 (changed from the first build):** an expert with two stands who is dealt one red wire in mission 13 chooses which stand it goes on, privately, before the blue wires are dealt; the others never learn which stand holds it (no view, no last action, and stand lengths that do not depend on the choice). With 2 players the Captain's two red wires stay one per stand; an expert with one stand never chooses.
- **Q64:** the Stabilizer does not protect "Cut the 3 red wires": a wrong choice explodes the bomb.
- **Q65:** Rhett may use the Double Detector of their character card.
- **Q66 (changed from the first build):** when the X or Y Ray fails on one of Rhett's wires, Rhett chooses which of the two stated values the fake token shows.
- **Q67:** Rhett's 2 fake tokens go on 2 different wires, any value 1-12 but the wire's own, never on a red wire.
- **Q68:** General Radar in mission 18 is used only in step 2, run by the game.
- **Q30:** the mission 10 timer pauses only while a seat is held. **Post-It in mission 11:** no token on a wire acting as red.
- **Built differently from the task text:** the move's time is not threaded into `applyMove`; a `clock` pass runs after each move instead (it starts, pauses and stops the timer); mission 15's facedown cards are not in `state.equipment`; mission 18's `turn` is the indicated seat, the active expert in `missionData['bat-radar'].active`; mission 18's radar log is not in `equipmentLog`.
- **Mission record:** the end reasons `locked`, `rookie` and `time` are in `END_REASONS`, so the record, the client's `lib/record.ts` and the server's registry accept them; the picker lists mission 19 through its data.

## Surprise box 2 missions (phase 08, read from the user's photos of the cards)

The second Surprise box, missions 20-30. The standing rule of box missions (phase 07) applies unless a card says otherwise: 48 blue wires, one Equipment card per player drawn from the 13 cards (the 12 numbered + False Bottom, False Bottom only when the mission has 2 or more yellow wires).

### Mission 20, "The Big Bad Wolf"

- **Story:** the latest reports reveal a new serial bomber with a nefarious nickname; but who's afraid of The Big Bad Wolf? Not you! Not you!
- **Setup (front):** red x2, yellow x2, the "X" token. **2 players:** red "x2 out of 3", yellow x4. The last wire dealt to each tile stand is not sorted in ascending order but put on the far right end of the stand (regardless of its value); put an X token in front of it to indicate this wire. If Equipment 2 (Walkie-Talkies) is drawn, discard it and replace it with a new card.
- **Mission rules (back):** no special rules: play as usual, and remember that X tokens point to wires that are not in order. Use of equipment: Equipment cards cannot be used on X wires; X wires ignore ALL equipment, even personal equipment, Super Detector (5) and General Radar (8).
- **Built (Bomb Busters 08):** module `x-wires`, `m20` (Q71-Q73): the last tile dealt to each stand at the far right with an X token, no setup token on it, no Equipment can use it, cut as any wire; Walkie-Talkies (2) redrawn.

### Mission 21, "Death by Haggis"

- **Story:** the term "Flavor Bomb" has taken on a new meaning: a bomb hidden in a haggis! Keep an even keel and everyone will make it out in one piece.
- **Setup (front):** red "x1 out of 2" (**2 players:** red x2), and two kinds of tokens: even and odd (even: 2/4/6/8/10/12, odd: 1/3/5/7/9/11). Replace all Info tokens with even/odd tokens (return the Info tokens to the box). During setup, instead of putting an Info token in front of the tile stand, put 1 even/odd token; the information shared is no longer the wire number but whether the wire is odd or even.
- **Mission rules (back):** for the whole mission, always use even/odd tokens instead of Info tokens (1 to 12). This applies during setup, when an action fails, and with Equipment 4 (Post-It).
- **Built:** module `parity-tokens`, `m21` (Q74, Q75): even / odd tokens replace the Info tokens 1-12 everywhere; a yellow wire keeps its yellow token.

### Mission 22, "Negative Impressions"

- **Quote:** "Once you eliminate the impossible, whatever remains, no matter how improbable, must be the truth." (Sherlock Holmes)
- **Setup (front):** red x1, yellow x4 (no 2-player line). Instead of choosing an Info token as usual, each player takes 2 tokens of values they do NOT have in their hand and puts them next to their tile stand. Taking a "yellow" token is allowed. The experts with 2 tile stands choose and put 2 tokens: 1 beside each tile stand. If an expert has fewer than 2 values missing from their hand, they place fewer tokens (either 1 or 0).
- **Mission rules (back):** as soon as the first 2 yellow wires are cut, each expert (starting with the Captain and going clockwise) chooses 1 Info token from the board and gives it to the player on their left. Each player puts the token they received in front of their hand correctly (or, if they do not have a wire matching that value, puts the token next to their tile stand).
- **Built:** modules `negative-tokens` and `token-gift`, `m22` (Q76, Q77, Q86 d, Q91): `place-negatives` at setup, then the exchange after the second yellow cut (`give-token`, `place-token`), the others waiting (`answer-first`).

### Mission 23, "Defusing in Fordwich" (381 inhabitants, 64 miles from London)

- **Story:** not all dangerous missions take place in major cities; the airline lost your luggage, so get to work without your equipment!
- **Setup (front):** red "x1 out of 3" (**2 players:** red "x2 out of 3"), no yellow, a Number card. Do not take any Equipment cards during setup, but instead create a deck of 7 random Equipment cards and place it facedown on the board. Select a Number card at random and place it faceup next to the mission card.
- **Mission rules (back):** the 4 wires whose value matches the faceup Number card must be cut at the same time. **Special action for this mission:** identify all 4 wires matching the Number card value (without using the Double Detector). If the action succeeds, the wires are cut; if it does not succeed, the bomb explodes! While the special action has not yet been accomplished successfully: at the end of each round (before the Captain's turn) discard the top card of the Equipment deck. Once the special action has been done: all the cards remaining in the Equipment deck are placed faceup on the board and all are immediately useable (no matter which wires still need to be cut).
- **Built:** module `cut-four`, `m23` (Q78-Q80): 7 facedown Equipment cards, one discarded at the end of each round until `cut-four` succeeds; the Number card's value named explodes the bomb (`locked`); a wrong set explodes it (`red-wire`).

### Mission 24, "Tally Ho!"

- **Story:** we are counting on you to carefully count the wires. Hurry! The final countdown is coming soon...
- **Setup (front):** red x2 (**2 players:** red x3), no yellow, and the "x1", "x2" and "x3" tokens. Replace the Info tokens with the x1, x2 and x3 tokens; they are used for this entire mission (setup and during the game). These tokens show that the indicated value is present once, twice or three times on that tile stand (including any already cut wires). The x2 and x3 can be placed on any wire of that value. These tokens cannot be placed in front of RED wires.
- **Mission rules (back):** for the whole mission always use x1, x2, x3 tokens instead of Info tokens (1 to 12). This applies during setup, when an action fails, and with Equipment 4 (Post-It). With Equipment 4 (Post-It), a token can be placed in front of a cut wire.
- **Built:** module `count-tokens`, `m24` (Q81, Q82, Q91): x1 / x2 / x3 tokens; no token on a value with 4 wires on its stand.

### Mission 25, "The Better to Hear You with..."

- **Story:** large ears or not, you know the Big Bad Wolf is always listening; anything you say aloud may prove fatal during this mission. Shhhh! You have been warned...
- **Setup (front):** red x2 (**2 players:** red x3), no yellow.
- **Mission rules (back):** bomb disposal experts cannot speak or say a wire number aloud. Instead they must imply it in creative ways, including: spelling it, making noises, holding up a number of fingers, saying "the number of days in a week", acting out charades, etc. If a bomb disposal expert forgets this rule and says a number aloud, the detonator advances 1 space! Watch your tongue!
- **Online (settled with the user, Q83):** a value is named with a clue card (no number shown); naming it with a number button counts as saying it aloud and advances the detonator 1 space. Details in the [phase 08 file](../epics/bomb-busters/phase-08-missions-20-30.md).
- **Built:** module `clues`, `m25` (Q83, Q84): one clue per value offered each turn; a number button is "aloud" (dial +1); the table never sees the number behind a clue.

### Mission 26, "Speaking of the Wolf..."

- **Story:** you have captured the attention of the Big Bad Wolf, which means you are in trouble! His latest challenge is unlike any you have faced yet; it will take expert teamwork to survive this mission.
- **Setup (front):** red x2, no yellow, the Number cards (no 2-player line). Put all 12 Number cards faceup on the table. If Equipment 10 (X or Y Ray) is drawn, discard it and replace it with a new card.
- **Mission rules (back):**
  - On their turn, an expert must first flip 1 of the remaining faceup Number cards of their choice. Then they must do a cut (Dual Cut or Solo Cut) on wires matching that number.
  - As the mission progresses, each expert has fewer options as more Number cards get flipped facedown.
  - If, on their turn, no numbers are visible, flip all Number cards faceup and continue.
  - When all 4 wires of a number have been cut, remove the matching Number card from the game.
  - If an active expert has no wires in hand matching the remaining visible numbers, they skip their turn, but the detonator dial does not advance. Otherwise, they MUST do an action to cut wires matching a visible number.
- **Built:** module `flip-numbers`, `m26` (Q85): 12 public Number cards; naming a value flips its card; experts with no visible number are skipped; X or Y Ray redrawn.

### Mission 27, "Playing with Wire"

- **Story:** this gray putty is a modeling material known as plasticine in certain parts of the world. But this is no time for word games, because whatever these wires are connected to is highly explosive!
- **Setup (front):** red x1, yellow x4. Deal the character cards as usual to determine the Captain, then flip all the character cards over: there are no Double Detectors available this mission. If Equipment 7 (Emergency Batteries) is drawn, discard it and replace it with a new card. **2 players:** during setup, the Captain does not put an Info token in front of their tile stand.
- **Mission rules (back):** as soon as the first 2 yellow wires are cut: (1) randomly take the same number of Info tokens as there are experts and put them faceup in a line; (2) starting with the Captain, then clockwise, each expert chooses 1 of these tokens and puts it in front of their hand correctly (or, if they do not have a wire matching that value, sets the token next to their tile stand, faceup and visible).
- **Built:** modules `no-detectors` and `token-line`, `m27` (Q86): every card's Double Detector is gone; the random token line after the second yellow cut; Emergency Batteries (7) redrawn.

### Mission 28, "Captain Careless"

- **Story:** Captain Careless is not the sharpest tool in the shed. They forgot their tools at home (left them sitting by the door) and, if they make even the slightest mistake, it's game over, man!
- **Setup (front):** red x2, yellow x4 (**2 players:** red x3, yellow x4). After the character cards have been dealt, the Captain (whom all players must call "Captain Careless" during this mission) returns their character card to the box: Captain Careless does not have their Double Detector.
- **Mission rules (back):** Captain Careless cannot use any available Equipment cards or personal equipment. If Captain Careless does a Dual Cut that fails, the bomb immediately explodes. Captain Careless can participate in the effects of Equipment 2 (Walkie-Talkies) and 8 (General Radar).
- **Built:** module `careless`, `m28` (Q87): the Captain is "Captain Careless": no Equipment, no personal equipment, any failed Dual Cut explodes the bomb (reason `careless`).

### Mission 29, "Guessing Game"

- **Story:** pay attention: it's time for some proper prognostication!
- **Setup (front):** red x3, no yellow, the Number cards. Shuffle and deal 2 Number cards facedown to each player (3 cards to the player on the Captain's right), then put the rest facedown in a deck on the table. Each player picks up their cards discreetly. **2 players:** during setup, the Captain does not put an Info token in front of their tile stand.
- **Mission rules (back):**
  - At the start of a player's turn: (1) the player to the right of the active expert puts 1 of their Number cards facedown on the table; (2) the active expert plays their turn as usual; (3) the facedown Number card is revealed: if the active expert had just cut wires matching this value, the detonator dial advances 1 space; (4) the active expert picks up the revealed Number card.
  - As soon as 4 wires of the same value have been cut, the matching Number card is discarded.
  - As soon as a player has only 1 card left, they draw 1 card at a time from the deck until they draw a card with a number whose wires have not already been cut.
  - When only 1 value is left to cut, the last Number card is immediately discarded.
  - If an expert has no wires in their hand, return their cards to the bottom of the draw pile.
- **Built:** module `guessing`, `m29` (Q88, Q90): Number cards in hand, `put-number`, reveal after the action, discards and draws.

### Mission 30, "Speed Mission!"

- **Story:** the Big Bad Wolf is back and is as dangerous as ever. Buckle up: he has a fast and furious mission for you!
- **Setup (front):** red "x1 out of 2", yellow x4, the Number cards and a phone (to play the sound file); no 2-player line. Shuffle the 12 Number cards facedown and create a deck by placing it near the board.
- **Mission rules (back):** before the first turn, play the sound file "Mission 30" (a QR code). The mission's rules are in the audio.
- **Audio (from the user's transcript, 2026-12-24):** the bomb disposal experts are on a booby-trapped bus and cut wires in turn as usual, against the clock. At each "Stop" the previous Number card is checked, then a new one is revealed; from the "Go" that follows, the team has the window below. A number counts as **cut** when at least 2 of its 4 wires are cut, by any means, before or during the window; other wires may be cut meanwhile. Between "Stop" and "Go" no wire may be cut. "Go" is the next stop minus the window (derived). Before the first stop, play is free.

  | Stop | "Go" | Window | What the stop does, in order |
  | --- | --- | --- | --- |
  | 1:57 | 2:14 | 20 s | Reveal card 1 |
  | 2:34 | 2:58 | 20 s | Card 1 not cut: the dial advances 1 (once). Discard it, reveal card 2 |
  | 3:18 | 3:35 | 20 s | Nothing to win or lose on card 2. Discard it, reveal card 3 |
  | 3:55 | 4:15 | 20 s | Card 3 not cut: discard the visible Equipment card with the smallest number (a tie: the players choose; none visible: nothing). Reveal card 4 |
  | 4:35 | 4:58 | 15 s | Card 4 cut: everyone announces how many yellow wires they have in hand. Reveal card 5 |
  | 5:13 | 5:37 | 15 s | Card 5 not cut: the active expert may no longer speak, only mime; each mistake advances the dial 1. Reveal card 6 |
  | 5:52 | 6:15 | 15 s | Card 6 cut: the active expert draws a Number card and says whether they have a wire of that number. Reveal card 7 |
  | 6:30 | 7:16 | 2 min | Card 7 cut: its other wires still uncut are cut at once, safely. Discard it, reveal **three** Number cards side by side: only wires of these three numbers may be cut until all 12 are; an expert with none of them says so and skips their turn |
  | 9:16 | 9:42 | 2 min | All 12 wires cut (checked as soon as it happens): the bomb is defused, whatever is left. If not, the active expert must cut all the remaining yellow wires in one shot: wrong, the bomb explodes; right, discard the three cards and cut all the remaining wires |
  | 11:42 | - | - | Time is up: the bomb explodes |

  The Number deck serves 11 of its 12 cards: 7, then 1 drawn at 5:52, then 3.
- **Online (settled with the user, Q92-Q100):** the mission starts once every seat has closed an opening popup. The yellow counts are shown to all; the card drawn at 5:52 is never shown, only whether the expert has an uncut wire of its value. The expert who may only mime is **mute** until the end of the mission: they get a signal bar (point at a tile on a teammate's stand, thumbs up, thumbs down), and any other player can press "They spoke: +1" (the dial advances 1, at most once every 10 seconds). At 9:16 the active expert picks the yellow wires on any stands; only the exact set of all the uncut ones is right (`yellow-shot` otherwise). The clock starts when the last player closes the popup (Q98), a stop cancels an unfinished action (Q99) and the yellow shot is the expert's action (Q100). Details: the [phase 08 file](../epics/bomb-busters/phase-08-missions-20-30.md).
- **Built (Bomb Busters 08, tasks 33-45; its tests are task 46):** modules `timer` and `speed`, `m30`. On the board: the speed panel (Stop or Go, the countdown to the next step in place of the header's clock, the Number cards with their wires cut, what the last stop did), the yellow-shot picker, the mute expert's signal bar and "They spoke: +1".
- **Failure:** "Boom! You have earned a free second chance. Play the sound clip again and speed up!"
- **Success:** "Congratulations! The police caught up to the Big Bad Wolf and arrested him, with enough evidence to lock him away for many years - he won't be blowing down walls any time soon. Your adventure continues: Open the "Missions 31-42" box!"

## Hidden and open information

What each player sees at the table, from the rules above (the online views follow this; see Bomb Busters 01):

- **Own hand:** every uncut wire's value (decimal values of red and yellow included).
- **A teammate's hand:** the number of wires on each stand and their positions (the stands are sorted, so a position says something), which positions are cut (and their values, faceup at that position), and every Info token with the wire it points to. Never an uncut wire's value.
- **Open to all:** the Mission card, the red and yellow markers on the board (blank or "?"), the Validation tokens, the Equipment cards and which are usable or used, each character card's state, the detonator dial, the value stated in each Dual Cut and its target.
- **Open in box 2:** the X wires, the even / odd and x1-x3 tokens, the tokens beside the stands and the token line, the clue offer, mission 26's Number cards (faceup, facedown, removed), mission 23's discard pile and counts, mission 29's counts, discard pile, the revealed card and who guesses; mission 30's Number cards on the table, what each stop did (the yellow counts, whether the drawn number is in the expert's hand), the time left before the next step, the mute expert, their last signal and the reports, how many yellow wires are left.
- **Hidden from all:** the tile set aside in an "x out of y" setup, the deal, the seed, the Number deck's order (every module's deck), the Equipment cards' order, mission 15's facedown cards until flipped, mission 18's radar answers of earlier turns, mission 23's Equipment deck and its order, mission 29's hands, the card put down (known only to the player who put it) and the deck's order, the number behind a clue (mission 25: views carry the clue, never the value, unless it was said aloud), mission 30's deck and the card drawn at 5:52 (kept only for the replay), where the yellow wires are and which wires of a wrong yellow shot were wrong (the stands are open once the mission is over), every deadline of missions 10, 19 and 30 (only the time left is sent; for mission 30's reports, only whether they are closed).

## Settled for box 2 (Q71-Q100, 2026-12-23 and 24)

Full text in the [phase 08 file](../epics/bomb-busters/phase-08-missions-20-30.md). Short: Q71-Q73 the X wire is the last tile dealt to a stand, takes no setup token and ignores all Equipment; Q74-Q75 even / odd tokens, yellow keeps its token; Q76-Q77 mission 22's missing-value tokens and exchange after the second yellow cut; Q78-Q80 mission 23's 7-card facedown deck, `cut-four` and the value that explodes; Q81-Q82, Q91 count tokens, none on a value with 4 wires, swaps keep the other tokens; Q83-Q84 clue cards, a number said aloud advances the dial 1; Q85 flipping Number cards; Q86 the token line, no second token on a wire; Q87 Captain Careless (end reason `careless`); Q88, Q90 the guess and the draws. Q89, Q92-Q100 mission 30's timed steps, the mute expert's signals and reports, the yellow shot (end reason `yellow-shot`).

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
| Q19 | The rules (A), (B), (C) added by the Surprise boxes: (A) given (2026-12-22: the 13th Equipment card, False Bottom, from mission 9); (B) and (C) are for a later box | 09 |
| Q20 | The Surprise boxes: their ranges and contents | 07 |

## Outside the rulebook (unverified)

A web search (2026-12-15) found, without checking a copy: the French edition by Cocktail Games (2024, the publisher's own; the game is "Bomb Squad" in Japan), 66 missions in all (8 in the base box, 58 in the five Surprise boxes), a separate "kit" of 11 more missions, and the French rulebook as a PDF on cocktailgames.com. None of it is used as data until the user confirms it.

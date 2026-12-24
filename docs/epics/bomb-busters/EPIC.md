# Epic: Bomb Busters

[← Master plan](../../PLAN.md) · **Status: 🚧 In progress (base game in English and box 1, missions 9-19, done; box 2, missions 20-30, done in 08; box 3 (09, missions 31-42) done in 09; boxes 10-11 on hold, translations 12 last)** · Effort: **high overall; every task low or medium**

## Goal

Bomb Busters on the platform: 2-5 bomb disposal experts defuse a bomb together. Each player holds a sorted row of wire tiles that only they can see. On their turn a player points at a teammate's wire and names its value: a correct guess cuts that wire and one of their own; a wrong one advances the detonator dial and puts an Info token on the wire; a red wire explodes the bomb. The team wins when every stand is empty. The game is a series of missions, harder one after the other: the base box has 8 training missions; five "Surprise" boxes add missions 9 to 66 with new rules.

The rules reference, written from the rulebook, is [`docs/reference/bomb-busters-rules.md`](../../reference/bomb-busters-rules.md). The rulebook is short (8 pages) and much of the game is printed only on the cards and the board: the training missions' setups, the 12 Equipment cards, the character cards and the detonator dial. That data must come from the user's physical pieces (see the reference's "Read from the pictures (not data)" and "Not settled by the rulebook").

**What it adds to the platform** (checked against `packages/engine`, `packages/protocol` and `packages/server`, 2026-12-15):

- **Hidden information that is different for every seat, in rows everyone sees.** Every player sees the length of each teammate's stands, the positions of cut wires and the Info tokens, but no teammate's uncut values; each seat's view hides a different set. The contract already supports it (`view(state, viewer, now)` per viewer, `findLeaks(state, view, viewer)` in the engine kit); the game must give wires positional ids that never name the tile.
- **A teammate's answer in the middle of a turn** (Double Detector: the teammate chooses which wire is cut, or where the Info token goes). The `prompt` actor exists and is used by Pandemic (Share Knowledge, Airlift) and Sky Team (swap); no change expected.
- **Equipment used by anyone at any time**, outside their turn. Optional out-of-turn moves are allowed by `validate` and left out of `actors` (Pandemic 05); no change expected.
- **A turn order that skips players** whose stands are empty: game logic in `actors`.
- **Missions in sequence and a rotating Captain.** The mission is part of the config; "Retry" and "Next mission" are a rematch (`room:rematch { matchId, config }`, every seated player accepts, as Sky Team's scenario picker after a game); the Captain moves to the next seat through `setup.previous`. No campaign concept in the platform: progress is each account's Flight Log.
- **The second game with an account record, the first with 2-5 players in it.** `flightRecord(view, others, at)` already takes every other player's name, but `RoomManager.importFlightLog` (`packages/server/src/rooms.ts`) builds the import key from the record's `seat` and `scenario` fields, which is Sky Team's record shape. A generic key is the one platform change found so far (phase 06, if the Flight Log is wanted).
- **Saved progress:** a mission in play is saved like every match (Platform 04); nothing new.

**Licensing:** a published, trademarked game (Cocktail Games; US edition by Pegasus Spiele). Fine for the private, invite-only site; a public site needs the publisher's permission or an original game. The tiles, board and cards are drawn in SVG from their data; we do not use the rulebook's pictures (to confirm, product decision 15).

**Epic done when:** 2-5 players finish every training mission (1-8) on the chosen devices, with the Double Detector, every Equipment card and all rules tested, in English (phases 01-06), then in EN, VI and FR once, in the last phase (12, after any Surprise box built before it). The Surprise boxes (07-11) are optional, one phase per group of missions, written when the user has opened the box and asks.

## Phases

**How the phases are cut** (the [game epic template](../../PLAN.md#game-epic-template)): rules core first (the wires, setup, the three actions, the dial, win and loss), then a walking skeleton (a plain client, so three players finish a mission early and platform gaps show up in phase 02), then features as slices with their rules and UI together: the Double Detector, then the Equipment cards. Until phase 04 nobody has a Double Detector, and until phase 05 no Equipment card is put on the board: a development step, not a rule. Each training mission has its own setup and special rules, and the user gives them one mission at a time (settled 2026-12-15, Q18): each is added when it arrives, in whichever phase is running, with its rules and a test; until the first arrives, a development mission (all 48 blue wires, 1 red, 2 yellow) is played, marked as such. No phase waits for all eight, but the epic's check (phase 06) needs them all. A phase may be large; each of its tasks is **low or medium** effort (about one sitting).

| # | Phase | Status | Effort | Tasks |
| --- | --- | --- | --- | --- |
| 01 | [Rules core](phase-01-rules-core.md): wire tiles, mission data, setup for 2-5 (stands, "x out of y", deal, sorting, first Info tokens), Dual Cut, Solo Cut, Reveal Red, yellow and red wires, Validation tokens, detonator dial, win and loss, `GameDefinition`, views, engine kit | ✅ Done | High | 16 |
| 02 | [Platform changes and walking skeleton](phase-02-walking-skeleton.md): registry, hidden hands per seat over the wire, Captain rotation and next mission as a rematch, held seat, a plain client; 3 players finish a mission | ✅ Done | Medium-high | 10 |
| 03 | [Board and client](phase-03-board-and-client.md): design, drawn tiles and stands, the board (track, markers, Validation tokens, dial, mission card), pointing at a wire, setup tokens, feedback, game over | ✅ Done | High | 13 |
| 04 | [Character cards: the Double Detector](phase-04-double-detector.md): two wires pointed at, the teammate's answer, the red-wire exception; rules and UI | ✅ Done | Medium | 7 |
| 05 | [Equipment cards](phase-05-equipment.md): the 12 cards, unlocking, one use each, out of turn; rules and UI | ✅ Done | Medium-high | 8 |
| 06 | [Setup, missions and history](phase-06-setup-missions-and-history.md): lobby (players, mission 1-8), Captain, Retry / Next mission, Flight Log; the epic's check | ✅ Done | Medium | 7 |
| 07 | [Missions 9-19](phase-07-missions-9-19.md): the first Surprise box and the mission rule hooks (only when wanted and its contents given) | ✅ Done (missions 9-19) | High (39 tasks) | 39 |
| 08 | [Missions 20-30](phase-08-missions-20-30.md): the second Surprise box | ✅ Done (missions 20-30) | High (46 tasks) | 46 |
| 09 | [Missions 31-42](phase-09-missions-31-42.md): the third box, with the new character cards from mission 31 on | ✅ Done (missions 31-42) | High (41 tasks) | 41 |
| 10 | [Missions 43-54](phase-10-missions-43-54.md): the fourth box | ⏸ On hold until wanted | - | - |
| 11 | [Missions 55-66](phase-11-missions-55-66.md): the fifth box | ⏸ On hold until wanted | - | - |
| 12 | [Translations](phase-12-translations.md): EN, VI, FR, once, for everything built (the last phase, after the last box the user wanted) | ⏳ Not started | Medium | 5 |

The rulebook is the spec (`docs/rulebooks/BombBusters.pdf`, 8 pages, kept out of git). Every unclear rule goes into the phase file's Open questions, marked "Assumption (to confirm)" or "Question"; the product questions are below.

## Order and dependencies

- Needs the [Platform epic](../platform/EPIC.md) (done), and reuses what [Pandemic](../pandemic/EPIC.md) (N seats, prompts, out-of-turn moves, the waiting table) and [Fantastic Factories](../fantastic-factories/EPIC.md) (5 seats, the held seat) proved. Its place in the [master plan's order](../../PLAN.md#order) is the user's choice (product decision 16).
- Phases run in order 01 → 06 (the base game, in English); 04 and 05 are independent of each other once 03 is done; 07-11 are one phase per group of missions (66 in all: the 8 training missions, then 9-19, 20-30, 31-42, 43-54, 55-66), optional and written only when the user has opened the box and asks for it (07 also builds the mission rule hooks the later ones reuse); **12, the translations, is last** (settled 2026-12-21) so that no text is translated twice: it covers the base game and every box built before it. The epic is playable in English after 06 and finished after 12.
- Layout (as Fantastic Factories): `games/bomb-busters/rules` (its `GameDefinition`, imported only as `<rules package>/definition`) and `games/bomb-busters/client` (a `GameClientModule`, lazy chunk `assets/bomb-busters-*.js`), registered in `packages/server/src/games.ts` and `packages/web/src/games.ts`, plus `games.bomb-busters` in the platform texts and an `@import` / `@source` in `packages/web/src/index.css`. The packages are `@bomb-busters/rules` and `@bomb-busters/client` (product decision 14).
- Epic done when also: no Bomb Busters code in the platform packages.

## Product decisions

Settled with the user: 6 and 14 (2026-12-15), all the others as recommended (2026-12-21).

1. **Player counts in the first version.** Recommended: **all of 2-5** from phase 01. The 2- and 3-player double stands are a small rule (two stands, one hand), and the platform already runs 5 seats.
2. **Missions in scope.** Recommended: **the 8 training missions** in this epic, with their setup data typed in from the user's cards; each Surprise box later as its own phase, on hold until wanted, from the box's contents (they are spoilers and not in the rulebook).
3. **Devices.** Recommended: **desktop only**, like Pandemic and Fantastic Factories (no phone or tablet layout, no iPhone or Pixel runs). Five players with up to two stands each do not fit a phone well. Alternative: mobile-first like Sky Team, at a higher cost in phase 03.
4. **Languages.** Recommended: **EN, VI and FR** (phase 12, the last). Equipment and mission names translated too (they are plain words that say what the card does), unlike Fantastic Factories' card names; to confirm.
5. **Mission progress.** Recommended: a **Mission record per account** (the game's own name; the platform's tables and API keep their Sky Team names `flight_log`, `/api/flight-log`) (each player's wins and losses per mission, like the table on the back of the box; guests on the device, as Sky Team), a check mark on won missions in the picker, and **no locking**: any mission can be chosen, in the recommended order. Locks do not fit rooms where players have different progress.
6. **A player who leaves mid-mission.** Settled (2026-12-15): the seat is **held** (`meta.leave: 'hold'`), as Pandemic and Fantastic Factories: the others wait for someone to take it over (its wires stay).
7. **Turn timer.** Recommended: **none**.
8. **Undo.** Recommended: **none** (a cut reveals hidden wires; it cannot be taken back).
9. **History of moves on screen.** Recommended: **only the last action** (who pointed at which wire, the value named, the result) plus what the table shows (cut wires, Info tokens, the dial). No full log: the rules forbid recalling previous turns aloud, and remembering is part of the game. Alternative: a full turn log.
10. **Deduction helpers.** Recommended: **none** beyond what the table shows (Validation tokens, cut wires faceup, the red and yellow markers). No "remaining count per value" and no hints.
11. **Character cards.** Recommended: if every base character has the same Double Detector (Q4), **assign them automatically** (the Captain card to the Captain, the others by seat), with no "before the game" step; otherwise a pick step like Sky Team's abilities.
12. **Communication.** No in-game chat (the project rule); recommended: a short reminder on the board ("Do not talk about your wires"), shown during play.
13. **Audio missions** (QR codes on some cards). Recommended: **out**, until a mission that needs one is in scope.
14. **Packages and id.** Settled (2026-12-15): game id `bomb-busters`, packages `@bomb-busters/rules` and `@bomb-busters/client`.
15. **Art.** Recommended: tiles, stands, board, dial and cards **drawn in SVG from their data**, no rulebook pictures (as Pandemic 08 and Fantastic Factories).
16. **Place in the plan.** Recommended: **next after Fantastic Factories**, before Isle of Skye and Twilight Struggle: it is a small game, needs almost no platform change, and its 30-minute missions suit the site. The plan lists it as not started until you decide.

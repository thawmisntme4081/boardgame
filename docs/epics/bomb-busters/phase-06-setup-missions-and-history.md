# Bomb Busters 06: Setup, missions and history

[← Bomb Busters epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: ⏳ Not started** · Effort: **medium**

Needs [Bomb Busters 04](phase-04-double-detector.md) and [05](phase-05-equipment.md), and product decision 5 (mission progress). Ends with the epic's check.

## Goals

- The players choose the number of players and a training mission in the lobby, retry a failed mission with a new Captain or go on to the next one, and keep each player's wins and losses per mission. Ends with the epic's check: 2-5 players finish every training mission.

## Feature scope

- **In:** the lobby (players 2-5, missions 1-8 grouped Novice 1-3, Intermediate 4-7, Expert 8, the recommended order shown, no lock unless product decision 5 says otherwise); the Captain drawn at random for a new table and moved to the next seat at every rematch; "Retry" and "Next mission" in the game-over dialog (the mission picker shared with the lobby); the mission card's success and failure texts; a generic Flight Log import key in the platform; the Flight Log (`flightRecord`, `importRecord`, the guest copy on the device, the game's `History` section, a check mark on won missions); the epic's full check.
- **Out:** missions 9 and later (08+); a campaign shared by a fixed team (the platform has none: each account keeps its own record).

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review.

- [ ] 1. **L** Lobby schema and `configSchema`: players 2-5 and a mission among those added so far (missions arrive one at a time, Q18); the server refuses a bad config; `SetupForm` with the mission picker (groups, recommended order, check marks from task 5).
- [ ] 2. **L** The Captain: drawn at random (seeded) for a new table; at every rematch (retry or next mission) the next seat after the last Captain, among those still seated. Pulled forward into [Bomb Busters 02](phase-02-walking-skeleton.md) task 3 (`nextCaptain` in `setup.ts`, `lastCaptain` on a table waiting again after a mission, rules and server tests, both open questions below implemented as assumed): only a check is left here.
- [ ] 3. **M** Game-over dialog: the mission card's success or failure text; "Retry" (same mission, new Captain) and "Next mission" (the picker, the next mission preselected) through the rematch offer, every seated player accepting.
- [ ] 4. **M** Platform: a generic Flight Log import key. `RoomManager.importFlightLog` builds the key from the record's `seat` and `scenario` (Sky Team's shape); the registry's `importRecord` returns its own `key` as well (Sky Team's stays `scenario:seat:at`, so no stored key changes). Server tests for both games; recorded in the proposal (section "What the fourth game changed").
- [ ] 5. **M** The Flight Log: the record (mission, won or lost, the reason, the number of players, the other players' names, who was Captain, the end time), `flightRecord` and `importRecord` in the registry, the guest copy on the device and its import on sign-in (as Sky Team's store), the `History` section on `/history` (wins and losses per mission, like the table on the back of the box), check marks on won missions in the picker.
- [ ] 6. **M** Playwright: a full 2-player mission (two stands each) to its end; a 5-player run from a prepared position; Retry with the Captain moved; Next mission; a won mission in the Flight Log (signed in) on Desktop Chrome.

**Final check**

- [ ] 7. **M** Write the phase's tests and run the full suite: lobby validation, the Captain's rotation, both rematch paths, the import key for both games, the Flight Log record and its import; then `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks).

## Checklist

- [ ] Lobby options validated and tested
- [ ] Captain's rotation and both rematch paths tested
- [ ] Generic import key; Sky Team's Flight Log unchanged
- [ ] Every training mission finished by 2-5 players in tests; the epic's check verified

## Open questions

- **Product decision 5** (Flight Log, check marks, no locks) must be settled before task 1. Without a Flight Log, tasks 4 and 5 are dropped.
- **Q18** (the training missions' data, given one mission at a time since phase 01): tasks 1-6 work with the missions added so far; the epic's check (task 7, "Done when") needs all eight.
- **Captain after a failure (to confirm).** The rulebook says "change which player is the Captain and restart the mission". Assumption: the next seat, as for a new mission.
- **The first Captain of a rematch after someone left (to confirm).** Assumption: the next seated player after the last Captain in seat order; if the last Captain left, the next seat after theirs.
- **The guest's Flight Log (to confirm).** Assumption: as Sky Team: kept on the device for guests, sent to the account on the first sign-in and cleared from the device once the server accepted it.

**Done when:** 2-5 players finish each training mission with the Double Detector and every Equipment card on the chosen devices, the lobby, the rematch paths and the Flight Log are tested, and the full run passes.

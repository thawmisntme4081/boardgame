# Bomb Busters 06: Setup, missions and history

[← Bomb Busters epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: ✅ Done** · Effort: **medium**

Needs [Bomb Busters 04](phase-04-double-detector.md) and [05](phase-05-equipment.md), and product decision 5 (mission progress). Ends with the epic's check.

## Goals

- The players choose the number of players and a training mission in the lobby, retry a failed mission with a new Captain or go on to the next one, and keep each player's wins and losses per mission. Ends with the epic's check: 2-5 players finish every training mission.

## Feature scope

- **In:** the lobby (players 2-5, missions 1-8 grouped Novice 1-3, Intermediate 4-7, Expert 8, the recommended order shown, no lock unless product decision 5 says otherwise); the Captain drawn at random for a new table and moved to the next seat at every rematch; "Retry" and "Next mission" in the game-over dialog (the mission picker shared with the lobby); the mission card's success and failure texts; a generic import key for the account's record in the platform; the **Mission record** (the game's own name for each player's wins and losses per mission; the platform's internal names stay `flightRecord`, `importRecord`, `flight_log`, `/api/flight-log`, as they came from Sky Team; in this game's code and texts it is `missionRecord`; the guest copy on the device, the game's `History` section, a check mark on won missions); the epic's full check.
- **Out:** missions 9 and later (07+); a campaign shared by a fixed team (the platform has none: each account keeps its own record).

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review.

- [x] 1. **L** Lobby schema and `configSchema`: players 2-5 and a mission among those added so far (missions arrive one at a time, Q18); the server refuses a bad config; `SetupForm` with the mission picker (groups, recommended order, check marks from task 5).
- [x] 2. **L** The Captain: drawn at random (seeded) for a new table; at every rematch (retry or next mission) the next seat after the last Captain, among those still seated. Pulled forward into [Bomb Busters 02](phase-02-walking-skeleton.md) task 3 (`nextCaptain` in `setup.ts`, `lastCaptain` on a table waiting again after a mission, rules and server tests, both open questions below implemented as assumed): only a check is left here.
- [x] 3. **M** Game-over dialog: the mission card's success or failure text; "Retry" (same mission, new Captain) and "Next mission" (the picker, the next mission preselected) through the rematch offer, every seated player accepting.
- [x] 4. **M** Platform: a generic import key for the account's record (the platform's Flight Log table, which is only an internal name). `RoomManager.importFlightLog` builds the key from the record's `seat` and `scenario` (Sky Team's shape); the registry's `importRecord` returns its own `key` as well (Sky Team's stays `scenario:seat:at`, so no stored key changes). Server tests for both games; recorded in the proposal (section "What the fourth game changed").
- [x] 5. **M** The Mission record (the players see "Mission record"; "Flight Log" is Sky Team's word and is not used in this game): the record (mission, won or lost, the reason, the number of players, the other players' names, who was Captain, the end time), `flightRecord` and `importRecord` in the registry (the platform's names; they call the game's `missionRecord`), the guest copy on the device and its import on sign-in (as Sky Team's store), the `History` section on `/history` (wins and losses per mission, like the table on the back of the box), check marks on won missions in the picker.
- [x] 6. **M** Playwright: a full 2-player mission (two stands each) to its end; a 5-player run from a prepared position; Retry with the Captain moved; Next mission; a won mission in the Mission record (signed in) on Desktop Chrome.

**Final check**

- [x] 7. **M** Write the phase's tests and run the full suite: lobby validation, the Captain's rotation, both rematch paths, the import key for both games, the Mission record and its import; then `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks).

## Checklist

- [x] Lobby options validated and tested
- [x] Captain's rotation and both rematch paths tested
- [x] Generic import key; Sky Team's Flight Log unchanged (platform internals keep their names)
- [x] Every training mission finished by 2-5 players in tests; the epic's check verified

## Settled with the user (2026-12-21)

- **Product decision 5:** a Mission record per account (wins and losses per mission), check marks on won missions in the picker, no locking.
- **Q18:** all 8 training missions are in (missions 5-8's blue wires and Equipment are `inferred`).
- **Captain after a failure:** the next seat, as for a new mission.
- **First Captain of a rematch after someone left:** the next seated player after the last Captain in seat order; if the last Captain left, the next seat after theirs.
- **The guest's Mission record:** as Sky Team: kept on the device, sent to the account on the first sign-in, cleared from the device once the server accepted it.

**Done when:** 2-5 players finish each training mission with the Double Detector and every Equipment card on the chosen devices, the lobby, the rematch paths and the Mission record are tested, and the full run passes. ✅ Verified 2026-12-21: the epic\'s check (m1-m8 with 2-5 players over fixed seeds, `epicCheck.test.ts`), `pnpm test` 2167 passed, `pnpm e2e` 90 passed / 0 failed, typecheck, lint, format:check and build pass.

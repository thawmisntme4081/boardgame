# Bomb Busters 02: Platform changes and walking skeleton

[← Bomb Busters epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: ✅ Done** · Effort: **medium-high**

Needs [Bomb Busters 01](phase-01-rules-core.md). Every change in the platform packages stays game-agnostic and is recorded in the [multi-game proposal](../../proposals/multi-game-platform.md) (a new section after 4.8, "What the fourth game changed"). Sky Team, Pandemic and Fantastic Factories must play exactly as before.

## Goals

- The platform hosts a co-op game where every seat hides a different part of the table, with missions chosen in the lobby and replayed with a new Captain.
- A plain, ugly but complete client, so three players finish a mission online (no Double Detector, no Equipment yet). The real board comes in phase 03.

## Feature scope

- **In:** the registry entry (lobby schema `players` 2-5 and `mission`, `keepEnded`, `idleTtlMs`, `e2ePatch`); hidden hands per seat checked over the wire and through the match log; "Retry" and "Next mission" as a rematch (`room:rematch { matchId, config }`, every seated player accepts) with the Captain moved to the next seat through `setup.previous`; the held seat (`meta.leave: 'hold'`, product decision 6, settled); `games/bomb-busters/client` as a lazy `GameClientModule` with a list-based board.
- **Out:** the real board (03); the Double Detector's prompt (04) and Equipment out of turn (05), whose platform checks come with them (no change expected: Pandemic proved both); the lobby's mission picker beyond a plain select, the Flight Log and its import key (06).

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review.

**Platform**

- [x] 1. **L** Register the game in `packages/server/src/games.ts` (lobby schema `players` 2-5 and `mission`; `keepEnded` as the other games: abandoned 1 day, finished 30 days; `idleTtlMs` the platform default (settled below); `e2ePatch`); bundle the rules package in the server's `tsup` config; a server test playing moves in a 3-seat room through `rooms.move`.
- [x] 2. **M** Hidden hands over the wire: a socket test with 5 seats where each client's `match:view` holds its own values only, before and after cuts, failed cuts and a restart (`restoreMatch` from the match log gives the same views). Fix anything that leaks, game-agnostic.
- [x] 3. **M** Retry and next mission: `setup` with a played `previous` moves the Captain to the next seat and keeps the players; a rematch with another `mission` in its config; every seated player must accept (the N-player offer); after a player left, whoever is still seated (2 or more) plays. Server and socket tests.
- [x] 4. **L** The held seat: a seat left mid-mission keeps its stands and its turn; the turn waits until someone takes the seat over (`rooms.join`), who then plays it (their `seq` starts at 0). Check, fix if needed, test.
- [x] 5. **L** Write each contract change (or "none needed", with what was checked) in the proposal.

**Skeleton client**

- [x] 6. **L** `games/bomb-busters/client`: package `@bomb-busters/client`, store following views through `onView`, i18n namespace `bomb-busters` (English only for now), `styles.css`; listed in `packages/web/src/games.ts` with a thumbnail (drawn, no rulebook picture), `games.bomb-busters` texts in the platform's en, vi and fr, `@import` / `@source` in `index.css`, the namespace in `i18next.d.ts`; check the build makes a lazy `assets/bomb-busters-*.js`.
- [x] 7. **L** `SetupForm` with the number of players and a plain mission select (the missions written so far); `WaitingInfo`.
- [x] 8. **M** Plain board: the player's own stands as rows of values (cut ones struck through); each teammate's stands as numbered slots ("?", a cut value, or an Info token); the setup token step (pick one of your blue wires); Dual Cut (pick a teammate's slot, a value you hold, your own wire), Solo Cut and Reveal Red as buttons enabled by `canActInView`; the dial, markers and Validation tokens as text; the last action as a line; success or failure with "Retry" (rematch).
- [x] 9. **M** Playwright: three players finish a mission on a fixed seed (`GAME_SEED`, with `E2E_HOOKS` to start near the end) on Desktop Chrome: one won, one lost on a red wire.

**Final check**

- [x] 10. **M** Write the phase's tests and run the full suite: `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks).

## Checklist

- [x] Registry holds four games; no Bomb Busters import outside the two `games.ts` registries (plus the places every game is wired: `index.css`, `i18next.d.ts`, the picker texts, the package dependencies)
- [x] Per-seat hidden hands tested over the wire and after a restart
- [x] Retry / next mission with the Captain's rotation tested
- [x] Sky Team's, Pandemic's and Fantastic Factories' full runs still green
- [x] Three players finish a mission in Playwright
- [x] Contract changes (or none) recorded in the proposal

## Settled with the user (2026-12-21)

- **Idle rooms:** `idleTtlMs` stays the platform default (30 minutes, as Sky Team): a mission lasts about 30 minutes and needs everyone at once; a room everyone left is swept after 30 minutes.
- **A held seat's turn:** as in Pandemic, the game waits for whoever takes the seat over; the others cannot play that seat's turn (they cannot see its wires).
- **Turn timer (product decision 7):** none, so no `schedule` and no deadline in the registry. The epic's other product decisions are settled as recommended.

**Done when:** three browsers finish a mission, the other games' full test runs are green, and no Bomb Busters code is in the platform packages. ✅ Verified: `e2e/bomb-busters.spec.ts` (won and lost, with Retry), `pnpm test` (1895 tests), the boundaries test, typecheck, lint, format and build pass.

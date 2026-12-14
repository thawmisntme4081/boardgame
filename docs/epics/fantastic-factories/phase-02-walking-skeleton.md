# Fantastic Factories 02: Platform changes and walking skeleton

[← Fantastic Factories epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: ✅ Done** · Effort: **medium-high**

Needs [Fantastic Factories 01](phase-01-rules-core.md). Every change in the platform packages stays game-agnostic and is recorded in the [multi-game proposal](../../proposals/multi-game-platform.md) (a new section after 4.7, "What the third game changed"). Sky Team and Pandemic must play exactly as before.

## Goals

- The platform hosts its first competitive game: up to 5 seats, a long simultaneous phase where every seat makes many moves, and a game that ends with a ranking.
- A plain, ugly but complete client, so three players finish a basic game online (the cards of 04 and 05 not activatable yet). The real board comes in phase 03.

## Feature scope

- **In:** the registry entry (lobby schema `players` 2–5, `keepEnded`, `idleTtlMs`, `e2ePatch`); rooms, presence, the waiting room and the N-player rematch checked with 5 seats; the competitive `outcome` end to end (rooms, match log, game over in the client); moves from several seats interleaving in one phase (idempotent `seq` per seat, shared-deck draws in the server's order); the chosen leave policy; `games/fantastic-factories/client` as a lazy `GameClientModule` with a list-based board.
- **Out:** the real board and layouts (03); the cards of 04 and 05; lobby options beyond the number of players (06); one-player rooms (08).

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review.

**Platform**

- [x] 1. **L** Register the game in `packages/server/src/games.ts` (lobby schema `players` 2–5; `keepEnded` like the other games: abandoned 1 day, finished 30 days, or as decided; `idleTtlMs` a day, as Pandemic; `e2ePatch`); a server test playing moves in a 3-seat room through `rooms.move`.
  - Registry entry done (keepEnded as Sky Team's and Pandemic's, `idleTtlMs` a day, `e2ePatch` merges the patch); the server test is `packages/server/src/factories.test.ts`.
- [x] 2. **M** Five seats: check that rooms, `room:presence`, the waiting room's seat list, seat toasts and the N-player rematch work with 5 seats (Pandemic stops at 4); fix anything that assumes at most 4; protocol and server tests with 5 sockets.
  - Checked: rooms, presence, the seat list, the rematch and the protocol take any number of seats. Fixed: the presence toasts handled one changed seat per update (`partnerChanges` in `packages/web/src/presence.ts` now goes through every seat). Tests with 5 sockets in `factories.socket.test.ts` (no new protocol test: its schemas name no seats).
- [x] 3. **M** The first competitive outcome: check that `rooms.ts`, the match log (`matches.outcome`), `endInLog` and the Flight Log path handle `{ kind: 'competitive', ranking, scores }` (no platform code may assume `coop`); a server test that ends a game with a shared place.
  - Checked: no platform code reads the outcome's kind (`rooms.ts`, `store.ts`, `handlers.ts` store and log it as is; no Flight Log without `flightRecord`); nothing to fix. Server test in `factories.test.ts`.
- [x] 4. **M** Many moves at once: a socket test where 3–5 seats send work-phase moves interleaved (placing, building, drawing from the shared deck); each seat's `seq` stays idempotent, every client gets every view, and the draws follow the server's order. Fix what fails, game-agnostic.
  - Checked by reading: each event is handled to the end before the next (`rooms.play` keeps `seq` per seat, `accept` applies and logs in arrival order, `broadcastRoom` sends every seat its view); nothing to fix so far. Socket test in `factories.socket.test.ts`.
- [x] 5. **L** The held seat (`meta.leave: 'hold'`): a seat that left mid-work-phase is held and never counted as done; the work phase waits until someone takes the seat over and presses "Done" (settled with the user).
  - Already so: `seatLeft` keeps the game's state (the seat's `done` unchanged), `actors` keeps the seat as an uncommitted `simultaneous` actor, and `rooms.join` gives the held seat to the next player (`checkJoin`), who then plays and presses "Done" (their `seq` starts at 0). No code change.
- [x] 6. **L** Write each contract change in the proposal.

**Skeleton client**

- [x] 7. **L** `games/fantastic-factories/client`: package, store following views through `onView`, i18n namespace `fantastic-factories` (English only for now), `styles.css`; listed in `packages/web/src/games.ts` with a thumbnail, `games.fantastic-factories` texts in the platform's en, vi and fr, `@import` / `@source` in `index.css`; check the build makes a lazy `assets/fantastic-factories-*.js`.
- [x] 8. **L** `SetupForm` with the number of players only; `WaitingInfo`.
- [x] 9. **M** Plain board: the marketplace as lists with buttons (take, hire with a select for the blueprint to discard and the opponent, refresh a row), the hand, the Headquarters floors as buttons per die, the compound with "Build" and "Activate" (selects for dice, discards and choices, using `canActInView`), "Done" and the discard prompt, every player's resources, goods and compound as text, the scores at game over.
- [x] 10. **M** Playwright: three players finish a basic game on a fixed seed (`GAME_SEED`, with `E2E_HOOKS` to start near the end trigger) on Desktop Chrome.
  - `e2e/factories.spec.ts`: a whole game from the first turn through the board (`GAME_SEED`), and the last round with a seat taken over and a shared place (`E2E_HOOKS`).

**Final check**

- [x] 11. **M** Write the phase's tests and run the full suite: `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks).

## Checklist

- [x] Registry holds three games; no Fantastic Factories import outside the two `games.ts` registries (plus the places every game is wired: `index.css`, `i18next.d.ts`, the picker texts and the package dependencies)
- [x] 5-seat rooms, a competitive outcome and interleaved simultaneous moves tested
- [x] Sky Team's and Pandemic's full runs still green
- [x] Three players finish a basic game in Playwright
- [x] Contract changes recorded in the proposal

## Settled with the user (2026-12-14)

- **A player who never presses "Done":** there is no work-phase timer; the others wait.
- **A seat that leaves during the work phase** (with `'hold'`): the seat is held and does not count as done; the work phase waits for whoever takes the seat over, as Pandemic waits for a held seat's turn.
- **Game over for a competitive game:** the shell has no shared game-over screen; the game's board shows its own (the ranking and the scores), and the platform only stores the outcome.

## Open questions

None.

**Done when:** three browsers finish a basic game, Sky Team's and Pandemic's full test runs are green, and no Fantastic Factories code is in the platform packages. ✅ Verified: `e2e/factories.spec.ts` plays a three-player game to its end, `boundaries.test.ts` checks the platform packages, and the full run passes (one Sky Team Flight Log test timed out under load and passes alone).

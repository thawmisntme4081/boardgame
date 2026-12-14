# Fantastic Factories 06: Setup and variants

[← Fantastic Factories epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: ✅ Done** · Effort: **medium**

Needs [Fantastic Factories 04](phase-04-training-and-extra-dice.md) and [05](phase-05-special-cards.md).

## Goals

- The number of players chosen in the lobby, and the rematch. Ends with the epic's check: 2–5 players finish a game with every card on desktop.

## Feature scope

- **In:** the lobby (number of players); the rematch (`setup.previous`: the same players, the first player drawn anew); the epic's full-game check.
- **Out:** a learning variant; a choice of first player or dice color, and a "before the game" step; solo mode and its difficulty (08); a Flight Log (not for now); translations beyond English (07).

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review.

- [x] 1. **L** Lobby schema and `configSchema`: players 2–5; the server refuses a bad config; `SetupForm`.
- [x] 2. **L** Rematch: `setup.previous` keeps the players and the options, with the first player drawn anew; after someone left, whoever is still seated (2 or more) plays.
- [x] 3. **M** Playwright: a full 3-player game played to its end on desktop; 2- and 5-player smoke tests from prepared positions.

**Final check**

- [x] 4. **M** Write the phase's tests and run the full suite: `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks).

## Checklist

- [x] Lobby options validated and tested
- [x] Rematch keeps the players and options, tested
- [x] Full run passes; the epic's check verified

## Settled with the user (2026-12-14)

- **First player online:** drawn at random (the seeded draw, as in [phase 01](phase-01-rules-core.md#settled-with-the-user-2026-12-14)).
- **Learning variant:** none; it is not in the lobby.
- **Dice colors:** the seat decides (`p1` red, `p2` blue, …), with no "before the game" step.
- **Rematch first player:** a new draw.

## Open questions

None.

**Done when:** 2–5 players finish a game with every blueprint and contractor on desktop, the lobby options and the rematch are tested, and the full run passes. ✅ Verified 2026-12-14 (rules tests with the full decks for 2-5 players; server and socket tests of the lobby and rematch; Playwright, Desktop Chrome: a full 3-player game, 2- and 5-player runs from prepared positions).

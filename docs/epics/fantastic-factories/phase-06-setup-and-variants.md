# Fantastic Factories 06: Setup and variants

[← Fantastic Factories epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: ⏳ Not started** · Effort: **medium**

Needs [Fantastic Factories 04](phase-04-training-and-extra-dice.md) and [05](phase-05-special-cards.md).

## Goals

- Everything chosen before the first round, the rematch. Ends with the epic's check: 2–5 players finish a game with every card on desktop.

## Feature scope

- **In:** the lobby (number of players; the first player; the learning variant if wanted); a "before the game" step if one is needed (each player's dice color, the first player shown); the rematch (`setup.previous`: the same players, a new first player); the epic's full-game check.
- **Out:** solo mode and its difficulty (08); a Flight Log (not for now); translations beyond English (07).

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review.

- [ ] 1. **L** Lobby schema and `configSchema`: players 2–5, the first player (as decided), the learning variant (if wanted); the server refuses a bad config; `SetupForm`.
- [ ] 2. **M** The learning variant, if wanted: the work phase played one player at a time (in table order) for the first rounds, as the rulebook suggests; otherwise this task is dropped.
- [ ] 3. **L** Rematch: `setup.previous` keeps the players and the options, with a new first player; after someone left, whoever is still seated (2 or more) plays.
- [ ] 4. **M** Playwright: a full 3-player game played to its end on desktop; 2- and 5-player smoke tests from prepared positions.

**Final check**

- [ ] 5. **M** Write the phase's tests and run the full suite: `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks).

## Checklist

- [ ] Lobby options validated and tested
- [ ] Rematch keeps the players and options, tested
- [ ] Full run passes; the epic's check verified

## Settled with the user (2026-12-14)

- **First player online:** drawn at random (the seeded draw, as in [phase 01](phase-01-rules-core.md#settled-with-the-user-2026-12-14)).

## Open questions

1. **Learning variant:** the rulebook suggests playing the work phase one player at a time for the first round or two when someone is new. Wanted as a lobby option? For how many rounds?
3. **Dice colors:** does each player choose a color (red, blue, green, purple, yellow), or does the seat decide it? Assumption (to confirm): the seat decides (`p1` red, `p2` blue, …), with no "before the game" step.
4. **Rematch first player:** the next seat after the last game's first player, or a new draw? Assumption (to confirm): a new draw.

**Done when:** 2–5 players finish a game with every blueprint and contractor on desktop, the lobby options and the rematch are tested, and the full run passes.

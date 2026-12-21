# Fantastic Factories 08: Solo mode, The Machine (optional)

[← Fantastic Factories epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: ✅ Done** · Effort: **medium-high**

Needs [Fantastic Factories 06](phase-06-setup-and-variants.md) (lobby options) and [07](phase-07-translations.md). Resumed at the user's request (2026-12-16). Rules: the rulebook's pages 8–9 (see the reference's "Solo mode").

## Goals

- One player against "The Machine", an automated opponent run by the rules (not a seat), at four difficulties, with its texts in English, Vietnamese and French.

## Feature scope

- **In:** one-player rooms (a game that starts with its creator alone); an outcome for a player against a non-seat opponent; The Machine's setup (2–5 starting non-Monument blueprints by difficulty), its turn after the player's work phase (five dice: the green die picks its market action, the others manufacture goods by card type), its end trigger (12 goods only) and score (goods + cards + Monuments); contractor effects on opponents ignored; the player's dice white; the board showing The Machine's compound grouped by type, its dice and goods; the difficulty in the lobby.
- **Out:** any other automated players (bots for the multi-player game).

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review.

**Platform**

- [x] 1. **M** One-player rooms: the game starts with its creator alone (no waiting room; `seatsEmpty` with one seat), a rematch alone starts at once, and `minPlayers` 1; Sky Team and Pandemic unchanged; server and client tests.
- [x] 2. **M** The outcome of a game against a non-seat opponent: extend `Outcome` with a ranking that includes The Machine as a named opponent beside the seats (scores and places); record it in the proposal. Done: the competitive `Outcome` takes an optional `opponents: Opponent[]` (`{ id, name }`, `name` a code), and `ranking` / `scores` hold `Contender`s (a seat or an opponent's `id`); type-only, so the server, the match log and the other games are unchanged (proposal 4.9).

**Rules**

- [x] 3. **M** Setup: `solo` in the config with a difficulty (Easy 2, Medium 3, Hard 4, Insane 5 cards); The Machine's compound dealt with Monuments discarded and redealt; contractor effects that give to an opponent ignored. Done: `config.solo` (and the lobby's `solo`) implies one seat; `GameState.machine` (`MachineState`) is public in the view.
- [x] 4. **M** The Machine's turn after the player's market phase and work phase, as a `'system'` move (`schedule` at once, or part of the player's "Done"): the five dice rolled with the game's RNG; the green die's market action (1–4: that marketplace blueprint; 5: the top of the deck, then the blueprint row discarded; 6: the same, then the contractor row discarded), then the refill; one good per colored die at most the number of cards of its type. Done: `machine.ts`; the player's "Done" leaves the round open in solo, `schedule` returns the system move `machine-turn` at `machineDue` (the time of that "Done", state only), which rolls, plays the green die, refills every empty marketplace space, counts the goods after the new card, records `machine.last` (`round`, `took`, `discarded`, `made`) and ends the round; `machine.dice` and `last` stay until its next turn; `machineTurnDue(board)` works on a view.
- [x] 5. **L** The end trigger (the player as usual, The Machine with 12 goods only), the extra round for both, the scores, and the result as a ranking (more points wins; equal points are a loss for the player). Done: `outcome.ts` (`machineScoreOf`, solo branch of `rankingOf` / `standingsOf`, `noteEndTrigger` counts The Machine's goods); `outcome()` adds `scores.machine` and `opponents`.

**Client**

- [x] 6. **M** The Machine on the board: its compound grouped by type, its five dice and what they did this round, its goods and score; the difficulty in `SetupForm`; the player's dice white. Done: `MachinePanel` (first box of the opponents column), `SetupForm` (opponent choice, difficulty, players hidden in solo), `dieColor(seat, extra, solo)` (white in solo, all callers pass `!!view.machine`; the rules package has no dice colors), `GameOver` (The Machine's line, a result line, a shared place shown on every line holding it), "First player" hidden in solo.
- [x] 7. **L** The solo texts in `en`, `vi` and `fr`, with the glossary of 07.

**Final check**

- [x] 8. **M** Write the phase's tests and run the full suite: The Machine's setup at each difficulty, each green-die result, the work-phase goods, the end trigger and the scores, a full solo game in Playwright; `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks).

## Checklist

- [x] A one-player room starts at once; other games unchanged
- [x] Every green-die result and The Machine's goods tested
- [x] A solo game ends with a win or a loss, shown and stored

## Settled with the user (2026-12-14)

- **When to do it:** later; the phase is on hold for now.

## Settled with the user (2026-12-16)

1. **Equal points with The Machine** are a loss for the player (changed on 2026-12-16 from a tie): the player wins only with more points, and no tie break applies.
2. **When The Machine plays:** after the player has finished both the market phase and the work phase of the round.
3. **A short row:** if the blueprint at the green die's position is missing (an empty deck and discard pile), The Machine takes no blueprint that round and goes straight on to its work phase (its goods).
4. **The Machine's Monuments:** at setup, a Monument among its starting cards (Beacon, Obelisk, Megalith) is discarded and another card is dealt, until it has the full 2 to 5 non-Monument cards. It can only get a Monument later from the marketplace, during play; each counts 1 card + 1 bonus in its score, and a Beacon or Megalith it gets has no special effect for it. A card it draws from the top of the deck with a green 5 or 6 goes into its compound whatever it is, Monuments included (the user kept this reading, 2026-12-16).
5. **How the result is stored:** as a ranking, with The Machine as a named opponent beside the player (task 2).
6. **The Machine's dice:** shown to the player as they are rolled (no hidden information).

## Open questions

None.

**Done when:** one player finishes a game against The Machine at each difficulty, the result is shown and stored, and the full run passes. ✅ Verified (2026-12-16): `pnpm test`, `pnpm e2e` (a solo game at each difficulty and a full Medium game, Desktop Chrome), `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm build` pass.

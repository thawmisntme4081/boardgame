# Fantastic Factories 08: Solo mode, The Machine (optional)

[← Fantastic Factories epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: ⏸ On hold** · Effort: **medium-high**

Needs [Fantastic Factories 06](phase-06-setup-and-variants.md) (lobby options) and [07](phase-07-translations.md). **On hold** (the user's decision): resume only when asked. Rules: the rulebook's pages 8–9 (see the reference's "Solo mode").

## Goals

- One player against "The Machine", an automated opponent run by the rules (not a seat), at four difficulties, with its texts in English, Vietnamese and French.

## Feature scope

- **In:** one-player rooms (a game that starts with its creator alone); an outcome for a player against a non-seat opponent; The Machine's setup (2–5 starting non-Monument blueprints by difficulty), its turn after the player's work phase (five dice: the green die picks its market action, the others manufacture goods by card type), its end trigger (12 goods only) and score (goods + cards + Monuments); contractor effects on opponents ignored; the player's dice white; the board showing The Machine's compound grouped by type, its dice and goods; the difficulty in the lobby.
- **Out:** any other automated players (bots for the multi-player game).

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review.

**Platform**

- [ ] 1. **M** One-player rooms: the game starts with its creator alone (no waiting room; `seatsEmpty` with one seat), a rematch alone starts at once, and `minPlayers` 1; Sky Team and Pandemic unchanged; server and client tests.
- [ ] 2. **M** The outcome of a game against a non-seat opponent: extend `Outcome` (for example scores for named opponents beside the seats) or report it as won / lost; decided with the user, recorded in the proposal.

**Rules**

- [ ] 3. **M** Setup: `solo` in the config with a difficulty (Easy 2, Medium 3, Hard 4, Insane 5 cards); The Machine's compound dealt with Monuments discarded and redealt; contractor effects that give to an opponent ignored.
- [ ] 4. **M** The Machine's turn after the player's work phase, as a `'system'` move (`schedule` at once, or part of the player's "Done"): the five dice rolled with the game's RNG; the green die's market action (1–4: that marketplace blueprint; 5: the top of the deck, then the blueprint row discarded; 6: the same, then the contractor row discarded), then the refill; one good per colored die at most the number of cards of its type.
- [ ] 5. **L** The end trigger (the player as usual, The Machine with 12 goods only), the extra round for both, the scores, and the result (the player wins only with more points).

**Client**

- [ ] 6. **M** The Machine on the board: its compound grouped by type, its five dice and what they did this round, its goods and score; the difficulty in `SetupForm`; the player's dice white.
- [ ] 7. **L** The solo texts in `en`, `vi` and `fr`, with the glossary of 07.

**Final check**

- [ ] 8. **M** Write the phase's tests and run the full suite: The Machine's setup at each difficulty, each green-die result, the work-phase goods, the end trigger and the scores, a full solo game in Playwright; `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks).

## Checklist

- [ ] A one-player room starts at once; other games unchanged
- [ ] Every green-die result and The Machine's goods tested
- [ ] A solo game ends with a win or a loss, shown and stored

## Settled with the user (2026-12-14)

- **When to do it:** later; the phase is on hold for now.

## Open questions

1. **A tie with The Machine:** the rulebook says the player wins with **more** points, so a tie is a loss. Assumption (to confirm).
2. **When The Machine plays:** after the player's work phase, so its market action sees the marketplace the player left. In the next round's market phase the player still plays first (there is no first player token to pass). Assumption (to confirm).
3. **The Machine's market action with a short row:** if the blueprint at the green die's position is missing (an empty deck and discard pile), it takes nothing. Assumption (to confirm).
4. **The Machine's Monuments:** it may get Monuments later (through its market action), and each counts 1 card + 1 bonus in its score. A Beacon or Megalith it gets has no special effect for it. Assumption (to confirm).
5. **How the result is stored:** as a loss or a win for the player (`coop`-like), or as a ranking with The Machine as an opponent? See task 2.
6. **The Machine's dice:** shown to the player as they are rolled (no hidden information). Assumption (to confirm).

**Done when:** one player finishes a game against The Machine at each difficulty, the result is shown and stored, and the full run passes.

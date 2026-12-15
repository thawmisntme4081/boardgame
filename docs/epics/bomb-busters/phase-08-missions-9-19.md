# Bomb Busters 08: Missions 9-19

[← Bomb Busters epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: ⏸ On hold until wanted** · Effort: **medium-high (estimate)**

Needs [Bomb Busters 07](phase-07-translations.md) (the epic's base) and the contents of the first Surprise box, which the rulebook does not show. Do not start until the user asks and has read out the box's contents. The tasks below are a first cut; task 1 rewrites them once the missions are known (still low or medium each).

## Goals

- Missions 9-19 playable, with the new rules they bring, written as mission modules so that the later boxes add theirs the same way.

## Feature scope

- **In:** the mission rule hooks (a `MissionModule` per new rule, called by the core rules through hooks and never tested by name, as Sky Team's `RuleModule`); the box's new pieces, if any; the rules that fill the rulebook's empty frames (A), (B), (C), if this box brings them (Q19); missions 9-19's data and special rules; their UI; their texts in EN, VI and FR; the Flight Log and the mission picker extended to them.
- **Out:** the other boxes (one phase each, files written when each starts); the audio files, unless a mission needs one (product decision 13).

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review.

- [ ] 1. **M** Read the box with the user: each mission's setup and special rules, new pieces and any rule for frames (A), (B), (C); write them into the reference (marked from the cards) and regroup tasks 3-6 by rule.
- [ ] 2. **M** Mission rule hooks: the points where the core rules call a mission's module (setup, which actions are allowed, what a cut does, the dial, the end), with the training missions using none.
- [ ] 3. **M** Missions 9-19: data and their first group of new rules.
- [ ] 4. **M** Their second group of new rules.
- [ ] 5. **M** Client: the new pieces and rules on the board, the missions in the picker (with check marks) and in the Flight Log.
- [ ] 6. **M** Texts in EN, VI and FR (glossary additions; the user reviews the Vietnamese).
- [ ] 7. **L** Playwright: one mission of the box with its new rule, from a prepared position.

**Final check**

- [ ] 8. **M** Write the phase's tests and run the full suite: each new rule legal and illegal, the engine kit and random play on every mission 1-19; then `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks).

## Checklist

- [ ] Mission data and rules match the user's box
- [ ] New rules tested through hooks, no mission tested by name in the core rules
- [ ] Texts in three languages

## Open questions

- **Q19. The rulebook's frames (A), (B), (C) (needed from the boxes).** Pages 2 and 4 hold three empty frames, "A new rule will soon appear here...". Which box fills each, and with what rule?
- **Q20. The Surprise boxes (needed from the boxes).** The rulebook names the "9-19" box; its component picture shows boxes labeled "20-30", "31-42" and "55-66". What is the fifth box's range, and what does each contain? A web search (2026-12-15, unverified) says 66 missions in all and an extra "kit" of 11 missions sold apart; whether the kit is wanted is for later.
- **Spoilers.** The boxes are meant to be opened one after the other. Assumption: each box's phase is written only when the user has opened it and asks for it.

**Done when:** missions 9-19 play from the board for 2-5 players with their new rules, in three languages, and every rule is tested.

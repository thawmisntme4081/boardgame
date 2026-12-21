# Bomb Busters 12: Translations

[← Bomb Busters epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: ⏳ Not started** · Effort: **medium**

The last phase (settled 2026-12-21): it comes after the base game (06) and after every Surprise box the user wanted (07-11, on hold until wanted), so every text is translated once. Until then the game is English only (`vi` and `fr` point to the English file in `i18n.ts`). A box added later brings its English texts and a translation task of its own. Follow Sky Team 10's, Pandemic 07's and Fantastic Factories 07's way of working: glossary first, then the files. Languages per product decision 4 (recommended EN, VI, FR).

## Goals

- The game in English, Vietnamese and French: the board, the actions, the mission cards' texts (every mission built so far, the training ones and the boxes), the Equipment and character cards.

## Feature scope

- **In:** `games/bomb-busters/client/src/locales/{en,vi,fr}.json` (same keys); a glossary in this file (wire, tile stand, cut, Dual Cut, Solo Cut, Reveal Your Red Wires, Info token, Validation token, detonator dial, Captain, bomb disposal expert, Equipment, character, mission, Novice / Intermediate / Expert, success, failure); plurals `_one` / `_other`; French spacing (no-break spaces before `: ; ! ?`); the mission and Equipment texts fitting on the drawn cards in every language.
- **Out:** the texts of boxes not built yet (a box added later extends the three files itself); the audio files (product decision 13).

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review.

- [ ] 1. **M** Glossary: each English term with its Vietnamese and French name; French from the French edition's rulebook where it can be checked (marked ✔), otherwise our own; the user reviews the Vietnamese. Card and mission names translated or kept in English as product decision 4 says.
- [ ] 2. **M** `vi.json`, loaded by `i18n.ts`; key parity and placeholders checked by a script.
- [ ] 3. **M** `fr.json`, with French typography (as Sky Team, Pandemic and Fantastic Factories: U+00A0 before `:`, U+202F before `; ! ?` and inside « », typographic apostrophes); key parity, placeholders, apostrophes and spaces checked by a script.
- [ ] 4. **L** The drawn cards and the board in each language: the mission card's front and back, the Equipment and character cards, the dial's labels; check that they fit (wrap or shrink) at the layout's sizes.

**Final check**

- [ ] 5. **M** Write the phase's tests (key parity, placeholders, plurals, French typography, the board in each language) and run the full suite: `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks).

## Checklist

- [ ] Glossary reviewed (Vietnamese by the user)
- [ ] Same keys in the three files; tests in English
- [ ] Mission, Equipment and character texts fit on the cards in every language

## Open questions

- **Product decision 4** (languages; card and mission names translated or not) must be settled before task 1.
- **French edition (to check in task 1).** The game's publisher, Cocktail Games, is French; a web search (2026-12-15, not checked against a copy) finds the French edition, "Bomb Busters" (2024), and a French rulebook PDF on cocktailgames.com (`Bombbusters_regles_BD.pdf`). Assumption: the glossary takes its French terms from that rulebook.

**Done when:** the whole game reads in English, Vietnamese and French, the key-parity tests pass and the full run passes.

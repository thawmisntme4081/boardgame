# Fantastic Factories 07: Translations

[← Fantastic Factories epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: ⏳ Not started** · Effort: **medium**

Needs [Fantastic Factories 06](phase-06-setup-and-variants.md), so the translations cover every text at once. Follow Sky Team 10's and Pandemic 07's way of working: glossary first, then the files. The epic keeps EN, VI and FR.

## Goals

- The game in English, Vietnamese and French.

## Feature scope

- **In:** `games/fantastic-factories/client/src/locales/{en,vi,fr}.json` (same keys), a glossary in this file (card names, card types, tools, resources, goods, prestige, Headquarters floors, phases, contractors, rules terms), plurals `_one` / `_other`, French spacing (no-break spaces before `: ; ! ?`), card texts that fit on the drawn cards in every language.
- **Out:** solo mode's texts (08 brings its own in the three languages).

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review.

- [ ] 1. **M** Glossary: each English term with its Vietnamese and French name (a published edition's terms where known); the user reviews the Vietnamese.
- [ ] 2. **M** `vi.json`, loaded by `i18n.ts`; key parity and placeholders checked by a script.
- [ ] 3. **M** `fr.json`, with French typography; key parity, placeholders, apostrophes and spaces checked by a script.
- [ ] 4. **L** Card names and recipe notes on the drawn cards in each language; check that long names fit (wrap or shrink).

**Final check**

- [ ] 5. **M** Write the phase's tests (key parity, placeholders, the board in each language) and run the full suite: `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks).

## Checklist

- [ ] Glossary reviewed (Vietnamese by the user)
- [ ] Same keys in the three files; tests in English
- [ ] Long card names checked on the cards

## Open questions

1. **Card names:** translate the card names (Gymnasium, Nuclear Plant, …) or keep the English names on the cards, as some players know them? Assumption (to confirm): translate.
2. **A French edition's terms:** if a French edition exists, use its card names? To check before task 1.

**Done when:** the whole game reads in English, Vietnamese and French, the key-parity tests pass and the full run passes.

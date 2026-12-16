# Fantastic Factories 07: Translations

[← Fantastic Factories epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: ✅ Done** · Effort: **medium**

Needs [Fantastic Factories 06](phase-06-setup-and-variants.md), so the translations cover every text at once. Follow Sky Team 10's and Pandemic 07's way of working: glossary first, then the files. The epic keeps EN, VI and FR.

## Goals

- The game in English, Vietnamese and French, with the card names (blueprints and contractors) in English in all three.

## Feature scope

- **In:** `games/fantastic-factories/client/src/locales/{en,vi,fr}.json` (same keys), a glossary in this file (card types, tools, resources, goods, prestige, Headquarters and its rooms, phases, blueprint, contractor, rules terms), plurals `_one` / `_other`, French spacing (no-break spaces before `: ; ! ?`), recipe notes and contractor texts that fit on the drawn cards in every language.
- **Out:** translating card names (they stay in English); solo mode's texts (08 brings its own in the three languages).

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review.

- [x] 1. **M** Glossary: each English term (not the card names) with its Vietnamese and French name; French from the published edition where it can be checked (see [settled](#settled-with-the-user-2026-12-14)), otherwise our own, marked as such; the user reviews the Vietnamese. Done: see [Glossary](#glossary).
- [x] 2. **M** `vi.json`, loaded by `i18n.ts`; key parity and placeholders checked by a script. Done: `vi.json` (386 keys; plurals as `_other` only, as in Sky Team and Pandemic; players addressed as "bạn"), loaded by `i18n.ts`; same keys, every `{{placeholder}}` kept and card names equal to English, checked by a script.
- [x] 3. **M** `fr.json`, with French typography; key parity, placeholders, apostrophes and spaces checked by a script. Done: `fr.json` (399 keys with `_one` / `_other`, "vous"), loaded by `i18n.ts`; typography as Sky Team and Pandemic (U+00A0 before `:`, U+202F before `; ! ?` and inside « », typographic apostrophes); keys, placeholders, apostrophes and spaces checked by a script.
- [x] 4. **L** The drawn cards in each language: card names stay in English; check that the translated recipe notes and contractor texts fit (wrap or shrink). Done: no hardcoded card text; every card and the board checked in EN, VI and FR at 1440x840 and 1280x800; the card's recipe area is tighter (notes in one block), with a few shorter VI / FR lines and small wrapping fixes ("New row" popover, opponents' building boxes).

**Final check**

- [x] 5. **M** Write the phase's tests (key parity, placeholders, the board in each language) and run the full suite: `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks). Done: `packages/web/src/test/factories/i18n.test.tsx` (keys, placeholders, plurals, French typography, card names, the board in VI and FR) and a fit test per language in `e2e/factories.spec.ts`; the full run passes.

## Checklist

- [x] Glossary reviewed (Vietnamese by the user)
- [x] Same keys in the three files; tests in English
- [x] Card names in English in all three languages
- [x] Recipe notes and contractor texts fit on the cards in every language

## Settled with the user (2026-12-14)

1. **Card names:** blueprint and contractor names stay in English in all three languages.
2. **French edition:** use its game terms in the glossary if one exists; card names stay in English anyway. Found: *Fantastiques Fabriques* (Lucky Duck Games, 2021), with a [French rulebook](https://cdn.1j1ju.com/medias/cc/72/91-fantastiques-fabriques-regle.pdf). Search excerpts give "Plan" (blueprint), "prestataire" (contractor), "Siège Social" (Headquarters), "phase de marché", "phase de travail", "biens" (goods; the rulebook itself says "marchandises", see the glossary) and "prestige". Task 1 checked the terms against the full rulebook.

## Glossary

For your review: the **Vietnamese** column. French: ✔ = the term is in the published edition's rulebook (*Fantastiques Fabriques*, read in full for this task); the others are our own translation. Card names (blueprints and contractors) stay in English in all three languages, so they are not listed.

**Cards, resources and places**

| English | Tiếng Việt | Français |
| --- | --- | --- |
| Blueprint (card) | Bản thiết kế | Plan ✔ |
| Contractor | Nhà thầu | Prestataire ✔ |
| Card | Thẻ | Carte ✔ |
| Production | Sản xuất | Production ✔ |
| Utility | Tiện ích | Utilitaire ✔ |
| Training | Đào tạo | Formation ✔ |
| Special | Đặc biệt | Spécial ✔ |
| Monument | Tượng đài | Monument ✔ |
| Tool | Công cụ | Outil ✔ |
| Blue / green / orange / pink (tools) | Xanh dương / xanh lá / cam / hồng | Bleu / vert / orange / rose (the rulebook shows symbols only) |
| Metal | Kim loại | Métal ✔ (plural métaux) |
| Energy | Năng lượng | Énergie ✔ |
| Resources (metal and energy) | Tài nguyên | Ressources ✔ |
| Goods | Hàng hóa | Marchandises ✔ (not "biens") |
| Prestige | Danh tiếng | Prestige ✔ |
| Headquarters | Trụ sở | Siège Social ✔ |
| Room (floor of the Headquarters) | Phòng | Étage ✔ |
| Research | Nghiên cứu | Recherche ✔ |
| Generate | Phát điện | Générateur ✔ |
| Mine | Khai mỏ | Mine ✔ |
| Compound | Khu nhà máy | Enceinte ✔ |
| Marketplace | Chợ | Marché ✔ |

**Rules terms**

| English | Tiếng Việt | Français |
| --- | --- | --- |
| Market phase / Work phase | Giai đoạn chợ / giai đoạn làm việc ("Chợ" / "Làm việc") | Phase de marché / phase de travail ✔ |
| Round | Vòng | Tour ✔ |
| Turn (in the market) | Lượt | Tour ✔ ("à vous" on screen) |
| First player | Người đi trước | Premier joueur ✔ |
| Die / dice | Xúc xắc | Dé ✔ (the rulebook also says "ouvrier"; the screen says "dé") |
| Die space | Ô xúc xắc | Emplacement de dé (rulebook "zone ouvrier") |
| Value | Giá trị | Valeur ✔ |
| Extra die | Xúc xắc thêm | Dé supplémentaire ✔ ("dé en plus" where short) |
| Matching bonus ("Match") | Trùng số ("Trùng +1") | Bonus d'équipe ✔ ("Équipe +1") |
| Flip / reroll | Lật / đổ lại | Retourner / relancer ✔ |
| Take / hire / pass | Lấy / thuê / bỏ lượt | Prendre ✔ / engager ✔ / passer |
| Row / refresh a row | Hàng / thay hàng | Rangée / renouveler ✔ |
| Hand | Bài trên tay | Main ✔ |
| Deck / discard pile | Chồng bài / chồng bài bỏ | Pioche / défausse ✔ |
| Draw / discard | Rút / bỏ | Piocher / défausser ✔ |
| Reveal | Lật (mở) | Révéler ✔ |
| Build / build cost | Xây / chi phí xây | Bâtir / coût pour bâtir (coût de construction) ✔ |
| Building (a built card) | Thẻ đã xây | Bâtiment ✔ |
| Activate | Kích hoạt | Activer ✔ |
| Recipe | Công thức | Formule ✔ |
| Opponent | Đối thủ | Adversaire ✔ |
| Done (button) | Xong | Terminer |
| Limits | Giới hạn | Limites |
| Score / final scores | Điểm / điểm chung cuộc | Score ✔ / décompte ✔ |
| Tie / shared place | Hòa / đồng hạng | Égalité ✔ / place partagée |
| End of the game | Kết thúc ván | Fin de partie ✔ |
| The Machine (solo opponent) | Cỗ máy | La Machine (our own; feminine: "Elle joue") |
| Difficulty: Easy / Medium / Hard / Insane | Dễ / Trung bình / Khó / Cực khó | Facile / Moyen / Difficile / Insensé (our own) |

## Open questions

None.

**Done when:** the whole game reads in English, Vietnamese and French (card names in English), the key-parity tests pass and the full run passes. ✅ Verified 2026-12-14 (key-parity, placeholder and typography tests; Playwright, Desktop Chrome: every card in EN, VI and FR at 1440x840 and 1280x800; full run passes).

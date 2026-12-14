# Fantastic Factories 03: Board and client

[← Fantastic Factories epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: ⏳ Not started** · Effort: **high**

Needs [Fantastic Factories 02](phase-02-walking-skeleton.md) and the epic's [product decisions](EPIC.md#product-decisions). Custom components (Tailwind + SVG) for the cards, dice and boards; shadcn only for dialogs, toasts, popovers.

## Goals

- The real board replacing the skeleton: a player's Headquarters, dice, hand and compound, the shared marketplace and the other players, acting by clicking dice and cards, on desktop only.

## Feature scope

- **In:** every card drawn in SVG from its data (banner by type, name, tool, cost, prestige, worker slots, recipe in symbols, copies), no pictures from the rulebook; the symbols (metal, energy, goods, prestige, blueprint, contractor, the four tools, die faces, X conditions); the dice tray; the Headquarters board; the marketplace with its tool tokens, deck counts and refresh; the hand and building; the compound with activation (dice on slots, choices, "activated" mark, goods on the card); the other players; the round and phase status, the market turn, the "final round" banner; "Done" and the end-of-round discard; the game-over dialog with the ranking and "Play again"; server error codes as toasts (`errorText`).
- **Out:** controls for the cards of 04 and 05; lobby options and history (06); translations beyond English (07).

## Design (approved by the user, 2026-12-14)

**Page** (reference size 1440x840): one centered container, max 1440px, on `#d3dae2`, 12px / 16px padding, 10px gaps, white or light panels with 10px corners. Ink is `#17212e`. A top bar, then the main column and a 320px opponents column (12px apart).

**Widths** (the user's request): desktop only, from the Tailwind `xl` breakpoint (1280px) up. At `2xl` and between `xl` and 1440px the layout stays the same; below 1440px it is tighter so nothing scrolls sideways at 1280x800: the opponents column 282px instead of 320px, the Headquarters scaled to about 480px wide, marketplace cards at 90%, and the resource names hidden (icons and numbers only, the names kept for screen readers).

**Top bar** (52px, ink, white text): "Round N"; the two phases "1 Market" and "2 Work" (the current one filled `#f2b705`); the status sentence ("Your turn: take one blueprint or hire one contractor", "Everyone works at the same time"); who goes first; "Ends at 12 goods or 10 built"; "Rules" and "Leave".

**Main column**, top part by phase:

- **Market:** one `#eef2f5` panel with 4 blueprints and 4 contractors side by side (cards about 116x164), each row headed by its deck and discard counts and a "New row for 1" button. Each contractor card carries its tool token (32px hexagon on the left, under the banner). Under the rows, one action strip: what will happen, the opponent buttons when one must be picked, and "Take" / "Hire" (disabled until complete). While hiring, only hand cards of the token's tool can be picked to pay.
- **Work:** the Headquarters (560x290) with, to its right, a white panel: metal, energy, goods and "N of 12 kept"; "Score N, with G goods and P prestige"; the unplaced dice (56px, the picked one framed in ink on yellow); a live message line (last gain, what to do next); "Show marketplace" / "Hide marketplace" and "Done" ("Done, leave 2 dice", then "Waiting"). The marketplace is hidden unless asked for; shown, it is a read-only row of the 8 cards under the Headquarters.

Below, in both phases:

- **Compound** (`#c2cbd5` panel, "N of 10 built"): a grid of 7 columns, cards in built form, grouped by type.
- **Hand:** always one row, never wrapping; cards are about 114x161 and shrink to fit up to 10. A card that cannot be built is dimmed (50%).

**Headquarters:** a cutaway factory (sky, red roofs and chimneys, grass line, dark soil) titled "Your headquarters". Three rooms of 524x76, each with its name, the values it takes, three 54px die spaces and a white total box: **Research** (any die) and **Generate** (1, 2, 3) above ground, **Mine** (4, 5, 6) underground. A room that takes the picked die lights up (brighter color, lamp and light cone on) and its next space shows the gain ("+1"). The total box shows the sum gained and "Match +N" for the matching bonus. Room colors, dim / lit: Research `#1c3a60` / `#2768bb`, Generate `#5f4a10` / `#f2b705` (ink text), Mine `#4a2c1e` / `#a84f1f`. The turbine in Generate spins while the room holds a die and smoke puffs rise from the chimneys; both stop with `prefers-reduced-motion`.

**Opponents column:** one white box per opponent (up to 4 fit the height): color square, name, state tag (Working / Done; in the market: Waiting / Took a card / Hired), their dice (18px, placed ones dimmed, extra dice white, none in the market); a line with metal, energy, cards in hand, goods "/12" and "N/10 built"; 10 spaces in 5 columns (30px high), each a building's name on its type color, empty ones dashed. Hover, focus or click on a building shows the full card (about 187x263, dark frame) to the left of the column, top-aligned for the first two opponents and bottom-aligned for the others; a Beacon shows its current prestige.

**Cards** (one picture for each of the five blueprint types and one for contractors, never one per card):

- **Full** (ratio 10.4 x 14.6): a banner in the type color with the tool (white icon on a hexagon in the tool color) and the name; a tinted picture strip with the type's silhouette, **prestige** as a small dark label with a star at its top right and the **build cost** in a white label at its bottom left; then the recipe in symbols (inputs, then arrow and outputs; an empty die space is a dashed square with its condition inside), plus a short note where symbols are not enough.
- **Built** (full width of its column, about 92px high): banner with name and prestige, recipe (a Monument shows its silhouette). States: **idle**; **legal** (3px ink ring, "Place die" footer); **used** (gray body, the dice stay on the card, the footer says what it made).
- **Contractor:** ink banner with the name and the energy to pay if any, one worker-in-a-hard-hat picture for all, the effect as text.

**Colors**

| Type | Banner (text) | Tint |
| --- | --- | --- |
| Production | `#2a5fa8` (white) | `#dfe9f5` |
| Utility | `#f2b705` (ink) | `#fbf0cb` |
| Training | `#b8322b` (white) | `#f7e1df` |
| Special | `#6d4aa8` (white) | `#e9e2f4` |
| Monument | `#5c6470` (white) | `#e4e7ea` |

- **Tool icons** (accepted by the user): hammer on blue `#1f6fd0`, wrench on green `#1c7f46`, gear on orange `#c2570c`, shovel on pink `#c9327c`.
- **Resources:** metal = hex nut `#566273`, energy = bolt `#b87900`, goods = box `#b8400a`, blueprint = sheet `#2a5fa8`, prestige = star `#f2b705`.
- **Dice** (fill): red `#cf3630`, blue `#2d6bd6`, green `#1f8a52`, purple `#7748c2`, yellow `#f0bf1a` (dark pips), extra dice white (dark pips).

**Fonts:** Barlow for text, Barlow Condensed for titles and card names. These belong to this game only (the app uses Inter), so the game client hosts the font files itself (Latin and Vietnamese subsets); no Google Fonts link, the app makes no outside calls for them.

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review. Sizes and colors are in "Design" above.

**Drawing**

- [x] 1. **M** Symbols in SVG: metal, energy, goods (1 and 2), prestige, blueprint, contractor, the four tool icons, die faces 1–6, "X", "X=X", "?", "+1" / "−1", the arrow; the game's self-hosted fonts and color values.
- [x] 2. **M** `BlueprintCard` (full and built forms, idle / legal / used) and `ContractorCard` drawn from the card data at any size; a test that all 32 blueprint kinds and 8 contractor kinds render.
  - Seen in a browser (task 11): only the cards of its test positions. Not verified yet: the other kinds; the test that all 32 blueprint kinds and 8 contractor kinds render is written with task 14.
- [x] 3. **L** Dice in each player's color (white for extra dice), placed (dimmed) and unplaced states.

**Playing**

- [x] 4. **M** Headquarters as the cutaway factory: the three rooms, the values each accepts, click a die then a space (lit rooms from `canActInView`, the gain shown in the next space), totals with "Match +N", turbine and smoke (off with `prefers-reduced-motion`).
- [x] 5. **M** Marketplace panel: 4 blueprints, 4 contractors with their tool tokens, deck and discard counts (discard piles open to show every card), refresh a row (pay metal or energy); on your market turn take a blueprint or hire through the action strip (the hand cards of the right tool highlighted, then the opponent when needed). The read-only row behind "Show marketplace" in the work phase.
- [x] 6. **M** Hand in one row (shrinking up to 10 cards): click a card, the blueprints of the same tool light up and the cost is named, click one to discard it and build; cards you cannot build dimmed.
  - Seen in a browser (task 11): the rooms dim and lit with the gain and "Match +1", both market rows with tool tokens, hiring up to the opponent buttons, the read-only row, the hand of 10 with dimmed cards and the build prompt. Not verified yet: sending a placement, take, hire, refresh or build from the board; the discard pile and "New row" popups; the turbine and smoke moving and `prefers-reduced-motion`; the old board tests and Playwright spec still drive the plain controls and are rewritten with tasks 13 and 14.
- [x] 7. **M** Compound in 7 columns, grouped by type: put the picked die on a lit card (runs at once with one die space and no choice; otherwise fill the spaces, then confirm; choices for Manufactory and Harvester; discards for Incinerator, Refinery, Recycling Plant, Trash Compactor), the used state with its dice and what it made (goods on the card).
  - What a card made is kept in the rules (`BuiltCard.made`, set by `activate`, cleared each round), since Harvester's and Manufactory's choice cannot be read back from the dice. Seen in a browser (task 11): lit cards, a die put on a card, the recipe choice and the used state. Not verified yet: sending an activation, picking the discards a card asks for.
- [x] 8. **M** Opponents column (320px): state, dice, resources, goods, hand count, buildings built and the 10 spaces, shown live; the full card on hover, focus or click of a building.
  - What each player did on the market turn is kept in the rules (`PlayerState.drafted`, cleared each round). Seen in a browser (task 11): four opponents with dice, counts and 10 spaces, the full card on hover and focus. Not verified yet: click, dimmed placed dice, the states after a market turn or "Done", a Beacon's prestige.
- [x] 9. **L** Top bar and resources panel: round, the two phases, status sentence (whose market turn, who is still working), first player, end condition, "Rules" (a dialog with a short summary of the round and the end of the game), "Leave", the "final round" banner once the end is triggered; metal, energy, goods, score and message line.
  - In the market phase the player's metal, energy and goods are in the compound's heading (the design had them in the work phase only). The "final round" banner is a yellow label in the top bar, in the place of the end condition (task 11). Seen in a browser: the top bar, the "Rules" dialog, "This is the last round.", the work panel. Not verified yet: the banner of the round before the last one.
- [x] 10. **M** "Done" (its label warns how many dice are left unplaced; "Waiting" afterwards) and the end-of-round discard prompt (choose resources and cards down to 12 and 10).
  - The discard prompt is a dialog opened by "Done" when over the limits. Seen in a browser (task 11): the "Done" labels and the prompt for metal and energy. Not verified yet: the card picks in the prompt, "Waiting", confirming.

**Layout and end**

- [x] 11. **M** Desktop layout only: the centered container, main column and opponents column, the parts of the main column switching with the phase; the board fits 1440x840 and, with the `xl` adjustments of the design, 1280x800 without page scroll (except in the work phase while the marketplace is shown).
  - Checked in Chromium at 1440x840, 1280x800 and 1920x1080 with five players, a compound and a hand of 10. To fit: the banner is in the top bar, and while a card is being activated its strip takes the row of the compound's heading. The `#d3dae2` background fills the window. Not verified yet: WebKit and Firefox; opponents with more than 10 buildings (a third row of spaces in their box); more than 5 dice in the tray (by calculation, at 1280 it wraps to two rows from 6 dice and the page would scroll; extra dice come with phases 04 and 05).
- [x] 12. **L** Game-over dialog: ranking, each player's goods and prestige, the tie breaks used, "Play again"; `errorText` for the game's reason codes.
  - The tie breaks come from the rules (`standingsOf`). Seen in a browser (task 11): the dialog with the ranking, a tie break and shared places. Not verified yet: "Play again", the error toasts; the reason codes were not checked by a test (task 14).
- [x] 13. **M** Playwright on the real board: three players play a round on Desktop Chrome, from a prepared position.

**Final check**

- [x] 14. **M** Write the phase's tests and run the full suite: `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks).
  - `pnpm test` (1503), `pnpm e2e` (64; one Sky Team iPhone flake on the first run), `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm build` pass.

## Checklist

- [x] Every card kind drawn from its data, no rulebook pictures
- [x] Every action of 01 reachable from the board, legal targets highlighted
- [x] Desktop layout checked against "Design"
- [x] Game over shows the ranking and offers "Play again"

## Settled with the user (2026-12-14)

- The tools are named by their colors (blue, green, orange, pink), as in [phase 01](phase-01-rules-core.md#settled-with-the-user-2026-12-14).
- The board design above, including the four tool icons.
- **"Rules":** it opens a dialog with a short summary of the round and the end of the game, part of task 9.
- **Shown marketplace:** in the work phase with the marketplace shown, the parts add up to more than 840px, so the page may scroll, only while it is shown.

## Open questions

None.

**Done when:** three browsers play a full game on the real board on desktop, from the first market turn to the game-over dialog, with the cards of 01. ✅ Verified 2026-12-14 (Playwright, Desktop Chrome: three players finish a game from the first turn).

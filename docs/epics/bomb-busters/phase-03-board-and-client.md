# Bomb Busters 03: Board and client

[← Bomb Busters epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: ✅ Done** · Effort: **high**

Needs [Bomb Busters 02](phase-02-walking-skeleton.md) and the epic's [product decisions](EPIC.md#product-decisions) 3 (devices), 9 (history), 10 (helpers), 12 (reminder) and 15 (art). Custom components (Tailwind + SVG) for the tiles, stands, board and dial; shadcn only for dialogs, toasts, popovers.

## Goals

- The real board replacing the skeleton: the player's own stands, the teammates' stands, the shared board (number track, markers, Validation tokens, detonator dial, mission card), acting by pointing at a wire, on the chosen devices.

## Feature scope

- **In:** a design proposal approved by the user before any drawing; wire tiles drawn in SVG (blue, red, yellow; front for the owner, back for the others; cut; with an Info token; pointed at); one or two stands per player; the board's number track 1-12 with the red and yellow markers (blank or "?") and Validation tokens, the five Equipment spaces (empty until 05), the detonator dial with its sections and the skull (settled in [phase 01](phase-01-rules-core.md#settled-with-the-user-2026-12-15)), the mission card (front and back, from the mission data); character cards shown (the Captain's marked); the setup token step; Dual Cut by pointing, Solo Cut, Reveal Red; the last action shown on the table; the dial's advance, cuts, the explosion and the success; whose turn, skipped players, the communication reminder; a "Rules" dialog; the game-over dialog with "Retry"; server error codes as toasts (`errorText`).
- **Out:** the Double Detector (04); Equipment controls (05); the mission picker and history (06); translations beyond English (12, the last phase).

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review.

**Design**

- [x] 1. **M** Design proposal written into this file under "Design" (page size, where the teammates' stands sit for 2-5 players, the board, the dial, the mission card, colors, fonts, motion), with a mock-up; approved by the user before task 2.

**Drawing**

- [x] 2. **M** Wire tiles in SVG: blue, red and yellow fronts with their printed value (decimal values shown small, since they only sort), the shared back, the cut state, an Info token in front (numbered or yellow), the "pointed at" state; a tile stand that holds a sorted row.
- [x] 3. **M** The board: the number track 1-12 with the red and yellow markers (blank or "?") and Validation tokens; the five Equipment spaces (empty until 05); the detonator dial (clockwise: 5, 4, 3, 2, an empty section, the skull; the needle on the current section); the mission card's front and back drawn from the mission data.
- [x] 4. **L** Character cards drawn (the Captain card and the others), with a used (facedown) state for later.

**Playing**

- [x] 5. **M** The player's own hand: one or two stands, sorted; pick one of your wires to name its value (the values you hold, "yellow" for a yellow wire); Solo Cut and Reveal Red offered when `canActInView` allows.
- [x] 6. **M** The teammates' stands around the board (1 to 4 teammates, one or two stands each): click a wire to point at it, then confirm the value; the last action shown on the table (both wires cut, or the Info token placed and the dial moved).
- [x] 7. **L** The setup token step: each player in turn picks one of their blue wires; the others see who is placing.
- [x] 8. **M** Feedback: the dial's advance, a cut, the explosion ("BOOM") and the mission's success; all of it still with `prefers-reduced-motion` (no movement, same information); a line saying what just happened (product decision 9).
- [x] 9. **L** Status in `GameHeader`: whose turn, the Captain, skipped players, the communication reminder (product decision 12), "Rules" (a dialog with a short summary of the turn and the end of the mission), "Leave".
- [x] 10. **M** Game-over dialog: success, or failure with its reason (red wire, detonator), every stand revealed, "Retry" (a new Captain) through the rematch offer; `errorText` for the game's reason codes.

**Layout and end**

- [x] 11. **M** Layout for the chosen devices (desktop only: one centered container, 2-5 players with one or two stands each, fits 1440x840 and 1280x800 without page scroll).
- [x] 12. **M** Playwright on the real board: three players play a mission from a prepared position on Desktop Chrome.

**Final check**

- [x] 13. **M** Write the phase's tests and run the full suite: `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks).

## Design

Mock-up (desktop only; the user's feedback applied): [Bomb Busters board redesign](https://claude.ai/artifact/7XkiupgoRAahJwjsNGdrjR) (artboards: 4 players, 2 players with two stands each, and the pieces). **Approved by the user (2026-12-21).** Screenshots of the approved mock-up: [`design/desktop-4-players.png`](design/desktop-4-players.png), [`design/desktop-2-players.png`](design/desktop-2-players.png), [`design/pieces.png`](design/pieces.png); the code follows them, not the other way round.

- **Colors:** ground `#E8ECEF`, panels white with a `#D3DAE1` border and 10px radius, ink `#151B23`, muted text `#5B6673`, stand rail `#212A36`, blue wire `#2563D9`, red `#D4263A`, yellow `#F5B800`, pointed ring `#FF5A1F`, good / green `#1E8E4E` (fill `#DDF3E6`), gray Info token `#C9D1D9`.
- **Look:** light ground, blue / red / yellow like the wires, a hazard stripe on the mission card, Rajdhani for numbers and titles, Inter for text.
- **Layout (1440x860, fits 1280x800):** the teammates' stands in a row on top (one column each, two stands stacked with 2 players); in the middle the mission card, the shared board (large Equipment cards, number track, last action) and the detonator dial; at the bottom your stand and the action panel.
- **Wire tiles:** your own wires show their number; red and yellow show just the printed decimal (3.5, 8.1), no word. Teammates' tiles are all alike (no hint of color). A cut wire of a teammate stays on its stand and **flips** to show its value; your own cut wires leave your stand and lie faceup in front of it. The wire you point at gets an orange ring.
- **Info tokens:** rectangular, in front of the wire: gray with the number for a blue wire; yellow with no number for a yellow wire.
- **Number track:** one bar with the numbers 1-12; a number whose four wires are cut turns green (no dots, no check). Red and yellow markers sit on the bar between two numbers (3.5 and 3.1 between 3 and 4), yellow above, red below; a "?" only for "x out of y" setups.
- **Detonator:** a ring of six sections (5, 4, 3, 2, empty, skull) with the needle.
- **Equipment:** one card per player on five spaces; a card is locked until a pair of its value is cut, then "Ready" (data and art in phase 05).
- **Dual Cut:** click a teammate's wire, name a value you hold (chips; Yellow as one chip), then confirm; Solo Cut and Reveal red are buttons enabled by `canActInView`.
- **Status:** a gray "No wires left" pill in the header row of a teammate (and "You have no wires left: your turns are skipped" in your own panel) when every wire of that seat is cut or revealed; derived in the client from the view's stands, it explains why the turn passes over them (the Rules dialog already says it).
- **Motion:** the tile flip, the needle's move, "BOOM"; none of it with `prefers-reduced-motion`.

## Checklist

- [x] Design approved before drawing
- [x] Every tile and state drawn from data, no rulebook pictures
- [x] Every action of 01 reachable from the board, legal targets highlighted
- [x] Layout checked for 2, 3, 4 and 5 players (one and two stands)
- [x] Game over offers "Retry"

## Settled with the user (2026-12-21)

- **Product decisions 3, 9, 10, 12 and 15** as recommended in the epic; the user looked at a phone mock-up and dropped it: **desktop only**.
- **Teammates' tiles:** the backs are all alike online too (no hint of color), as the rulebook's pictures show identical dark backs.
- **Decimal values on the owner's tiles:** the owner sees "1.5" or "11.1" small on a red or yellow tile (as printed), but every text and action calls them only "red" or "yellow".

**Done when:** three browsers play a full mission on the real board, from the setup tokens to the game-over dialog, with the rules of 01. ✅ Verified (Playwright on Desktop Chrome, 2026-12-21).

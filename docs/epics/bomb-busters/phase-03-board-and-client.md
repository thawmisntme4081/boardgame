# Bomb Busters 03: Board and client

[← Bomb Busters epic](EPIC.md) · [Master plan](../../PLAN.md) · **Status: ⏳ Not started** · Effort: **high**

Needs [Bomb Busters 02](phase-02-walking-skeleton.md) and the epic's [product decisions](EPIC.md#product-decisions) 3 (devices), 9 (history), 10 (helpers), 12 (reminder) and 15 (art). Custom components (Tailwind + SVG) for the tiles, stands, board and dial; shadcn only for dialogs, toasts, popovers.

## Goals

- The real board replacing the skeleton: the player's own stands, the teammates' stands, the shared board (number track, markers, Validation tokens, detonator dial, mission card), acting by pointing at a wire, on the chosen devices.

## Feature scope

- **In:** a design proposal approved by the user before any drawing; wire tiles drawn in SVG (blue, red, yellow; front for the owner, back for the others; cut; with an Info token; pointed at); one or two stands per player; the board's number track 1-12 with the red and yellow markers (blank or "?") and Validation tokens, the five Equipment spaces (empty until 05), the detonator dial with its sections and the skull (settled in [phase 01](phase-01-rules-core.md#settled-with-the-user-2026-12-15)), the mission card (front and back, from the mission data); character cards shown (the Captain's marked); the setup token step; Dual Cut by pointing, Solo Cut, Reveal Red; the last action shown on the table; the dial's advance, cuts, the explosion and the success; whose turn, skipped players, the communication reminder; a "Rules" dialog; the game-over dialog with "Retry"; server error codes as toasts (`errorText`).
- **Out:** the Double Detector (04); Equipment controls (05); the mission picker and history (06); translations beyond English (07).

## Tasks

Each task is about one sitting (**L** = low, **M** = medium effort) and ends with typecheck, lint and format passing; tests are written and run at the end of the phase, after your review.

**Design**

- [ ] 1. **M** Design proposal written into this file under "Design" (page size, where the teammates' stands sit for 2-5 players, the board, the dial, the mission card, colors, fonts, motion), with a mock-up; approved by the user before task 2.

**Drawing**

- [ ] 2. **M** Wire tiles in SVG: blue, red and yellow fronts with their printed value (decimal values shown small, since they only sort), the shared back, the cut state, an Info token in front (numbered or yellow), the "pointed at" state; a tile stand that holds a sorted row.
- [ ] 3. **M** The board: the number track 1-12 with the red and yellow markers (blank or "?") and Validation tokens; the five Equipment spaces (empty until 05); the detonator dial (clockwise: 5, 4, 3, 2, an empty section, the skull; the needle on the current section); the mission card's front and back drawn from the mission data.
- [ ] 4. **L** Character cards drawn (the Captain card and the others), with a used (facedown) state for later.

**Playing**

- [ ] 5. **M** The player's own hand: one or two stands, sorted; pick one of your wires to name its value (the values you hold, "yellow" for a yellow wire); Solo Cut and Reveal Red offered when `canActInView` allows.
- [ ] 6. **M** The teammates' stands around the board (1 to 4 teammates, one or two stands each): click a wire to point at it, then confirm the value; the last action shown on the table (both wires cut, or the Info token placed and the dial moved).
- [ ] 7. **L** The setup token step: each player in turn picks one of their blue wires; the others see who is placing.
- [ ] 8. **M** Feedback: the dial's advance, a cut, the explosion ("BOOM") and the mission's success; all of it still with `prefers-reduced-motion` (no movement, same information); a line saying what just happened (product decision 9).
- [ ] 9. **L** Status in `GameHeader`: whose turn, the Captain, skipped players, the communication reminder (product decision 12), "Rules" (a dialog with a short summary of the turn and the end of the mission), "Leave".
- [ ] 10. **M** Game-over dialog: success, or failure with its reason (red wire, detonator), every stand revealed, "Retry" (a new Captain) through the rematch offer; `errorText` for the game's reason codes.

**Layout and end**

- [ ] 11. **M** Layout for the chosen devices (desktop only if product decision 3 says so: one centered container, 2-5 players with one or two stands each, fits 1440x840 and 1280x800 without page scroll).
- [ ] 12. **M** Playwright on the real board: three players play a mission from a prepared position on Desktop Chrome (and the phone profiles if product decision 3 asks for mobile).

**Final check**

- [ ] 13. **M** Write the phase's tests and run the full suite: `pnpm test`, `pnpm e2e`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` (after your review of the other tasks).

## Design

To be written in task 1 and approved by the user.

## Checklist

- [ ] Design approved before drawing
- [ ] Every tile and state drawn from data, no rulebook pictures
- [ ] Every action of 01 reachable from the board, legal targets highlighted
- [ ] Layout checked for 2, 3, 4 and 5 players (one and two stands)
- [ ] Game over offers "Retry"

## Open questions

- **Product decisions 3, 9, 10, 12 and 15** must be settled before task 1.
- **Teammates' tiles (to confirm).** At the table a player sees the backs of the teammates' tiles. Assumption: the backs are all alike online too (no hint of color), as the rulebook's pictures show identical dark backs.
- **Decimal values on the owner's tiles (to confirm).** Assumption: the owner sees "1.5" or "11.1" small on a red or yellow tile (as printed), but every text and action calls them only "red" or "yellow".

**Done when:** three browsers play a full mission on the real board, from the setup tokens to the game-over dialog, with the rules of 01.

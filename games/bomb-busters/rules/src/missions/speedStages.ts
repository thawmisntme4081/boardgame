// Mission 30's steps as data (module `speed`, `speed.ts`; Q92, Q93, Q98), read from the transcript
// of its audio: when each stop comes, how long its window is, what it makes of the card before it
// and how many Number cards it reveals. Times are the recording's, in ms from its 0:00. This file
// imports nothing, so the mission's data (`box-2.ts`) can read its length while the files load.

/** A time of the recording (`at(2, 34)` is 2:34), in ms. */
const at = (minutes: number, seconds: number): number => (minutes * 60 + seconds) * 1000;

/**
 * What a stop does because of the Number card before it: `dial`, the dial advances 1;
 * `discard-equipment`, the visible Equipment card with the smallest number is discarded;
 * `announce-yellows`, every seat's count of uncut yellow wires is public; `mute`, the active expert
 * may no longer speak; `draw`, the active expert draws a Number card and says only whether they have
 * a wire of its value; `finish-card`, the card's wires still uncut are cut; `yellow-shot`, the active
 * expert must cut all the remaining yellow wires at once.
 */
export type SpeedEffect =
  | 'dial'
  | 'discard-equipment'
  | 'announce-yellows'
  | 'mute'
  | 'draw'
  | 'finish-card'
  | 'yellow-shot';

/** One stop of the recording and the window that follows it. */
export interface SpeedStage {
  /** "Stop" (the recording's time, ms). */
  at: number;
  /** The window (ms): it ends at the next stop, so "Go" is the next stop less the window. */
  windowMs: number;
  /** How many Number cards are revealed; 0 leaves the ones lying there. */
  reveal: number;
  /** The effect, and when it applies: the card before was cut, was not cut, or always. */
  effect: { when: 'cut' | 'not-cut' | 'always'; does: SpeedEffect } | null;
}

/** The stops, in order. */
export const SPEED_STAGES: readonly SpeedStage[] = [
  { at: at(1, 57), windowMs: at(0, 20), reveal: 1, effect: null },
  { at: at(2, 34), windowMs: at(0, 20), reveal: 1, effect: { when: 'not-cut', does: 'dial' } },
  // Nothing to win or lose on the second card.
  { at: at(3, 18), windowMs: at(0, 20), reveal: 1, effect: null },
  {
    at: at(3, 55),
    windowMs: at(0, 20),
    reveal: 1,
    effect: { when: 'not-cut', does: 'discard-equipment' },
  },
  {
    at: at(4, 35),
    windowMs: at(0, 15),
    reveal: 1,
    effect: { when: 'cut', does: 'announce-yellows' },
  },
  { at: at(5, 13), windowMs: at(0, 15), reveal: 1, effect: { when: 'not-cut', does: 'mute' } },
  { at: at(5, 52), windowMs: at(0, 15), reveal: 1, effect: { when: 'cut', does: 'draw' } },
  { at: at(6, 30), windowMs: at(2, 0), reveal: 3, effect: { when: 'cut', does: 'finish-card' } },
  { at: at(9, 16), windowMs: at(2, 0), reveal: 0, effect: { when: 'always', does: 'yellow-shot' } },
];

/** The end of the recording: time is up. */
export const SPEED_END_MS = at(11, 42);

/** The recording's time at which the mission's clock starts, when the opening popup closes (Q98). */
export const SPEED_START_MS = at(0, 0);

/** The mission timer's length. */
export const SPEED_TIMER_MS = SPEED_END_MS - SPEED_START_MS;

/** "Go" after the stop at `index` in `SPEED_STAGES` (the recording's time, ms). */
export const speedGoAt = (index: number): number =>
  (SPEED_STAGES[index + 1]?.at ?? SPEED_END_MS) - SPEED_STAGES[index]!.windowMs;

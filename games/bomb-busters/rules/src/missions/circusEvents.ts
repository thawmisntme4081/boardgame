// Mission 42's show as data (module `circus`, `circus.ts`; Q143, Q144), read from the transcript of its
// audio: the events in order, each with the free play before it. The gaps are estimates from the
// recording's speech times (not its beeps): this is the one place to tune them after a playtest. This
// file imports nothing.

const seconds = (count: number): number => count * 1000;

/** How long an event that stops the table keeps the cuts blocked at least, for everyone to read it (Q152). */
export const CIRCUS_READ_MS = seconds(5);

/** The id of the opening popup, and its text's key in the client (`popup.circus`). */
export const CIRCUS_POPUP = 'circus';

/**
 * What an event is: `magician`, a pair of cut wires comes back; `tamer` and `hop`, the stands move one
 * seat (`side`); `juggler`, the active expert swaps 2 of their cut wires; `knife-thrower`, they throw all
 * their cut wires; `tada`, the "Ta-da!" rule starts; `clowns`, the Validation tokens are removed for
 * good; `tada-check`, the dial advances 1 if the latest cut had no "Ta-da!". `music` and `trampoline`
 * are cues only: a banner, with no effect and no stop (Q151).
 */
export type CircusEvent =
  | {
      kind:
        | 'magician'
        | 'juggler'
        | 'knife-thrower'
        | 'tada'
        | 'clowns'
        | 'tada-check'
        | 'music'
        | 'trampoline';
      gapMs: number;
    }
  | {
      kind: 'tamer' | 'hop';
      gapMs: number;
      /** `left`: each expert takes the stand of the next one clockwise; `right`: of the previous one. */
      side: 'left' | 'right';
    };
export type CircusKind = CircusEvent['kind'];

/** The cues: they change nothing and stop nothing. */
export const CIRCUS_CUES: readonly CircusKind[] = ['music', 'trampoline'];

/**
 * The show: the 14 events (numbered as in the reference's table) and the 2 cues between them. `gapMs` is
 * the time from the end of the entry before (from the start of play, for the first).
 */
export const CIRCUS_EVENTS: readonly CircusEvent[] = [
  /* 1 */ { kind: 'magician', gapMs: seconds(33) },
  /* 2 */ { kind: 'tamer', gapMs: seconds(48), side: 'left' },
  /* 3 */ { kind: 'juggler', gapMs: seconds(5) },
  /* 4 */ { kind: 'tamer', gapMs: seconds(21), side: 'right' },
  /* 5 */ { kind: 'knife-thrower', gapMs: seconds(3) },
  /* 6 */ { kind: 'tada', gapMs: seconds(6) },
  /* 7 */ { kind: 'magician', gapMs: seconds(36) },
  // The music comes within the 56 s before event 8.
  { kind: 'music', gapMs: seconds(6) },
  /* 8 */ { kind: 'juggler', gapMs: seconds(56 - 6) },
  /* 9 */ { kind: 'clowns', gapMs: seconds(30) },
  /* 10 */ { kind: 'trampoline', gapMs: seconds(26) },
  /* 11 */ { kind: 'tada-check', gapMs: seconds(23) },
  /* 12 */ { kind: 'magician', gapMs: seconds(29) },
  /* 13 */ { kind: 'trampoline', gapMs: seconds(15) },
  // The trampoline again (12:50), about 36 s after event 13's speech; event 14 comes 35 s after it.
  { kind: 'trampoline', gapMs: seconds(36) },
  /* 14 */ { kind: 'hop', gapMs: seconds(35), side: 'right' },
];

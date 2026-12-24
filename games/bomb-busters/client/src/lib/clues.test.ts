// Mission 25's clue cards in the client (Bomb Busters 08): every clue has its text, a text names no
// number (no digit, no number word), a drawing is named by its kind only, and no clue text or
// label ever gives the value away.
import { CLUES, clueById } from '@bomb-busters/rules';
import { describe, expect, it } from 'vitest';
import '../i18n';
import en from '../locales/en.json';
import { fingersFor } from './fingers';
import { clueText, namedLabel } from './text';

/** The English word of each value 1-12 (index = value). */
const WORDS = [
  '',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
];
/** Words that would give a value away in a drawing's generic name. */
const WORD = new RegExp(`\\b(${WORDS.slice(1).join('|')})\\b`, 'i');

const clues = en.clues as unknown as Record<string, string>;

describe('mission 25: the clue texts', () => {
  const text = CLUES.filter((clue) => clue.kind === 'text');

  it('has a text in English for every clue that is a sentence', () => {
    expect(text.length).toBeGreaterThan(12);
    for (const clue of text) expect(clues[clue.id], clue.id).toBeTruthy();
  });

  it('writes no digit in a sentence, and not the word of the value it stands for', () => {
    for (const clue of text) {
      const sentence = clues[clue.id]!;
      expect(sentence, clue.id).not.toMatch(/\d/);
      // "Toes on one foot" is a clue for 5: it may use another number's word, never its own.
      expect(sentence, clue.id).not.toMatch(new RegExp(`\\b${WORDS[clue.value]}\\b`, 'i'));
    }
  });

  it('is plain data: every clue has a value 1-12, a kind, and an id that is not its number', () => {
    for (const clue of CLUES) {
      expect(Number.isInteger(clue.value) && clue.value >= 1 && clue.value <= 12).toBe(true);
      expect(['text', 'fingers', 'dice']).toContain(clue.kind);
      expect(clue.id).not.toBe(String(clue.value));
      expect(clueById(clue.id)).toBe(clue);
    }
    expect(new Set(CLUES.map((clue) => clue.id)).size).toBe(CLUES.length);
    // Every value has at least two ways to be said, drawn or written.
    for (let value = 1; value <= 12; value++) {
      expect(CLUES.filter((clue) => clue.value === value).length, `value ${value}`).toBeGreaterThan(
        1,
      );
    }
  });

  it('draws fingers for 1-10 and dice for the values they can show, named without the number', () => {
    for (const clue of CLUES.filter((c) => c.kind === 'fingers')) {
      expect(clue.value).toBeLessThanOrEqual(10);
    }
    expect(clues.fingers).not.toMatch(/\d/);
    expect(clues.dice).not.toMatch(/\d/);
    expect(clues.fingers).not.toMatch(WORD);
    expect(clues.dice).not.toMatch(WORD);
  });
});

describe('mission 25: the finger clues', () => {
  it('raises as many fingers as the value', () => {
    const raised: Record<string, number> = { '☝': 1, '✌': 2, '🤟': 3, '🖐': 5 };
    for (let value = 1; value <= 10; value++) {
      const total = [...fingersFor(value)].reduce((sum, char) => sum + (raised[char] ?? 0), 0);
      expect(total, `value ${value}`).toBe(value);
    }
  });
});

describe('mission 25: what a table reads', () => {
  it('clueText gives a sentence or the generic drawing name, never the value', () => {
    for (const clue of CLUES) {
      const label = clueText(clue.id);
      expect(label, clue.id).toBeTruthy();
      if (clue.kind !== 'text') expect(label).toBe(clues[clue.kind]);
      else expect(label).toBe(clues[clue.id]);
    }
    expect(clueText('nope')).toBe('?');
  });

  it('namedLabel shows the clue in quotes when there is one, else the value', () => {
    const clue = CLUES.find((c) => c.kind === 'text' && c.value === 7)!;
    const said = namedLabel(undefined, clue.id);
    expect(said).toContain(clues[clue.id]!);
    expect(said).not.toMatch(/\b7\b/);
    expect(namedLabel(7)).toBe('7');
    expect(namedLabel('yellow')).toBe('Yellow');
    expect(namedLabel(undefined)).toBe('?');
  });
});

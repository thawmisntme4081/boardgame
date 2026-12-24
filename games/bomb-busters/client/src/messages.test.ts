// Every reason code of the rules has a text, and every text key the components use exists.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import en from './locales/en.json';
import { errorText } from './messages';

const rules = join(__dirname, '../../rules/src');
const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? sources(join(dir, entry.name))
      : /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)
        ? [join(dir, entry.name)]
        : [],
  );

describe('errorText', () => {
  const codes = [
    ...new Set(
      sources(rules)
        .filter((f) => !f.includes('/scripts/'))
        // Every quoted code inside a `fail(...)` call, a ternary's two codes included.
        .flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/\bfail\(([^)]*)\)/g)])
        .flatMap((m) => [...m[1]!.matchAll(/'([a-z][a-z0-9-]*)'/g)].map((code) => code[1]!)),
    ),
  ];

  it('finds the reason codes of the rules, the mission modules included', () => {
    expect(codes.length).toBeGreaterThan(49);
    for (const code of [
      'turn-taken',
      'must-cut-value',
      'indicate-first',
      'three-wires',
      'reveal-red-off',
      'rookie-no-stabilizer',
      'rhett-no-equipment',
      'radar-automatic',
      'instant-effect',
      'no-red-stand-choice',
      'no-such-stand',
      // The second box (missions 20-29).
      'x-wire',
      'no-detector',
      'careless-no-equipment',
      'clue-not-offered',
      'wrong-clue',
      'four-wires',
      'four-wires-done',
      'not-in-line',
      'no-token-due',
      'has-info',
      'must-use-wire',
      'wrong-info-value',
      'not-your-number',
      'no-guess-due',
      'answer-first',
    ]) {
      expect(codes, code).toContain(code);
    }
  });

  it('has an English text for every one', () => {
    for (const code of codes) expect(errorText(code), code).toBeTruthy();
  });

  it("knows nothing of another game's codes", () => {
    expect(errorText('no-such-reason')).toBeUndefined();
  });
});

describe('en.json', () => {
  const has = (key: string): boolean => {
    const flat = (n: unknown, path: string): boolean => {
      if (path === '') return true;
      const [head, ...rest] = path.split('.');
      if (typeof n !== 'object' || n === null) return false;
      const o = n as Record<string, unknown>;
      return head! in o && flat(o[head!], rest.join('.'));
    };
    // A plural key is written with _one / _other.
    return flat(en, key) || flat(en, `${key}_other`);
  };

  it('has every literal key the components and helpers ask for', () => {
    const missing: string[] = [];
    for (const file of sources(__dirname)) {
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(/\bt\(\s*'([a-zA-Z0-9_.-]+)'/g)) {
        if (!has(m[1]!)) missing.push(`${file.replace(__dirname, '')}: ${m[1]}`);
      }
    }
    expect(missing).toEqual([]);
  });
});

// The platform stays game-agnostic: only the places that wire every game in may name
// Fantastic Factories or Bomb Busters.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const packages = fileURLToPath(new URL('../..', import.meta.url));

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'locales' ? [] : sources(file);
    return /\.(ts|tsx|css)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [file] : [];
  });

const naming = (pattern: RegExp) =>
  readdirSync(packages)
    .flatMap((pkg) => sources(path.join(packages, pkg, 'src')))
    .filter((file) => pattern.test(readFileSync(file, 'utf8')))
    .map((file) => path.relative(packages, file).split(path.sep).join('/'))
    .sort();

describe('game boundaries', () => {
  it('name Fantastic Factories only where every game is wired in', () => {
    const naming = readdirSync(packages)
      .flatMap((pkg) => sources(path.join(packages, pkg, 'src')))
      .filter((file) => /@factories\/|fantastic-?factories/i.test(readFileSync(file, 'utf8')))
      .map((file) => path.relative(packages, file).split(path.sep).join('/'))
      .sort();
    expect(naming).toEqual([
      'server/src/games.ts',
      'web/src/games.ts',
      'web/src/i18next.d.ts',
      'web/src/index.css',
    ]);
  });

  it('name Bomb Busters only where every game is wired in', () => {
    expect(naming(/@bomb-busters\/|bomb-?busters/i)).toEqual([
      'server/src/games.ts',
      'web/src/games.ts',
      'web/src/i18next.d.ts',
      'web/src/index.css',
    ]);
  });
});

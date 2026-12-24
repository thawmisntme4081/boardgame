// The mission module plumbing (Bomb Busters 07): every rule id has a module, and the core rules
// reach a mission only through the hooks (`missions/modules.ts`), never by naming a mission or a
// rule. Also the state migration from version 2 and the version that goes with the new fields.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bombBusters, migrateState } from './definition';
import { MISSION_IDS, MISSIONS } from './missions';
import { MISSION_RULES } from './missions/types';
import { missionModules, modulesOf, modulesOfMission } from './missions/modules';
import { deal } from './test-utils';
import type { GameState } from './types';

const here = __dirname;
/** The core rules: every source file outside `missions/`, tests, helpers and scripts. */
const core = readdirSync(here)
  .filter((f) => /\.ts$/.test(f) && !/\.test\.ts$/.test(f) && !f.startsWith('test-'))
  .filter((f) => !['index.ts', 'random-play.ts'].includes(f));
const source = (file: string) => readFileSync(join(here, file), 'utf8');
/** The file with its comments taken out (the doc comments name missions on purpose). */
const code = (file: string) =>
  source(file)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

describe('the module registry', () => {
  it('has a module for every rule id, with its own id', () => {
    const modules = missionModules();
    for (const rule of MISSION_RULES) {
      expect(modules[rule], rule).toBeDefined();
      expect(modules[rule]!.id).toBe(rule);
    }
  });

  it('gives a board the modules of its mission in the order of the card, none for training', () => {
    for (const id of MISSION_IDS) {
      expect(modulesOfMission(id).map((m) => m.id)).toEqual(MISSIONS[id].rules);
    }
    expect(modulesOf({ mission: 'm10' }).map((m) => m.id)).toEqual(['timer', 'snip']);
    for (const id of ['dev', 'm1', 'm8'] as const) expect(modulesOfMission(id)).toEqual([]);
  });

  it('is used by every rule id in the first box', () => {
    const used = new Set(MISSION_IDS.flatMap((id) => MISSIONS[id].rules));
    expect([...used].sort()).toEqual([...MISSION_RULES].sort());
  });

  it('keeps a module`s open data in `missionData` and its hidden data in `missionSecret` only', () => {
    for (const id of ['m9', 'm10', 'm11', 'm12', 'm13', 'm15', 'm16', 'm18'] as const) {
      const game = deal(id, 3, 5);
      const rules = MISSIONS[id].rules;
      for (const rule of rules) {
        const keys = [...Object.keys(game.missionData), ...Object.keys(game.missionSecret)];
        expect(keys, `${id} ${rule}`).toContain(rule);
      }
    }
  });
});

describe('the core rules never name a mission or a rule', () => {
  it('has no mission id literal in the core files', () => {
    for (const file of core) {
      const hits = [...code(file).matchAll(/['"`](m(?:[1-9]|[1-3][0-9]|4[0-2]))['"`]/g)].map(
        (m) => m[1],
      );
      expect([file, hits]).toEqual([file, []]);
    }
  });

  it('names a rule id only as a move type or a type`s member (a union, a role, an end reason)', () => {
    const rules = MISSION_RULES.filter((rule) => rule !== 'timer' && rule !== 'sequence');
    for (const file of core) {
      for (const rule of rules) {
        const lines = code(file)
          .split('\n')
          .filter((line) => line.includes(`'${rule}'`));
        // Allowed: the `snip` move in the schema and the moves, the roles and end reasons in types.
        const allowed = lines.filter(
          (line) =>
            // A module's move: its schema literal, its name in the list of moves, its `case`, and
            // the log entry type in types (`snip`, mission 23's `cut-four`).
            /type: z\.literal\('(snip|cut-four)'\)/.test(line) ||
            /^\s*'(snip|cut-four)',?$/.test(line) ||
            /case '(snip|cut-four)'/.test(line) ||
            (file === 'types.ts' && /type: 'cut-four'/.test(line)) ||
            // The Captain Careless role and its end reason, members of unions in types.
            (file === 'types.ts' && /'rookie'|'rhett'|'careless'|'tripwires'/.test(line)) ||
            // The record's `detail` ('cut-reds' | 'cut-four') names the special action that was wrong.
            (file === 'record.ts' && /'cut-four'/.test(line)) ||
            // A reason code that has the name of its rule (mission 38's `flipped-wire`).
            /fail\('(flipped-wire)'\)/.test(line),
        );
        expect([file, rule, lines.length - allowed.length]).toEqual([file, rule, 0]);
      }
    }
  });

  it('reads module data and modules only from `missions/modules.ts` hooks', () => {
    // A core file may import types from a module file, never a value (a function or constant).
    const importFromModule =
      /import\s+(?!type)([^;]*?)from\s+'\.\/missions\/(?!modules'|types')([^']+)'/g;
    // Known deviation, reported to the dev: `naming.ts` reads the clue texts of mission 25 from the
    // data file `clueList` (a list, not a module) instead of through a hook.
    // Likewise `definition.ts` reads the choice lists of mission 31 / 36 and the character pick for its
    // move schema (constants only, no module).
    const dataImports = [
      'naming.ts:{ clueById } clueList',
      'definition.ts:{ CHARACTER_CHOICES } characterPick',
      'definition.ts:{ CONSTRAINT_CHOICES } constraintChoice',
      'definition.ts:{ LINE_ENDS } movingSequence',
    ];
    for (const file of core) {
      const hits = [...source(file).matchAll(importFromModule)]
        .map((m) => `${m[1]}${m[2]}`)
        .filter((hit) => !dataImports.includes(`${file}:${hit}`));
      expect([file, hits]).toEqual([file, []]);
    }
  });

  it('reads no module`s data by key in the core files', () => {
    for (const file of core) {
      expect([file, /missionData(\.|\[)|missionSecret(\.|\[)/.test(code(file))]).toEqual([
        file,
        false,
      ]);
    }
  });
});

describe('the rules version and the migration from version 2', () => {
  it('is version 3, with a migration from 2', () => {
    expect(bombBusters.version).toBe(3);
    expect(bombBusters.migrate).toBeDefined();
  });

  it('gives a dealt version-2 mission the new fields with their defaults, and keeps the rest', () => {
    const game = deal('m4', 3, 2);
    const old = structuredClone(game) as unknown as Record<string, unknown>;
    for (const key of ['held', 'missionData', 'missionSecret', 'equipmentDeck']) delete old[key];
    const migrated = migrateState(old, 2) as GameState;
    expect(migrated.held).toEqual([]);
    expect(migrated.missionData).toEqual({});
    expect(migrated.missionSecret).toEqual({});
    expect(migrated.equipmentDeck).toEqual([]);
    const strip = (state: GameState) =>
      Object.fromEntries(
        Object.entries(state).filter(
          ([key]) => !['held', 'missionData', 'missionSecret', 'equipmentDeck'].includes(key),
        ),
      );
    const rest = strip(migrated);
    const original = strip(game);
    expect(rest).toEqual(original);
  });

  it('keeps a version-3 field a version-2 state already had, and a waiting table as it is', () => {
    const waiting = bombBusters.setup({
      config: { players: 3, mission: 'm1' },
      seats: ['p1'],
      host: 'p1',
      seed: 1,
    });
    expect(migrateState(waiting, 2)).toEqual(waiting);
    const game = deal('m9', 3, 2);
    expect(migrateState(game, 2)).toEqual(game);
  });

  it('refuses a version it does not know', () => {
    expect(() => migrateState(deal('m1', 2, 1), 1)).toThrow();
    expect(() => migrateState(deal('m1', 2, 1), 4)).toThrow();
  });
});

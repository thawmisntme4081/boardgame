// Fantastic Factories' texts: the three locale files (keys, placeholders, plurals, French
// typography, card names in English) and the board in Vietnamese and French. Texts are read from
// the locale files, so rewording a translation does not break these tests.
import factories from '@factories/client';
import {
  BLUEPRINT_KINDS,
  CONTRACTOR_KINDS,
  createGame,
  viewFor,
  type GameState,
  type TableView,
} from '@factories/rules';
import type { PlatformApi, RematchState, SeatPresence } from '@platform/ui/game';
import { setLanguage } from '@platform/ui/i18n';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi as vitest } from 'vitest';
import en from '../../../../../games/fantastic-factories/client/src/locales/en.json';
import fr from '../../../../../games/fantastic-factories/client/src/locales/fr.json';
import vi from '../../../../../games/fantastic-factories/client/src/locales/vi.json';

/** Every text with its full key (plural endings included). */
function texts(tree: object, prefix = ''): [string, string][] {
  return Object.entries(tree).flatMap(([key, value]) =>
    value && typeof value === 'object'
      ? texts(value as object, `${prefix}${key}.`)
      : [[`${prefix}${key}`, String(value)] as [string, string]],
  );
}
const PLURAL = /_(zero|one|two|few|many|other)$/;
/** The keys without plural endings (Vietnamese has no plural forms). */
const keys = (tree: object) => new Set(texts(tree).map(([key]) => key.replace(PLURAL, '')));
const marks = (s: string) => (s.match(/\{\{\w+\}\}|<\/?\w+>/g) ?? []).sort().join(' ');

const english = new Map(texts(en));
/** The English text a translated key stands for (`_other` where English has no such form). */
const source = (key: string) =>
  english.get(key) ?? english.get(key.replace(PLURAL, '_other')) ?? '';

describe("Fantastic Factories' locale files", () => {
  it.each([
    ['Vietnamese', vi],
    ['French', fr],
  ])('has a %s text for every English key, and nothing extra', (_name, other) => {
    const all = keys(en);
    const translated = keys(other);
    expect([...all].filter((k) => !translated.has(k))).toEqual([]);
    expect([...translated].filter((k) => !all.has(k))).toEqual([]);
    for (const [key, text] of texts(other)) expect(text.trim(), key).not.toBe('');
  });

  it.each([
    ['Vietnamese', vi],
    ['French', fr],
  ])('keeps every placeholder of the English text in %s', (_name, other) => {
    for (const [key, text] of texts(other)) expect(marks(text), key).toBe(marks(source(key)));
  });

  it('gives French the plural forms of English, and Vietnamese only "other"', () => {
    const plurals = (tree: object) =>
      texts(tree)
        .map(([key]) => key)
        .filter((key) => PLURAL.test(key))
        .sort();
    expect(plurals(fr)).toEqual(plurals(en));
    expect(plurals(vi)).toEqual(plurals(en).filter((key) => key.endsWith('_other')));
  });

  it('writes French with typographic apostrophes and French spacing', () => {
    const NBSP = ' ';
    const NNBSP = ' ';
    for (const [key, text] of texts(fr)) {
      // Placeholders are not text.
      const plain = text.replace(/\{\{\w+\}\}/g, 'x');
      expect(plain.includes("'"), `${key}: straight apostrophe`).toBe(false);
      expect(new RegExp(`(^|[^${NBSP}]):`).test(plain), `${key}: U+00A0 before :`).toBe(false);
      expect(new RegExp(`(^|[^${NNBSP}])[;!?]`).test(plain), `${key}: U+202F before ; ! ?`).toBe(
        false,
      );
      expect(new RegExp(`«(?!${NNBSP})`).test(plain), `${key}: space after «`).toBe(false);
      expect(new RegExp(`(^|[^${NNBSP}])»`).test(plain), `${key}: space before »`).toBe(false);
    }
  });

  it.each([
    ['English', en],
    ['Vietnamese', vi],
    ['French', fr],
  ])('keeps the card names in English in the %s file', (_name, tree) => {
    expect(tree.cards).toEqual(en.cards);
    expect(tree.contractors).toEqual(en.contractors);
    expect(tree.board.title).toBe(en.board.title);
    expect(Object.keys(tree.cards).sort()).toEqual([...BLUEPRINT_KINDS].sort());
    expect(Object.keys(tree.contractors).sort()).toEqual([...CONTRACTOR_KINDS].sort());
  });
});

const presence: SeatPresence = {
  you: 'p1',
  p1: { name: 'Ana', online: true, creator: true },
  p2: { name: 'Ben', online: true, creator: false },
  p3: { name: 'Cy', online: true, creator: false },
};
const NO_REMATCH: RematchState = { by: null, config: null, accepted: [] };

beforeEach(() => {
  factories.reset?.();
  factories.connect({ send: vitest.fn(async () => true) } as unknown as PlatformApi<
    unknown,
    unknown
  > as never);
});
afterEach(() => {
  cleanup();
  setLanguage('en');
});

function deal(): GameState {
  const game = createGame({ seats: ['p1', 'p2', 'p3'], seed: 1, firstPlayer: 'p1' });
  game.tools = ['blue', 'green', 'orange', 'pink'];
  return game;
}

/** A work phase with a filled compound and opponents' buildings. */
function work(): GameState {
  const game = deal();
  game.phase = 'work';
  game.market = null;
  for (const seat of game.seats) {
    game.players[seat]!.dice = [1, 2, 3, 5].map((value) => ({ value, place: null }));
  }
  const built = (cards: GameState['hands']['p1']) =>
    cards!.map((card) => ({ card, activated: false }));
  game.hands.p1 = ['warehouse-1', 'beacon-1', 'biolab-1'];
  game.players.p1!.compound = built(['dojo-1', 'golem-1', 'harvester-1', 'obelisk-1']);
  game.players.p2!.compound = built(['replicator-1', 'black-market-1', 'laboratory-1']);
  return game;
}

function over(): GameState {
  const game = deal();
  game.phase = 'over';
  game.market = null;
  for (const [i, seat] of game.seats.entries()) game.players[seat]!.goods = [12, 12, 5][i]!;
  return game;
}

const show = (game: GameState) =>
  render(
    <factories.Board
      view={viewFor(game, 'p1') as TableView}
      presence={presence}
      connection="online"
      rematch={NO_REMATCH}
    />,
  );

/** Every piece of text on the page: text nodes and screen-reader labels. */
function shownTexts(): string[] {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const out: string[] = [];
  while (walker.nextNode()) {
    // Known gap outside this game: the shared dialog's hidden "Close" is English everywhere
    // (packages/ui/src/components/dialog.tsx).
    if (walker.currentNode.parentElement?.closest('[data-slot="dialog-close"] .sr-only')) continue;
    out.push(walker.currentNode.textContent ?? '');
  }
  for (const element of document.querySelectorAll('[aria-label], [title]')) {
    out.push(element.getAttribute('aria-label') ?? '', element.getAttribute('title') ?? '');
  }
  return out.map((text) => text.trim()).filter(Boolean);
}

/**
 * No shown text is an English one that the language words differently, and no translation key
 * or unfilled placeholder shows.
 */
function expectTranslated(other: object) {
  const translated = new Map(texts(other));
  const leftovers = texts(en).flatMap(([key, text]) => {
    const theirs = translated.get(key) ?? translated.get(key.replace(PLURAL, '_other'));
    const literal = text.replace(/\{\{\w+\}\}/g, '');
    if (theirs === text || (literal.match(/[a-z]/gi)?.length ?? 0) < 4) return [];
    const pattern = text
      .split(/\{\{\w+\}\}/)
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('.+?');
    return [new RegExp(`^${pattern}$`)];
  });
  const shown = shownTexts();
  expect(shown.filter((text) => leftovers.some((english) => english.test(text)))).toEqual([]);
  expect(shown.filter((text) => /\{\{|^(board|market|hand|art|rules)\.\w/.test(text))).toEqual([]);
}

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(values[name]));
const button = (name: string) => screen.getByRole('button', { name });
const click = async (element: HTMLElement) => {
  await act(async () => {
    fireEvent.click(element);
  });
};

describe.each([
  ['Vietnamese', 'vi', vi],
  ['French', 'fr', fr],
] as const)('the board in %s', (_name, language, tree) => {
  beforeEach(() => setLanguage(language));

  it('shows the market phase, with the card names in English', async () => {
    const game = deal();
    game.hands.p1 = ['warehouse-1', 'beacon-1'];
    game.marketplace.blueprints = ['biolab-1', 'obelisk-1', 'gymnasium-1', 'megalith-1'];
    game.marketplace.contractors = ['miner-1', 'investor-1', 'foreman-1', 'architect-1'];
    show(game);
    expect(screen.getByRole('status').textContent).toBe(tree.board.yourMarketTurn);
    expect(screen.getByText(fill(tree.board.round, { round: 1 }))).toBeVisible();
    for (const name of [tree.market.title, tree.players.title]) {
      expect(screen.getByRole('region', { name })).toBeVisible();
    }
    for (const name of ['Biolab', 'Obelisk', 'Gymnasium', 'Megalith', 'Miner', 'Investor']) {
      expect(screen.getAllByText(name).length, name).toBeGreaterThan(0);
    }
    expect(document.body.textContent).toContain(tree.contractorText.miner);
    expect(document.body.textContent).toContain(tree.art.notes.megalith);
    expectTranslated(tree);

    await click(screen.getAllByRole('button', { name: tree.market.newRow })[0]!);
    expect(document.body.textContent).toContain(tree.market.newRowHint);
    expectTranslated(tree);
  });

  it('shows the work phase: the compound, the dice and a picked die', async () => {
    show(work());
    expect(screen.getByRole('status').textContent).toContain(tree.board.workPhase);
    expect(screen.getByRole('region', { name: tree.compound.title })).toBeVisible();
    expect(screen.getByRole('region', { name: tree.work.panel })).toBeVisible();
    expect(document.body).toHaveTextContent('Harvester');
    expectTranslated(tree);

    await click(button(fill(tree.dice.free, { n: 1, value: 1 })));
    expectTranslated(tree);
  });

  it('shows the rules in short', async () => {
    show(deal());
    await click(button(tree.rules.button));
    const dialog = screen.getByRole('dialog', { name: tree.rules.title });
    expect(dialog.textContent).toContain(tree.rules.goal.text);
    expectTranslated(tree);
  });

  it('shows the final scores', () => {
    show(over());
    const dialog = screen.getByRole('dialog', { name: tree.gameOver.title });
    expect(dialog.textContent).toContain(tree.gameOver.tieBreak.shared);
    expect(button(tree.gameOver.playAgain)).toBeEnabled();
    expectTranslated(tree);
  });

  it('words the rules’ refusals', () => {
    expect(factories.errorText!('not-your-turn')).toBe(tree.errors['not-your-turn']);
    expect(factories.errorText!('made-up-code')).toBeUndefined();
  });
});

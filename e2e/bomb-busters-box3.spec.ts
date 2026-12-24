// Bomb Busters 09 (desktop only, missions 31-42): the character pick, a constraint refusing a cut (31),
// the accuse (34), and mission 42's Magician with its overlay and a Tamer rotation, from prepared
// positions (the e2e server runs with E2E_HOOKS).
import { expect, test, type Browser, type Page } from '@playwright/test';
import { deviceOptions, setGame } from './helpers';

test.skip(({ isMobile }) => isMobile, 'Bomb Busters is desktop only');

const NAMES = ['Ana', 'Ben', 'Cleo', 'Dan', 'Eve'] as const;

/** Ana creates `mission` for `count` players; the others join through the invite link. */
async function seat(
  browser: Browser,
  device: ReturnType<typeof deviceOptions>,
  count: number,
  mission: string,
) {
  const pages: Page[] = [];
  const errors: string[] = [];
  for (let i = 0; i < count; i++) {
    const page = await (await browser.newContext(device)).newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    pages.push(page);
  }
  const [ana, ...others] = pages as [Page, ...Page[]];
  await ana.goto('/play/bomb-busters');
  await ana.getByLabel('Your name').fill('Ana');
  await ana.getByRole('radio', { name: String(count) }).click();
  await ana.locator('#bomb-busters-mission').selectOption(mission);
  await ana.getByRole('button', { name: 'Create a game' }).click();
  await expect(ana.getByRole('heading', { name: /^Waiting for \d more players?$/ })).toBeVisible();
  const code = (await ana.getByLabel(/^Game code/).textContent())!.trim();
  for (const [i, page] of others.entries()) {
    await page.goto(`/r/${code}`);
    await page.getByLabel('Your name').fill(NAMES[i + 1]!);
    await page.getByRole('button', { name: 'Join' }).click();
  }
  return { pages, code, errors };
}

const slot = (face: string, status: 'uncut' | 'cut' = 'uncut') => ({ face, status, info: null });

const position = (
  stands: Record<string, ReturnType<typeof slot>[][]>,
  inPlay: { blue: number[]; red: number; yellow?: number },
  more: Record<string, unknown> = {},
) => ({
  phase: 'playing',
  captain: 'p1',
  turn: 'p1',
  stands,
  markers: [],
  inPlay: { yellow: 0, ...inPlay },
  validated: [],
  dial: 2,
  lastAction: null,
  ended: null,
  setAside: [],
  pending: null,
  equipment: [],
  equipmentDeck: [],
  labels: [],
  equipmentLog: [],
  ...more,
});

const doubleDetectors = {
  p1: { captain: true, equipment: 'double-detector', used: false },
  p2: { captain: false, equipment: 'double-detector', used: false },
  p3: { captain: false, equipment: 'double-detector', used: false },
};

test('the character pick: one expert after the other, a card taken is gone', async ({
  browser,
}, testInfo) => {
  const { pages, errors } = await seat(browser, deviceOptions(testInfo.project.use), 3, 'm33');
  // The picker sees the cards; the Captain and the other expert wait.
  const anyKeep = pages.map((p) => p.getByTestId('keep-detector'));
  await expect
    .poll(async () => (await Promise.all(anyKeep.map((l) => l.count()))).reduce((a, b) => a + b, 0))
    .toBe(1);
  const picker =
    pages[(await Promise.all(anyKeep.map((l) => l.count()))).findIndex((n) => n === 1)]!;
  for (const page of pages.filter((p) => p !== picker)) {
    await expect(page.getByTestId('character-waiting')).toBeVisible();
  }
  await picker.getByTestId('pick-xy-ray').click();
  await picker.getByTestId('take-character').click();
  // The next expert sees the X or Y Ray taken.
  await expect
    .poll(async () => {
      for (const page of pages.filter((p) => p !== picker)) {
        if ((await page.getByTestId('keep-detector').count()) === 1) {
          return await page.getByTestId('pick-xy-ray').getAttribute('data-taken');
        }
      }
      return null;
    })
    .toBe('true');
  expect(errors).toEqual([]);
});

test('mission 31: a constraint card refuses a value that is not allowed', async ({
  browser,
  request,
}, testInfo) => {
  const { pages, code, errors } = await seat(
    browser,
    deviceOptions(testInfo.project.use),
    3,
    'm31',
  );
  const [ana] = pages as [Page, Page, Page];
  await setGame(
    request,
    code,
    position(
      {
        p1: [[slot('2'), slot('3'), slot('4')]],
        p2: [[slot('2'), slot('3'), slot('5')]],
        p3: [[slot('2'), slot('4'), slot('6')]],
      },
      { blue: [2, 3, 4, 5, 6], red: 0 },
      {
        characters: doubleDetectors,
        missionData: {
          'constraint-choice': {
            order: ['p1', 'p2', 'p3'],
            cards: { p1: 'A', p2: 'B', p3: 'C' },
            flipped: [],
          },
        },
        missionSecret: {},
      },
    ),
  );
  await expect(ana.getByTestId('turn-status')).toHaveText('Your turn');
  // Card A: even values only.
  await ana.getByTestId('wire-p2:1:3').click();
  await expect(ana.getByTestId('value-3')).toBeDisabled();
  await expect(ana.getByTestId('value-2')).toBeEnabled();
  expect(errors).toEqual([]);
});

test('mission 34: a wrong accusation advances the dial and the turn goes on', async ({
  browser,
  request,
}, testInfo) => {
  const { pages, code, errors } = await seat(
    browser,
    deviceOptions(testInfo.project.use),
    3,
    'm34',
  );
  const [ana, ben] = pages as [Page, Page, Page];
  await setGame(
    request,
    code,
    position(
      {
        p1: [[slot('2'), slot('3'), slot('4')]],
        p2: [[slot('2'), slot('3'), slot('5')]],
        p3: [[slot('2'), slot('4'), slot('6')]],
      },
      { blue: [2, 3, 4, 5, 6], red: 0 },
      {
        characters: Object.fromEntries(
          ['p1', 'p2', 'p3'].map((s) => [
            s,
            { captain: false, equipment: 'none', used: false, facedown: true },
          ]),
        ),
        missionData: { 'weakest-link': { accused: false, accusations: [], found: null } },
        missionSecret: {
          'weakest-link': {
            hands: {
              p1: { weakest: false, constraint: 'B' },
              p2: { weakest: true, constraint: 'A' },
              p3: { weakest: false, constraint: 'C' },
            },
          },
        },
      },
    ),
  );
  await expect(ana.getByTestId('turn-status')).toHaveText('Your turn');
  // Each seat sees only its own pair: Ben (the weakest link) is bound by A, Ana is not.
  await expect(ana.getByTestId('weakest-link')).toBeVisible();
  await expect(ben.getByTestId('weakest-link')).toBeVisible();
  await ana.getByTestId('accuse').click();
  await ana.getByTestId('accuse-p3').click();
  await ana.getByTestId('pick-constraint-D').click();
  await ana.getByTestId('accuse-confirm').click();
  // Wrong: the guess is public, the dial moved, and it is still Ana's turn.
  await expect(ben.getByTestId('weakest-link-guesses')).toBeVisible();
  await expect(ana.getByTestId('turn-status')).toHaveText('Your turn');
  expect(errors).toEqual([]);
});

test('mission 42: the Magician covers the others` table, then the Tamer moves the stands', async ({
  browser,
  request,
}, testInfo) => {
  const { pages, code, errors } = await seat(
    browser,
    deviceOptions(testInfo.project.use),
    3,
    'm42',
  );
  const [ana, ben] = pages as [Page, Page, Page];
  const circus = (step: number) => ({
    step,
    popup: null,
    on: null,
    tada: false,
    latestTada: false,
    clowns: false,
    results: [],
  });
  const stands = {
    p1: [[slot('2', 'cut'), slot('2', 'cut'), slot('5'), slot('7')]],
    p2: [[slot('3'), slot('6'), slot('8'), slot('9')]],
    p3: [[slot('1'), slot('4'), slot('10'), slot('11')]],
  };
  await setGame(
    request,
    code,
    position(
      stands,
      { blue: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], red: 0 },
      {
        characters: doubleDetectors,
        missionData: { circus: circus(0) },
        missionSecret: { circus: { nextAt: null, leftMs: 1500 } },
      },
    ),
  );
  // After 1.5 s the Magician comes: Ben's table is covered, Ana picks the pair.
  await expect(ben.getByTestId('close-eyes')).toBeVisible({ timeout: 15_000 });
  await expect(ana.getByTestId('close-eyes')).toHaveCount(0);
  await ana.getByTestId('wire-p1:1:1').click();
  await ana.getByTestId('wire-p1:1:2').click();
  await ana.getByTestId('act-confirm').click();
  await expect(ben.getByTestId('close-eyes')).toHaveCount(0);
  await expect(ana.getByTestId('wire-p1:1:1')).toHaveAttribute('data-status', 'uncut');

  // A Tamer rotation: Ana now holds the next seat's stand (faces 3, 6, 8, 9).
  await setGame(
    request,
    code,
    position(
      stands,
      { blue: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], red: 0 },
      {
        characters: doubleDetectors,
        missionData: { circus: circus(1) },
        missionSecret: { circus: { nextAt: null, leftMs: 1500 } },
      },
    ),
  );
  await expect(ana.getByTestId('circus-event')).toBeVisible({ timeout: 15_000 });
  await expect(ana.getByTestId('wire-p1:1:1')).toHaveAttribute('data-status', 'uncut');
  await expect(ana.getByTestId('wire-p1:1:1')).toContainText('3');
  expect(errors).toEqual([]);
});

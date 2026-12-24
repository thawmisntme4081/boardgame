// Bomb Busters 06 (desktop only): whole missions from a prepared position (the e2e server runs with
// a fixed GAME_SEED and E2E_HOOKS): two players with two stands each, five players, Retry with the
// Captain moved on, Next mission through the picker and the offer, and the Mission record.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { deviceOptions, setGame } from './helpers';

test.skip(({ isMobile }) => isMobile, 'Bomb Busters is desktop only');

const NAMES = ['Ana', 'Ben', 'Cleo', 'Dan', 'Eve'] as const;
const RECORD_KEY = 'bomb-busters:mission-record';

/** Ana creates a mission for `count` players; the others join through the invite link. */
async function seat(
  browser: Browser,
  device: ReturnType<typeof deviceOptions>,
  count: number,
  mission?: string,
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
  if (mission) await ana.locator('#bomb-busters-mission').selectOption(mission);
  await ana.getByRole('button', { name: 'Create a game' }).click();
  await expect(ana.getByRole('heading', { name: /^Waiting for \d more players?$/ })).toBeVisible();
  const code = (await ana.getByLabel(/^Game code/).textContent())!.trim();

  for (const [i, page] of others.entries()) {
    await page.goto(`/r/${code}`);
    await page.getByLabel('Your name').fill(NAMES[i + 1]!);
    await page.getByRole('button', { name: 'Join' }).click();
  }
  for (const page of pages) await expect(page.getByTestId('turn-status')).toBeVisible();
  return { pages, code, errors };
}

type Face = '1' | '2' | '3' | '4' | '5' | '6' | '7' | '3.5';
const slot = (face: Face, status: 'uncut' | 'cut' = 'uncut') => ({ face, status, info: null });

/** A mission under way, p1 (the Captain) to move; the stands are the full state. */
const position = (
  stands: Record<string, ReturnType<typeof slot>[][]>,
  inPlay: { blue: number[]; red: number },
) => ({
  phase: 'playing',
  captain: 'p1',
  turn: 'p1',
  stands,
  markers: [],
  inPlay: { ...inPlay, yellow: 0 },
  validated: [],
  dial: 2,
  lastAction: null,
  ended: null,
  setAside: [],
});

/** A Dual Cut: point at the wire, name its value, cut (the player's own wire is the first held). */
async function dualCut(page: Page, target: string, value: number) {
  await page.getByTestId(`wire-${target}`).click();
  await page.getByTestId(`value-${value}`).click();
  await page.getByTestId('dual-cut').click();
}

const cut = (page: Page, id: string) =>
  expect(page.getByTestId(`wire-${id}`)).toHaveAttribute('data-status', 'cut');

/** Everyone sees the mission's end, won. */
async function won(pages: Page[]) {
  for (const page of pages) {
    await expect(page.getByTestId('mission-end')).toHaveAttribute('data-result', 'won');
    await expect(page.getByTestId('mission-text')).not.toBeEmpty();
    await expect(page.getByTestId('turn-status')).toHaveText('Mission complete');
  }
}

/** The first page offers `request` ("retry" or "next-mission"), the others accept. */
async function offerAndAccept(
  pages: Page[],
  offerer: Page,
  offer: () => Promise<void>,
  text: string,
) {
  await offer();
  for (const page of pages.filter((page) => page !== offerer)) {
    await expect(page.getByTestId('rematch-offer')).toContainText(text);
    await page.getByTestId('accept-rematch').click();
  }
  for (const page of pages) {
    await expect(page.getByTestId('mission-end')).toBeHidden();
    await expect(page.getByTestId('turn-status')).toContainText(/Info token/);
  }
  await expect(offerer.getByTestId('mission-card')).toBeVisible();
}

test('two players with two stands each finish a mission, then go on to the next one', async ({
  browser,
  request,
}, testInfo) => {
  const { pages, code, errors } = await seat(browser, deviceOptions(testInfo.project.use), 2);
  const [ana, ben] = pages as [Page, Page];

  // The real deal: two stands each, no third one.
  for (const page of pages) {
    for (const id of ['p1:1:1', 'p1:2:1', 'p2:1:1', 'p2:2:1']) {
      await expect(page.getByTestId(`wire-${id}`)).toBeVisible();
    }
    await expect(page.getByTestId('wire-p1:3:1')).toHaveCount(0);
    await expect(page.getByTestId('wire-p2:3:1')).toHaveCount(0);
  }

  // Four 1s and four 2s, two of each on each player's two stands.
  await setGame(
    request,
    code,
    position(
      {
        p1: [
          [slot('1'), slot('2')],
          [slot('1'), slot('2')],
        ],
        p2: [
          [slot('1'), slot('2')],
          [slot('1'), slot('2')],
        ],
      },
      { blue: [1, 2], red: 0 },
    ),
  );
  await expect(ana.getByTestId('turn-status')).toHaveText('Your turn');
  await expect(ben.getByTestId('turn-status')).toHaveText("Ana's turn");
  await expect(ana.getByTestId('wire-p2:2:1')).toHaveText('?');
  await expect(ana.getByTestId('wire-p1:2:2')).toHaveText('2');

  // Ana cuts a 1 on Ben's first stand, Ben a 2 on Ana's, then the second stands.
  await dualCut(ana, 'p2:1:1', 1);
  await cut(ana, 'p2:1:1');
  await cut(ben, 'p1:1:1');
  await expect(ben.getByTestId('turn-status')).toHaveText('Your turn');
  await dualCut(ben, 'p1:1:2', 2);
  await cut(ana, 'p1:1:2');
  await expect(ana.getByTestId('turn-status')).toHaveText('Your turn');
  await dualCut(ana, 'p2:2:1', 1);
  await cut(ben, 'p2:2:1');
  await expect(ben.getByTestId('turn-status')).toHaveText('Your turn');
  await expect(ana.getByTestId('validated')).toContainText('1');
  await expect(ana.getByTestId('mission-end')).toBeHidden();
  await dualCut(ben, 'p1:2:2', 2);

  await won(pages);
  // Every wire of both players' two stands is cut.
  for (const id of [
    'p1:1:1',
    'p1:1:2',
    'p1:2:1',
    'p1:2:2',
    'p2:1:1',
    'p2:1:2',
    'p2:2:1',
    'p2:2:2',
  ]) {
    await cut(ana, id);
  }

  // Next mission: the picker opens with mission 2 preselected; the Captain moves to Ben.
  await ana.getByTestId('next-mission').click();
  await expect(ana.locator('#bomb-busters-next-mission')).toHaveValue('m2');
  await offerAndAccept(
    pages,
    ana,
    () => ana.getByTestId('offer-next-mission').click(),
    'Ana offers to play Mission 2',
  );
  for (const page of pages) {
    await expect(page.getByTestId('mission-card')).toContainText('TRAINING, Day 2');
  }
  await expect(ben.getByTestId('turn-status')).toHaveText('Your turn: place your Info token');
  await expect(ana.getByTestId('info-waiting')).toBeVisible();
  expect(errors).toEqual([]);
});

test('five players win from a prepared position, then retry with the Captain moved on', async ({
  browser,
  request,
}, testInfo) => {
  const { pages, code, errors } = await seat(browser, deviceOptions(testInfo.project.use), 5);
  const [ana, ben, cleo, dan, eve] = pages as [Page, Page, Page, Page, Page];

  // The real deal: one stand each.
  for (const id of ['p1', 'p2', 'p3', 'p4', 'p5']) {
    await expect(ana.getByTestId(`wire-${id}:1:1`)).toBeVisible();
    await expect(ana.getByTestId(`wire-${id}:2:1`)).toHaveCount(0);
  }

  // Four 1s, one each for the first four players; Eve holds the four 2s.
  await setGame(
    request,
    code,
    position(
      {
        p1: [[slot('1')]],
        p2: [[slot('1')]],
        p3: [[slot('1')]],
        p4: [[slot('1')]],
        p5: [[slot('2'), slot('2'), slot('2'), slot('2')]],
      },
      { blue: [1, 2], red: 0 },
    ),
  );
  await expect(ana.getByTestId('turn-status')).toHaveText('Your turn');
  await expect(eve.getByTestId('turn-status')).toHaveText("Ana's turn");

  await dualCut(ana, 'p2:1:1', 1);
  await cut(ben, 'p2:1:1');
  // Ben has no wire left: the turn goes to Cleo.
  await expect(cleo.getByTestId('turn-status')).toHaveText('Your turn');
  await dualCut(cleo, 'p4:1:1', 1);
  await expect(dan.getByTestId('turn-status')).toHaveText("Eve's turn");
  // Eve holds every remaining 2: a Solo Cut ends the mission.
  await expect(eve.getByTestId('turn-status')).toHaveText('Your turn');
  await eve.getByTestId('solo-cut-2').click();
  await won(pages);

  // Retry: the Captain moves from Ana to Ben.
  await offerAndAccept(pages, dan, () => dan.getByTestId('retry').click(), 'Dan offers to retry');
  await expect(ben.getByTestId('turn-status')).toHaveText('Your turn: place your Info token');
  await expect(ana.getByTestId('info-waiting')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a won mission goes into the Mission record: on the device, then to the account on sign-in', async ({
  browser,
  request,
}, testInfo) => {
  const { pages, code, errors } = await seat(browser, deviceOptions(testInfo.project.use), 2);
  const [ana] = pages as [Page, Page];

  // Ana holds the two 1s that are left: a Solo Cut wins.
  await setGame(
    request,
    code,
    position(
      { p1: [[slot('1'), slot('1')]], p2: [[slot('1', 'cut'), slot('1', 'cut')]] },
      {
        blue: [1],
        red: 0,
      },
    ),
  );
  await expect(ana.getByTestId('turn-status')).toHaveText('Your turn');
  await ana.getByTestId('solo-cut-1').click();
  await won(pages);

  // A guest: one record on the device, with the mission, the result and the other player.
  const saved = async (page: Page) =>
    page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '[]'), RECORD_KEY);
  await expect.poll(async () => (await saved(ana)).length).toBe(1);
  const [record] = (await saved(ana)) as Record<string, unknown>[];
  expect(record).toMatchObject({
    v: 1,
    mission: 'm1',
    seat: 'p1',
    result: 'won',
    reason: 'defused',
    players: 2,
    others: ['Ben'],
  });
  // The result screen after a reload does not count the mission twice.
  await ana.reload();
  await expect(ana.getByTestId('mission-end')).toHaveAttribute('data-result', 'won');
  expect(await saved(ana)).toHaveLength(1);

  // Back in the lobby, the won mission has a check mark in the picker.
  await ana.getByRole('button', { name: 'Show the table' }).click();
  await ana.getByRole('button', { name: 'Leave', exact: true }).click();
  await ana.getByRole('dialog').getByRole('button', { name: 'Leave' }).click();
  await expect(ana.locator('#bomb-busters-mission')).toBeVisible();
  await expect(ana.locator('#bomb-busters-mission option[value="m1"]')).toHaveText(/^✓ Mission 1/);
  await expect(ana.locator('#bomb-busters-mission option[value="m2"]')).not.toHaveText(/^✓/);

  // No Google sign-in exists on the e2e server: the account is mocked at the network. Signed in,
  // the device's mission goes to the account (and leaves the device), and /history shows it.
  let imported: unknown[] = [];
  const context = ana.context();
  await context.route('**/auth/methods', (route) => route.fulfill({ json: { google: true } }));
  await context.route('**/auth/me', (route) =>
    route.fulfill({
      json: { id: 'u1', name: 'Ana', email: 'ana@example.com', image: null },
    }),
  );
  await context.route('**/api/flight-log/import', async (route) => {
    imported = (route.request().postDataJSON() as { records: unknown[] }).records;
    await route.fulfill({ json: { imported: imported.length } });
  });
  await context.route('**/api/flight-log?game=bomb-busters', (route) =>
    route.fulfill({ json: imported }),
  );
  await ana.goto('/history');
  const table = ana.getByTestId('mission-record-table');
  await expect(table).toBeVisible();
  await expect(ana.getByText('Mission record', { exact: true }).first()).toBeVisible();
  await expect(table.locator('tr[data-mission="m1"] td[data-kind="won"]')).toHaveText('1');
  await expect(table.locator('tr[data-mission="m1"] td[data-kind="lost"]')).toHaveText('0');
  await expect(table.locator('tr[data-mission="m2"] td[data-kind="won"]')).toHaveText('');
  await expect(table.locator('tr[data-mission="m1"] svg[aria-label]')).toHaveCount(1);
  expect(imported).toEqual([record]);
  expect(await saved(ana)).toEqual([]);
  expect(errors).toEqual([]);
});

// Bomb Busters on its plain board (desktop only): three players finish a mission from a prepared
// position (the e2e server runs with a fixed GAME_SEED and E2E_HOOKS), one won with a real Dual
// Cut and a Solo Cut, one lost on a red wire, and both end in a Retry that every player accepts.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { deviceOptions, setGame } from './helpers';

test.skip(({ isMobile }) => isMobile, 'Bomb Busters is desktop only');

const NAMES = ['Ana', 'Ben', 'Cleo'] as const;

/** Ana creates a mission for three; Ben and Cleo join through the invite link. */
async function seat(browser: Browser, device: ReturnType<typeof deviceOptions>) {
  const pages: Page[] = [];
  const errors: string[] = [];
  for (let i = 0; i < NAMES.length; i++) {
    const page = await (await browser.newContext(device)).newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    pages.push(page);
  }
  const [ana, ...others] = pages as [Page, ...Page[]];

  await ana.goto('/play/bomb-busters');
  await ana.getByLabel('Your name').fill('Ana');
  await ana.getByRole('radio', { name: '3' }).click();
  await ana.getByRole('button', { name: 'Create a game' }).click();
  await expect(ana.getByRole('heading', { name: 'Waiting for 2 more players' })).toBeVisible();
  const code = (await ana.getByLabel(/^Game code/).textContent())!.trim();

  for (const [i, page] of others.entries()) {
    await page.goto(`/r/${code}`);
    await page.getByLabel('Your name').fill(NAMES[i + 1]!);
    await page.getByRole('button', { name: 'Join' }).click();
  }
  for (const page of pages) await expect(page.getByTestId('turn-status')).toBeVisible();
  return { pages, code, errors };
}

type Face = '1' | '2' | '5' | '3.5';
const slot = (face: Face, status: 'uncut' | 'cut' = 'uncut') => ({ face, status, info: null });

/** A mission near its end, p1 to move; the stands are the full state (every face known). */
const position = (
  stands: Record<string, ReturnType<typeof slot>[][]>,
  inPlay: { blue: number[]; red: number },
  validated: number[],
) => ({
  phase: 'playing',
  captain: 'p1',
  turn: 'p1',
  stands,
  markers: [],
  inPlay: { ...inPlay, yellow: 0 },
  validated,
  dial: 2,
  lastAction: null,
  ended: null,
  setAside: [],
});

/** Everyone presses Retry: the first page offers, the others accept; a new mission is dealt. */
async function retry(pages: Page[], offerer = 'Ana') {
  const [ana, ...others] = pages as [Page, ...Page[]];
  await ana.getByTestId('retry').click();
  for (const page of others) {
    await expect(page.getByTestId('rematch-offer')).toContainText(`${offerer} offers to retry`);
    await page.getByTestId('accept-rematch').click();
  }
  for (const page of pages) {
    await expect(page.getByTestId('mission-end')).toBeHidden();
    await expect(page.getByTestId('turn-status')).toContainText(/Info token/);
  }
}

test('three players win a mission with a Dual Cut and a Solo Cut, then retry it', async ({
  browser,
  request,
}, testInfo) => {
  const { pages, code, errors } = await seat(browser, deviceOptions(testInfo.project.use));
  const [ana, ben, cleo] = pages as [Page, Page, Page];

  // Wires 1 and 2 (blue): four 1s (two cut, one each in Ana's and Ben's hands), four 2s (two cut,
  // two in Cleo's hand).
  await setGame(
    request,
    code,
    position(
      {
        p1: [[slot('1'), slot('2', 'cut'), slot('2', 'cut')]],
        p2: [[slot('1', 'cut'), slot('1', 'cut'), slot('1')]],
        p3: [[slot('2'), slot('2')]],
      },
      { blue: [1, 2], red: 0 },
      [],
    ),
  );
  await expect(ana.getByTestId('turn-status')).toHaveText('Your turn');
  await expect(ben.getByTestId('turn-status')).toHaveText("Ana's turn");
  await expect(ana.getByTestId('dial')).toContainText('section 3');

  // Cleo's wires are hidden from Ana; Ana's own are plain to her.
  await expect(ana.getByTestId('wire-p3:1:1')).toHaveText('?');
  await expect(ana.getByTestId('wire-p1:1:1')).toHaveText('1');
  await expect(ana.getByTestId('wire-p1:1:2')).toHaveAttribute('data-status', 'cut');
  await expect(ana.getByTestId('dual-cut')).toBeDisabled();

  // A real Dual Cut: point at Ben's last wire, name 1.
  await ana.getByTestId('wire-p2:1:3').click();
  await ana.getByTestId('value-1').click();
  await expect(ana.getByTestId('dual-cut')).toBeEnabled();
  await ana.getByTestId('dual-cut').click();
  await expect(ana.getByTestId('last-action')).toContainText('right, both wires are cut');
  await expect(ben.getByTestId('last-action')).toContainText('right, both wires are cut');
  await expect(ana.getByTestId('wire-p1:1:1')).toHaveAttribute('data-status', 'cut');
  await expect(ana.getByTestId('wire-p2:1:3')).toHaveAttribute('data-status', 'cut');
  await expect(ana.getByTestId('validated')).toContainText('1');
  // Ben has no wire left, so the turn goes to Cleo.
  await expect(cleo.getByTestId('turn-status')).toHaveText('Your turn');
  await expect(ana.getByTestId('turn-status')).toHaveText("Cleo's turn");

  // Cleo holds both remaining 2s: a Solo Cut finishes the mission.
  await expect(cleo.getByTestId('solo-cut-2')).toBeEnabled();
  await cleo.getByTestId('solo-cut-2').click();
  for (const page of pages) {
    await expect(page.getByTestId('mission-end')).toHaveAttribute('data-result', 'won');
    await expect(page.getByTestId('turn-status')).toHaveText('Mission complete');
  }

  await retry(pages);
  // The Captain moves to the next seat: Ben places the first Info token.
  await expect(ben.getByTestId('turn-status')).toHaveText('Your turn: place your Info token');
  expect(errors).toEqual([]);
});

test('three players lose a mission on a red wire, then retry it', async ({
  browser,
  request,
}, testInfo) => {
  const { pages, code, errors } = await seat(browser, deviceOptions(testInfo.project.use));
  const [ana, ben, cleo] = pages as [Page, Page, Page];

  // Four 5s (Ana, Ben, two for Cleo) and one red wire, Ben's first.
  await setGame(
    request,
    code,
    position(
      {
        p1: [[slot('5')]],
        p2: [[slot('3.5'), slot('5')]],
        p3: [[slot('5'), slot('5')]],
      },
      { blue: [5], red: 1 },
      [],
    ),
  );
  await expect(ana.getByTestId('turn-status')).toHaveText('Your turn');
  // The red wire looks like any other to Ana.
  await expect(ana.getByTestId('wire-p2:1:1')).toHaveText('?');

  await ana.getByTestId('wire-p2:1:1').click();
  await ana.getByTestId('value-5').click();
  await ana.getByTestId('dual-cut').click();

  for (const page of pages) {
    await expect(page.getByTestId('mission-end')).toHaveAttribute('data-result', 'lost');
    await expect(page.getByTestId('turn-status')).toHaveText('Mission failed');
    await expect(page.getByTestId('last-action')).toContainText('a red wire! The bomb exploded.');
  }
  // The bomb exploded: the table shows every wire, Ben's red one included.
  await expect(cleo.getByTestId('wire-p2:1:1')).toHaveText('Red 3.5');

  // Ben takes the offer back, then Cleo offers instead and the others accept.
  await ben.getByTestId('retry').click();
  await expect(ana.getByTestId('rematch-offer')).toContainText('Ben offers to retry');
  await ben.getByTestId('decline-rematch').click();
  await expect(ana.getByTestId('rematch-offer')).toBeHidden();
  await expect(ana.getByTestId('retry')).toBeVisible();

  await retry([cleo, ana, ben], 'Cleo');
  // The Captain moves on from Ana to Ben.
  await expect(ben.getByTestId('turn-status')).toHaveText('Your turn: place your Info token');
  expect(errors).toEqual([]);
});

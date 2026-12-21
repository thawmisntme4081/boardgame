// Bomb Busters on its plain board (desktop only): three players finish a mission from a prepared
// position (the e2e server runs with a fixed GAME_SEED and E2E_HOOKS), one won with a real Dual
// Cut and a Solo Cut, one lost on a red wire, and both end in a Retry that every player accepts.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { deviceOptions, setGame } from './helpers';

test.skip(({ isMobile }) => isMobile, 'Bomb Busters is desktop only');

const NAMES = ['Ana', 'Ben', 'Cleo', 'Dan', 'Eve'] as const;

/** Ana creates a mission for `count` players; the others join through the invite link. */
async function seat(
  browser: Browser,
  device: ReturnType<typeof deviceOptions>,
  count = 3,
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
  // Ben has no wire left: his column says why the turn passes him by.
  await expect(ana.getByTestId('seat-p2')).toContainText('No wires left');
  await expect(ana.getByTestId('seat-p3')).not.toContainText('No wires left');
  // Ben has no wire left, so the turn goes to Cleo.
  await expect(cleo.getByTestId('turn-status')).toHaveText('Your turn');
  await expect(ana.getByTestId('turn-status')).toHaveText("Cleo's turn");

  // Cleo holds both remaining 2s: a Solo Cut finishes the mission.
  await expect(cleo.getByTestId('solo-cut-2')).toBeEnabled();
  await cleo.getByTestId('solo-cut-2').click();
  // The success banner plays alone first; the dialog opens when it is over.
  await expect(cleo.getByTestId('outcome')).toHaveAttribute('data-kind', 'success');
  await expect(cleo.getByTestId('mission-end')).toBeHidden();
  for (const page of pages) {
    await expect(page.getByTestId('mission-end')).toHaveAttribute('data-result', 'won');
    await expect(page.getByTestId('mission-text')).not.toBeEmpty();
    await expect(page.getByTestId('turn-status')).toHaveText('Mission complete');
    await expect(page.getByTestId('outcome')).toBeHidden();
  }

  // "Show the table" closes the dialog; "Mission result" brings it back.
  await ana.getByRole('button', { name: 'Show the table' }).click();
  await expect(ana.getByTestId('mission-end')).toBeHidden();
  await ana.getByRole('button', { name: 'Mission result' }).click();
  await expect(ana.getByTestId('mission-end')).toBeVisible();

  await retry(pages);
  // The Captain moves to the next seat: Ben places the first Info token, the others wait.
  await expect(ben.getByTestId('turn-status')).toHaveText('Your turn: place your Info token');
  await expect(ana.getByTestId('info-waiting')).toBeVisible();
  await ben.locator('[data-testid^="wire-p2:"]:not([disabled])').first().click();
  await ben.getByTestId('place-info').click();
  await expect(cleo.getByTestId('turn-status')).toHaveText('Your turn: place your Info token');
  await expect(ben.getByTestId('info-waiting')).toBeVisible();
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

  // BOOM plays first, then the dialog opens.
  await expect(ana.getByTestId('outcome')).toHaveAttribute('data-kind', 'boom');
  await expect(ana.getByTestId('mission-end')).toBeHidden();
  for (const page of pages) {
    await expect(page.getByTestId('mission-end')).toHaveAttribute('data-result', 'lost');
    await expect(page.getByTestId('turn-status')).toHaveText('Mission failed');
    await expect(page.getByTestId('last-action')).toContainText('a red wire! The bomb exploded.');
  }
  // The bomb exploded: the table shows every wire, Ben's red one included.
  await expect(cleo.getByTestId('wire-p2:1:1')).toHaveText('Red 3.5');
  // Every stand is revealed: nobody's uncut wire is still a back.
  for (const id of ['p1:1:1', 'p2:1:2', 'p3:1:1', 'p3:1:2']) {
    for (const page of [ana, cleo]) await expect(page.getByTestId(`wire-${id}`)).toHaveText(/5/);
  }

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

test('a failed Dual Cut moves the needle and leaves an Info token', async ({
  browser,
  request,
}, testInfo) => {
  const { pages, code, errors } = await seat(browser, deviceOptions(testInfo.project.use));
  const [ana, ben, cleo] = pages as [Page, Page, Page];

  // Ana holds 1s; Ben's first wire is a 2, not a 1.
  await setGame(
    request,
    code,
    position(
      {
        p1: [[slot('1'), slot('1')]],
        p2: [[slot('2'), slot('1')]],
        p3: [[slot('2'), slot('1')]],
      },
      { blue: [1, 2], red: 0 },
      [],
    ),
  );
  await expect(ana.getByTestId('turn-status')).toHaveText('Your turn');
  await expect(ana.getByTestId('dial-drawing')).toHaveAttribute('data-section', '3');
  await expect(ana.getByTestId('dial-needle')).toHaveAttribute('style', /rotate\(150deg\)/);

  await ana.getByTestId('wire-p2:1:1').click();
  await ana.getByTestId('value-1').click();
  await ana.getByTestId('dual-cut').click();

  // The needle moves one section, everyone sees Ben's wire marked with its real number, and the
  // turn passes on.
  for (const page of pages) {
    await expect(page.getByTestId('dial-drawing')).toHaveAttribute('data-section', '2');
    await expect(page.getByTestId('dial-needle')).toHaveAttribute('style', /rotate\(210deg\)/);
    await expect(page.getByRole('img', { name: 'Info token 2' })).toBeVisible();
  }
  await expect(ben.getByTestId('wire-p2:1:1')).toHaveAttribute('data-status', 'uncut');
  await expect(ana.getByTestId('wire-p1:1:1')).toHaveAttribute('data-status', 'uncut');
  await expect(ben.getByTestId('turn-status')).toHaveText('Your turn');
  await expect(cleo.getByTestId('turn-status')).toHaveText("Ben's turn");
  expect(errors).toEqual([]);
});

test('a Double Detector where both wires match: the teammate chooses the wire to cut', async ({
  browser,
  request,
}, testInfo) => {
  const { pages, code, errors } = await seat(browser, deviceOptions(testInfo.project.use));
  const [ana, ben, cleo] = pages as [Page, Page, Page];

  // Ana holds a 1 and a 2; Ben holds two 1s, so both wires she points at match.
  await setGame(
    request,
    code,
    position(
      {
        p1: [[slot('1'), slot('2')]],
        p2: [[slot('1'), slot('1')]],
        p3: [[slot('2')]],
      },
      { blue: [1, 2], red: 0 },
      [],
    ),
  );
  await expect(ana.getByTestId('turn-status')).toHaveText('Your turn');
  await expect(ana.getByTestId('character-p1')).toBeEnabled();

  await ana.getByTestId('character-p1').click();
  await ana.getByTestId('wire-p2:1:1').click();
  await ana.getByTestId('wire-p2:1:2').click();
  await ana.getByTestId('value-1').click();
  await expect(ana.getByTestId('dual-cut')).toBeEnabled();
  await ana.getByTestId('dual-cut').click();

  // Ben is asked; Ana and Cleo wait, and nothing is cut yet.
  await expect(ben.getByTestId('answer-p2:1:1')).toBeEnabled();
  await expect(ben.getByTestId('answer-p2:1:2')).toBeEnabled();
  for (const page of [ana, cleo]) {
    await expect(page.getByTestId('answer-waiting')).toBeVisible();
    await expect(page.getByTestId('answer-p2:1:1')).toHaveCount(0);
  }
  await expect(ana.getByTestId('wire-p1:1:1')).toHaveAttribute('data-status', 'uncut');
  // Ana's card lies facedown on the others' boards.
  await expect(cleo.getByTestId('detector-used-p1')).toBeVisible();

  await ben.getByTestId('answer-p2:1:2').click();
  for (const page of pages) {
    await expect(page.getByTestId('wire-p2:1:2')).toHaveAttribute('data-status', 'cut');
    await expect(page.getByTestId('wire-p2:1:1')).toHaveAttribute('data-status', 'uncut');
    await expect(page.getByTestId('wire-p1:1:1')).toHaveAttribute('data-status', 'cut');
    await expect(page.getByTestId('answer-waiting')).toHaveCount(0);
    await expect(page.getByTestId('mission-end')).toBeHidden();
  }
  // The answer ends the action: the turn passes to Ben, and the dial did not move.
  await expect(ben.getByTestId('turn-status')).toHaveText('Your turn');
  await expect(ana.getByTestId('turn-status')).toHaveText("Ben's turn");
  await expect(ana.getByTestId('dial-drawing')).toHaveAttribute('data-section', '3');
  expect(errors).toEqual([]);
});

test('a Double Detector with exactly one red wire: no explosion, the token goes on the other', async ({
  browser,
  request,
}, testInfo) => {
  const { pages, code, errors } = await seat(browser, deviceOptions(testInfo.project.use));
  const [ana, ben, cleo] = pages as [Page, Page, Page];

  // Ana names 1; Ben's wires are a red 3.5 and a 2: neither matches, one is red.
  await setGame(
    request,
    code,
    position(
      {
        p1: [[slot('1'), slot('2')]],
        p2: [[slot('3.5'), slot('2')]],
        p3: [[slot('1'), slot('2')]],
      },
      { blue: [1, 2], red: 1 },
      [],
    ),
  );
  await expect(ana.getByTestId('turn-status')).toHaveText('Your turn');
  await expect(ana.getByTestId('dial-drawing')).toHaveAttribute('data-section', '3');

  await ana.getByTestId('character-p1').click();
  await ana.getByTestId('wire-p2:1:1').click();
  await ana.getByTestId('wire-p2:1:2').click();
  await ana.getByTestId('value-1').click();
  await ana.getByTestId('dual-cut').click();

  // Ben is asked as for any failure, but the red wire's button is off.
  await expect(ben.getByTestId('answer-p2:1:1')).toBeDisabled();
  await expect(ben.getByTestId('answer-p2:1:2')).toBeEnabled();
  for (const page of [ana, cleo]) {
    await expect(page.getByTestId('answer-waiting')).toBeVisible();
    await expect(page.getByTestId('mission-end')).toBeHidden();
  }

  await ben.getByTestId('answer-p2:1:2').click();
  for (const page of pages) {
    // No explosion; the needle moved one section; Ben's 2 shows an Info token.
    await expect(page.getByTestId('mission-end')).toBeHidden();
    await expect(page.getByTestId('dial-drawing')).toHaveAttribute('data-section', '2');
    await expect(page.getByRole('img', { name: 'Info token 2' })).toBeVisible();
    await expect(page.getByTestId('answer-waiting')).toHaveCount(0);
  }
  await expect(ben.getByTestId('wire-p2:1:1')).toHaveAttribute('data-status', 'uncut');
  await expect(ben.getByTestId('wire-p2:1:2')).toHaveAttribute('data-status', 'uncut');
  await expect(ana.getByTestId('wire-p1:1:1')).toHaveAttribute('data-status', 'uncut');
  await expect(ben.getByTestId('turn-status')).toHaveText('Your turn');
  expect(errors).toEqual([]);
});

/** A full deal on `players` stands (blue 1-12 x4, red 3.5 / 9.5, yellow 2.1 / 5.1 / 10.1). */
function deal(players: number, captain: string) {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const faces: string[] = [];
  for (let v = 1; v <= 12; v++) for (let i = 0; i < 4; i++) faces.push(String(v));
  faces.push('3.5', '9.5', '2.1', '5.1', '10.1');
  for (let i = faces.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [faces[i], faces[j]] = [faces[j]!, faces[i]!];
  }
  const seats = Array.from({ length: players }, (_, i) => `p${i + 1}`);
  const standsOf = (s: string) => (players === 2 ? 2 : players === 3 && s === captain ? 2 : 1);
  const order: [string, number][] = [];
  for (const s of seats) order.push([s, 0]);
  for (const s of seats) if (standsOf(s) > 1) order.push([s, 1]);
  const dealt = Object.fromEntries(
    seats.map((s) => [s, Array.from({ length: standsOf(s) }, () => [] as string[])]),
  );
  faces.forEach((face, i) => {
    const [s, st] = order[i % order.length]!;
    dealt[s]![st]!.push(face);
  });
  return Object.fromEntries(
    seats.map((s) => [
      s,
      dealt[s]!.map((stand, si) =>
        stand
          .sort((a, b) => Number(a) - Number(b))
          .map((face, p) => ({
            face,
            status: (p === 0 || p === 4 || p === 6) && si === 0 ? 'cut' : 'uncut',
            info: !face.includes('.') && (p === 2 || (p === 4 && s === 'p1')) ? Number(face) : null,
          })),
      ),
    ]),
  );
}

// The page never scrolls on a desktop screen, for every group size (one or two stands each).
for (const [players, captain] of [
  [2, 'p1'],
  [3, 'p1'],
  [3, 'p2'],
  [4, 'p1'],
  [5, 'p1'],
] as const) {
  test(`the board fits the screen with ${players} players (captain ${captain})`, async ({
    browser,
    request,
  }, testInfo) => {
    const { pages, code, errors } = await seat(
      browser,
      deviceOptions(testInfo.project.use),
      players,
      'm8',
    );
    const [ana, ben] = pages as [Page, Page];
    await setGame(request, code, {
      phase: 'playing',
      captain,
      turn: 'p1',
      stands: deal(players, captain),
      markers: [
        { face: '3.5', color: 'red', side: '?' },
        { face: '9.5', color: 'red', side: '?' },
        { face: '2.1', color: 'yellow', side: '?' },
        { face: '5.1', color: 'yellow', side: '?' },
        { face: '10.1', color: 'yellow', side: '?' },
      ],
      inPlay: { blue: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], red: 2, yellow: 3 },
      validated: [4],
      dial: 2,
      lastAction: { type: 'dual-cut', seat: 'p1', target: 'p2:1:8', value: 8, result: 'info' },
      ended: null,
      setAside: [],
    });
    await expect(ana.getByTestId('turn-status')).toHaveText('Your turn');

    for (const [width, height] of [
      [1440, 840],
      [1280, 800],
    ] as const) {
      for (const page of [ana, ben]) {
        await page.setViewportSize({ width, height });
        await expect
          .poll(() =>
            page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight),
          )
          .toBe(true);
        await expect
          .poll(() =>
            page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
          )
          .toBe(true);
      }
    }
    expect(errors).toEqual([]);
  });
}

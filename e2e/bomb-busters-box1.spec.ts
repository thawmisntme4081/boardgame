// Bomb Busters 07 (desktop only, missions 9-19): whole mission rules from a prepared position
// (the e2e server runs with E2E_HOOKS): a locked value (mission 9), Snip! and the countdown
// (mission 10), "Cut the 3 red wires" (mission 13), a False Bottom draw, the radar's
// indicate-then-cut (mission 18), and mission 19's two popups and its clock.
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
  for (const page of pages) await expect(page.getByTestId('turn-status')).toBeVisible();
  return { pages, code, errors };
}

const slot = (face: string, status: 'uncut' | 'cut' = 'uncut') => ({ face, status, info: null });

/** A mission under way (the Captain p1 to move unless `turn` says otherwise). */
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
  ...more,
});

/** A Dual Cut: point at the wire, name its value, cut (the player's own wire is the first held). */
async function dualCut(page: Page, target: string, value: number | 'yellow') {
  await page.getByTestId(`wire-${target}`).click();
  await page.getByTestId(`value-${value}`).click();
  await page.getByTestId('dual-cut').click();
}

const status = (page: Page, id: string, expected: 'cut' | 'uncut') =>
  expect(page.getByTestId(`wire-${id}`)).toHaveAttribute('data-status', expected);

test('mission 9: a locked value shows its lock, and naming it explodes the bomb for everyone', async ({
  browser,
  request,
}, testInfo) => {
  const { pages, code, errors } = await seat(browser, deviceOptions(testInfo.project.use), 3, 'm9');
  const [ana, ben, cleo] = pages as [Page, Page, Page];
  for (const page of pages) await expect(page.getByTestId('sequence')).toBeVisible();

  // The Sequence card reads 1, 2, 3: only 1 is open, 2 and 3 are locked until 1 is done.
  await setGame(
    request,
    code,
    position(
      {
        p1: [[slot('1'), slot('2'), slot('3')]],
        p2: [[slot('1'), slot('2'), slot('3')]],
        p3: [[slot('1'), slot('2'), slot('3')]],
      },
      { blue: [1, 2, 3], red: 0 },
      { missionData: { sequence: { side: 'A', cards: [1, 2, 3], done: 0 } } },
    ),
  );
  for (const page of pages) {
    await expect(page.getByTestId('sequence-a')).toHaveText('1');
    await expect(page.getByTestId('sequence-b')).toHaveText('2');
    await expect(page.getByTestId('sequence-c')).toHaveText('3');
  }
  await expect(ana.getByTestId('turn-status')).toHaveText('Your turn');
  await expect(ana.getByTestId('value-1')).not.toHaveAttribute('data-locked', 'true');
  await expect(ana.getByTestId('value-2')).toHaveAttribute('data-locked', 'true');
  await expect(ana.getByTestId('value-3')).toHaveAttribute('data-locked', 'true');

  // Naming the free value works; once its pair is cut the card turns facedown and 2 opens.
  await dualCut(ana, 'p2:1:1', 1);
  await status(ben, 'p2:1:1', 'cut');
  await status(ben, 'p1:1:1', 'cut');
  // A pair of 1s is 2 wires: the first card is done.
  await expect(ben.getByTestId('sequence-a')).toHaveAttribute('data-down', 'true');
  await expect(ben.getByTestId('turn-status')).toHaveText('Your turn');
  await expect(ben.getByTestId('value-2')).not.toHaveAttribute('data-locked', 'true');
  await expect(ben.getByTestId('value-3')).toHaveAttribute('data-locked', 'true');

  // Ben names the 3, still locked: the bomb explodes for all three players.
  await dualCut(ben, 'p3:1:3', 3);
  for (const page of pages) {
    await expect(page.getByTestId('mission-end')).toHaveAttribute('data-result', 'lost');
    await expect(page.getByText(/A locked value was named/)).toBeVisible();
  }
  await expect(cleo.getByTestId('turn-status')).toHaveText('Mission failed');
  expect(errors).toEqual([]);
});

test('mission 10: nobody is active, Snip! takes the turn, and the countdown runs out', async ({
  browser,
  request,
}, testInfo) => {
  const { pages, code, errors } = await seat(
    browser,
    deviceOptions(testInfo.project.use),
    3,
    'm10',
  );
  const [ana, ben, cleo] = pages as [Page, Page, Page];
  // The timer shows from the start of play (the whole length until setup tokens are placed).
  for (const page of pages) await expect(page.getByTestId('mission-timer')).toBeVisible();

  await setGame(
    request,
    code,
    position(
      { p1: [[slot('1'), slot('2')]], p2: [[slot('1'), slot('2')]], p3: [[slot('1'), slot('2')]] },
      { blue: [1, 2], red: 0 },
      {
        turn: null,
        missionData: {
          timer: { lengthMs: 900_000, leftMs: 90_000, running: true },
          snip: { last: null },
        },
      },
    ),
  );
  for (const page of pages) {
    await expect(page.getByTestId('snip-status')).toHaveText('Nobody is active: press Snip!');
    await expect(page.getByTestId('snip')).toBeEnabled();
    await expect(page.getByTestId('mission-timer')).toHaveText(/^1:(30|29)$/);
  }
  await expect(ana.getByTestId('dual-cut')).toHaveCount(0);

  // The first press wins the turn; the others see who snipped.
  await ben.getByTestId('snip').click();
  await expect(ben.getByTestId('turn-status')).toHaveText('You snipped: your turn');
  await expect(ana.getByTestId('turn-status')).toHaveText('Ben snipped');
  await expect(cleo.getByTestId('turn-status')).toHaveText('Ben snipped');
  await expect(ben.getByTestId('dual-cut')).toBeVisible();
  await expect(ana.getByTestId('snip')).toHaveCount(0);

  // The countdown goes on while Ben plays (a failed cut would explode nothing).
  await expect(ana.getByTestId('mission-timer')).not.toHaveText(/^1:(30|29)$/);
  await dualCut(ben, 'p3:1:1', 1);
  await status(ana, 'p3:1:1', 'cut');
  // Nobody is active again: the one who just played may not snip twice, the others may.
  await expect(ana.getByTestId('snip-status')).toBeVisible();
  await expect(ben.getByTestId('snip')).toBeDisabled();
  await expect(ana.getByTestId('snip')).toBeEnabled();

  // Time runs out: everyone loses together, with the timer's reason.
  const timer = { lengthMs: 900_000, leftMs: 2500, running: true };
  await setGame(request, code, { missionData: { timer, snip: { last: 'p2' } } });
  for (const page of pages) {
    await expect(page.getByTestId('mission-end')).toHaveAttribute('data-result', 'lost', {
      timeout: 15_000,
    });
    await expect(page.getByText('Time ran out.')).toBeVisible();
  }
  await expect(ana.getByTestId('mission-timer')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('mission 13: "Cut the 3 red wires" cuts them, or explodes the bomb when one is not red', async ({
  browser,
  request,
}, testInfo) => {
  const device = deviceOptions(testInfo.project.use);
  const first = await seat(browser, device, 3, 'm13');
  const [ana, ben, cleo] = first.pages as [Page, Page, Page];
  const stands = () => ({
    p1: [[slot('1'), slot('3.5')]],
    p2: [[slot('3.5'), slot('1')]],
    p3: [[slot('3.5'), slot('2')]],
  });
  // The deal is past the Captain's choice of a stand for their red wire (Q63).
  const dealt = { missionData: { 'red-alert': { tokens: {}, choosing: [] } }, missionSecret: {} };
  await setGame(request, first.code, position(stands(), { blue: [1, 2], red: 3 }, dealt));
  await expect(ana.getByTestId('turn-status')).toHaveText('Your turn');
  // The special action is Ana's, on her turn only.
  await expect(ben.getByTestId('cut-reds')).toHaveCount(0);

  // Ana taps the 3 red wires on any stand, hers and two teammates', and confirms.
  await ana.getByTestId('cut-reds').click();
  await expect(ana.getByTestId('cut-reds-confirm')).toBeDisabled();
  await ana.getByTestId('wire-p1:1:2').click();
  await ana.getByTestId('wire-p2:1:1').click();
  await expect(ana.getByTestId('cut-reds-picked')).toContainText('Picked 2 of 3');
  await ana.getByTestId('wire-p3:1:1').click();
  await expect(ana.getByTestId('cut-reds-picked')).toContainText('Picked 3 of 3');
  await ana.getByTestId('cut-reds-confirm').click();
  for (const page of first.pages) {
    await status(page, 'p1:1:2', 'cut');
    await status(page, 'p2:1:1', 'cut');
    await status(page, 'p3:1:1', 'cut');
    await expect(page.getByTestId('mission-end')).toBeHidden();
  }
  await expect(ben.getByTestId('turn-status')).toHaveText('Your turn');
  // No red wire is left: the action is no longer possible.
  await expect(ben.getByTestId('cut-reds')).toBeDisabled();
  await expect(cleo.getByTestId('cut-reds')).toHaveCount(0);
  expect(first.errors).toEqual([]);

  // A second table: one of the 3 picked wires is blue, so the bomb explodes.
  const second = await seat(browser, device, 3, 'm13');
  await setGame(request, second.code, position(stands(), { blue: [1, 2], red: 3 }, dealt));
  const [ana2] = second.pages as [Page, Page, Page];
  await ana2.getByTestId('cut-reds').click();
  await ana2.getByTestId('wire-p1:1:2').click();
  await ana2.getByTestId('wire-p2:1:2').click();
  await ana2.getByTestId('wire-p3:1:1').click();
  await ana2.getByTestId('cut-reds-confirm').click();
  for (const page of second.pages) {
    await expect(page.getByTestId('mission-end')).toHaveAttribute('data-result', 'lost');
    await expect(page.getByText('The 3 wires named were not all red.')).toBeVisible();
  }
  expect(second.errors).toEqual([]);
});

test('a False Bottom draw: cutting the two yellow wires brings two Equipment cards onto the row', async ({
  browser,
  request,
}, testInfo) => {
  const { pages, code, errors } = await seat(
    browser,
    deviceOptions(testInfo.project.use),
    3,
    'm14',
  );
  const [ana, ben] = pages as [Page, Page, Page];
  await setGame(
    request,
    code,
    position(
      {
        p1: [[slot('1'), slot('1.1')]],
        p2: [[slot('1'), slot('1.1')]],
        p3: [[slot('2'), slot('2')]],
      },
      { blue: [1, 2], red: 0, yellow: 2 },
      {
        equipment: [{ id: 'false-bottom', unlocked: false, used: false, usedBy: null }],
        equipmentDeck: ['rewinder', 'coffee-mug', 'post-it'],
        labels: [],
        equipmentLog: [],
      },
    ),
  );
  for (const page of pages) {
    const row = page.getByTestId('equipment-row');
    await expect(row.locator('[data-card="false-bottom"]')).toHaveAttribute('data-number', '+2');
    await expect(row.locator('[data-card="false-bottom"]')).toContainText('2 yellow wires');
    await expect(row.locator('[data-testid="equipment"]')).toHaveCount(1);
  }

  await dualCut(ana, 'p2:1:2', 'yellow');
  await status(ben, 'p2:1:2', 'cut');
  for (const page of pages) {
    const row = page.getByTestId('equipment-row');
    // False Bottom is played at once: it lies used, and the two new cards joined, locked.
    await expect(row.locator('[data-testid="equipment"]')).toHaveCount(3);
    await expect(row.locator('[data-card="false-bottom"]')).toHaveAttribute('data-used', 'true');
    await expect(row.locator('[data-card="rewinder"]')).toHaveAttribute('data-ready', 'false');
    await expect(row.locator('[data-card="coffee-mug"]')).toHaveAttribute('data-ready', 'false');
    await expect(row.locator('[data-card="post-it"]')).toHaveCount(0);
  }
  await expect(ana.getByText(/unlocked False Bottom/)).toBeVisible();
  expect(errors).toEqual([]);
});

test('mission 18: the active expert indicates, the indicated player cuts the radar value', async ({
  browser,
  request,
}, testInfo) => {
  const { pages, code, errors } = await seat(
    browser,
    deviceOptions(testInfo.project.use),
    3,
    'm18',
  );
  const [ana, ben, cleo] = pages as [Page, Page, Page];
  for (const page of pages) await expect(page.getByTestId('bat-radar')).toBeVisible();

  // Ana is active; the radar revealed a 2: Ana and Ben hold one, Cleo does not.
  await setGame(
    request,
    code,
    position(
      { p1: [[slot('1'), slot('2')]], p2: [[slot('2'), slot('1')]], p3: [[slot('1'), slot('3')]] },
      { blue: [1, 2, 3], red: 0 },
      {
        missionData: {
          'bat-radar': {
            active: 'p1',
            card: 2,
            answers: { p1: [true], p2: [true], p3: [false] },
            indicated: null,
            deck: 3,
            discard: [],
            removed: [],
          },
        },
        missionSecret: { 'bat-radar': { deck: [3, 1, 3], log: [] } },
      },
    ),
  );
  for (const page of pages) await expect(page.getByTestId('radar-card')).toHaveText('2');
  await expect(ana.getByTestId('turn-status')).toHaveText('Your turn: indicate who cuts a 2');
  await expect(ben.getByTestId('turn-status')).toHaveText('Ana indicates who cuts a 2');
  await expect(ana.getByTestId('radar-answers')).toContainText('Ana, Ben');
  // Only players who hold a 2 can be indicated, and no cut is offered yet.
  await expect(ana.getByTestId('indicate-p1')).toBeEnabled();
  await expect(ana.getByTestId('indicate-p2')).toBeEnabled();
  await expect(ana.getByTestId('indicate-p3')).toBeDisabled();
  await expect(ana.getByTestId('dual-cut')).toHaveCount(0);
  await expect(ben.getByTestId('indicate-p2')).toHaveCount(0);

  await ana.getByTestId('indicate-p2').click();
  for (const page of pages) await expect(page.getByTestId('radar-indicated')).toBeVisible();
  await expect(ben.getByTestId('turn-status')).toHaveText('Your turn: cut a 2');
  await expect(cleo.getByTestId('turn-status')).toHaveText('Ben cuts a 2');

  // Ben's choice is made for him: the 2 only.
  await expect(ben.getByTestId('radar-fixed')).toContainText('cut a 2');
  await expect(ben.locator('[data-testid^="value-"]')).toHaveCount(1);
  await expect(ben.getByTestId('value-2')).toHaveAttribute('aria-pressed', 'true');
  await ben.getByTestId('wire-p1:1:2').click();
  await ben.getByTestId('dual-cut').click();
  for (const page of pages) {
    await status(page, 'p1:1:2', 'cut');
    await status(page, 'p2:1:1', 'cut');
  }
  await expect(ben.getByTestId('mission-end')).toBeHidden();
  expect(errors).toEqual([]);
});

const OPENING =
  "So, these are the famous Bomb Busters? Well done! You found my secret lair in the cave. But now I'm gone, and I've triggered the self-destruct. You can still try to defuse the bomb, but in 15 minutes, these catacombs will be your tomb!";

test('mission 19: the opening popup, the surprise at 10 minutes left, 5 minutes, then time is up', async ({
  browser,
  request,
}, testInfo) => {
  const { pages, code, errors } = await seat(
    browser,
    deviceOptions(testInfo.project.use),
    3,
    'm19',
  );
  const [ana, ben, cleo] = pages as [Page, Page, Page];

  // The setup tokens, through the board: each player places one when their turn comes.
  for (let n = 0; n < pages.length; n++) {
    const turn = async () => {
      for (const [i, page] of pages.entries()) {
        const status = await page.getByTestId('turn-status').textContent();
        if (status === 'Your turn: place your Info token') return i;
      }
      return -1;
    };
    await expect.poll(turn).toBeGreaterThanOrEqual(0);
    const page = pages[await turn()]!;
    await page.locator('[data-testid^="wire-p"]:not([disabled])').first().click();
    await page.getByTestId('place-info').click();
  }

  // Everyone sees the villain's message; the clock waits at 15:00 and nothing else can be done.
  for (const page of pages) {
    await expect(page.getByTestId('timer-popup-opening')).toBeVisible();
    await expect(page.getByTestId('timer-popup-text')).toHaveText(OPENING);
    await expect(page.getByTestId('timer-popup-note')).toHaveCount(0);
    await expect(page.getByTestId('mission-timer')).toHaveText('15:00');
    await expect(page.getByTestId('timer-paused')).toHaveText('Paused: a message is open');
    await expect(page.getByTestId('timer-popup-ok')).toBeEnabled();
    // Escape does not close it, and there is no X.
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('timer-popup-opening')).toBeVisible();
    await expect(page.getByTestId('timer-popup-opening').getByRole('button')).toHaveCount(1);
  }
  // Time passes with the message open: the clock stays at 15:00.
  await ana.waitForTimeout(1500);
  await expect(ana.getByTestId('mission-timer')).toHaveText('15:00');

  // Ana presses OK: she waits for the others, and a reload brings the message back.
  await ana.getByTestId('timer-popup-ok').click();
  await expect(ana.getByTestId('timer-popup-ok')).toHaveCount(0);
  await expect(ana.getByTestId('timer-popup-waiting')).toHaveText('Waiting for Ben, Cleo');
  await expect(ben.getByTestId('timer-popup-waiting')).toHaveText('Waiting for Ben, Cleo');
  await ana.reload();
  await expect(ana.getByTestId('timer-popup-opening')).toBeVisible();
  await expect(ana.getByTestId('timer-popup-ok')).toHaveCount(0);
  await expect(ana.getByTestId('timer-popup-waiting')).toHaveText('Waiting for Ben, Cleo');

  // The last OK starts the clock for everyone.
  await ben.getByTestId('timer-popup-ok').click();
  await expect(cleo.getByTestId('timer-popup-waiting')).toHaveText('Waiting for Cleo');
  await cleo.getByTestId('timer-popup-ok').click();
  for (const page of pages) {
    await expect(page.getByTestId('timer-popup-opening')).toHaveCount(0);
    await expect(page.getByTestId('timer-paused')).toHaveCount(0);
    await expect(page.getByTestId('mission-timer')).toHaveText(/^14:5\d$/);
  }

  // The Double Detector's toggle (on the active player's panel) keeps its text inside its box.
  const statuses = await Promise.all(
    pages.map((page) => page.getByTestId('turn-status').textContent()),
  );
  const active = pages[statuses.indexOf('Your turn')]!;
  const inside = await active
    .locator('[data-testid^="character-"]')
    .first()
    .evaluate((toggle) => {
      const box = toggle.getBoundingClientRect();
      const labels = [...toggle.querySelectorAll('span')].map((span) =>
        span.getBoundingClientRect(),
      );
      return {
        fits:
          toggle.scrollHeight <= toggle.clientHeight + 1 &&
          toggle.scrollWidth <= toggle.clientWidth + 1,
        within: labels.every(
          (rect) =>
            rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1 && rect.right <= box.right + 1,
        ),
      };
    });
  expect(inside).toEqual({ fits: true, within: true });

  // 10 minutes and 2 seconds left: the surprise comes by itself, the clock shows 5:00 and waits.
  const lengthMs = 900_000;
  await setGame(request, code, {
    missionData: { timer: { lengthMs, leftMs: 600_000 + 2000, running: true, popup: null } },
  });
  for (const page of pages) {
    await expect(page.getByTestId('timer-popup-surprise')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('timer-popup-text')).toHaveText(
      "You're so naive! Here's a little surprise for you.",
    );
    await expect(page.getByTestId('timer-popup-note')).toHaveText('The clock now shows 5 minutes.');
    await expect(page.getByTestId('mission-timer')).toHaveText('5:00');
    await expect(page.getByTestId('timer-paused')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('timer-popup-surprise')).toBeVisible();
  }
  await ana.waitForTimeout(1500);
  await expect(ana.getByTestId('mission-timer')).toHaveText('5:00');

  // Everyone presses OK: 5 minutes run.
  for (const page of pages) await page.getByTestId('timer-popup-ok').click();
  for (const page of pages) {
    await expect(page.getByTestId('timer-popup-surprise')).toHaveCount(0);
    await expect(page.getByTestId('timer-paused')).toHaveCount(0);
    await expect(page.getByTestId('mission-timer')).toHaveText(/^4:5\d$/);
  }

  // Time runs out: everyone loses together, with the card's text and the villain's line.
  await setGame(request, code, {
    missionData: { timer: { lengthMs, leftMs: 2500, running: true, popup: null } },
  });
  for (const page of pages) {
    await expect(page.getByTestId('mission-end')).toHaveAttribute('data-result', 'lost', {
      timeout: 15_000,
    });
    await expect(page.getByText('Time ran out.')).toBeVisible();
    await expect(page.getByTestId('mission-text')).toHaveText(
      "But wait! Maybe there's another grotto on the horizon? Don't make the same mistakes twice!",
    );
    await expect(page.getByTestId('mission-time-up')).toHaveText(
      "What pathetic losers these Bomb Busters are! I'm going to become the master of the world!",
    );
  }
  expect(errors).toEqual([]);
});

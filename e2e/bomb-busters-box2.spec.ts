// Bomb Busters 08 (desktop only, missions 20-29): whole mission rules from a prepared position
// (the e2e server runs with E2E_HOOKS): the token exchange of mission 22, "Cut the 4 wires" of
// mission 23 (right, then wrong), a clue and a number said aloud in mission 25, and a guess that
// matches in mission 29, and mission 30's timed steps (a stop, "Go", the three Number cards, the
// yellow shot, right and wrong).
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
  equipment: [],
  equipmentDeck: [],
  labels: [],
  equipmentLog: [],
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

test('mission 22: after the 2nd yellow wire each expert gives a token and its receiver places it', async ({
  browser,
  request,
}, testInfo) => {
  const { pages, code, errors } = await seat(
    browser,
    deviceOptions(testInfo.project.use),
    3,
    'm22',
  );
  const [ana, ben, cleo] = pages as [Page, Page, Page];

  // Ana and Ben hold a yellow wire each; Cleo has no yellow, nor a 1 or a 2 to take a token on.
  await setGame(
    request,
    code,
    position(
      {
        p1: [[slot('1'), slot('1.1'), slot('2')]],
        p2: [[slot('1'), slot('1.1'), slot('2')]],
        p3: [[slot('3'), slot('3'), slot('4')]],
      },
      { blue: [1, 2, 3, 4], red: 0, yellow: 2 },
      {
        missionData: {
          'negative-tokens': { tokens: [] },
          'token-gift': { started: false, choosing: [], placing: null, beside: [] },
        },
        missionSecret: {},
      },
    ),
  );
  await expect(ana.getByTestId('turn-status')).toHaveText('Your turn');

  // The second yellow wire is cut: the exchange begins with the Captain (Ana), and nothing else
  // can be done by anyone until every token is placed.
  await dualCut(ana, 'p2:1:2', 'yellow');
  for (const page of pages) await status(page, 'p2:1:2', 'cut');
  await expect(ana.getByTestId('give-token')).toBeVisible();
  await expect(ana.getByTestId('give-token')).toBeDisabled();
  await expect(ana.getByTestId('dual-cut')).toHaveCount(0);
  for (const page of [ben, cleo]) {
    await expect(page.getByTestId('token-waiting')).toContainText('Ana');
    await expect(page.getByTestId('give-token')).toHaveCount(0);
    await expect(page.getByTestId('dual-cut')).toHaveCount(0);
  }

  // Ana gives a 1 to Ben, who holds a 1: it goes in front of that wire, by tapping it.
  await ana.getByTestId('token-value-1').click();
  await ana.getByTestId('give-token').click();
  await expect(ben.getByTestId('place-token-hint')).toBeVisible();
  await expect(ana.getByTestId('token-waiting')).toContainText('Ben');
  await ben.getByTestId('wire-p2:1:1').click();
  for (const page of pages) {
    await expect(page.getByLabel('Info token 1')).toHaveCount(1);
  }

  // Ben (next) gives a 4 to Cleo, who holds a 4 too; Cleo places it on her wire.
  await expect(ben.getByTestId('give-token')).toBeVisible();
  await ben.getByTestId('token-value-4').click();
  await ben.getByTestId('give-token').click();
  await cleo.getByTestId('wire-p3:1:3').click();
  for (const page of pages) await expect(page.getByLabel('Info token 4')).toHaveCount(1);

  // Cleo gives a 7, which Ana does not hold: it goes beside a stand of her choice, for all to see.
  await expect(cleo.getByTestId('give-token')).toBeVisible();
  await cleo.getByTestId('token-value-7').click();
  await cleo.getByTestId('give-token').click();
  await expect(ana.getByTestId('place-token-hint')).toBeVisible();
  await ana.getByTestId('token-stand-1').click();
  for (const page of pages) {
    await expect(page.getByLabel(/^Token 7 beside the stand: received/)).toHaveCount(1);
  }

  // The exchange is over: the turn passes on as after any cut, and it happens once only.
  await expect(ben.getByTestId('turn-status')).toHaveText('Your turn');
  for (const page of pages) await expect(page.getByTestId('give-token')).toHaveCount(0);
  await expect(ana.getByTestId('mission-end')).toBeHidden();
  expect(errors).toEqual([]);
});

test('mission 23: "Cut the 4 wires" cuts them and turns the rest of the deck faceup, or explodes', async ({
  browser,
  request,
}, testInfo) => {
  const device = deviceOptions(testInfo.project.use);
  const stands = () => ({
    p1: [[slot('2'), slot('4'), slot('4')]],
    p2: [[slot('2'), slot('4'), slot('6')]],
    p3: [[slot('2'), slot('4'), slot('6')]],
  });
  const more = {
    missionData: { 'cut-four': { value: 4, deck: 3, discarded: [], done: false } },
    missionSecret: { 'cut-four': { deck: ['rewinder', 'coffee-mug', 'post-it'], last: null } },
  };
  const first = await seat(browser, device, 3, 'm23');
  const [ana, ben, cleo] = first.pages as [Page, Page, Page];
  await setGame(request, first.code, position(stands(), { blue: [2, 4, 6], red: 0 }, more));
  for (const page of first.pages) {
    await expect(page.getByTestId('cut-four-card')).toHaveText('4');
    await expect(page.getByTestId('equipment')).toHaveCount(0);
  }
  // The special action is Ana's, on her turn only.
  const start = (page: Page) => page.getByRole('button', { name: 'Cut the 4 wires' });
  await expect(start(ana)).toBeEnabled();
  await expect(start(ben)).toHaveCount(0);

  // Ana taps the 4 wires of the Number card's value on three stands, and confirms.
  await start(ana).click();
  await expect(ana.getByTestId('cut-reds-confirm')).toBeDisabled();
  await ana.getByTestId('wire-p1:1:2').click();
  await ana.getByTestId('wire-p1:1:3').click();
  await ana.getByTestId('wire-p2:1:2').click();
  await expect(ana.getByTestId('cut-reds-picked')).toContainText('Picked 3 of 4');
  await ana.getByTestId('wire-p3:1:2').click();
  await expect(ana.getByTestId('cut-reds-picked')).toContainText('Picked 4 of 4');
  await ana.getByTestId('cut-reds-confirm').click();
  for (const page of first.pages) {
    for (const id of ['p1:1:2', 'p1:1:3', 'p2:1:2', 'p3:1:2']) await status(page, id, 'cut');
    await expect(page.getByTestId('mission-end')).toBeHidden();
    // The 3 cards left in the deck are now faceup on the row, ready to use.
    await expect(page.getByTestId('equipment')).toHaveCount(3);
    await expect(page.locator('[data-card="post-it"]')).toHaveAttribute('data-ready', 'true');
  }
  await expect(ben.getByTestId('turn-status')).toHaveText('Your turn');
  // The special action is done: no button, and the value 4 is a number like any other.
  await expect(start(ben)).toHaveCount(0);
  await expect(cleo.getByTestId('cut-four-card')).toBeVisible();
  expect(first.errors).toEqual([]);

  // A second table: one of the 4 wires tapped is a 6, so the bomb explodes.
  const second = await seat(browser, device, 3, 'm23');
  await setGame(request, second.code, position(stands(), { blue: [2, 4, 6], red: 0 }, more));
  const [ana2] = second.pages as [Page, Page, Page];
  await ana2.getByRole('button', { name: 'Cut the 4 wires' }).click();
  await ana2.getByTestId('wire-p1:1:2').click();
  await ana2.getByTestId('wire-p1:1:3').click();
  await ana2.getByTestId('wire-p2:1:2').click();
  await ana2.getByTestId('wire-p2:1:3').click();
  await ana2.getByTestId('cut-reds-confirm').click();
  for (const page of second.pages) {
    await expect(page.getByTestId('mission-end')).toHaveAttribute('data-result', 'lost');
  }
  expect(second.errors).toEqual([]);
});

test('mission 25: a clue is silent, a number said aloud advances the detonator first', async ({
  browser,
  request,
}, testInfo) => {
  const { pages, code, errors } = await seat(
    browser,
    deviceOptions(testInfo.project.use),
    3,
    'm25',
  );
  const [ana, ben] = pages as [Page, Page, Page];

  // The clue cards offered this turn, one per number (their ids stand for the facts, never the number).
  const offered = [
    'c11',
    'c05',
    'c28',
    'c10',
    'c08',
    'c06',
    'c09',
    'c46',
    'c02',
    'c04',
    'c01',
    'c14',
  ];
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
      { dial: 1, missionData: { clues: { offered } }, missionSecret: {} },
    ),
  );
  await expect(ana.getByTestId('turn-status')).toHaveText('Your turn');
  await expect(ana.getByTestId('dial-drawing')).toHaveAttribute('data-section', '4');
  await expect(ana.getByTestId('clue-offer')).toBeVisible();
  // The offer is for the player whose turn it is.
  await expect(ben.getByTestId('clue-offer')).toHaveCount(0);

  // Ana names a 1 with its clue card: no warning, the table reads the clue and not the number.
  await ana.getByTestId('wire-p2:1:1').click();
  await ana.getByTestId('clue-c11').click();
  await expect(ana.getByTestId('aloud-warning')).toHaveCount(0);
  await ana.getByTestId('dual-cut').click();
  for (const page of pages) {
    await status(page, 'p2:1:1', 'cut');
    await status(page, 'p1:1:1', 'cut');
    await expect(page.getByTestId('last-action')).toContainText('Noses on a face');
    // The detonator did not move.
    await expect(page.getByTestId('dial-drawing')).toHaveAttribute('data-section', '4');
  }
  for (const page of pages) {
    await expect(page.getByTestId('last-action')).not.toContainText(/said (a )?1\b|aloud/);
  }

  // Ben says a 2 aloud: a red warning shows, and the detonator advances 1 before the cut.
  await expect(ben.getByTestId('turn-status')).toHaveText('Your turn');
  await ben.getByTestId('wire-p3:1:2').click();
  await ben.getByTestId('value-2').click();
  await expect(ben.getByTestId('aloud-warning')).toHaveCount(0);
  await ben.getByTestId('dual-cut').click();
  for (const page of pages) {
    await status(page, 'p3:1:2', 'cut');
    await status(page, 'p2:1:2', 'cut');
    await expect(page.getByTestId('dial-drawing')).toHaveAttribute('data-section', '3');
    await expect(page.getByTestId('last-action')).toContainText('said aloud');
  }
  await expect(ana.getByTestId('mission-end')).toBeHidden();
  expect(errors).toEqual([]);
});

test('mission 29: a guessed card that matches the cut advances the detonator, and the card moves', async ({
  browser,
  request,
}, testInfo) => {
  const { pages, code, errors } = await seat(
    browser,
    deviceOptions(testInfo.project.use),
    3,
    'm29',
  );
  const [ana, ben, cleo] = pages as [Page, Page, Page];

  // Ana is active; Cleo (on the Captain's right) guesses. The 12 cards: hands and the deck.
  await setGame(
    request,
    code,
    position(
      {
        p1: [[slot('3'), slot('4'), slot('5')]],
        p2: [[slot('3'), slot('4'), slot('5')]],
        p3: [[slot('1'), slot('3'), slot('6')]],
      },
      { blue: [1, 3, 4, 5, 6], red: 0 },
      {
        missionData: {
          guessing: {
            counts: { p1: 2, p2: 2, p3: 3 },
            deck: 5,
            discarded: [],
            guesser: 'p3',
            down: false,
          },
        },
        missionSecret: {
          guessing: {
            hands: { p1: [8, 9], p2: [10, 11], p3: [3, 12, 7] },
            deck: [1, 2, 4, 5, 6],
            down: null,
          },
        },
      },
    ),
  );
  for (const page of pages) await expect(page.getByTestId('guessing')).toBeVisible();
  await expect(ana.getByTestId('dial-drawing')).toHaveAttribute('data-section', '3');

  // Each player sees only their own cards; the others see how many.
  await expect(cleo.getByTestId('guess-pick-3')).toBeVisible();
  await expect(cleo.getByTestId('guess-pick-12')).toBeVisible();
  await expect(ana.getByTestId('guess-card-8')).toBeVisible();
  await expect(ana.getByTestId('guess-card-3')).toHaveCount(0);
  await expect(ben.getByTestId('guess-card-3')).toHaveCount(0);
  await expect(ana.getByTestId('guessing-count-p3')).toContainText('3');
  await expect(ana.getByTestId('guessing-waiting')).toBeVisible();
  await expect(ben.getByTestId('guess-confirm')).toHaveCount(0);

  // Cleo puts the 3 facedown: only she sees its value.
  await expect(cleo.getByTestId('guess-confirm')).toBeDisabled();
  await cleo.getByTestId('guess-pick-3').click();
  await cleo.getByTestId('guess-confirm').click();
  await expect(cleo.getByTestId('guessing-down')).toContainText('3');
  for (const page of [ana, ben]) {
    await expect(page.getByTestId('guessing-down')).toBeVisible();
    await expect(page.getByTestId('guessing-down')).not.toContainText(/\b3\b/);
  }

  // Ana cuts a 3: the guess matches, the detonator advances 1, and the card goes to Ana's hand.
  await dualCut(ana, 'p2:1:1', 3);
  for (const page of pages) {
    await status(page, 'p2:1:1', 'cut');
    await status(page, 'p1:1:1', 'cut');
    await expect(page.getByTestId('guessing-reveal')).toHaveAttribute('data-result', 'advanced');
    await expect(page.getByTestId('guessing-reveal')).toContainText('3');
    await expect(page.getByTestId('dial-drawing')).toHaveAttribute('data-section', '2');
  }
  // The next turn is Ben's, and Ana (on his right) guesses: her cards, the 3 now among them.
  await expect(ana.getByTestId('guess-pick-3')).toBeVisible();
  await expect(ana.getByTestId('guessing-count-p1')).toContainText('3');
  await expect(ana.getByTestId('mission-end')).toBeHidden();
  expect(errors).toEqual([]);
});

// --- Mission 30, "Speed Mission!": the server plays the steps from stored deadlines ----------------

/** The recording's length, and the times of the steps used here (ms). */
const SPEED_END = 702_000;
const STOP_2 = 154_000;
const GO_2 = 178_000;
const STOP_LAST = 556_000;

/** Three experts who each hold the values 7, 8 and 9 and one or two yellow wires. */
const speedStands = () => ({
  p1: [[slot('7'), slot('8'), slot('9'), slot('1.1')]],
  p2: [[slot('7'), slot('8'), slot('9'), slot('2.1')]],
  p3: [[slot('7'), slot('8'), slot('9'), slot('3.1'), slot('4.1')]],
});

/**
 * Mission 30 at `step`: its clock runs, and the next step is due `dueMs` from now (both
 * `timer.leftMs` and `speed.step` are set, as the route's `rebase` starts the clock again).
 */
const speedPosition = (
  step: number,
  open: boolean,
  cards: number[],
  nextAt: number,
  dueMs: number,
  deck: number[] = [8, 9, 7],
  data: Record<string, unknown> = {},
) =>
  position(
    speedStands(),
    { blue: [7, 8, 9], red: 0, yellow: 4 },
    {
      missionData: {
        timer: {
          lengthMs: SPEED_END,
          leftMs: SPEED_END - nextAt + dueMs,
          running: true,
          popup: null,
        },
        speed: { step, open, cards, stops: [], mute: null, ...data },
      },
      missionSecret: { timer: { deadline: null }, speed: { deck } },
    },
  );

test('mission 30: a stop closes the table for everyone, "Go" opens it again', async ({
  browser,
  request,
}, testInfo) => {
  const { pages, code, errors } = await seat(
    browser,
    deviceOptions(testInfo.project.use),
    3,
    'm30',
  );
  const [ana, ben] = pages as [Page, Page, Page];

  // 2:34 is due in 3 seconds: card 7 (none of its wires cut) was not cut, so the detonator advances.
  await setGame(request, code, speedPosition(1, true, [7], STOP_2, 3000));
  for (const page of pages) {
    await expect(page.getByTestId('speed-panel')).toHaveAttribute('data-open', 'true');
    await expect(page.getByTestId('speed-card-7')).toBeVisible();
  }
  await expect(ana.getByTestId('turn-status')).toHaveText('Your turn');
  for (const page of pages) {
    await expect(page.getByTestId('speed-panel')).toHaveAttribute('data-open', 'false');
    await expect(page.getByTestId('speed-state')).toHaveText('Stop');
    await expect(page.getByTestId('speed-last-stop')).toContainText('The detonator advances 1');
  }
  await expect(ana.getByTestId('speed-stopped')).toBeVisible();
  // Nothing may be cut: the cut button is off for the one whose turn it is.
  const button = ana.getByTestId('dual-cut');
  if ((await button.count()) > 0) await expect(button).toBeDisabled();
  await status(ana, 'p2:1:1', 'uncut');

  // "Go" is due in 3 seconds: every board opens, and a Dual Cut goes through.
  await setGame(request, code, speedPosition(2, false, [8], GO_2, 3000, [9, 7]));
  for (const page of pages) {
    await expect(page.getByTestId('speed-state')).toHaveText('Stop');
  }
  for (const page of pages) {
    await expect(page.getByTestId('speed-state')).toHaveText('Go');
  }
  await expect(ana.getByTestId('turn-status')).toHaveText('Your turn');
  await dualCut(ana, 'p2:1:2', 8);
  for (const page of pages) await status(page, 'p2:1:2', 'cut');
  await expect(ben.getByTestId('turn-status')).toHaveText('Your turn');
  expect(errors).toEqual([]);
});

test('mission 30: the three Number cards, then the yellow shot cuts every yellow wire left', async ({
  browser,
  request,
}, testInfo) => {
  const { pages, code, errors } = await seat(
    browser,
    deviceOptions(testInfo.project.use),
    3,
    'm30',
  );
  const [ana, ben, cleo] = pages as [Page, Page, Page];

  // The three cards lie there, the last stop (9:16) is due in 4 seconds.
  await setGame(request, code, speedPosition(8, true, [7, 8, 9], STOP_LAST, 4000, []));
  for (const page of pages) {
    await expect(page.getByTestId('speed-panel')).toHaveAttribute('data-step', 'three');
    for (const value of [7, 8, 9])
      await expect(page.getByTestId(`speed-card-${value}`)).toBeVisible();
  }
  await expect(ana.getByTestId('speed-only')).toContainText('Only wires of 7, 8, 9');
  // Yellow may not be named while the cards lie there.
  const yellow = ana.getByTestId('value-yellow');
  if ((await yellow.count()) > 0) await expect(yellow).toBeDisabled();

  // The stop comes: the shot is Ana's, the others wait.
  for (const page of pages) {
    await expect(page.getByTestId('speed-panel')).toHaveAttribute('data-step', 'shot');
  }
  await expect(ana.getByTestId('cut-yellows-left')).toContainText('4');
  await expect(ana.getByTestId('cut-yellows-confirm')).toBeDisabled();
  for (const page of [ben, cleo]) {
    await expect(page.getByTestId('cut-yellows-waiting')).toContainText('Ana');
    await expect(page.getByTestId('cut-yellows-confirm')).toHaveCount(0);
  }
  const yellows = ['p1:1:4', 'p2:1:4', 'p3:1:4', 'p3:1:5'];
  for (const id of yellows.slice(0, 3)) await ana.getByTestId(`wire-${id}`).click();
  await expect(ana.getByTestId('cut-yellows-confirm')).toBeDisabled();
  await ana.getByTestId(`wire-${yellows[3]}`).click();
  await ana.getByTestId('cut-yellows-confirm').click();

  // All four yellow wires are cut, the cards are gone, the turn passes, the mission goes on.
  for (const page of pages) {
    for (const id of yellows) await status(page, id, 'cut');
    await expect(page.getByTestId('mission-end')).toBeHidden();
  }
  await expect(ben.getByTestId('turn-status')).toHaveText('Your turn');
  expect(errors).toEqual([]);
});

test('mission 30: a wrong yellow shot explodes the bomb with its own line', async ({
  browser,
  request,
}, testInfo) => {
  const { pages, code, errors } = await seat(
    browser,
    deviceOptions(testInfo.project.use),
    3,
    'm30',
  );
  const [ana] = pages as [Page, Page, Page];
  await setGame(request, code, speedPosition(8, true, [7, 8, 9], STOP_LAST, 3000, []));
  await expect(ana.getByTestId('cut-yellows-confirm')).toBeVisible();
  // Three yellow wires and a 7: four wires, but not the yellow ones.
  for (const id of ['p1:1:4', 'p2:1:4', 'p3:1:4', 'p3:1:1']) {
    await ana.getByTestId(`wire-${id}`).click();
  }
  await ana.getByTestId('cut-yellows-confirm').click();
  for (const page of pages) {
    await expect(page.getByTestId('mission-end')).toHaveAttribute('data-result', 'lost');
    await expect(
      page.getByText('The wires named were not exactly the yellow wires left.'),
    ).toBeVisible();
  }
  expect(errors).toEqual([]);
});

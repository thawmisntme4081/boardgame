// Fantastic Factories with three players: a whole basic game through the board's buttons and
// selects, and the end of a game (with a seat taken over) from a prepared position.
import {
  blueprintOf,
  kindOf,
  legalMoves,
  scoreOf,
  type BlueprintId,
  type FactoriesMove,
  type SeatId,
  type TableView,
} from '@factories/rules';
import { expect, test, type Browser, type Page } from '@playwright/test';
import en from '../games/fantastic-factories/client/src/locales/en.json' with { type: 'json' };
import { deviceOptions, setGame } from './helpers';

test.skip(({ isMobile }) => isMobile, 'desktop only until Fantastic Factories 03');

const NAMES = ['Ana', 'Ben', 'Cleo'] as const;

/** A player's page and the newest view the server sent it (read off its WebSocket). */
interface Player {
  page: Page;
  name: string;
  view: TableView | null;
  version: number;
  matchId: string;
  errors: string[];
}

async function newPlayer(
  browser: Browser,
  device: ReturnType<typeof deviceOptions>,
  name: string,
): Promise<Player> {
  const page = await (await browser.newContext(device)).newPage();
  const player: Player = { page, name, view: null, version: -1, matchId: '', errors: [] };
  page.on('pageerror', (error) => player.errors.push(error.message));
  page.on('websocket', (socket) => {
    socket.on('framereceived', ({ payload }) => {
      const text = String(payload);
      if (!text.startsWith('42["match:view"')) return;
      const [, envelope] = JSON.parse(text.slice(2)) as [
        string,
        { matchId: string; version: number; view: TableView },
      ];
      player.view = envelope.view;
      player.version = envelope.version;
      player.matchId = envelope.matchId;
    });
  });
  return player;
}

/** Ana creates a 3-player game; Ben and Cleo join through the invite link. */
async function seatThree(browser: Browser, device: ReturnType<typeof deviceOptions>) {
  const players: Player[] = [];
  for (const name of NAMES) players.push(await newPlayer(browser, device, name));
  const [ana, ...others] = players as [Player, Player, Player];

  await ana.page.goto('/play/fantastic-factories');
  await ana.page.getByLabel('Your name').fill('Ana');
  await ana.page.getByRole('radio', { name: '3' }).click();
  await ana.page.getByRole('button', { name: 'Create a game' }).click();
  await expect(ana.page.getByRole('heading', { name: /Waiting for 2 more/ })).toBeVisible();
  const code = (await ana.page.getByLabel(/^Game code/).textContent())!.trim();

  for (const other of others) {
    await other.page.goto(`/r/${code}`);
    await other.page.getByLabel('Your name').fill(other.name);
    await other.page.getByRole('button', { name: 'Join' }).click();
  }
  for (const { page } of players) {
    await expect(page.getByRole('region', { name: 'Marketplace' })).toBeVisible();
  }
  return { players, code };
}

const region = (page: Page, name: string | RegExp) => page.getByRole('region', { name });
const cardName = (card: BlueprintId) => en.cards[kindOf(card)];
const select = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true });

/** Makes `move` with the board's own controls. */
async function play(page: Page, view: TableView, move: FactoriesMove): Promise<void> {
  const market = () => region(page, 'Marketplace');
  switch (move.type) {
    case 'take-blueprint':
      await market()
        .getByRole('list')
        .first()
        .getByRole('listitem')
        .nth(move.position)
        .getByRole('button')
        .click();
      return;
    case 'refresh-row':
      await market()
        .getByRole('button', { name: `Refresh ${move.row} (1 ${move.pay})` })
        .click();
      return;
    case 'pass':
      await market().getByRole('button', { name: 'Pass' }).click();
      return;
    case 'hire': {
      const row = market().getByRole('list').nth(1).getByRole('listitem').nth(move.position);
      await row.getByRole('combobox', { name: 'Blueprint to discard' }).selectOption(move.discard);
      if (move.opponent) {
        await row
          .getByRole('combobox', { name: 'Opponent who gets the share' })
          .selectOption(move.opponent);
      }
      await row.getByRole('button', { name: /^Hire / }).click();
      return;
    }
    case 'place-hq': {
      const value = view.players[view.you!]!.dice[move.die]!.value;
      await page
        .getByRole('button', {
          name: `${en.places[move.floor]}: Place die ${move.die + 1} (${value})`,
        })
        .click();
      return;
    }
    case 'build':
      await select(page, 'Card to build').selectOption(move.card);
      await select(page, 'Blueprint to discard (same tool)').selectOption(move.discard);
      await page.getByRole('button', { name: 'Build', exact: true }).click();
      return;
    case 'activate': {
      const button = page.getByRole('button', {
        name: `Activate ${cardName(move.card)}`,
        exact: true,
      });
      const row = region(page, 'Your compound').getByRole('listitem').filter({ has: button });
      if (move.option !== undefined) {
        await row.getByRole('combobox', { name: 'Recipe' }).selectOption(String(move.option));
      }
      for (const [i, die] of move.dice.entries()) {
        await row
          .getByRole('combobox', { name: `Die ${i + 1}`, exact: true })
          .selectOption(String(die));
      }
      for (const [i, card] of (move.discard ?? []).entries()) {
        await row.getByRole('combobox', { name: `Discard ${i + 1}` }).selectOption(card);
      }
      await button.click();
      return;
    }
    case 'done':
      // The discard over the limits is filled in by the board (the rules' default).
      await page.getByRole('button', { name: 'Done', exact: true }).click();
      return;
  }
}

/** A player who works towards goods: takes cards, builds them, puts the dice to work. */
function choose(view: TableView, tried: Set<string>): FactoriesMove {
  const moves = legalMoves(view, view.you!);
  const first = (test: (move: FactoriesMove) => boolean) => moves.find(test);
  if (view.phase === 'market') {
    // The other market controls get one try each.
    for (const type of ['refresh-row', 'hire'] as const) {
      const move = first((m) => m.type === type);
      if (move && !tried.has(type)) return move;
    }
    const hand = view.hands[view.you!]!;
    const paired = first(
      (m) =>
        m.type === 'take-blueprint' &&
        hand.some(
          (card) =>
            blueprintOf(card).tool === blueprintOf(view.marketplace.blueprints[m.position]!).tool,
        ),
    );
    return paired ?? first((m) => m.type === 'take-blueprint') ?? moves[0]!;
  }
  const makesGoods = (m: FactoriesMove) =>
    m.type === 'activate' && blueprintOf(m.card).type === 'production';
  const worthBuilding = (m: FactoriesMove) =>
    m.type === 'build' && blueprintOf(m.card).type === 'production';
  return (
    first(makesGoods) ??
    first(worthBuilding) ??
    first((m) => m.type === 'build') ??
    first((m) => m.type === 'activate' && blueprintOf(m.card).type !== 'production') ??
    first((m) => m.type === 'place-hq' && m.floor === 'generate') ??
    first((m) => m.type === 'place-hq' && m.floor === 'mine') ??
    first((m) => m.type === 'place-hq') ??
    first((m) => m.type === 'done')!
  );
}

/** The player to move: the market turn's seat, or the first still working. */
function toMove(players: Player[]): Player {
  const view = players[0]!.view!;
  const seat: SeatId =
    view.phase === 'market' ? view.market!.seat : view.seats.find((s) => !view.players[s]!.done)!;
  return players.find((p) => p.view!.you === seat)!;
}

/** Every page has the view of version `version` (or a later one). */
const synced = (players: Player[], version: number) =>
  expect
    .poll(() => Math.min(...players.map((p) => p.version)), { intervals: [10, 20, 50] })
    .toBeGreaterThanOrEqual(version);

/** One move by whoever is to move; returns it. */
async function step(players: Player[], tried = new Set<string>()): Promise<FactoriesMove> {
  const player = toMove(players);
  const move = choose(player.view!, tried);
  const before = player.version;
  await play(player.page, player.view!, move);
  await synced(players, before + 1);
  tried.add(move.type);
  return move;
}

async function expectScores(players: Player[]) {
  for (const { page, view } of players) {
    const scores = region(page, 'Final scores');
    await expect(scores).toBeVisible();
    for (const [i, seat] of view!.seats.entries()) {
      await expect(scores.getByRole('list')).toContainText(NAMES[i]!);
      await expect(scores.getByRole('list')).toContainText(`${scoreOf(view!, seat)} points`);
    }
  }
}

async function playAgain(players: Player[]) {
  const [ana, ben, cleo] = players.map((p) => p.page) as [Page, Page, Page];
  const matchId = players[0]!.matchId;
  await ana.getByRole('button', { name: 'Play again' }).click();
  await expect(ben.getByText('Ana wants to play again.')).toBeVisible();
  await ben.getByRole('button', { name: 'Play again' }).click();
  await expect(ana.getByText('Waiting for Cleo.')).toBeVisible();
  await cleo.getByRole('button', { name: 'Play again' }).click();
  for (const { page } of players) {
    await expect(page.getByText('Round 1', { exact: true })).toBeVisible();
    await expect(region(page, 'Final scores')).toBeHidden();
  }
  await expect.poll(() => players.every((p) => p.matchId !== matchId)).toBe(true);
}

test('three players finish a basic game from the first turn', async ({ browser }, testInfo) => {
  test.setTimeout(300_000);
  const { players } = await seatThree(browser, deviceOptions(testInfo.project.use));
  const tried = new Set<string>();
  for (let i = 0; i < 1500 && players[0]!.view!.phase !== 'over'; i++) await step(players, tried);

  const view = players[0]!.view!;
  expect(view.phase).toBe('over');
  expect(view.endTriggered).not.toBeNull();
  // Every kind of control was used on the way.
  expect([...tried].sort()).toEqual(
    expect.arrayContaining([
      'activate',
      'build',
      'done',
      'hire',
      'place-hq',
      'refresh-row',
      'take-blueprint',
    ]),
  );
  testInfo.annotations.push({ type: 'rounds', description: String(view.round) });
  await expectScores(players);
  await playAgain(players);
  for (const player of players) expect(player.errors).toEqual([]);
});

test('the last round, with a seat taken over, ends in a shared place', async ({
  browser,
  request,
}, testInfo) => {
  const device = deviceOptions(testInfo.project.use);
  const { players, code } = await seatThree(browser, device);
  const [ana, ben] = players as [Player, Player, Player];

  // The extra round is on; Ana and Ben are level on goods, Cleo behind.
  const player = (goods: number) => ({
    metal: 1,
    energy: 2,
    goods,
    compound: [],
    dice: [],
    done: false,
  });
  const before = ana.version;
  await setGame(request, code, {
    round: 2,
    endTriggered: 1,
    players: { p1: player(12), p2: player(12), p3: player(4) },
  });
  await synced(players, before + 1);
  await expect(ana.page.getByText('This is the last round.')).toBeVisible();
  while (ana.view!.phase === 'market') {
    const turn = toMove(players);
    const version = turn.version;
    await play(turn.page, turn.view!, { type: 'take-blueprint', position: 0 });
    await synced(players, version + 1);
  }

  // Ben leaves in the work phase: the table waits for someone to take the seat.
  await ben.page.getByRole('button', { name: 'Leave' }).click();
  await expect(ana.page.getByText('Players (2 of 3)')).toBeVisible();
  const dee = await newPlayer(browser, device, 'Dee');
  await dee.page.goto(`/r/${code}`);
  await dee.page.getByLabel('Your name').fill('Dee');
  await dee.page.getByRole('button', { name: 'Join' }).click();
  await expect(dee.page.getByRole('region', { name: 'Headquarters' })).toBeVisible();
  players[1] = dee;

  for (const { page } of players) {
    await page.getByRole('button', { name: 'Done', exact: true }).click();
  }
  for (const { page } of players) {
    await expect(
      region(page, 'Final scores').getByText('1. Ana, Dee: 12 points (Shared place)'),
    ).toBeVisible();
    await expect(region(page, 'Final scores').getByText('3. Cleo: 4 points')).toBeVisible();
  }
  await playAgain(players);
});

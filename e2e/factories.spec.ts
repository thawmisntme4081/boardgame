// Fantastic Factories on its board (desktop only): a round of three players from a prepared
// position, a whole basic game, the Training cards, extra dice and waiting contractors through to
// the final scores, the cards that trigger on their own with Black Market, Replicator and the
// Engineer, the end of a game with a seat taken over, and the board's fit on the two
// desktop sizes of the design, every card's text inside its card in each language, and a solo
// game against The Machine from the lobby to its result.
import {
  BLUEPRINT_IDS,
  BLUEPRINT_KINDS,
  blueprintOf,
  CONTRACTOR_KINDS,
  contractorKindOf,
  kindOf,
  legalMoves,
  machineScoreOf,
  scoreOf,
  type BlueprintId,
  type FactoriesMove,
  type SeatId,
  type TableView,
} from '@factories/rules';
import { expect, test, type Browser, type Page } from '@playwright/test';
import en from '../games/fantastic-factories/client/src/locales/en.json' with { type: 'json' };
import fr from '../games/fantastic-factories/client/src/locales/fr.json' with { type: 'json' };
import vi from '../games/fantastic-factories/client/src/locales/vi.json' with { type: 'json' };
import { deviceOptions, setGame } from './helpers';

test.skip(({ isMobile }) => isMobile, 'Fantastic Factories is desktop only');

const NAMES = ['Ana', 'Ben', 'Cleo', 'Dan', 'Eve'] as const;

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

/** Ana creates a game for `count` players; the others join through the invite link. */
async function seat(browser: Browser, device: ReturnType<typeof deviceOptions>, count = 3) {
  const players: Player[] = [];
  for (const name of NAMES.slice(0, count)) players.push(await newPlayer(browser, device, name));
  const [ana, ...others] = players as [Player, ...Player[]];

  await ana.page.goto('/play/fantastic-factories');
  await ana.page.getByLabel('Your name').fill('Ana');
  await ana.page.getByRole('radio', { name: String(count) }).click();
  await ana.page.getByRole('button', { name: 'Create a game' }).click();
  await expect(
    ana.page.getByRole('heading', { name: new RegExp(`Waiting for ${count - 1} more`) }),
  ).toBeVisible();
  const code = (await ana.page.getByLabel(/^Game code/).textContent())!.trim();

  for (const other of others) {
    await other.page.goto(`/r/${code}`);
    await other.page.getByLabel('Your name').fill(other.name);
    await other.page.getByRole('button', { name: 'Join' }).click();
  }
  for (const player of players) {
    await expect(region(player.page, 'Marketplace')).toBeVisible();
    await expect.poll(() => player.view?.you).toBeTruthy();
  }
  return { players, code };
}

const region = (page: Page, name: string | RegExp) => page.getByRole('region', { name });
const cardName = (card: BlueprintId) => en.cards[kindOf(card)];
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const market = (page: Page) => region(page, 'Marketplace');
/** A card of the marketplace: row 0 is the blueprints, row 1 the contractors. */
const space = (page: Page, row: number, position: number) =>
  market(page).getByRole('list').nth(row).getByRole('listitem').nth(position).getByRole('button');
/** A card of the player's hand, by its place (two copies of a card look the same). */
const handCard = (page: Page, view: TableView, card: BlueprintId) =>
  region(page, /^Your hand/)
    .getByRole('listitem')
    .nth(view.hands[view.you!]!.indexOf(card))
    .getByRole('button');
const compoundCard = (page: Page, card: BlueprintId) =>
  region(page, 'Your compound').getByRole('button', {
    name: new RegExp(`^${cardName(card)} · `),
  });
const trayDie = (page: Page, view: TableView, die: number) => {
  const { value, extra } = view.players[view.you!]!.dice[die]!;
  return button(page, `Die ${die + 1}: ${value}${extra ? ' (extra)' : ''}`);
};
/** Picks an extra die's value in the panel and takes it. */
const takeDie = async (page: Page, name: string) => {
  await button(page, name).click();
  await button(page, 'Take die').click();
};
const done = (page: Page) => page.getByRole('button', { name: /^Done/ });

/** Makes `move` with the board's own controls. */
async function play(page: Page, view: TableView, move: FactoriesMove): Promise<void> {
  switch (move.type) {
    case 'take-blueprint':
      await space(page, 0, move.position).click();
      await market(page)
        .getByRole('button', { name: /^Take / })
        .click();
      return;
    case 'refresh-row':
      await button(page, 'New row for 1')
        .nth(move.row === 'blueprints' ? 0 : 1)
        .click();
      await button(page, `Refresh ${move.row} (1 ${move.pay})`).click();
      return;
    case 'pass':
      await button(page, 'Pass').click();
      return;
    case 'hire': {
      const contractor = view.marketplace.contractors[move.position]!;
      await space(page, 1, move.position).click();
      await handCard(page, view, move.discard).click();
      if (move.opponent) {
        const name = NAMES[view.seats.indexOf(move.opponent)]!;
        await page
          .getByRole('group', { name: 'Opponent who gets the share' })
          .getByRole('button', { name })
          .click();
      }
      await button(page, `Hire ${en.contractors[contractorKindOf(contractor)]}`).click();
      return;
    }
    case 'place-hq': {
      const value = view.players[view.you!]!.dice[move.die]!.value;
      await trayDie(page, view, move.die).click();
      await button(page, `${en.places[move.floor]}: Place die ${move.die + 1} (${value})`).click();
      return;
    }
    case 'build':
      await handCard(page, view, move.card).click();
      await handCard(page, view, move.discard).click();
      return;
    case 'choose-dice':
      for (const [i, value] of move.values.entries()) {
        // From "?", "+" steps through 1 to 6.
        for (let n = 0; n < (value ?? 0); n++) {
          await button(page, `Die ${i + 1}: raise value`).click();
        }
      }
      await button(page, 'Set and roll').click();
      return;
    case 'take-extra-die':
      await button(page, 'Take extra die').click();
      await takeDie(page, `Value ${move.value}`);
      return;
    case 'activate': {
      // Replicator: pick the marketplace card first, then fill it as that card.
      const copied = move.copy === undefined ? null : view.marketplace.blueprints[move.copy]!;
      const { power } = blueprintOf(copied ?? move.card);
      /** Opens the card (a copy is already open once its marketplace card is picked). */
      const open = async () => {
        if (!copied) await compoundCard(page, move.card).click();
      };
      if (copied) {
        await compoundCard(page, move.card).click();
        await region(page, 'Pick a card to copy')
          .getByRole('listitem')
          .nth(move.copy!)
          .getByRole('button')
          .click();
      }
      if (power === 'black-market') {
        await trayDie(page, view, move.dice[0]!).click();
        await compoundCard(page, move.card).click();
        await handCard(page, view, move.discard![0]!).click();
        if (move.split) {
          const metal = region(page, 'Your dice and resources').getByRole('group', {
            name: 'Metal',
          });
          const less = button(page, 'Take less metal');
          const picked = async () => Number(await metal.locator('[aria-live]').textContent());
          while ((await picked()) > move.split.metal) await less.click();
        }
        await page.getByRole('button', { name: /^Take \d$/ }).click();
        return;
      }
      if (power === 'flip' || power === 'down' || power === 'up' || power === 'reroll') {
        await open();
        for (const die of move.dice) {
          const target = trayDie(page, view, die);
          if ((await target.getAttribute('aria-pressed')) !== 'true') await target.click();
        }
        const confirms = {
          flip: 'Flip',
          down: '-1',
          up: '+1',
          reroll: `Reroll ${move.dice.length} for 1 energy`,
        };
        await button(page, confirms[power]).click();
        return;
      }
      if (power === 'golem') {
        await open();
        await takeDie(page, `Value ${move.value} for ${move.value} energy`);
        return;
      }
      if (power === 'robot') {
        await open();
        if (copied) await button(page, 'Activate').click();
        return;
      }
      if (power === 'mega-factory') {
        for (const die of move.dice) {
          await trayDie(page, view, die).click();
          await compoundCard(page, move.card).click();
        }
        await takeDie(page, `Value ${move.value}`);
        return;
      }
      const [first, ...more] = move.dice;
      if (first !== undefined) await trayDie(page, view, first).click();
      if (first !== undefined || !copied) await compoundCard(page, move.card).click();
      // A card with nothing else to pick runs at once; otherwise it is filled and confirmed.
      const confirm = button(page, `Activate ${cardName(move.card)}`);
      if (!(await confirm.isVisible())) return;
      for (const die of more) {
        await trayDie(page, view, die).click();
        await compoundCard(page, move.card).click();
      }
      for (const card of move.discard ?? []) await handCard(page, view, card).click();
      if (move.option !== undefined) {
        await page
          .getByRole('group', { name: 'Recipe' })
          .getByRole('button')
          .nth(move.option)
          .click();
      }
      await confirm.click();
      return;
    }
    case 'done':
      await done(page).click();
      // Over the limits, the prompt is filled in with the rules' default.
      if (move.discard) await button(page, 'Discard and finish').click();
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
    first((m) => m.type === 'choose-dice') ??
    first((m) => m.type === 'take-extra-die') ??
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
  if (move.type === 'hire' && player.view!.engineer) await closeEngineer(players);
  tried.add(move.type);
  return move;
}

const engineerBox = (page: Page) => page.getByRole('dialog', { name: /hired the Engineer$/ });

/** Engineer's box opens for everyone, over the board: each player closes it. */
async function closeEngineer(players: Player[]) {
  for (const { page } of players) {
    await engineerBox(page).getByRole('button', { name: 'Close' }).click();
    await expect(engineerBox(page)).toBeHidden();
  }
}

/** No page scroll on either desktop size. */
async function expectFits({ page }: Player, step: string) {
  const usual = page.viewportSize()!;
  for (const size of [
    { width: 1440, height: 840 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(size);
    await page.evaluate(() => document.fonts.ready);
    await expect
      .poll(
        () =>
          page.evaluate(() => ({
            x: document.documentElement.scrollWidth - window.innerWidth,
            y: document.documentElement.scrollHeight - window.innerHeight,
          })),
        { message: `${step} at ${size.width}x${size.height}` },
      )
      .toEqual({ x: 0, y: 0 });
  }
  await page.setViewportSize(usual);
}

async function expectScores(players: Player[]) {
  for (const { page, view } of players) {
    const scores = page.getByRole('dialog', { name: 'Final scores' });
    await expect(scores).toBeVisible();
    for (const [i, id] of view!.seats.entries()) {
      await expect(scores.getByRole('list')).toContainText(NAMES[i]!);
      const score = scoreOf(view!, id);
      await expect(scores.getByRole('list')).toContainText(
        `${score} ${score === 1 ? 'point' : 'points'}`,
      );
    }
  }
}

/** Everyone asks to play again, Ana first; the new game starts once the last one has. */
async function playAgain(players: Player[]) {
  const [ana, ...others] = players.map((p) => p.page) as [Page, ...Page[]];
  const matchId = players[0]!.matchId;
  await ana.getByRole('button', { name: 'Play again' }).click();
  for (const [i, page] of others.entries()) {
    await expect(page.getByText('Ana wants to play again.')).toBeVisible();
    await page.getByRole('button', { name: 'Play again' }).click();
    const waiting = players.slice(i + 2).map((p) => p.name);
    if (waiting.length) {
      await expect(ana.getByText(`Waiting for ${waiting.join(', ')}.`)).toBeVisible();
    }
  }
  for (const { page } of players) {
    await expect(page.getByText('Round 1', { exact: true })).toBeVisible();
    await expect(page.getByRole('dialog')).toBeHidden();
  }
  await expect.poll(() => players.every((p) => p.matchId !== matchId)).toBe(true);
}

test('three players play a round from a prepared position', async ({
  browser,
  request,
}, testInfo) => {
  const { players, code } = await seat(browser, deviceOptions(testInfo.project.use));
  const [ana, ben, cleo] = players as [Player, Player, Player];
  /** `player` makes `move`; everyone gets the new view. */
  const move = async (player: Player, next: FactoriesMove) => {
    const before = player.version;
    await play(player.page, player.view!, next);
    await synced(players, before + 1);
  };
  const me = (player: Player) => player.view!.players[player.view!.you!]!;
  const opponent = (page: Page, name: string) =>
    region(page, 'Players').getByRole('listitem', { name, exact: true });

  const player = (metal: number, energy: number, compound: BlueprintId[]) => ({
    metal,
    energy,
    goods: 0,
    compound: compound.map((card) => ({ card, activated: false })),
    dice: [],
    done: false,
  });
  let before = ana.version;
  await setGame(request, code, {
    phase: 'market',
    round: 3,
    firstPlayer: 'p1',
    market: { seat: 'p1', played: 0, refreshed: false },
    tools: ['blue', 'green', 'orange', 'pink'],
    marketplace: {
      blueprints: ['biolab-1', 'obelisk-1', 'gymnasium-1', 'warehouse-1'],
      contractors: ['miner-1', 'investor-1', 'electrician-1', 'architect-1'],
    },
    hands: {
      p1: ['foundry-1', 'black-market-1', 'dojo-2', 'obelisk-2'],
      p2: ['fulfillment-center-1', 'laboratory-1'],
      p3: ['beacon-1', 'beacon-2'],
    },
    blueprintDiscard: [],
    contractorDiscard: [],
    players: {
      p1: player(1, 2, ['power-plant-1', 'harvester-1']),
      p2: player(8, 3, ['incinerator-1']),
      p3: player(1, 2, []),
    },
  });
  await synced(players, before + 1);
  await expect(ana.page.getByText('Round 3', { exact: true })).toBeVisible();

  // Market: take, hire with a share for an opponent, refresh then take.
  await move(ana, { type: 'take-blueprint', position: 1 });
  expect(ana.view!.hands.p1).toContain('obelisk-1');
  await expect(ben.page.getByText(/^Your turn: take one blueprint/)).toBeVisible();
  await move(ben, {
    type: 'hire',
    position: 0,
    discard: 'fulfillment-center-1',
    opponent: 'p3',
  });
  expect(me(ben).metal).toBe(11);
  await expect(opponent(ana.page, 'Ben')).toContainText('Hired');
  await move(cleo, { type: 'refresh-row', row: 'contractors', pay: 'energy' });
  expect(cleo.view!.marketplace.contractors).not.toContain('investor-1');
  await move(cleo, { type: 'take-blueprint', position: 0 });
  expect(cleo.view!.phase).toBe('work');
  for (const { page } of players) await expect(region(page, 'Headquarters')).toBeVisible();

  // Known dice for the work phase.
  const withDice = (who: Player, values: number[]) => ({
    ...me(who),
    dice: values.map((value) => ({ value, place: null })),
  });
  before = ana.version;
  await setGame(request, code, {
    players: {
      p1: withDice(ana, [4, 4, 5, 2]),
      p2: withDice(ben, [1, 2, 3, 6]),
      p3: withDice(cleo, [3, 3, 1, 1]),
    },
  });
  await synced(players, before + 1);

  // Ana: the Headquarters, a two-dice card with a choice, a one-die card, a building.
  await move(ana, { type: 'place-hq', die: 3, floor: 'generate' });
  expect(me(ana).energy).toBe(4);
  await expect(region(ana.page, 'Your dice and resources')).toContainText('You gained 2 energy.');
  await move(ana, { type: 'activate', card: 'harvester-1', dice: [0, 1], option: 0 });
  expect(me(ana).metal).toBe(5);
  await expect(compoundCard(ana.page, 'harvester-1')).toBeDisabled();
  await move(ana, { type: 'activate', card: 'power-plant-1', dice: [2] });
  expect(me(ana).energy).toBe(9);
  await move(ana, { type: 'build', card: 'dojo-2', discard: 'foundry-1' });
  await expect(region(ana.page, 'Your compound')).toContainText('3 of 10 built');
  await expect(opponent(ben.page, 'Ana')).toContainText('3 of 10 built');
  await move(ana, { type: 'done' });
  await expect(button(ana.page, 'Waiting')).toBeDisabled();
  await expect(opponent(ben.page, 'Ana')).toContainText('Done');

  // Ben: a discard from the hand, then over the limits at "Done".
  await move(ben, {
    type: 'activate',
    card: 'incinerator-1',
    dice: [],
    discard: ['laboratory-1'],
  });
  expect([me(ben).metal, me(ben).energy]).toEqual([10, 9]);
  await move(ben, { type: 'done', discard: { metal: 4, energy: 3 } });

  // Cleo: a matching pair, then "Done" with two dice left.
  await move(cleo, { type: 'place-hq', die: 0, floor: 'generate' });
  await move(cleo, { type: 'place-hq', die: 1, floor: 'generate' });
  await expect(region(cleo.page, 'Headquarters')).toContainText('Match +1');
  await expect(done(cleo.page)).toHaveText('Done, leave 2 dice');
  await move(cleo, { type: 'done' });

  // The next round: the next player starts, and the card is fresh again.
  for (const { page } of players) {
    await expect(page.getByText('Round 4', { exact: true })).toBeVisible();
  }
  await expect(ana.page.getByText('Ben is choosing a card.')).toBeVisible();
  expect(ana.view!.players.p1!.compound.every((card) => !card.activated)).toBe(true);
  expect(me(ben).metal + me(ben).energy).toBe(12);
  for (const { errors } of players) expect(errors).toEqual([]);
});

test('three players finish a basic game from the first turn', async ({ browser }, testInfo) => {
  test.setTimeout(300_000);
  const { players } = await seat(browser, deviceOptions(testInfo.project.use));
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

test('every Training and extra-die card and the three contractors, to the final scores', async ({
  browser,
  request,
}, testInfo) => {
  test.setTimeout(120_000);
  const { players, code } = await seat(browser, deviceOptions(testInfo.project.use));
  const [ana, ben, cleo] = players as [Player, Player, Player];
  const move = async (player: Player, next: FactoriesMove) => {
    const before = player.version;
    await play(player.page, player.view!, next);
    await synced(players, before + 1);
  };
  const me = (player: Player) => player.view!.players[player.view!.you!]!;
  const values = (player: Player) => me(player).dice.map((die) => die.value);
  const activate = (card: BlueprintId, dice: number[] = [], value?: number): FactoriesMove => ({
    type: 'activate',
    card,
    dice,
    ...(value !== undefined && { value }),
  });
  const opponent = (page: Page, name: string) =>
    region(page, 'Players').getByRole('listitem', { name, exact: true });
  // Every card of the phase in a compound, the three contractors in the row, and Ana two goods
  // short of the end.
  const player = (goods: number, energy: number, compound: BlueprintId[]) => ({
    metal: 2,
    energy,
    goods,
    compound: compound.map((card) => ({ card, activated: false })),
    dice: [],
    done: false,
  });
  const hands: Record<'p1' | 'p2' | 'p3', BlueprintId[]> = {
    p1: ['warehouse-1'],
    p2: ['laboratory-1'],
    p3: ['biolab-1'],
  };
  const compounds: Record<'p1' | 'p2', BlueprintId[]> = {
    p1: [
      'dojo-1',
      'fitness-center-1',
      'gymnasium-1',
      'temp-agency-1',
      'golem-1',
      'robot-1',
      'mega-factory-1',
    ],
    p2: ['temp-agency-2'],
  };
  const row: BlueprintId[] = ['obelisk-1', 'obelisk-2', 'beacon-1', 'beacon-2'];
  const used = [...Object.values(hands), ...Object.values(compounds), row].flat();
  const before = ana.version;
  await setGame(request, code, {
    phase: 'market',
    round: 3,
    firstPlayer: 'p1',
    market: { seat: 'p1', played: 0, refreshed: false },
    tools: ['blue', 'green', 'orange', 'pink'],
    marketplace: {
      blueprints: row,
      contractors: ['foreman-1', 'hired-hands-1', 'specialist-1', 'miner-1'],
    },
    hands,
    blueprintDeck: BLUEPRINT_IDS.filter((card) => !used.includes(card)),
    blueprintDiscard: [],
    contractorDeck: ['miner-2', 'architect-1', 'architect-2', 'investor-1'],
    contractorDiscard: [],
    players: {
      p1: player(10, 14, compounds.p1),
      p2: player(0, 6, compounds.p2),
      p3: player(0, 2, []),
    },
  });
  await synced(players, before + 1);

  // Market: each hires one of the three; the waiting effect shows to everyone.
  await move(ana, { type: 'hire', position: 0, discard: 'warehouse-1' });
  const foreman = 'Foreman: chooses dice next work';
  await expect(ana.page.getByText(foreman)).toBeVisible();
  await expect(opponent(ben.page, 'Ana')).toContainText(foreman);
  await move(ben, { type: 'hire', position: 1, discard: 'laboratory-1' });
  await expect(opponent(ana.page, 'Ben')).toContainText('Hired Hands: +2 dice next work');
  await move(cleo, { type: 'hire', position: 2, discard: 'biolab-1' });

  // Work: Ana has no dice yet, Ben two white ones, Cleo a Specialist waiting.
  for (const { page } of players) await expect(region(page, 'Headquarters')).toBeVisible();
  expect(me(ana).dice).toEqual([]);
  expect(me(ben).dice.map((die) => Boolean(die.extra))).toEqual([
    false,
    false,
    false,
    false,
    true,
    true,
  ]);
  await expect(ben.page.getByRole('button', { name: /\(extra\)$/ })).toHaveCount(2);
  await expect(ana.page.getByText(/Hired Hands:/)).toBeHidden();
  await expect(opponent(ben.page, 'Ana')).toContainText('Foreman: choosing dice');
  await expect(opponent(ben.page, 'Cleo')).toContainText('Specialist: extra die to take');
  await expectFits(ben, 'six dice in the tray');
  await expectFits(ana, 'Foreman');

  await expect(done(ana.page)).toBeHidden();
  await move(ana, { type: 'choose-dice', values: [3, 3, 3, 2] });
  expect(values(ana)).toEqual([3, 3, 3, 2]);
  await expect(ana.page.getByText(/Foreman:/)).toBeHidden();

  // Mega Factory: three matching dice, 2 goods (the end is triggered) and a die of any value.
  await move(ana, activate('mega-factory-1', [0, 1, 2], 6));
  expect(me(ana).goods).toBe(12);
  expect(me(ana).dice[4]).toEqual({ value: 6, place: null, extra: true });
  await expect(compoundCard(ana.page, 'mega-factory-1')).toBeDisabled();

  // Dojo: the strip says what happens before it is confirmed, and can be canceled.
  await compoundCard(ana.page, 'dojo-1').click();
  await trayDie(ana.page, ana.view!, 3).click();
  await expect(ana.page.getByText('Dojo: flip 2 to 5 for 1 energy')).toBeVisible();
  await expectFits(ana, 'Dojo');
  await button(ana.page, 'Cancel').click();
  await expect(button(ana.page, 'Flip')).toBeHidden();
  expect(values(ana)[3]).toBe(2);

  await move(ana, activate('dojo-1', [3]));
  expect(values(ana)[3]).toBe(5);
  await expect(compoundCard(ana.page, 'dojo-1')).toBeDisabled();
  await move(ana, activate('fitness-center-1', [3]));
  expect(values(ana)[3]).toBe(4);
  await move(ana, activate('gymnasium-1', [3]));
  expect(values(ana)[3]).toBe(5);

  await compoundCard(ana.page, 'golem-1').click();
  await expect(button(ana.page, 'Value 6 for 6 energy')).toBeVisible();
  await expectFits(ana, 'Golem');
  await button(ana.page, 'Cancel').click();
  await move(ana, activate('golem-1', [], 6));
  expect(me(ana).dice[5]).toEqual({ value: 6, place: null, extra: true });
  await move(ana, activate('robot-1'));
  expect(me(ana).dice[6]).toMatchObject({ extra: true });
  expect(me(ana).metal).toBe(1);

  // Temp Agency rerolls a die of her own and a white one for 1 energy in all.
  const energy = me(ana).energy;
  await move(ana, activate('temp-agency-1', [3, 4]));
  expect(me(ana).energy).toBe(energy - 1);
  expect(me(ana).compound.every((card) => card.activated)).toBe(true);
  await expectFits(ana, 'every card used');
  await move(ana, { type: 'place-hq', die: 5, floor: 'mine' });

  await move(ben, activate('temp-agency-2', [4, 5]));
  await move(cleo, { type: 'take-extra-die', value: 4 });
  expect(me(cleo).dice[4]).toEqual({ value: 4, place: null, extra: true });
  await expect(cleo.page.getByText(/Specialist:/)).toBeHidden();
  await move(cleo, { type: 'place-hq', die: 4, floor: 'mine' });

  for (const who of players) await move(who, { type: 'done' });

  // The extra round: white dice and waiting effects are gone.
  for (const { page } of players) {
    await expect(page.getByText('This is the last round.')).toBeVisible();
  }
  for (const seatId of ana.view!.seats) {
    expect(ana.view!.players[seatId]!.dice).toEqual([]);
    expect(ana.view!.players[seatId]!.waiting).toBeUndefined();
  }
  while (ana.view!.phase === 'market') {
    await move(toMove(players), { type: 'take-blueprint', position: 0 });
  }
  for (const who of players) {
    expect(me(who).dice).toHaveLength(4);
    expect(me(who).dice.some((die) => die.extra)).toBe(false);
  }
  for (const who of players) await move(who, { type: 'done' });
  expect(ana.view!.phase).toBe('over');
  await expectScores(players);
  for (const { errors } of players) expect(errors).toEqual([]);
});

test('the Engineer, the triggers, Replicator and Black Market, to the final scores', async ({
  browser,
  request,
}, testInfo) => {
  test.setTimeout(120_000);
  const { players, code } = await seat(browser, deviceOptions(testInfo.project.use));
  const [ana, ben, cleo] = players as [Player, Player, Player];
  const move = async (player: Player, next: FactoriesMove) => {
    const before = player.version;
    await play(player.page, player.view!, next);
    await synced(players, before + 1);
  };
  const me = (player: Player) => player.view!.players[player.view!.you!]!;
  const opponent = (page: Page, name: string) =>
    region(page, 'Players').getByRole('listitem', { name, exact: true });

  const player = (goods: number, energy: number, compound: BlueprintId[]) => ({
    metal: 2,
    energy,
    goods,
    compound: compound.map((card) => ({ card, activated: false })),
    dice: [],
    done: false,
  });
  const hands: Record<'p1' | 'p2' | 'p3', BlueprintId[]> = {
    p1: ['warehouse-1', 'beacon-1'],
    p2: ['biolab-1', 'dojo-1'],
    p3: ['harvester-1'],
  };
  const compounds: Record<'p1' | 'p2', BlueprintId[]> = {
    p1: ['foundry-1', 'replicator-1', 'black-market-1', 'laboratory-1', 'solar-array-1'],
    p2: ['scrap-yard-1'],
  };
  const row: BlueprintId[] = ['biolab-2', 'obelisk-3', 'laboratory-2', 'harvester-2'];
  // The Engineer reveals a second Foundry (already built), then an Obelisk.
  const top: BlueprintId[] = ['foundry-2', 'obelisk-1'];
  const used = [...Object.values(hands), ...Object.values(compounds), row, top].flat();
  const before = ana.version;
  await setGame(request, code, {
    phase: 'market',
    round: 3,
    firstPlayer: 'p1',
    market: { seat: 'p1', played: 0, refreshed: false },
    tools: ['blue', 'green', 'orange', 'pink'],
    marketplace: {
      blueprints: row,
      contractors: ['engineer-1', 'miner-1', 'investor-1', 'architect-1'],
    },
    hands,
    blueprintDeck: [...top, ...BLUEPRINT_IDS.filter((card) => !used.includes(card))],
    blueprintDiscard: [],
    contractorDiscard: [],
    players: {
      p1: player(11, 8, compounds.p1),
      p2: player(0, 6, compounds.p2),
      p3: player(0, 2, []),
    },
  });
  await synced(players, before + 1);

  // The Engineer: the reveals are shown to everyone, and the build fires Solar Array.
  await move(ana, { type: 'hire', position: 0, discard: 'warehouse-1' });
  for (const { page } of players) {
    const box = engineerBox(page);
    await expect(box.getByRole('listitem')).toHaveCount(2);
    await expect(box.getByRole('listitem').first()).toContainText('Already built');
    await expect(box.getByRole('listitem').last()).toContainText('Built for free');
  }
  await expect(ana.page.getByText('Solar Array gave you 2 energy.')).toBeVisible();
  await expect(ben.page.getByText('Solar Array gave Ana 2 energy.')).toBeVisible();
  await closeEngineer(players);
  expect(me(ana).compound.map((built) => built.card)).toContain('obelisk-1');
  expect(me(ana).energy).toBe(6);
  await expect(compoundCard(ana.page, 'solar-array-1')).toContainText('+2');

  await move(ben, { type: 'take-blueprint', position: 1 });
  await move(cleo, { type: 'take-blueprint', position: 1 });
  for (const { page } of players) await expect(region(page, 'Headquarters')).toBeVisible();
  const withDice = (who: Player, values: number[]) => ({
    ...me(who),
    dice: values.map((value) => ({ value, place: null })),
  });
  let version = ana.version;
  await setGame(request, code, {
    players: {
      p1: withDice(ana, [1, 3, 5, 6]),
      p2: withDice(ben, [2, 2, 4, 4]),
      p3: withDice(cleo, [3, 3, 1, 1]),
    },
  });
  await synced(players, version + 1);

  // Replicator: what cannot be copied is dimmed; the pick can be canceled.
  await compoundCard(ana.page, 'replicator-1').click();
  const copyRow = region(ana.page, 'Pick a card to copy');
  await expect(copyRow).toContainText('Pick a card to copy for 1 energy.');
  await expect(copyRow.getByRole('listitem').nth(2).getByRole('button')).toBeDisabled();
  await copyRow.getByRole('button', { name: 'Cancel' }).click();
  await expect(copyRow).toBeHidden();

  // A copied Biolab: a good (the end is triggered), and Laboratory draws.
  const cards = ana.view!.hands.p1!.length;
  await move(ana, { type: 'activate', card: 'replicator-1', dice: [0], copy: 0 });
  expect(me(ana).goods).toBe(12);
  expect(me(ana).energy).toBe(4);
  expect(ana.view!.hands.p1).toHaveLength(cards + 1);
  const drawn = ana.view!.laboratoryDraw!;
  await expect(handCard(ana.page, ana.view!, drawn)).toHaveAccessibleName(/\. New$/);
  await expect(compoundCard(ana.page, 'laboratory-1')).toContainText('Drew a card');
  await expect(compoundCard(ana.page, 'replicator-1')).toHaveAccessibleName(/Copied Biolab\./);
  await expect(compoundCard(ana.page, 'replicator-1')).toBeDisabled();
  expect(ben.view!.laboratoryDraw).toBeUndefined();
  expect(JSON.stringify(ben.view)).not.toContain(`"${drawn}"`);
  // The others see what it copied on the building's full card.
  await opponent(ben.page, 'Ana')
    .getByRole('button', { name: /Replicator/ })
    .hover();
  await expect(opponent(ben.page, 'Ana')).toContainText('Copied Biolab');

  // Black Market: a die and the Beacon, its 4 split by hand.
  await trayDie(ana.page, ana.view!, 2).click();
  await compoundCard(ana.page, 'black-market-1').click();
  await handCard(ana.page, ana.view!, 'beacon-1').click();
  await expect(ana.page.getByText(/^Beacon costs .*: take 4 of 6\./)).toBeVisible();
  await expectFits(ana, 'Black Market split');
  await button(ana.page, 'Take less metal').click();
  version = ana.version;
  await button(ana.page, 'Take 4').click();
  await synced(players, version + 1);
  expect([me(ana).metal, me(ana).energy]).toEqual([3, 7]);
  expect(ana.view!.blueprintDiscard).toContain('beacon-1');
  await expect(compoundCard(ana.page, 'black-market-1')).toBeDisabled();

  // Ben builds: Scrap Yard gives 1 metal.
  const metal = me(ben).metal;
  await move(ben, { type: 'build', card: 'biolab-1', discard: 'dojo-1' });
  expect(me(ben).metal).toBe(metal - 1 + 1);
  await expect(compoundCard(ben.page, 'scrap-yard-1')).toContainText('+1');

  // The round ends, the triggers are fresh again, and the last round leads to the scores.
  for (const who of players) await move(who, { type: 'done' });
  for (const { page } of players) {
    await expect(page.getByText('This is the last round.')).toBeVisible();
  }
  expect(me(ben).compound.every((card) => !card.activated)).toBe(true);
  expect(ana.view!.engineer).toBeUndefined();
  expect(ana.view!.laboratoryDraw).toBeUndefined();
  while (ana.view!.phase === 'market') {
    await move(toMove(players), { type: 'take-blueprint', position: 0 });
  }
  for (const who of players) await move(who, { type: 'done' });
  expect(ana.view!.phase).toBe('over');
  await expectScores(players);
  for (const { errors } of players) expect(errors).toEqual([]);
});

test('the last round, with a seat taken over, ends in a shared place', async ({
  browser,
  request,
}, testInfo) => {
  const device = deviceOptions(testInfo.project.use);
  const { players, code } = await seat(browser, device);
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
  await button(ben.page, 'Leave').click();
  await ben.page.getByRole('dialog').getByRole('button', { name: 'Leave' }).click();
  await expect(ana.page.getByText('Players (2 of 3)')).toBeVisible();
  const dee = await newPlayer(browser, device, 'Dee');
  await dee.page.goto(`/r/${code}`);
  await dee.page.getByLabel('Your name').fill('Dee');
  await dee.page.getByRole('button', { name: 'Join' }).click();
  await expect(region(dee.page, 'Headquarters')).toBeVisible();
  players[1] = dee;

  for (const { page } of players) await done(page).click();
  for (const { page } of players) {
    const scores = page.getByRole('dialog', { name: 'Final scores' });
    const lines = scores.getByRole('listitem');
    await expect(lines.nth(0)).toContainText('1.Ana12 points');
    await expect(lines.nth(1)).toContainText('1.Dee12 points');
    await expect(lines.nth(1)).toContainText('Shared place');
    await expect(lines.nth(2)).toContainText('3.Cleo4 points');
  }
  await playAgain(players);
});

for (const count of [2, 5]) {
  test(`a game of ${count} players ends from the last round and is played again`, async ({
    browser,
    request,
  }, testInfo) => {
    const { players, code } = await seat(browser, deviceOptions(testInfo.project.use), count);
    const ana = players[0]!;
    const seats = ana.view!.seats;

    // The extra round is on: one market turn each, then "Done".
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
      players: Object.fromEntries(seats.map((id, i) => [id, player(12 - i)])),
    });
    await synced(players, before + 1);
    while (ana.view!.phase === 'market') await step(players);
    for (const who of players) {
      const version = who.version;
      await done(who.page).click();
      await synced(players, version + 1);
    }
    expect(ana.view!.phase).toBe('over');
    await expectScores(players);

    // Of five, the last one leaves: the others keep the scores, with the name, and play on.
    const staying = count > 2 ? players.slice(0, -1) : players;
    if (count > 2) {
      const gone = players.at(-1)!;
      await gone.page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
      await button(gone.page, 'Leave').click();
      await gone.page.getByRole('dialog').getByRole('button', { name: 'Leave' }).click();
      for (const { page } of staying) {
        await expect(page.getByText(`${gone.name} left the game.`)).toBeVisible();
        await expect(page.getByRole('dialog', { name: 'Final scores' })).toContainText(gone.name);
      }
    }
    await playAgain(staying);
    for (const who of staying) expect(who.view!.seats).toEqual(seats.slice(0, staying.length));
    for (const { errors } of players) expect(errors).toEqual([]);
  });
}

test('the board of five players fits both desktop sizes without scrolling', async ({
  browser,
  request,
}, testInfo) => {
  const { players, code } = await seat(browser, deviceOptions(testInfo.project.use), 5);
  const ana = players[0]!;

  // A full table: ten cards in hand, a wide compound, a full row in each opponent's box.
  const kinds = [...new Map(BLUEPRINT_IDS.map((card) => [kindOf(card), card])).values()];
  const compound = kinds.slice(0, 9).map((card) => ({ card, activated: false }));
  const full = { metal: 5, energy: 6, goods: 3, compound, dice: [], done: false };
  const before = ana.version;
  await setGame(request, code, {
    hands: { p1: kinds.slice(9, 19), p2: [], p3: [], p4: [], p5: [] },
    players: { p1: full, p2: full, p3: full, p4: full, p5: full },
  });
  await synced(players, before + 1);

  const overflow = () =>
    ana.page.evaluate(() => ({
      x: document.documentElement.scrollWidth - window.innerWidth,
      y: document.documentElement.scrollHeight - window.innerHeight,
    }));
  const expectFits = async () => {
    for (const size of [
      { width: 1440, height: 840 },
      { width: 1280, height: 800 },
    ]) {
      await ana.page.setViewportSize(size);
      await ana.page.evaluate(() => document.fonts.ready);
      await expect.poll(overflow, { message: `${size.width}x${size.height}` }).toEqual({
        x: 0,
        y: 0,
      });
    }
  };
  await expectFits();

  while (ana.view!.phase === 'market') {
    const turn = toMove(players);
    const version = turn.version;
    await play(turn.page, turn.view!, { type: 'take-blueprint', position: 0 });
    await synced(players, version + 1);
  }
  // Ana holds eleven cards now: back to ten.
  const next = ana.version;
  await setGame(request, code, {
    hands: { p1: kinds.slice(9, 19), p2: [], p3: [], p4: [], p5: [] },
  });
  await synced(players, next + 1);
  await expect(region(ana.page, 'Headquarters')).toBeVisible();
  await expectFits();
});

/**
 * What is cut off on the page: anything of a drawn card outside its own part of the card (header,
 * picture, text), a cut-off footer, an opponent's building box or the top bar's status line.
 * Returns how many cards were measured too.
 */
const clipped = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const label = (element: Element) => (element.textContent ?? '').slice(0, 60);
    const cards = document.querySelectorAll('[class*="h-[14.6em]"], [class*="h-[9.2em]"]');
    for (const card of cards) {
      for (const part of card.children) {
        const box = part.getBoundingClientRect();
        for (const element of part.querySelectorAll('span, p, div')) {
          if (element.closest('.sr-only')) continue;
          const rect = element.getBoundingClientRect();
          const out = Math.max(
            box.left - rect.left,
            box.top - rect.top,
            rect.right - box.right,
            rect.bottom - box.bottom,
          );
          if (out > 1) found.push(`card ${label(card)}: "${label(element)}" by ${out}px`);
        }
      }
    }
    // The footer of a built card truncates; the players' boxes and the status line clip.
    const boxes = document.querySelectorAll(
      '[class*="h-[1.75em]"] > span, [role="status"], li button[class*="overflow-hidden"]',
    );
    for (const box of boxes) {
      if (box.scrollWidth > box.clientWidth + 1 || box.scrollHeight > box.clientHeight + 1) {
        found.push(`box "${label(box)}"`);
      }
    }
    return { cards: cards.length, found };
  });

for (const [language, texts] of [
  ['en', en],
  ['vi', vi],
  ['fr', fr],
] as const) {
  test(`every card's text fits, and the page too, in ${language}`, async ({
    browser,
    request,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { players, code } = await seat(browser, deviceOptions(testInfo.project.use), 5);
    const ana = players[0]!;
    await ana.page.evaluate((code) => localStorage.setItem('sky-team-language', code), language);
    await ana.page.reload();
    await expect(ana.page.locator('html')).toHaveAttribute('lang', language);
    await expect(region(ana.page, texts.market.title)).toBeVisible();

    const patch = async (data: Record<string, unknown>) => {
      const before = ana.version;
      await setGame(request, code, data);
      await expect.poll(() => ana.version).toBeGreaterThan(before);
    };
    const expectNothingCut = async (step: string, atLeast: number) => {
      for (const size of [
        { width: 1440, height: 840 },
        { width: 1280, height: 800 },
      ]) {
        await ana.page.setViewportSize(size);
        await ana.page.evaluate(() => document.fonts.ready);
        const message = `${step} at ${size.width}x${size.height}`;
        await expect.poll(async () => (await clipped(ana.page)).found, { message }).toEqual([]);
        expect((await clipped(ana.page)).cards, message).toBeGreaterThanOrEqual(atLeast);
        expect(
          await ana.page.evaluate(() => [
            document.documentElement.scrollWidth - window.innerWidth,
            document.documentElement.scrollHeight - window.innerHeight,
          ]),
          message,
        ).toEqual([0, 0]);
      }
    };

    const blueprints = BLUEPRINT_KINDS.map((kind) => `${kind}-1` as BlueprintId);
    const contractors = CONTRACTOR_KINDS.map((kind) => `${kind}-1`);
    const person = (compound: BlueprintId[], dice: number[] = []) => ({
      metal: 5,
      energy: 6,
      goods: 3,
      compound: compound.map((card) => ({ card, activated: false })),
      dice: dice.map((value) => ({ value, place: null })),
      done: false,
    });
    const table = (compound: BlueprintId[], dice?: number[]) => ({
      p1: person(compound, dice),
      p2: person(compound),
      p3: person(compound),
      p4: person(compound),
      p5: person(compound),
    });

    // Market: all 32 blueprints pass through the hand, all 8 contractors through the row.
    for (let i = 0; i < 4; i++) {
      const from = Math.min(i * 10, blueprints.length - 10);
      await patch({
        phase: 'market',
        round: 3,
        market: { seat: 'p1', played: 0, refreshed: false },
        marketplace: {
          blueprints: blueprints.slice((from + 10) % 28, ((from + 10) % 28) + 4),
          contractors: contractors.slice((i % 2) * 4, (i % 2) * 4 + 4),
        },
        hands: { p1: blueprints.slice(from, from + 10), p2: [], p3: [], p4: [], p5: [] },
        players: table(blueprints.slice(from, from + 9)),
      });
      await expectNothingCut(`market, cards from ${from}`, 18);
    }

    // Work: the same cards built, with dice to put on them.
    for (let i = 0; i < 4; i++) {
      const from = Math.min(i * 9, blueprints.length - 9);
      await patch({
        phase: 'work',
        market: null,
        hands: { p1: blueprints.slice(0, 4), p2: [], p3: [], p4: [], p5: [] },
        players: table(blueprints.slice(from, from + 9), [2, 3, 3, 5]),
      });
      await expect(region(ana.page, texts.compound.title)).toBeVisible();
      await expectNothingCut(`work, cards from ${from}`, 9);
    }
    expect(ana.errors).toEqual([]);
  });
}

/** Ana creates a solo game against The Machine at `difficulty`; the board is there at once. */
async function soloSeat(
  browser: Browser,
  device: ReturnType<typeof deviceOptions>,
  difficulty: string,
) {
  const ana = await newPlayer(browser, device, 'Ana');
  await ana.page.goto('/play/fantastic-factories');
  await ana.page.getByLabel('Your name').fill('Ana');
  await ana.page.getByRole('radio', { name: 'The Machine (solo)' }).click();
  await expect(ana.page.getByRole('radiogroup', { name: 'Players' })).toBeHidden();
  await ana.page.getByRole('radio', { name: difficulty, exact: true }).click();
  await ana.page.getByRole('button', { name: 'Create a game' }).click();
  // No waiting room: the game is dealt as soon as its creator sits.
  await expect(region(ana.page, 'Marketplace')).toBeVisible();
  await expect.poll(() => ana.view?.you).toBe('p1');
  return ana;
}

const machineBox = (page: Page) =>
  region(page, 'Players').getByRole('listitem', { name: 'The Machine', exact: true });

test('a solo game starts at once at each difficulty, with that many cards for The Machine', async ({
  browser,
}, testInfo) => {
  const cards = { Easy: 2, Medium: 3, Hard: 4, Insane: 5 };
  for (const [difficulty, count] of Object.entries(cards)) {
    const ana = await soloSeat(browser, deviceOptions(testInfo.project.use), difficulty);
    await expect(machineBox(ana.page)).toContainText(difficulty);
    await expect(machineBox(ana.page)).toContainText(`${count} cards`);
    await expect(machineBox(ana.page)).toContainText('It plays after your work phase.');
    expect(ana.view!.machine!.difficulty).toBe(difficulty.toLowerCase());
    expect(ana.view!.machine!.compound).toHaveLength(count);
    // None of its start cards is a Monument.
    expect(ana.view!.machine!.compound.every((card) => blueprintOf(card).type !== 'monument')).toBe(
      true,
    );
    expect(ana.view!.seats).toEqual(['p1']);
    await expect(ana.page.getByText(/^First player/)).toBeHidden();
    expect(ana.errors).toEqual([]);
  }
});

test('one player plays a whole game against The Machine, to a result', async ({
  browser,
}, testInfo) => {
  test.setTimeout(300_000);
  const ana = await soloSeat(browser, deviceOptions(testInfo.project.use), 'Medium');
  const players = [ana];
  const tried = new Set<string>();
  let turns = 0;
  let white = false;
  // Read afresh each time: the page's view changes as moves are made.
  const phase = () => ana.view!.phase;
  for (let i = 0; i < 1500 && phase() !== 'over'; i++) {
    const round = ana.view!.round;
    // The player's dice are white in a solo game (The Machine has the colored ones).
    if (!white && phase() === 'work') {
      white = true;
      const dice = ana.page.getByRole('list', { name: 'Your dice' }).getByRole('img');
      await expect(dice.first()).toBeVisible();
      for (const die of await dice.all()) await expect(die).toHaveAccessibleName(/^White die/);
    }
    const move = await step(players, tried);
    if (move.type !== 'done') continue;
    // The server plays The Machine itself: the next round (or the end) follows, with no click.
    await expect
      .poll(() => phase() === 'over' || ana.view!.round > round, { timeout: 15_000 })
      .toBe(true);
    turns++;
    const { machine } = ana.view!;
    expect(machine!.dice.map((die) => die.color)).toEqual([
      'red',
      'blue',
      'purple',
      'yellow',
      'green',
    ]);
    expect(machine!.last!.round).toBe(round);
    if (phase() === 'over') break;
    const box = machineBox(ana.page);
    await expect(box).toContainText(`Its turn in round ${round}`);
    await expect(box.getByRole('img', { name: /^Green die showing \d$/ })).toBeVisible();
  }

  const view = ana.view!;
  expect(view.phase).toBe('over');
  expect(view.endTriggered).not.toBeNull();
  // The Machine played once after each of the player's work phases.
  expect(turns).toBe(view.round);
  testInfo.annotations.push({ type: 'rounds', description: String(view.round) });

  const mine = scoreOf(view, 'p1');
  const theirs = machineScoreOf(view.machine!);
  const scores = ana.page.getByRole('dialog', { name: 'Final scores' });
  await expect(scores).toBeVisible();
  const result =
    mine > theirs
      ? 'You beat The Machine!'
      : mine === theirs
        ? 'Equal points: The Machine wins.'
        : 'The Machine wins.';
  await expect(scores.getByRole('status')).toHaveText(result);
  const lines = scores.getByRole('list', { name: 'Final scores' }).getByRole('listitem');
  await expect(lines).toHaveCount(2);
  await expect(lines.first()).toContainText(mine > theirs ? 'Ana' : 'The Machine');
  await expect(lines.nth(1)).toContainText(mine > theirs ? 'The Machine' : 'Ana');
  await expect(scores).toContainText(`${mine} ${mine === 1 ? 'point' : 'points'}`);
  await expect(scores).toContainText(`${theirs} ${theirs === 1 ? 'point' : 'points'}`);
  await expect(scores).not.toContainText('Shared place');

  // A rematch alone starts at once, against a new Machine of the same difficulty.
  const matchId = ana.matchId;
  await ana.page.getByRole('button', { name: 'Play again' }).click();
  await expect(ana.page.getByText('Round 1', { exact: true })).toBeVisible();
  await expect(ana.page.getByRole('dialog')).toBeHidden();
  await expect.poll(() => ana.matchId !== matchId).toBe(true);
  expect(ana.view!.machine).toMatchObject({ difficulty: 'medium', goods: 0, dice: [] });
  await expect(machineBox(ana.page)).toContainText('3 cards');
  expect(ana.errors).toEqual([]);
});

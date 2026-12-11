import {
  CITIES,
  COLORS,
  createGame,
  INFECTION_RATES,
  PACIFIC_LINKS,
  viewFor,
  type CityId,
  type PandemicView,
} from '@pandemic/rules';
import { setLanguage } from '@platform/ui/i18n';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Board } from './Board';
import { MapPieces } from './components/MapPieces';
import { MapTracks } from './components/MapTracks';
import { WorldMap } from './components/WorldMap';
import { dealSteps } from './lib/deal';
import { PAWN_WIDTH } from './svgs/Pawn';
import {
  BOARD_BOTTOM,
  CONTINGENCY_FRAME,
  cityPoint,
  INFECTION_SLOTS,
  MAP_HEIGHT,
  MAP_WIDTH,
  OUTBREAK_SLOTS,
  PLAYER_DECK_FRAME,
  PLAYER_DISCARD_FRAME,
} from './lib/mapGeometry';

const noCubes = { blue: 0, yellow: 0, black: 0, red: 0 };

/** A dealt 3-player game as seat p1 sees it; tests change the fields they care about. */
function fixture(): PandemicView {
  const game = createGame({ seats: ['p1', 'p2', 'p3'], epidemics: 4, seed: 1 });
  const view = structuredClone(viewFor(game, 'p1'));
  // The deal puts cubes on the board: start from an empty map, so a test sees only its own pieces.
  for (const { id } of CITIES) view.cubes[id] = { ...noCubes };
  view.stations = [];
  return view;
}

/** The map's pieces are drawn inside the map's <svg>, as in the board. */
const inMap = (node: React.ReactNode) => <svg>{node}</svg>;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  setLanguage('en');
});

const board = (view: PandemicView) => (
  <Board
    view={view}
    presence={null}
    connection="online"
    rematch={{ by: null, config: null, accepted: [] }}
  />
);

/** A number attribute of an element. */
const num = (el: Element, name: string) => Number(el.getAttribute(name));

describe('Pandemic 03: the world map (task 1)', () => {
  it('draws every city of the game, once', () => {
    const { container } = render(<WorldMap />);
    const drawn = [...container.querySelectorAll('[data-city]')].map((el) =>
      el.getAttribute('data-city'),
    );
    expect(drawn).toHaveLength(48);
    expect(new Set(drawn)).toEqual(new Set(CITIES.map((c) => c.id)));
  });

  it("gives every city a position inside the map's frame, apart from the others", () => {
    const spots = new Set(CITIES.map(({ id }) => JSON.stringify(cityPoint(id))));
    expect(spots.size).toBe(48);
    for (const { id } of CITIES) {
      const { x, y } = cityPoint(id);
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(950);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(690);
    }
  });

  it('reports the city that was tapped, and marks the selected and reachable ones', () => {
    const onSelect = vi.fn();
    const { container } = render(
      <WorldMap onSelect={onSelect} selected="paris" reachable={new Set<CityId>(['london'])} />,
    );
    fireEvent.click(container.querySelector('[data-city="tokyo"]')!);
    expect(onSelect).toHaveBeenCalledWith('tokyo');
    expect(container.querySelector('[data-city="paris"] circle[stroke="white"]')).not.toBeNull();
    expect(
      container.querySelector('[data-city="london"] circle[stroke="oklch(0.85 0.17 95)"]'),
    ).not.toBeNull();
  });

  it('draws a cure marker for each cured disease only', () => {
    const { container } = render(
      <WorldMap cures={{ blue: 'cured', yellow: 'none', black: 'eradicated', red: 'none' }} />,
    );
    expect(
      [...container.querySelectorAll('[data-cure]')].map((el) => el.getAttribute('data-cure')),
    ).toEqual(['blue', 'black']);
  });
});

describe('Pandemic 03: cubes, stations and pawns (task 2)', () => {
  it('draws one cube for each cube on the map, in its color', () => {
    const view = fixture();
    view.cubes.atlanta = { ...noCubes, blue: 2, red: 1 };
    view.cubes.tokyo = { ...noCubes, black: 3 };
    const { container } = render(inMap(<MapPieces view={view} presence={null} />));
    const count = (color: string) => container.querySelectorAll(`[data-cube="${color}"]`).length;
    expect(count('blue')).toBe(2);
    expect(count('red')).toBe(1);
    expect(count('black')).toBe(3);
    expect(count('yellow')).toBe(0);
    for (const el of container.querySelectorAll('[data-cube]')) {
      expect(el.querySelectorAll('path')).toHaveLength(6);
    }
  });

  it('draws a research station in each city that has one', () => {
    const view = fixture();
    view.stations = ['atlanta', 'tokyo'];
    const { container } = render(inMap(<MapPieces view={view} presence={null} />));
    expect(
      [...container.querySelectorAll('[data-station]')].map((el) =>
        el.getAttribute('data-station'),
      ),
    ).toEqual(['atlanta', 'tokyo']);
  });

  it('draws one pawn for each seated player, named after the player', () => {
    const view = fixture();
    const { container } = render(
      inMap(
        <MapPieces
          view={view}
          presence={{
            p1: { name: 'Ana', online: true, creator: true },
            p2: { name: 'Ben', online: true, creator: false },
            p3: { name: 'Cleo', online: true, creator: false },
          }}
        />,
      ),
    );
    const pawns = [...container.querySelectorAll('[data-pawn]')];
    expect(pawns.map((el) => el.getAttribute('data-pawn')).sort()).toEqual(['p1', 'p2', 'p3']);
    expect(container.querySelector('[data-pawn="p2"] title')?.textContent).toBe('Ben');
  });

  it('stacks the pawns of a city side by side, centered on it, the lowest seat on top', () => {
    const view = fixture();
    view.pawns = { p1: 'atlanta', p2: 'atlanta', p3: 'atlanta' };
    const { container } = render(inMap(<MapPieces view={view} presence={null} />));
    const groups = [...container.querySelectorAll<SVGGElement>('g[style*="translate"]')];
    const xs = groups.map((g) => Number(/translate\(([-\d.]+)px/.exec(g.style.transform)![1]));
    // Drawn from seat 3 to seat 1 (the last drawn is on top), each one step further left.
    expect(xs).toEqual([...xs].sort((a, b) => b - a));
    expect(new Set(xs).size).toBe(3);
    const center = (xs[0]! + xs[2]!) / 2 + PAWN_WIDTH / 2;
    expect(Math.abs(center - cityPoint('atlanta').x)).toBeLessThan(0.01);
  });

  it('keeps a treated cube on screen for a moment to shrink away, then removes it', () => {
    const view = fixture();
    view.cubes.paris = { ...noCubes, blue: 2 };
    const { container, rerender } = render(inMap(<MapPieces view={view} presence={null} />));
    expect(container.querySelectorAll('[data-cube]')).toHaveLength(2);

    const after = structuredClone(view);
    after.cubes.paris = { ...noCubes, blue: 1 };
    rerender(inMap(<MapPieces view={after} presence={null} />));
    expect(container.querySelectorAll('[data-cube]')).toHaveLength(2);
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(container.querySelectorAll('[data-cube]')).toHaveLength(1);
  });
});

describe('Pandemic 03: tracks, decks and piles (task 3)', () => {
  it('puts the markers on the track spaces of the current counts', () => {
    const view = fixture();
    view.outbreaks = 3;
    view.infectionRate = 4;
    const { container } = render(inMap(<MapTracks view={view} />));
    const spot = (selector: string) =>
      /translate\(([-\d.]+)px, ([-\d.]+)px\)/
        .exec(
          container
            .querySelector(selector)!
            .closest('g[style*="translate"]')!
            .getAttribute('style')!,
        )!
        .slice(1, 3)
        .map(Number);
    expect(spot('[data-outbreaks="3"]')).toEqual([OUTBREAK_SLOTS[3]!.x, OUTBREAK_SLOTS[3]!.y]);
    expect(spot('[data-infection-rate="4"]')).toEqual([
      INFECTION_SLOTS[4]!.x,
      INFECTION_SLOTS[4]!.y,
    ]);
  });

  it('has a space on the track for every count, up to the skull and the last rate', () => {
    expect(OUTBREAK_SLOTS).toHaveLength(9);
    expect(INFECTION_SLOTS).toHaveLength(7);
    const view = fixture();
    view.outbreaks = 8;
    view.infectionRate = 6;
    const { container } = render(inMap(<MapTracks view={view} />));
    expect(container.querySelector('[data-outbreaks="8"]')).not.toBeNull();
    expect(container.querySelector('[data-infection-rate="6"]')).not.toBeNull();
  });

  it('shows the cubes left of each disease and the research stations left', () => {
    const view = fixture();
    view.supply = { blue: 19, yellow: 18, black: 21, red: 20 };
    view.stations = ['atlanta', 'paris'];
    const { container } = render(inMap(<MapTracks view={view} />));
    const text = (key: string) =>
      container.querySelector(`[data-supply="${key}"] text`)?.firstChild?.textContent;
    expect(text('blue')).toBe('19');
    expect(text('yellow')).toBe('18');
    expect(text('black')).toBe('21');
    expect(text('red')).toBe('20');
    expect(text('stations')).toBe('4');
  });

  it('shows the deck sizes, and the top card of each discard pile', () => {
    const view = fixture();
    view.playerDeckSize = 31;
    view.infectionDeckSize = 39;
    view.infectionDiscard = ['paris', 'lima', 'cairo'];
    view.playerDiscard = [
      { kind: 'city', city: 'tokyo' },
      { kind: 'event', event: 'airlift' },
    ];
    const { container } = render(inMap(<MapTracks view={view} />));
    const pile = (label: RegExp) =>
      [...container.querySelectorAll('[data-pile]')].find((el) =>
        label.test(el.getAttribute('data-pile') ?? ''),
      )!;
    expect(pile(/Player deck/).querySelector('text')?.firstChild?.textContent).toBe('31');
    expect(pile(/Infection deck/).querySelector('text')?.firstChild?.textContent).toBe('39');
    // The top card of each discard pile is drawn: its name, in the infection pile.
    expect(pile(/Infection discard/).querySelector('[data-card="infection"]')).not.toBeNull();
    expect(pile(/Infection discard/).textContent).toContain('Cairo');
    expect(pile(/Player discard/).querySelector('[data-card="event"]')).not.toBeNull();
    expect(pile(/Player discard/).textContent).toContain('Airlift');
  });

  it('shows no card in an empty pile', () => {
    const view = fixture();
    view.infectionDiscard = [];
    view.playerDiscard = [];
    const { container } = render(inMap(<MapTracks view={view} />));
    const discard = [...container.querySelectorAll('[data-pile]')].filter((el) =>
      /discard/.test(el.getAttribute('data-pile') ?? ''),
    );
    expect(discard).toHaveLength(2);
    for (const el of discard) expect(el.querySelector('[data-card]')).toBeNull();
  });
});

describe('Pandemic 03: moves are animated', () => {
  const animate = () => vi.mocked(Element.prototype.animate);

  it('a pawn that changes city hops there; one that stays put does not animate', () => {
    const view = fixture();
    view.pawns = { p1: 'atlanta', p2: 'chicago', p3: 'paris' };
    const { rerender } = render(inMap(<MapPieces view={view} presence={null} />));
    animate().mockClear();

    rerender(inMap(<MapPieces view={view} presence={null} />));
    expect(animate()).not.toHaveBeenCalled();

    const moved = structuredClone(view);
    moved.pawns = { ...view.pawns, p1: 'tokyo' };
    rerender(inMap(<MapPieces view={moved} presence={null} />));
    // A move to another city takes longer than a slide within a city's stack (350 ms).
    const hop = animate().mock.calls.find(
      ([, options]) => ((options as KeyframeAnimationOptions).duration as number) > 350,
    );
    expect(hop).toBeDefined();
  });

  it('the outbreak and infection markers hop and turn when their counts change', () => {
    const view = fixture();
    view.outbreaks = 2;
    view.infectionRate = 3;
    const { rerender } = render(inMap(<MapTracks view={view} />));
    animate().mockClear();

    const next = structuredClone(view);
    next.outbreaks = 3;
    next.infectionRate = 4;
    rerender(inMap(<MapTracks view={next} />));
    // Each marker: one animation for its path, one for its turn.
    expect(animate()).toHaveBeenCalledTimes(4);
  });
});

describe('Pandemic 03: the desktop layout (task 4)', () => {
  it('fills one window without scrolling the page, with the map, hands and actions in it', () => {
    const view = fixture();
    const { container } = render(
      <Board
        view={view}
        presence={null}
        connection="online"
        rematch={{ by: null, config: null, accepted: [] }}
      />,
    );
    const main = container.querySelector('main')!;
    expect(main.className).toContain('flex-1');
    expect(main.className).toContain('overflow-hidden');
    expect(main.querySelector('svg[aria-label="Map"]')).not.toBeNull();
    expect(screen.getByRole('group', { name: 'Hands' })).toBeInTheDocument();
    // The role cards, with the player whose turn it is marked; the actions are the active player's.
    expect(screen.getByRole('region', { name: 'Roles' })).toBeInTheDocument();
    expect(document.querySelectorAll('[data-role][aria-current="true"]')).toHaveLength(1);
  });

  it('shows nothing while the table waits for players', () => {
    const { container } = render(
      <Board
        view={{ status: 'waiting', you: 'p1', seated: ['p1'], players: 3, epidemics: 4 }}
        presence={null}
        connection="online"
        rematch={{ by: null, config: null, accepted: [] }}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe('Pandemic 08: the drawn map', () => {
  const pairKey = (a: string, b: string) => [a, b].sort().join(' ');
  const pairs = new Set(CITIES.flatMap(({ id, links }) => links.map((o) => pairKey(id, o))));
  const pacific = new Set(PACIFIC_LINKS.map(([a, b]) => pairKey(a, b)));

  const lines = (container: HTMLElement) =>
    [...container.querySelectorAll('line')].map((el) => ({
      x1: num(el, 'x1'),
      y1: num(el, 'y1'),
      x2: num(el, 'x2'),
      y2: num(el, 'y2'),
    }));

  it("draws a dot of each city's disease color, 48 in all", () => {
    const { container } = render(<WorldMap />);
    for (const { id, color } of CITIES) {
      const dots = container.querySelectorAll(
        `[data-city="${id}"] circle[fill="var(--color-disease-${color})"]`,
      );
      expect(dots, id).toHaveLength(1);
    }
    expect(container.querySelectorAll('[data-city] circle[fill^="var("]')).toHaveLength(48);
  });

  it('draws every link once: one line, or two halves for a Pacific link', () => {
    const { container } = render(<WorldMap />);
    const drawn = lines(container);
    for (const key of pacific) expect(pairs).toContain(key);
    expect(drawn).toHaveLength(pairs.size - pacific.size + 2 * pacific.size);

    for (const key of pairs) {
      if (pacific.has(key)) continue;
      const [a, b] = key.split(' ') as [CityId, CityId];
      const [p, q] = [cityPoint(a), cityPoint(b)];
      const matches = drawn.filter(
        (l) =>
          (l.x1 === p.x && l.y1 === p.y && l.x2 === q.x && l.y2 === q.y) ||
          (l.x1 === q.x && l.y1 === q.y && l.x2 === p.x && l.y2 === p.y),
      );
      expect(matches, key).toHaveLength(1);
    }
  });

  it("splits each Pacific link at the map's edges, leaving and coming back at one height", () => {
    const { container } = render(<WorldMap />);
    const drawn = lines(container);
    const from = (city: CityId, edge: number) => {
      const { x, y } = cityPoint(city);
      // Two Pacific links leave San Francisco: pick the half by the other end too.
      return drawn.filter((l) => l.x1 === x && l.y1 === y && l.x2 === edge);
    };
    for (const [a, b] of PACIFIC_LINKS) {
      const [west, east] = [a, b].sort((m, n) => cityPoint(m).x - cityPoint(n).x) as [
        CityId,
        CityId,
      ];
      const [w, e] = [cityPoint(west), cityPoint(east)];
      // The height at which the wrapped straight line crosses the edge.
      const crossing = w.y + ((e.y - w.y) * w.x) / (w.x + MAP_WIDTH - e.x);
      const meets = (l: { y2: number }) => Math.abs(l.y2 - crossing) < 1e-6;
      expect(from(west, 0).filter(meets), `${a} ${b}: west half`).toHaveLength(1);
      expect(from(east, MAP_WIDTH).filter(meets), `${a} ${b}: east half`).toHaveLength(1);
      // Never a line across the whole map between the two cities.
      expect(
        drawn.some((l) => [l.x1, l.x2].includes(w.x) && [l.x1, l.x2].includes(e.x)),
        `${a} ${b}`,
      ).toBe(false);
    }
  });

  it('draws the land, and taps on the ocean or the land are taps on the background', () => {
    const onBackgroundClick = vi.fn();
    const { container } = render(<WorldMap onBackgroundClick={onBackgroundClick} />);
    const ocean = container.querySelector(`rect[width="${MAP_WIDTH}"][height="${MAP_HEIGHT}"]`)!;
    const land = ocean.nextElementSibling!;
    expect(land.getAttribute('d')!.length).toBeGreaterThan(10_000);
    fireEvent.click(ocean);
    fireEvent.click(land);
    expect(onBackgroundClick).toHaveBeenCalledTimes(2);
  });

  it('draws the tracks and cure slots the markers sit on', () => {
    const { container } = render(<WorldMap />);
    const texts = (selector: string) =>
      [...container.querySelectorAll(selector)].map((el) => el.textContent);
    // Outbreaks 0 to 7, then the skull (no number).
    expect(texts('[data-outbreak-slot]')).toEqual(['0', '1', '2', '3', '4', '5', '6', '7', '']);
    expect(texts('[data-infection-slot]')).toEqual(INFECTION_RATES.map(String));
    expect(
      [...container.querySelectorAll('[data-cure-slot]')].map((el) =>
        el.getAttribute('data-cure-slot'),
      ),
    ).toEqual([...COLORS]);
  });
});

describe("Pandemic 08: the board's bottom row", () => {
  it('ends the cure slots, the supply panel and the player piles on one edge', () => {
    const { container } = render(<WorldMap />);
    const row = [...container.querySelectorAll('g[aria-hidden="true"] rect')].filter(
      (el) => num(el, 'y') > MAP_HEIGHT / 2,
    );
    // Four cure slots, the supply panel, the player deck and its discard pile.
    expect(row).toHaveLength(7);
    for (const el of row) expect(num(el, 'y') + num(el, 'height')).toBeCloseTo(BOARD_BOTTOM);
    expect(BOARD_BOTTOM).toBeLessThan(MAP_HEIGHT);
  });

  it('draws the player deck and discard cards the same size, on that edge', () => {
    const view = fixture();
    view.playerDiscard = [{ kind: 'city', city: 'tokyo' }];
    const { container } = render(inMap(<MapTracks view={view} />));
    const cards = [
      container.querySelector('[data-card="back"][viewBox="0 0 208 290"]')!,
      container.querySelector('[data-card="city"]')!,
    ];
    for (const card of cards) {
      expect(num(card, 'width')).toBe(PLAYER_DECK_FRAME.width);
      expect(num(card, 'height')).toBe(PLAYER_DECK_FRAME.height);
      expect(num(card, 'y') + num(card, 'height')).toBeCloseTo(BOARD_BOTTOM);
    }
    expect(num(cards[0]!, 'x')).toBe(PLAYER_DECK_FRAME.x);
    expect(num(cards[1]!, 'x')).toBe(PLAYER_DISCARD_FRAME.x);
  });
});

describe("Pandemic 08: the Contingency Planner's card place", () => {
  const label = 'Event card stored on the Contingency Planner';
  const place = (container: HTMLElement, name = label) =>
    container.querySelector(`[data-pile="${name}"]`);
  const frame = (container: HTMLElement) =>
    container.querySelector(`rect[x="${CONTINGENCY_FRAME.x}"][y="${CONTINGENCY_FRAME.y}"]`);

  function planner(stored: PandemicView['contingency']) {
    const view = fixture();
    view.roles = { p1: 'medic', p2: 'contingency-planner', p3: 'scientist' };
    view.contingency = stored;
    view.playerDiscard = [];
    return view;
  }

  it('is not drawn when no player has the role', () => {
    const view = fixture();
    view.roles = { p1: 'medic', p2: 'researcher', p3: 'scientist' };
    view.contingency = null;
    const { container } = render(inMap(<MapTracks view={view} />));
    expect(place(container)).toBeNull();
    expect(frame(container)).toBeNull();
  });

  it('is an empty frame while nothing is stored', () => {
    const { container } = render(inMap(<MapTracks view={planner(null)} />));
    expect(frame(container)).not.toBeNull();
    expect(num(frame(container)!, 'width')).toBe(CONTINGENCY_FRAME.width);
    expect(num(frame(container)!, 'height')).toBe(CONTINGENCY_FRAME.height);
    expect(place(container)!.querySelector('title')?.textContent).toBe(label);
    expect(place(container)!.querySelector('[data-card]')).toBeNull();
    // A place for one card has no count.
    expect(place(container)!.querySelector('text')).toBeNull();
  });

  it("holds the stored event's card, filling the frame, until it is taken back", () => {
    const { container, rerender } = render(inMap(<MapTracks view={planner('airlift')} />));
    const card = place(container)!.querySelector('[data-card="event"]')!;
    expect(card.textContent).toContain('Airlift');
    for (const key of ['x', 'y', 'width', 'height'] as const) {
      expect(num(card, key), key).toBe(CONTINGENCY_FRAME[key]);
    }
    rerender(inMap(<MapTracks view={planner(null)} />));
    expect(place(container)!.querySelector('[data-card]')).toBeNull();
  });

  it('is named, with its card, in French', () => {
    setLanguage('fr');
    const { container } = render(inMap(<MapTracks view={planner('forecast')} />));
    const name = 'Carte événement conservée sur le Planificateur d’urgence';
    expect(place(container, name)?.textContent).toContain('Prévision');
  });

  it('covers no city', () => {
    const { x, y, width, height } = CONTINGENCY_FRAME;
    const under = CITIES.filter(({ id }) => {
      const p = cityPoint(id);
      return p.x >= x && p.x <= x + width && p.y >= y && p.y <= y + height;
    });
    expect(under).toEqual([]);
  });
});

describe('Pandemic 08: no pictures on the board', () => {
  const pictures = () => document.querySelectorAll('img, image, picture');
  const kinds = () =>
    new Set(
      [...document.querySelectorAll('[data-card]')].map((el) => el.getAttribute('data-card')),
    );

  /** A position with every kind of card on the screen. */
  function full(): PandemicView {
    const view = fixture();
    view.roles = { p1: 'contingency-planner', p2: 'medic', p3: 'scientist' };
    view.contingency = 'airlift';
    view.hands.p1 = [
      { kind: 'city', city: 'paris' },
      { kind: 'event', event: 'forecast' },
    ];
    view.infectionDiscard = ['lima'];
    view.playerDiscard = [{ kind: 'city', city: 'tokyo' }];
    return view;
  }

  it('draws the map, the hand, the piles and the stored card without any', () => {
    render(board(full()));
    expect(kinds()).toEqual(new Set(['city', 'event', 'infection', 'back']));
    expect(pictures()).toHaveLength(0);
  });

  it('draws the infection draw, the shuffle and an epidemic without any', () => {
    const view = full();
    const { rerender } = render(board(view));
    const drawn = structuredClone(view);
    drawn.infectionDiscard = ['lima', 'cairo'];
    rerender(board(drawn));
    expect(pictures()).toHaveLength(0);

    const epidemic = structuredClone(drawn);
    epidemic.infectionDiscard = [];
    epidemic.turn = { ...epidemic.turn, step: 'epidemic', epidemics: 1 };
    rerender(board(epidemic));
    expect(document.querySelector('[data-epidemic-card] [data-card="epidemic"]')).not.toBeNull();
    expect(pictures()).toHaveLength(0);
  });

  it('builds the player deck out of drawn cards', () => {
    const deal = dealSteps(9, 12).find((step) => step.progress.piles === 2)!.progress;
    const { container } = render(inMap(<MapTracks view={full()} deal={deal} />));
    const build = container.querySelector('[data-deck-build="2"]')!;
    expect(build.querySelectorAll('[data-card="back"]').length).toBeGreaterThan(0);
    expect(build.querySelectorAll('[data-card="epidemic"]')).toHaveLength(4);
    expect(pictures()).toHaveLength(0);
  });

  it('draws the Forecast dialog without any', () => {
    const view = full();
    view.pending = { kind: 'forecast', seat: 'p1', count: 3, cards: ['paris', 'lima', 'cairo'] };
    render(board(view));
    expect(screen.getByRole('dialog').querySelectorAll('[data-card="infection"]')).toHaveLength(3);
    expect(pictures()).toHaveLength(0);
  });

  it("names the hand's cards in the player's language", () => {
    setLanguage('fr');
    const view = full();
    view.hands.p1 = [
      { kind: 'city', city: 'cairo' },
      { kind: 'event', event: 'airlift' },
    ];
    render(board(view));
    expect(screen.getByRole('img', { name: 'Le Caire' }).textContent).toContain('Le Caire');
    expect(screen.getByRole('img', { name: /Pont aérien/ })).toBeInTheDocument();
  });
});

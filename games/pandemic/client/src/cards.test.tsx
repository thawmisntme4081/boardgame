import { CITIES, cityOf, type EventId } from '@pandemic/rules';
import { setLanguage } from '@platform/ui/i18n';
import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { INFECTION_CARD, PLAYER_CARD } from './lib/cardSizes';
import { labelLines } from './lib/names';
import en from './locales/en.json';
import fr from './locales/fr.json';
import vi from './locales/vi.json';
import { Card, type CardFace } from './svgs/Card';

const LANGUAGES = [
  ['en', en],
  ['vi', vi],
  ['fr', fr],
] as const;

const EVENTS = Object.keys(en.events) as EventId[];

afterEach(() => setLanguage('en'));

/** Each <text> of a card as its lines (the <tspan>s). */
function textsOf(face: CardFace): { lines: string[]; size: number; y: number }[] {
  const { container, unmount } = render(<Card face={face} />);
  const texts = [...container.querySelectorAll('text')].map((text) => ({
    lines: [...text.querySelectorAll('tspan')].map((line) => line.textContent ?? ''),
    size: Number(text.getAttribute('font-size')),
    y: Number(text.getAttribute('y')),
  }));
  unmount();
  return texts;
}

const linesOf = (face: CardFace) => textsOf(face).map(({ lines }) => lines);

describe('Pandemic 08: card faces', () => {
  describe.each(LANGUAGES)('in %s', (language, tree) => {
    it("shows every city's name on its player card and its infection card", () => {
      setLanguage(language);
      for (const { id } of CITIES) {
        const name = labelLines(tree.cities[id]);
        const disease = tree.color[cityOf(id).color].toUpperCase();
        expect(linesOf({ kind: 'city', city: id }), id).toEqual([[disease], name]);
        expect(linesOf({ kind: 'infection', city: id }), id).toEqual([
          [tree.cards.infection.toUpperCase()],
          name,
        ]);
      }
    });

    it('shows every event with its name and whole effect, inside the card', () => {
      setLanguage(language);
      for (const event of EVENTS) {
        const [band, name, effect] = textsOf({ kind: 'event', event });
        expect(band!.lines).toEqual([tree.cards.event.toUpperCase()]);
        expect(name!.lines).toEqual(labelLines(tree.events[event]));
        // The effect is wrapped at spaces: joined again, it is the whole text.
        expect(effect!.lines.join(' '), event).toBe(tree.eventInfo[event]);
        const bottom = effect!.y + (effect!.lines.length - 1) * effect!.size * 1.25;
        expect(bottom + effect!.size / 2, event).toBeLessThan(PLAYER_CARD.height);
      }
    });

    it('shows the Epidemic card with its three steps in order', () => {
      setLanguage(language);
      const step = tree.board.epidemicStep;
      expect(linesOf({ kind: 'epidemic' }).map((lines) => lines.join(' '))).toEqual([
        tree.cards.epidemic.toUpperCase(),
        '1',
        step.increase,
        '2',
        step.infect,
        '3',
        step.intensify,
      ]);
    });
  });

  it('reads in French on each kind of face', () => {
    setLanguage('fr');
    const text = (face: CardFace) =>
      linesOf(face)
        .map((lines) => lines.join(' '))
        .join(' | ');
    expect(text({ kind: 'city', city: 'cairo' })).toBe('NOIR | Le Caire');
    expect(text({ kind: 'infection', city: 'london' })).toBe('INFECTION | Londres');
    expect(text({ kind: 'event', event: 'airlift' })).toMatch(
      /^ÉVÉNEMENT \| Pont aérien \| Déplacez 1 pion/,
    );
    expect(text({ kind: 'epidemic' })).toBe(
      'ÉPIDÉMIE | 1 | Accélération | 2 | Infection | 3 | Intensification',
    );
  });

  it('changes the name of a card on screen when the language changes', () => {
    const { container } = render(<Card face={{ kind: 'city', city: 'london' }} />);
    expect(container.textContent).toContain('London');
    act(() => {
      setLanguage('fr');
    });
    expect(container.textContent).toContain('Londres');
  });

  it("keeps each card's own proportions, and has no words on the backs", () => {
    const faces: [CardFace, { width: number; height: number }][] = [
      [{ kind: 'city', city: 'paris' }, PLAYER_CARD],
      [{ kind: 'event', event: 'airlift' }, PLAYER_CARD],
      [{ kind: 'epidemic' }, PLAYER_CARD],
      [{ kind: 'infection', city: 'paris' }, INFECTION_CARD],
      [{ kind: 'back', deck: 'player' }, PLAYER_CARD],
      [{ kind: 'back', deck: 'infection' }, INFECTION_CARD],
    ];
    for (const [face, size] of faces) {
      const { container, unmount } = render(<Card face={face} title="A card" />);
      const svg = container.querySelector('svg')!;
      expect(svg.getAttribute('viewBox')).toBe(`0 0 ${size.width} ${size.height}`);
      expect(svg.getAttribute('data-card')).toBe(face.kind);
      expect(svg.querySelector(':scope > title')?.textContent).toBe('A card');
      expect(container.querySelector('image, img')).toBeNull();
      if (face.kind === 'back') expect(container.querySelector('text')).toBeNull();
      unmount();
    }
  });
});

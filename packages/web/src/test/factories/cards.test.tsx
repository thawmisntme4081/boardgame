// Fantastic Factories' drawn cards: every blueprint kind (full and built) and contractor kind.
import '@factories/client';
import { BLUEPRINT_KINDS, BLUEPRINTS, CONTRACTOR_KINDS, CONTRACTORS } from '@factories/rules';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  BlueprintCard,
  BuiltBlueprintCard,
} from '../../../../../games/fantastic-factories/client/src/components/art/BlueprintCard';
import { ContractorCard } from '../../../../../games/fantastic-factories/client/src/components/art/ContractorCard';
import en from '../../../../../games/fantastic-factories/client/src/locales/en.json';
import { recipeSymbols } from '../../../../../games/fantastic-factories/client/src/lib/recipeSymbols';

/** No untranslated key shows, and no picture file is used. */
function expectDrawn(container: HTMLElement) {
  expect(container.textContent).not.toMatch(/\b(art|cards|contractors|contractorText|tools)\./);
  expect(container.innerHTML).not.toMatch(/aria-label="(art|cards|tools)\./);
  expect(container.querySelector('img, image')).toBeNull();
}

describe('blueprint cards', () => {
  it('cover all 32 kinds', () => expect(BLUEPRINT_KINDS).toHaveLength(32));

  it.each(BLUEPRINT_KINDS)('draws %s from its data, full and built', (kind) => {
    const data = BLUEPRINTS[kind];
    const full = render(<BlueprintCard kind={kind} />);
    expect(full.container).toHaveTextContent(en.cards[kind]);
    expect(screen.getByRole('img', { name: `${data.tool} tool` })).toBeInTheDocument();
    expect(screen.getByText('Build cost')).toBeInTheDocument();
    expect(full.container).toHaveTextContent(`${data.prestige}${kind === 'beacon' ? '+' : ''}`);
    expectDrawn(full.container);
    full.unmount();

    const built = render(<BuiltBlueprintCard kind={kind} />);
    expect(built.container).toHaveTextContent(en.cards[kind]);
    expectDrawn(built.container);
  });

  it('shows a recipe or a note for every kind but the plain Monuments', () => {
    for (const kind of BLUEPRINT_KINDS) {
      const { outputs, notes } = recipeSymbols(kind);
      expect(outputs.length + notes.length, kind).toBeGreaterThan(0);
    }
  });

  it('shows a Beacon’s current prestige, dice on the spaces and what a used card made', () => {
    render(<BuiltBlueprintCard kind="beacon" prestige={4} />);
    expect(screen.getByText('4')).toBeInTheDocument();

    render(
      <BuiltBlueprintCard
        kind="harvester"
        state="used"
        dice={[
          { value: 2, color: 'red' },
          { value: 2, color: 'white' },
        ]}
        made="+4"
      />,
    );
    expect(screen.getByRole('img', { name: 'Red die showing 2' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'White die showing 2' })).toBeInTheDocument();
    expect(screen.getByText('+4')).toBeInTheDocument();
  });
});

describe('contractor cards', () => {
  it('cover all 8 kinds', () => expect(CONTRACTOR_KINDS).toHaveLength(8));

  it.each(CONTRACTOR_KINDS)('draws %s with its effect and any energy to pay', (kind) => {
    const { container } = render(<ContractorCard kind={kind} />);
    expect(container).toHaveTextContent(en.contractors[kind]);
    expect(container).toHaveTextContent(en.contractorText[kind]);
    const { energy } = CONTRACTORS[kind];
    const pay = screen.queryByRole('img', { name: 'energy to pay' });
    if (energy > 0) expect(pay?.parentElement).toHaveTextContent(String(energy));
    else expect(pay).toBeNull();
    expectDrawn(container);
  });
});

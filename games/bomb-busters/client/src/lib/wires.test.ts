import type { WireView } from '@bomb-busters/rules';
import { describe, expect, it } from 'vitest';
import { noWiresLeft } from '../lib/wires';

const wire = (status: WireView['status']): WireView =>
  ({ id: 'p1:1:1', face: '1', status, info: null }) as WireView;

describe('noWiresLeft', () => {
  it('is true when every wire is cut or revealed', () => {
    expect(noWiresLeft([wire('cut'), wire('revealed')])).toBe(true);
  });

  it('is false while one wire is uncut', () => {
    expect(noWiresLeft([wire('cut'), wire('uncut')])).toBe(false);
  });

  it('is false for a stand with no wires at all (nothing dealt)', () => {
    expect(noWiresLeft([])).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { fitTile, fitTileHeight } from './tiles';

describe('fitTile', () => {
  it('keeps the widest tile when the row has room', () => {
    expect(fitTile(1000, 5, 4, 20, 64)).toBe(64);
  });

  it('shrinks the tile to fit count tiles and their gaps', () => {
    // (300 - 8 - 4 * 9) / 10 = 25.6
    expect(fitTile(300, 10, 4, 20, 64)).toBe(25);
  });

  it('never goes below the minimum or above the maximum', () => {
    expect(fitTile(50, 12, 3, 18, 64)).toBe(18);
    expect(fitTile(10000, 1, 3, 18, 64)).toBe(64);
  });

  it('gives the maximum while the space is not measured or there is no wire', () => {
    expect(fitTile(0, 5, 3, 18, 64)).toBe(64);
    expect(fitTile(300, 0, 3, 18, 64)).toBe(64);
  });
});

describe('fitTileHeight', () => {
  it('fits a stand into the height left after its fixed part', () => {
    // (400 - 40) / 3 = 120
    expect(fitTileHeight(400, 3, 40, 20, 64)).toBe(64);
    // (150 - 30) / 3 = 40
    expect(fitTileHeight(150, 3, 30, 20, 64)).toBe(40);
  });

  it('is bounded and gives the maximum while not measured', () => {
    expect(fitTileHeight(10, 3, 30, 20, 64)).toBe(20);
    expect(fitTileHeight(0, 3, 30, 20, 64)).toBe(64);
  });
});

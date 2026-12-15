import { describe, expect, it } from 'vitest';
import {
  BLUE_VALUES,
  TILES,
  TILE_TOTALS,
  isFace,
  isNamedValue,
  sortFaces,
  tileOf,
  YELLOW_FACES,
  RED_FACES,
} from './wires';

describe('the 70 wire tiles', () => {
  it('holds 48 blue, 11 red and 11 yellow tiles', () => {
    expect(TILES).toHaveLength(70);
    expect(TILES.filter((t) => t.color === 'blue')).toHaveLength(TILE_TOTALS.blue);
    expect(TILES.filter((t) => t.color === 'red')).toHaveLength(11);
    expect(TILES.filter((t) => t.color === 'yellow')).toHaveLength(11);
  });

  it('has 4 copies of each blue number 1 to 12', () => {
    for (const value of BLUE_VALUES) {
      expect(TILES.filter((t) => t.value === value)).toHaveLength(4);
    }
    expect(BLUE_VALUES).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it('names red 1.5 to 11.5 and yellow 1.1 to 11.1, counting only as red / yellow in play', () => {
    expect(RED_FACES).toEqual(Array.from({ length: 11 }, (_, i) => `${i + 1}.5`));
    expect(YELLOW_FACES).toEqual(Array.from({ length: 11 }, (_, i) => `${i + 1}.1`));
    expect(tileOf('3.5')).toMatchObject({ color: 'red', value: 'red', sortKey: 3.5 });
    expect(tileOf('4.1')).toMatchObject({ color: 'yellow', value: 'yellow', sortKey: 4.1 });
    expect(tileOf('7')).toMatchObject({ color: 'blue', value: 7, sortKey: 7 });
  });

  it('sorts faces by their printed number', () => {
    expect(sortFaces(['5', '4.5', '4.1', '4', '11.5', '1'])).toEqual([
      '1',
      '4',
      '4.1',
      '4.5',
      '5',
      '11.5',
    ]);
  });

  it('knows its faces and named values', () => {
    expect(isFace('12')).toBe(true);
    expect(isFace('12.5')).toBe(false);
    expect(() => tileOf('13')).toThrow();
    expect(isNamedValue('yellow')).toBe(true);
    expect(isNamedValue('red')).toBe(false);
    expect(isNamedValue(0)).toBe(false);
    expect(isNamedValue(13)).toBe(false);
    expect(isNamedValue(12)).toBe(true);
  });
});

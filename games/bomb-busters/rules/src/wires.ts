// The 70 wire tiles (rulebook page 1): 48 blue "1" to "12", 4 of each; 11 red "1.5" to "11.5";
// 11 yellow "1.1" to "11.1". The decimals of red and yellow tiles only sort them on a stand; in
// play a red wire is just "red" and a yellow one just "yellow" (page 3).

export type WireColor = 'blue' | 'red' | 'yellow';

/** What a wire counts as in play: its number (blue), or `'yellow'` / `'red'`. */
export type PlayValue = number | 'yellow' | 'red';

/** A value a player may name in a Dual Cut or a Solo Cut: a blue number or `'yellow'`. */
export type NamedValue = number | 'yellow';

/**
 * A tile's face as printed: `'7'` (blue), `'3.5'` (red), `'4.1'` (yellow). The four blue tiles of
 * a number share a face: nothing tells identical tiles apart.
 */
export type Face = string;

export interface Tile {
  face: Face;
  color: WireColor;
  /** Where the tile goes on a sorted stand (the printed number, decimals included). */
  sortKey: number;
  value: PlayValue;
}

/** The blue numbers, "1" to "12". */
export const BLUE_VALUES: readonly number[] = Array.from({ length: 12 }, (_, i) => i + 1);
/** Copies of each blue number. */
export const BLUE_COPIES = 4;
/** The red faces, "1.5" to "11.5". */
export const RED_FACES: readonly Face[] = Array.from({ length: 11 }, (_, i) => `${i + 1}.5`);
/** The yellow faces, "1.1" to "11.1". */
export const YELLOW_FACES: readonly Face[] = Array.from({ length: 11 }, (_, i) => `${i + 1}.1`);

/** How many tiles of each color the box holds (page 1). */
export const TILE_TOTALS = { blue: 48, red: 11, yellow: 11, all: 70 } as const;

const blueTile = (value: number): Tile => ({
  face: String(value),
  color: 'blue',
  sortKey: value,
  value,
});

/** Every tile in the box, the four copies of each blue number included. */
export const TILES: readonly Tile[] = [
  ...BLUE_VALUES.flatMap((value) => Array.from({ length: BLUE_COPIES }, () => blueTile(value))),
  ...RED_FACES.map((face): Tile => ({ face, color: 'red', sortKey: Number(face), value: 'red' })),
  ...YELLOW_FACES.map((face): Tile => ({
    face,
    color: 'yellow',
    sortKey: Number(face),
    value: 'yellow',
  })),
];

const count = (color: WireColor) => TILES.filter((tile) => tile.color === color).length;
if (
  TILES.length !== TILE_TOTALS.all ||
  count('blue') !== TILE_TOTALS.blue ||
  count('red') !== TILE_TOTALS.red ||
  count('yellow') !== TILE_TOTALS.yellow
) {
  throw new Error('wire tiles do not match the rulebook totals');
}

const BY_FACE = new Map<Face, Tile>(TILES.map((tile) => [tile.face, tile]));

/** Whether `face` is printed on a tile of the box. */
export const isFace = (face: unknown): face is Face =>
  typeof face === 'string' && BY_FACE.has(face);

/** The tile with this face (throws on a face that does not exist). */
export function tileOf(face: Face): Tile {
  const tile = BY_FACE.get(face);
  if (!tile) throw new Error(`unknown wire face ${face}`);
  return tile;
}

/** The face of a blue number: `blueFace(7)` is `'7'`. */
export const blueFace = (value: number): Face => String(value);

/** Whether `value` may be named in a cut: a blue number 1 to 12, or `'yellow'`. */
export const isNamedValue = (value: unknown): value is NamedValue =>
  value === 'yellow' || (typeof value === 'number' && BLUE_VALUES.includes(value));

/** Sorts faces as they stand on a stand, lowest first (returns a new list). */
export const sortFaces = (faces: readonly Face[]): Face[] =>
  [...faces].sort((a, b) => tileOf(a).sortKey - tileOf(b).sortKey);

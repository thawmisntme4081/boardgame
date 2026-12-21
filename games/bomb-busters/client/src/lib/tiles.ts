// Sizes of the drawn wire tiles.
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';

/** Pixel width of a tile on a teammate's stand and on the player's own. */
export const TILE_WIDTH = { mate: 29, own: 64 } as const;
/** A tile is this much taller than wide. */
export const TILE_RATIO = 1.45;
/** An own cut wire lying in front of the stand is this much of a tile's height. */
export const LYING_RATIO = 0.6;
/** An Info token: its width to the tile's width, its height to its own width. */
export const INFO_RATIO = { width: 0.86, height: 0.62 } as const;
/** The gap between two tiles on a teammate's stand and on the player's own (see `Stand`). */
export const TILE_GAP = { mate: 3, own: 4 } as const;

/**
 * The widest tile, between `min` and `max`, that lets `count` tiles (with `gap` between them)
 * fit into `available` pixels; `max` while the space is not measured yet.
 */
export function fitTile(
  available: number,
  count: number,
  gap: number,
  min: number,
  max: number,
): number {
  if (available <= 0 || count <= 0) return max;
  // The rail sticks out 4px on each side.
  const width = Math.floor((available - 8 - gap * (count - 1)) / count);
  return Math.max(min, Math.min(max, width));
}

/**
 * The widest tile, between `min` and `max`, whose stand (`perWidth` pixels per pixel of tile
 * width, plus `fixed`) fits into `available` pixels of height; `max` while not measured yet.
 */
export function fitTileHeight(
  available: number,
  perWidth: number,
  fixed: number,
  min: number,
  max: number,
): number {
  if (available <= 0) return max;
  const width = Math.floor((available - fixed) / perWidth);
  return Math.max(min, Math.min(max, width));
}

/** The content size of an element, followed as it resizes (0 until measured). */
export function useSize<T extends HTMLElement>(): [
  RefObject<T | null>,
  { width: number; height: number },
] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    setSize({ width: element.clientWidth, height: element.clientHeight });
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setSize((before) =>
        before.width === width && before.height === height ? before : { width, height },
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, size];
}

/** The content width of an element, followed as it resizes (0 until measured). */
export function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const [ref, size] = useSize<T>();
  return [ref, size.width];
}

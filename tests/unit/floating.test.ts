import { describe, expect, it } from 'vitest';
import { EDGE, GAP, placeFloating, type Box } from '../../src/renderer/src/floating/place';

const WINDOW = { width: 900, height: 600 };
const box = (left: number, top: number, width: number, height: number): Box => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});
const placed = (at: ReturnType<typeof placeFloating>, size: { width: number; height: number }) =>
  box(at.left, at.top, size.width, Math.min(size.height, at.maxHeight));
const inside = (b: Box) =>
  b.left >= EDGE &&
  b.top >= EDGE &&
  b.right <= WINDOW.width - EDGE &&
  b.bottom <= WINDOW.height - EDGE;

describe('where something floating opens', () => {
  it('opens under its opener, lined up with the edge asked for', () => {
    const opener = box(300, 100, 40, 20);
    const size = { width: 200, height: 150 };
    expect(placeFloating({ opener, size, window: WINDOW, align: 'start' })).toMatchObject({
      left: 300,
      top: 120 + GAP,
    });
    expect(placeFloating({ opener, size, window: WINDOW, align: 'end' })).toMatchObject({
      left: 140,
      top: 120 + GAP,
    });
  });

  it('opens above when that is asked for, or when there is no room below', () => {
    const size = { width: 200, height: 150 };
    const low = box(300, 560, 40, 20);
    expect(placeFloating({ opener: low, size, window: WINDOW }).top).toBe(560 - GAP - 150);
    const high = box(300, 300, 40, 20);
    expect(placeFloating({ opener: high, size, window: WINDOW, side: 'above' }).top).toBe(
      300 - GAP - 150,
    );
  });

  it('stays inside the window by its edge, wherever the opener is and however big it is', () => {
    for (const x of [-20, 0, 4, 450, 860, 895]) {
      for (const y of [0, 5, 300, 590]) {
        for (const size of [
          { width: 180, height: 90 },
          { width: 420, height: 380 },
          { width: 884, height: 2_000 },
        ]) {
          for (const side of ['above', 'below'] as const) {
            for (const align of ['start', 'end'] as const) {
              const opener = box(x, y, 24, 10);
              const at = placeFloating({ opener, size, window: WINDOW, side, align });
              expect(inside(placed(at, size)), JSON.stringify({ x, y, size, side, align })).toBe(
                true,
              );
            }
          }
        }
      }
    }
  });

  it('takes the roomier side and scrolls when it is taller than both', () => {
    const at = placeFloating({
      opener: box(300, 400, 40, 20),
      size: { width: 200, height: 900 },
      window: WINDOW,
    });
    expect(at.top).toBe(EDGE);
    expect(at.maxHeight).toBe(400 - GAP - EDGE);
  });

  it('keeps a small thing out of a place it was told to avoid', () => {
    // The bar TV fills the right of the window; the opener is just above it.
    const tv = box(560, 90, 340, 510);
    const size = { width: 160, height: 28 };
    for (const opener of [box(570, 60, 30, 24), box(860, 60, 30, 24), box(520, 300, 30, 24)]) {
      const at = placed(
        placeFloating({ opener, size, window: WINDOW, align: 'start', avoid: tv }),
        size,
      );
      expect(inside(at)).toBe(true);
      const overlaps =
        at.left < tv.right && at.right > tv.left && at.top < tv.bottom && at.bottom > tv.top;
      expect(overlaps, JSON.stringify(opener)).toBe(false);
    }
  });

  it('keeps out of that place even when it is taller than either side', () => {
    const tv = box(580, 168, 320, 432);
    const size = { width: 320, height: 550 };
    const at = placed(
      placeFloating({ opener: box(336, 342, 200, 18), size, window: WINDOW, avoid: tv }),
      size,
    );
    expect(inside(at)).toBe(true);
    expect(at.right).toBeLessThanOrEqual(tv.left);
  });
});

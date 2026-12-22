import { describe, expect, it } from 'vitest';
import {
  WINDOW_AFTER,
  transcriptWindow,
  type WindowInput,
} from '../../src/renderer/src/conversation/window';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `item-${String(i)}`);

/** Every item 100 px tall, 10 px apart: item i starts at 110 * i. */
function input(n: number, overrides: Partial<WindowInput> = {}): WindowInput {
  return {
    ids: ids(n),
    heights: new Map(ids(n).map((id) => [id, 100])),
    gap: 10,
    scrollTop: 0,
    viewport: 1_000,
    overscan: 500,
    pinned: false,
    ...overrides,
  };
}

/** The height the window lays out: spacers, rendered items and the gaps between them. */
function laidOut(i: WindowInput, w: ReturnType<typeof transcriptWindow>): number {
  const rendered = w.end - w.start;
  const heights = i.ids
    .slice(w.start, w.end)
    .reduce((sum, id) => sum + (i.heights.get(id) ?? 0), 0);
  const parts = rendered + (w.before > 0 ? 1 : 0) + (w.after > 0 ? 1 : 0);
  return w.before + heights + w.after + i.gap * (parts - 1);
}

describe('the part of a long transcript that is on the page', () => {
  it('is all of it while the transcript is short', () => {
    expect(transcriptWindow(input(WINDOW_AFTER))).toEqual({
      start: 0,
      end: WINDOW_AFTER,
      before: 0,
      after: 0,
    });
  });

  it('is the newest messages, a screen and the overscan deep, while following the newest', () => {
    const i = input(1_000, { pinned: true });
    const w = transcriptWindow(i);
    expect(w.end).toBe(1_000);
    expect(w.after).toBe(0);
    // 1,500 px of screen and overscan take 14 items of 110 px.
    expect(w.start).toBe(1_000 - 14);
    expect(laidOut(i, w)).toBe(1_000 * 110 - 10);
  });

  it('starts at the first message at the top', () => {
    const i = input(1_000);
    const w = transcriptWindow(i);
    expect(w).toMatchObject({ start: 0, before: 0 });
    expect(w.end).toBe(14);
    expect(laidOut(i, w)).toBe(1_000 * 110 - 10);
  });

  it('covers the screen and the overscan around where the reader is', () => {
    const i = input(1_000, { scrollTop: 55_000 });
    const w = transcriptWindow(i);
    // 54,500 to 56,500 px: items 495 (ends at 54,550) through 513 (starts at 56,430).
    expect(w.start).toBe(495);
    expect(w.end).toBe(514);
    expect(w.before).toBe(495 * 110 - 10);
    expect(laidOut(i, w)).toBe(1_000 * 110 - 10);
  });

  it("takes items it hasn't measured yet to be as tall as the average one it has", () => {
    const i = input(1_000, {
      heights: new Map([
        ['item-0', 300],
        ['item-1', 100],
      ]),
      scrollTop: 0,
      viewport: 590,
      overscan: 0,
    });
    // Items 0 and 1 take 410 px with the gap; the rest are taken as 200 px tall.
    expect(transcriptWindow(i)).toMatchObject({ start: 0, end: 3 });
  });
});

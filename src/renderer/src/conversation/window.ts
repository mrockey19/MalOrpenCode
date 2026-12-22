/**
 * Which items of a long transcript are on the page. A transcript of more than WINDOW_AFTER items
 * renders only those around what's on screen, with spacers above and below standing in for the
 * rest at their measured heights (an average for ones not yet measured), so thousands of events
 * scroll smoothly and hold little memory. Shorter ones are rendered whole.
 */

/** Transcripts with more items than this are windowed. */
export const WINDOW_AFTER = 300;
/** The height taken for items before any has been measured. */
const FIRST_GUESS_PX = 120;

export interface WindowInput {
  /** The items' ids, in order. */
  ids: readonly string[];
  /** Measured heights by item id. */
  heights: ReadonlyMap<string, number>;
  /** The space between items. */
  gap: number;
  scrollTop: number;
  viewport: number;
  /** How far beyond the screen, above and below, items are rendered too. */
  overscan: number;
  /** Following the newest message: the window ends with it. */
  pinned: boolean;
}

export interface TranscriptWindow {
  /** The first rendered item. */
  start: number;
  /** One past the last rendered item. */
  end: number;
  /** The spacer above the rendered items (0: none). */
  before: number;
  /** The spacer below them (0: none). */
  after: number;
}

export function transcriptWindow(input: WindowInput): TranscriptWindow {
  const { ids, gap, scrollTop, viewport, overscan, pinned } = input;
  const n = ids.length;
  if (n <= WINDOW_AFTER) return { start: 0, end: n, before: 0, after: 0 };

  const guess = averageHeight(input.heights);
  const height = (i: number) => input.heights.get(ids[i] as string) ?? guess;
  /** offset[i]: where item i starts; offset[n]: the total height plus one gap. */
  const offset = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) offset[i + 1] = (offset[i] as number) + height(i) + gap;
  const at = (i: number) => offset[i] as number;

  let start: number;
  let end: number;
  if (pinned) {
    end = n;
    start = n - 1;
    while (start > 0 && at(n) - gap - at(start) < viewport + overscan) start -= 1;
  } else {
    const top = scrollTop - overscan;
    const bottom = scrollTop + viewport + overscan;
    start = 0;
    while (start < n - 1 && at(start) + height(start) < top) start += 1;
    end = start + 1;
    while (end < n && at(end) <= bottom) end += 1;
  }
  return {
    start,
    end,
    // Each spacer sits in the same column as the items, so the column's gap comes beside it.
    before: start > 0 ? at(start) - gap : 0,
    after: end < n ? at(n) - at(end) - gap : 0,
  };
}

function averageHeight(heights: ReadonlyMap<string, number>): number {
  if (heights.size === 0) return FIRST_GUESS_PX;
  let sum = 0;
  for (const h of heights.values()) sum += h;
  return sum / heights.size;
}

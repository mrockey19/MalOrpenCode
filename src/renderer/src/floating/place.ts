/**
 * Where something floating goes: beside what opened it, always whole inside the window. Plain
 * numbers in window coordinates, so it can be tested without a window.
 */

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Size {
  width: number;
  height: number;
}

/** How far from the window's edges anything floating stays. */
export const EDGE = 8;
/** Between the opener and what it opened. */
export const GAP = 4;

export interface Placement {
  left: number;
  top: number;
  /** The most room there is on the side it opened; taller content scrolls. */
  maxHeight: number;
}

export interface PlaceRequest {
  opener: Box;
  /** The size it would have with all the room in the world. */
  size: Size;
  window: Size;
  /** The side to open on when both have room. */
  side?: 'below' | 'above';
  /** Which edges line up: both left edges, or both right ones. */
  align?: 'start' | 'end';
  /** A place it must stay out of, such as the bar TV, which is drawn over the page. */
  avoid?: Box | null;
}

export function placeFloating({
  opener,
  size,
  window,
  side = 'below',
  align = 'start',
  avoid = null,
}: PlaceRequest): Placement {
  const farthest = Math.max(EDGE, window.width - EDGE - size.width);
  const across = (left: number) => Math.min(Math.max(left, EDGE), farthest);
  const left = across(align === 'start' ? opener.left : opener.right - size.width);

  const sides = side === 'below' ? (['below', 'above'] as const) : (['above', 'below'] as const);
  const [first, second] = sides.map((s) => onSide(s, left, opener, size, window)) as [
    Placement,
    Placement,
  ];
  const fits = (p: Placement) => size.height <= p.maxHeight;
  const ranked =
    fits(first) || (!fits(second) && first.maxHeight >= second.maxHeight)
      ? [first, second]
      : [second, first];
  if (avoid === null) return ranked[0] as Placement;

  // Clear of the place to avoid: on either side of the opener, or shifted to its near edge.
  const clear = ranked
    .flatMap((p) => [p, { ...p, left: across(avoid.left - GAP - size.width) }])
    .filter((p) => !overlap(boxAt(p, size), avoid));
  return clear.find(fits) ?? clear[0] ?? (ranked[0] as Placement);
}

function onSide(
  side: 'below' | 'above',
  left: number,
  opener: Box,
  size: Size,
  window: Size,
): Placement {
  if (side === 'below') {
    const top = Math.min(Math.max(opener.bottom + GAP, EDGE), window.height - EDGE);
    return { left, top, maxHeight: window.height - EDGE - top };
  }
  const bottom = Math.max(Math.min(opener.top - GAP, window.height - EDGE), EDGE);
  const maxHeight = bottom - EDGE;
  return { left, top: bottom - Math.min(size.height, maxHeight), maxHeight };
}

function boxAt({ left, top, maxHeight }: Placement, size: Size): Box {
  const height = Math.min(size.height, maxHeight);
  return { left, top, right: left + size.width, bottom: top + height };
}

function overlap(a: Box, b: Box): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

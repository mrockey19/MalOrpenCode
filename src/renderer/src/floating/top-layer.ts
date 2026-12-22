import { placeFloating, type Box, type PlaceRequest } from './place';

/** The page's slot under the bar TV's view, which is drawn over anything placed there. */
const NATIVE_VIEW = '[data-native-view]';

export type Placing = Pick<PlaceRequest, 'side' | 'align'> & {
  /** As wide as its opener, for a list that belongs to a box. */
  matchWidth?: boolean;
  /** Placed clear of the bar TV, for what doesn't make it step aside. */
  clearOfNativeView?: boolean;
};

/**
 * Opens an element (one with the `popover` attribute) in the browser's top layer beside its
 * opener, and keeps it placed as either changes size or the page around them moves. Says so when
 * the opener is no longer drawn, in a folded panel say, for it to close. Returns what stops that.
 */
export function openInTopLayer(
  element: HTMLElement,
  opener: Element,
  how: Placing,
  onOpenerGone: () => void,
): () => void {
  if (!element.matches(':popover-open')) element.showPopover();
  const place = () => {
    if (opener.getClientRects().length === 0) {
      onOpenerGone();
      return;
    }
    const around = opener.getBoundingClientRect();
    // Measured at its natural size, then held to the room there is.
    const scrolled = element.scrollTop;
    element.style.maxHeight = '';
    if (how.matchWidth === true) element.style.width = `${String(around.width)}px`;
    const natural = element.getBoundingClientRect();
    const at = placeFloating({
      opener: around,
      size: { width: Math.ceil(natural.width), height: Math.ceil(natural.height) },
      window: { width: window.innerWidth, height: window.innerHeight },
      ...(how.side !== undefined && { side: how.side }),
      ...(how.align !== undefined && { align: how.align }),
      avoid: how.clearOfNativeView === true ? nativeViewBox() : null,
    });
    element.style.left = `${String(at.left)}px`;
    element.style.top = `${String(at.top)}px`;
    element.style.maxHeight = `${String(at.maxHeight)}px`;
    element.scrollTop = scrolled;
  };
  place();
  const resized = new ResizeObserver(place);
  resized.observe(element);
  // The opener moves without changing size when something it is in does.
  for (let at: Element | null = opener; at !== null; at = at.parentElement) resized.observe(at);
  const onScroll = (event: Event) => {
    if (event.target instanceof Node && event.target.contains(opener)) place();
  };
  window.addEventListener('resize', place);
  window.addEventListener('scroll', onScroll, true);
  return () => {
    resized.disconnect();
    window.removeEventListener('resize', place);
    window.removeEventListener('scroll', onScroll, true);
  };
}

function nativeViewBox(): Box | null {
  const box = document.querySelector(NATIVE_VIEW)?.getBoundingClientRect();
  return box === undefined || box.width === 0 || box.height === 0 ? null : box;
}

/** Whether a dialog waits for an answer. */
export function modalOpen(): boolean {
  return document.querySelector('[role="dialog"][aria-modal="true"]') !== null;
}

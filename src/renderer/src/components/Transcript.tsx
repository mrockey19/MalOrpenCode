import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from 'react';
import type { Item } from '../conversation/items';
import { WINDOW_AFTER, transcriptWindow } from '../conversation/window';
import type { BarState } from '../../../shared/bar';
import type { SessionInfo } from '../../../shared/workspace';
import { realSelectionText } from '../effects/rehype-slur';
import fx from '../effects/effects.module.css';
import { Wall } from './Decor';
import { BarStateContext, ItemView } from './ItemView';
import styles from './conversation.module.css';

/** How far above and below the screen a long transcript keeps items on the page. */
const OVERSCAN_PX = 1_000;
/** How close to the bottom counts as following the newest message. */
const PINNED_WITHIN_PX = 80;
const isAtBottom = (el: HTMLElement) =>
  el.scrollHeight - el.scrollTop - el.clientHeight < PINNED_WITHIN_PX;

interface View {
  scrollTop: number;
  viewport: number;
  /** The space between items, read from the stylesheet. */
  gap: number;
}

export interface TranscriptHandle {
  /** Goes to the newest message, wherever the user had scrolled, and follows it from there. */
  showNewest(): void;
}

/**
 * The conversation, following the newest message while the user is at the bottom. A long one is
 * windowed: only the items around the screen are on the page (see conversation/window.ts).
 */
export function Transcript({
  session,
  items,
  loading,
  working,
  barState = null,
  children,
  ref,
}: {
  session: SessionInfo;
  items: Item[];
  loading: boolean;
  working: boolean;
  /** How drunk he is now: the conversation sways with it. */
  barState?: BarState | null;
  /** What follows the last item: the line saying what he's doing now. */
  children?: ReactNode;
  ref?: Ref<TranscriptHandle>;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const pinnedNow = useRef(true);
  /** Where following the newest last left the scroll. */
  const leftAt = useRef(0);
  const [pinned, setPinned] = useState(true);
  const [view, setView] = useState<View>({ scrollTop: 0, viewport: 800, gap: 12 });
  const [heights, setHeights] = useState<ReadonlyMap<string, number>>(() => new Map());
  const windowed = items.length > WINDOW_AFTER;

  const ids = useMemo(() => items.map((item) => item.id), [items]);
  const shown = useMemo(
    () =>
      transcriptWindow({
        ids,
        heights,
        gap: view.gap,
        scrollTop: view.scrollTop,
        viewport: view.viewport,
        overscan: OVERSCAN_PX,
        pinned,
      }),
    [ids, heights, view, pinned],
  );

  const followNewest = useCallback((el: HTMLElement) => {
    if (!pinnedNow.current) return;
    // Further up than it was left: the user scrolled, and the scroll event is still to come.
    if (el.scrollTop < leftAt.current && !isAtBottom(el)) return;
    el.scrollTop = el.scrollHeight;
    leftAt.current = el.scrollTop;
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      showNewest() {
        pinnedNow.current = true;
        leftAt.current = 0;
        setPinned(true);
        if (scroller.current) followNewest(scroller.current);
      },
    }),
    [followNewest],
  );

  useLayoutEffect(() => {
    if (scroller.current) followNewest(scroller.current);
  }, [items, shown, followNewest]);

  // Content also grows after a render (an output opening, a card laying out): stay at the bottom.
  useEffect(() => {
    const el = scroller.current;
    const inner = content.current;
    if (!el || !inner) return;
    const observer = new ResizeObserver(() => {
      followNewest(el);
      const gap = parseFloat(getComputedStyle(inner).rowGap) || 0;
      setView((current) =>
        current.viewport === el.clientHeight && current.gap === gap
          ? current
          : { ...current, viewport: el.clientHeight, gap },
      );
    });
    observer.observe(inner);
    observer.observe(el);
    return () => observer.disconnect();
  }, [followNewest]);

  // A windowed transcript measures the items on the page, so the spacers hold their real heights.
  const itemObserver = useRef<ResizeObserver | null>(null);
  const observed = useRef(new Set<Element>());
  useEffect(() => {
    const observer = new ResizeObserver((entries) => {
      setHeights((current) => {
        let next: Map<string, number> | null = null;
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.itemId;
          const height = entry.borderBoxSize[0]?.blockSize;
          if (id === undefined || height === undefined) continue;
          if (Math.abs((current.get(id) ?? -1) - height) < 0.5) continue;
          next ??= new Map(current);
          next.set(id, height);
        }
        return next ?? current;
      });
    });
    itemObserver.current = observer;
    const watched = observed.current;
    return () => {
      observer.disconnect();
      watched.clear();
    };
  }, []);
  useLayoutEffect(() => {
    const observer = itemObserver.current;
    const inner = content.current;
    if (!observer || !inner) return;
    const onPage = new Set<Element>(
      windowed ? inner.querySelectorAll(':scope > [data-item-id]') : [],
    );
    for (const el of observed.current) if (!onPage.has(el)) observer.unobserve(el);
    for (const el of onPage) if (!observed.current.has(el)) observer.observe(el);
    observed.current = onPage;
  });

  return (
    <div
      ref={scroller}
      className={`${styles.transcript} ${barState === 'blackout' ? fx.vignette : ''}`}
      // Following the newest places the scroll itself; the browser moving it too would look like
      // the user scrolling up.
      style={{ overflowAnchor: pinned ? 'none' : 'auto' }}
      onScroll={(e) => {
        const el = e.currentTarget;
        const atBottom = isAtBottom(el);
        pinnedNow.current = atBottom;
        leftAt.current = el.scrollTop;
        if (atBottom !== pinned) setPinned(atBottom);
        if (
          windowed &&
          (atBottom !== pinned || Math.abs(el.scrollTop - view.scrollTop) > OVERSCAN_PX / 3)
        ) {
          setView((current) => ({ ...current, scrollTop: el.scrollTop }));
        }
      }}
      aria-label="Conversation"
      aria-busy={loading}
      data-items={items.length}
      onCopy={(event) => {
        // Slurring is for the screen: a copy holds the words he really wrote.
        const real = realSelectionText(window.getSelection());
        if (real === null) return;
        event.clipboardData.setData('text/plain', real);
        event.preventDefault();
      }}
    >
      {items.length === 0 && !loading && !working && <Wall />}
      <div ref={content} className={styles.items}>
        {shown.before > 0 && <div aria-hidden style={{ height: shown.before }} />}
        <BarStateContext.Provider value={barState}>
          {items.slice(shown.start, shown.end).map((item) => (
            <ItemView key={item.id} item={item} session={session} working={working} />
          ))}
        </BarStateContext.Provider>
        {shown.after > 0 && <div aria-hidden style={{ height: shown.after }} />}
        {children}
      </div>
    </div>
  );
}

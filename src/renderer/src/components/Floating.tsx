import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type AriaRole,
  type ReactNode,
  type RefObject,
} from 'react';
import { openInTopLayer, type Placing } from '../floating/top-layer';
import styles from './floating.module.css';

/**
 * What opens over the page: menus, lists and cards (`Floating`), and tooltips (`Tooltips`). They
 * open in the browser's top layer, so nothing in the page clips or covers them, and are placed
 * whole inside the window. The bar TV is a native view drawn above even that: it steps aside
 * while a Floating is open, and tooltips open clear of it.
 */

/**
 * A menu, list or card beside what opened it. Escape, or a click or focus anywhere else, closes
 * it, and focus goes back to the opener unless it has gone somewhere of its own.
 */
export function Floating({
  opener,
  onClose,
  role,
  label,
  className = '',
  takesFocus = false,
  children,
  side,
  align,
  matchWidth,
}: Omit<Placing, 'clearOfNativeView'> & {
  opener: RefObject<HTMLElement | null>;
  onClose: () => void;
  role: AriaRole;
  label: string;
  className?: string | undefined;
  /** Whether focus moves to its first control as it opens. */
  takesFocus?: boolean;
  children: ReactNode;
}) {
  const close = useRef(onClose);
  useLayoutEffect(() => {
    close.current = onClose;
  });
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!box.current || !opener.current) return;
    const how = { side, align, matchWidth };
    return openInTopLayer(box.current, opener.current, how, () => close.current());
  }, [opener, side, align, matchWidth]);
  useEffect(() => {
    const from = opener.current;
    if (takesFocus) focusables(box.current)[0]?.focus({ preventScroll: true });
    const elsewhere = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (box.current?.contains(target) === true || from?.contains(target) === true) return;
      close.current();
    };
    // Escape closes this and nothing else: it is taken before the app's own shortcuts see it.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      close.current();
    };
    window.addEventListener('mousedown', elsewhere, true);
    window.addEventListener('focusin', elsewhere, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('mousedown', elsewhere, true);
      window.removeEventListener('focusin', elsewhere, true);
      window.removeEventListener('keydown', onKey, true);
      // Focus that was in here fell to the page as it closed; a dialog or field that opened
      // instead keeps it.
      requestAnimationFrame(() => {
        if (document.activeElement === document.body) from?.focus({ preventScroll: true });
      });
    };
  }, [opener, takesFocus]);

  return (
    <div
      ref={box}
      popover="manual"
      role={role}
      aria-label={label}
      data-floating
      className={`${styles.floating} ${className}`}
    >
      {children}
    </div>
  );
}

/** The controls in an element that focus can move to, in order. */
export function focusables(element: HTMLElement | null): HTMLElement[] {
  return [
    ...(element?.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href]',
    ) ?? []),
  ];
}

const TIP_DELAY_MS = 450;
const HIDES_TIP = ['pointerdown', 'keydown', 'focusout', 'wheel'] as const;
/** Moving on from one tooltip to the next within this long shows the next at once. */
const TIP_LINGER_MS = 300;

/**
 * Every tooltip in the app: anything with `data-tip` shows it when the pointer rests there or the
 * keyboard gets there. Mounted once.
 */
export function Tooltips() {
  const [tip, setTip] = useState<{ opener: HTMLElement; text: string } | null>(null);
  const id = useId();
  useEffect(() => {
    let over: HTMLElement | null = null;
    let waiting: ReturnType<typeof setTimeout> | undefined;
    let hiddenAt = -Infinity;
    let showing = false;
    const hide = () => {
      clearTimeout(waiting);
      if (showing) hiddenAt = performance.now();
      showing = false;
      over = null;
      setTip(null);
    };
    const showFor = (opener: HTMLElement) => {
      const text = opener.dataset.tip ?? '';
      if (text === '' || !opener.isConnected) return;
      showing = true;
      setTip({ opener, text });
    };
    const onPointer = (event: PointerEvent) => {
      const opener = tipped(event.target);
      if (opener === over) return;
      hide();
      if (opener === null) return;
      over = opener;
      const soon = performance.now() - hiddenAt < TIP_LINGER_MS;
      waiting = setTimeout(() => showFor(opener), soon ? 0 : TIP_DELAY_MS);
    };
    const onFocus = (event: FocusEvent) => {
      const opener = tipped(event.target);
      if (opener === null || !opener.matches(':focus-visible')) return;
      hide();
      showFor(opener);
    };
    const passive = { capture: true, passive: true };
    document.addEventListener('pointerover', onPointer, passive);
    document.documentElement.addEventListener('pointerleave', hide);
    document.addEventListener('focusin', onFocus, passive);
    for (const event of HIDES_TIP) {
      document.addEventListener(event, hide, passive);
    }
    return () => {
      hide();
      document.removeEventListener('pointerover', onPointer, passive);
      document.documentElement.removeEventListener('pointerleave', hide);
      document.removeEventListener('focusin', onFocus, passive);
      for (const event of HIDES_TIP) {
        document.removeEventListener(event, hide, passive);
      }
    };
  }, []);

  const opener = tip?.opener;
  useEffect(() => {
    if (opener === undefined) return;
    opener.setAttribute('aria-describedby', id);
    return () => opener.removeAttribute('aria-describedby');
  }, [opener, id]);

  return tip === null ? null : (
    <Tooltip key={tip.text} id={id} {...tip} onGone={() => setTip(null)} />
  );
}

function Tooltip({
  id,
  opener,
  text,
  onGone,
}: {
  id: string;
  opener: HTMLElement;
  text: string;
  onGone: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const gone = useRef(onGone);
  useLayoutEffect(() => {
    if (!box.current) return;
    return openInTopLayer(box.current, opener, { clearOfNativeView: true }, () => gone.current());
  }, [opener]);
  return (
    <div
      ref={box}
      id={id}
      popover="manual"
      role="tooltip"
      className={`${styles.floating} ${styles.tooltip}`}
    >
      <span className={styles.tooltipText}>{text}</span>
    </div>
  );
}

/** What has the tooltip for a place in the page: none while its own menu is open, under it. */
function tipped(target: EventTarget | null): HTMLElement | null {
  const opener = target instanceof Element ? target.closest<HTMLElement>('[data-tip]') : null;
  return opener?.querySelector('[data-floating]') ? null : opener;
}

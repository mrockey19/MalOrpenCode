import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { LORTLE_URL } from '../../../shared/channels';
import type { TabInfo } from '../../../shared/ports/browser';
import { sendToBrowser, useBrowser } from '../browser/browser-link';
import { isBusy } from '../conversation/busy';
import { tellBartender } from '../pranks/bartender';
import { MANY_BROWSER_TABS } from '../../../shared/pranks';
import { useApp } from '../state';
import app from './app.module.css';
import styles from './panes.module.css';

/**
 * The bar TV in the side pane: the session's tabs, an address bar, the channel notice, who is
 * driving, and a slot the browser view is laid over. The view is a native view drawn above the
 * page, so while a dialog, menu, list or card is open it steps aside.
 */
export function BrowserPane({ sessionId }: { sessionId: string }) {
  const state = useBrowser((s) => s.states[sessionId]);
  const epoch = useBrowser((s) => s.epoch);
  const busy = useApp((s) => isBusy(s.views[sessionId]));
  // Claude drives only while he is at it; the user's hold on the wheel lasts until let go.
  const driving =
    state?.driving === 'user' ? 'user' : state?.driving === 'claude' && busy ? 'claude' : null;
  const tabs = state?.tabs ?? [];
  const tabCount = tabs.length;
  useEffect(() => {
    if (tabCount >= MANY_BROWSER_TABS)
      tellBartender('browser-tabs', { sessionId, count: tabCount });
  }, [tabCount, sessionId]);
  const active = tabs.find((t) => t.id === state?.activeTabId) ?? null;
  const activeId = active?.id ?? null;
  const covered = useOverlayOpen();
  const slot = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = slot.current;
    const hide = () => sendToBrowser({ type: 'show', sessionId: null, bounds: null });
    if (!element || covered || activeId === null) {
      hide();
      return;
    }
    const place = () => {
      const box = element.getBoundingClientRect();
      if (box.width < 1 || box.height < 1) {
        hide();
        return;
      }
      sendToBrowser({
        type: 'show',
        sessionId,
        bounds: {
          x: Math.max(0, Math.round(box.left)),
          y: Math.max(0, Math.round(box.top)),
          width: Math.round(box.width),
          height: Math.round(box.height),
        },
      });
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(element);
    observer.observe(document.body);
    window.addEventListener('resize', place);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
      hide();
    };
  }, [sessionId, activeId, covered, epoch]);

  const newTab = () => sendToBrowser({ type: 'new-tab', sessionId });

  if (active === null) {
    return (
      <div className={styles.paneColumn}>
        <Driving sessionId={sessionId} driving={driving} />
        <div className={styles.browserEmpty}>
          <p>Nothing to see here. Like your social life.</p>
          <button type="button" className={app.button} onClick={newTab}>
            New tab
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.paneColumn}>
      <div className={styles.paneBar}>
        <div className={styles.termTabs} role="tablist" aria-label="Browser tabs">
          {tabs.map((tab) => (
            <span
              key={tab.id}
              className={`${styles.termTab} ${tab.id === active?.id ? styles.termTabOn : ''}`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab.id === active?.id}
                className={`${styles.termTabButton} ${styles.browserTabTitle}`}
                data-tip={tab.url}
                onClick={() => sendToBrowser({ type: 'select-tab', sessionId, tabId: tab.id })}
              >
                {tab.loading ? '… ' : ''}
                {tab.title || 'New tab'}
              </button>
              <button
                type="button"
                className={styles.termClose}
                aria-label={`Close tab ${tab.title}`}
                onClick={() => sendToBrowser({ type: 'close-tab', sessionId, tabId: tab.id })}
              >
                ×
              </button>
            </span>
          ))}
        </div>
        <button
          type="button"
          className={styles.termNew}
          aria-label="New tab"
          data-tip="New tab"
          onClick={newTab}
        >
          +
        </button>
      </div>
      <AddressBar sessionId={sessionId} tab={active} />
      {active.notice && (
        <div
          className={styles.channelNotice}
          role="status"
          aria-label="Channel notice"
          data-kind={active.notice.kind}
        >
          {active.notice.text}
        </div>
      )}
      <Driving sessionId={sessionId} driving={driving} />
      <div
        ref={slot}
        className={styles.browserSlot}
        data-testid="browser-slot"
        data-native-view={covered ? undefined : ''}
      />
    </div>
  );
}

/** Who is driving: Claude while its browser tools act, the user once they take the wheel. */
function Driving({ sessionId, driving }: { sessionId: string; driving: 'claude' | 'user' | null }) {
  if (driving === 'claude') {
    return (
      <div className={styles.driving}>
        <span>● Claude is driving</span>
        <button
          type="button"
          className={styles.drivingButton}
          onClick={() => sendToBrowser({ type: 'take-over', sessionId, takenOver: true })}
        >
          Take over
        </button>
      </div>
    );
  }
  if (driving === 'user') {
    return (
      <div className={`${styles.driving} ${styles.drivingUser}`}>
        <span>You have the wheel. Claude&rsquo;s browser tools wait.</span>
        <button
          type="button"
          className={styles.drivingButton}
          onClick={() => sendToBrowser({ type: 'take-over', sessionId, takenOver: false })}
        >
          Hand it back
        </button>
      </div>
    );
  }
  return null;
}

function AddressBar({ sessionId, tab }: { sessionId: string; tab: TabInfo }) {
  const shown = tab.url.startsWith(LORTLE_URL) ? '' : tab.url;
  const [text, setText] = useState(shown);
  const editing = useRef(false);
  // Once a load ends, the bar shows where the tab is, even when a swap landed it where it was.
  useEffect(() => {
    if (!editing.current) setText(shown);
  }, [shown, tab.id, tab.loading]);

  const go = (direction: 'back' | 'forward' | 'reload') =>
    sendToBrowser({ type: 'go', sessionId, tabId: tab.id, direction });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim().length === 0) return;
    editing.current = false;
    sendToBrowser({ type: 'navigate', sessionId, tabId: tab.id, address: text });
  };

  return (
    <form className={styles.addressBar} onSubmit={submit}>
      <button
        type="button"
        className={styles.navButton}
        aria-label="Back"
        disabled={!tab.canGoBack}
        onClick={() => go('back')}
      >
        ◀
      </button>
      <button
        type="button"
        className={styles.navButton}
        aria-label="Forward"
        disabled={!tab.canGoForward}
        onClick={() => go('forward')}
      >
        ▶
      </button>
      <button
        type="button"
        className={styles.navButton}
        aria-label="Reload"
        onClick={() => go('reload')}
      >
        ⟳
      </button>
      <input
        className={styles.address}
        aria-label="Address"
        value={text}
        placeholder="Address"
        spellCheck={false}
        onFocus={() => (editing.current = true)}
        onBlur={() => (editing.current = false)}
        onChange={(event) => {
          // Typing again after Enter keeps focus here: a load that ends now mustn't clobber it.
          editing.current = true;
          setText(event.target.value);
        }}
      />
    </form>
  );
}

/**
 * Whether a dialog, or a menu, list or card, is open, which the native browser view would
 * otherwise cover.
 */
function useOverlayOpen(): boolean {
  const [open, setOpen] = useState(() => overlayShowing());
  useEffect(() => {
    const observer = new MutationObserver(() => setOpen(overlayShowing()));
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  return open;
}

function overlayShowing(): boolean {
  return document.querySelector('[role="dialog"], [data-floating]') !== null;
}

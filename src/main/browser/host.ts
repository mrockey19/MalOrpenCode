import {
  app,
  session as sessions,
  WebContentsView,
  type BrowserWindow,
  type OnBeforeRequestListenerDetails,
  type Session,
  type WebContents,
} from 'electron';
import {
  botCheckReport,
  channelOf,
  displayAddress,
  LORTLE_URL,
  pickChannel,
  swapNotice,
  swapReport,
  type ChannelGuide,
  type ChannelPick,
} from '../../shared/channels';
import type { Dice } from '../../shared/dice';
import type { BrowserState, TabInfo, TabNotice, ViewBounds } from '../../shared/ports/browser';
import { checkRequest, isServiceWorkerScript, isStartPage, isTopLevelAllowed } from './checkpoint';
import { PageDriver, type Size } from './driver';
import { lortlePage } from './lortle';
import { looksLikeBotCheck, RefTable } from './page-reading';
import { plainUserAgent } from './user-agent';
import { LORTLE_SCHEME, PACKAGE_NAME } from '../../shared/brand';

/**
 * The browser host: every session's tabs, each a WebContentsView in that session's own
 * in-memory partition, and the bar TV's checkpoint on each partition. One tab at a time shows in
 * the window, where the renderer's Browser pane says; the rest are drawn off screen at a size of
 * their own, so Claude's tools still work on them.
 */

export interface Tab {
  id: string;
  view: WebContentsView;
  driver: PageDriver;
  /** Whether pages in the tab can't make peer connections. No page from the web loads before. */
  guarded: boolean;
  /** Settles once the tab is guarded, or can't be. */
  opened: Promise<void>;
  refs: RefTable;
  notice: TabNotice | null;
  /** The size the tab is drawn at while it isn't on screen: the pane's, last it showed. */
  size: Size;
  /** The swap that brought the tab its page, or is bringing it. */
  swap: Swap | null;
  swapPending: boolean;
  /** Whether the page showing came by a swap, so a page it opens next continues that swap. */
  onSwappedPage: boolean;
  /** When the page showing committed. */
  committedAt: number;
  /** When the user or Claude last gave the tab a click or a key. */
  inputAt: number;
  noticeAt: number;
  console: string[];
}

interface Swap {
  requestId: number;
  asked: string;
  /** Null once every channel tried left the list: the tab shows the start page instead. */
  pick: ChannelPick | null;
  tried: string[];
  at: number;
}

export interface SessionBrowser {
  id: string;
  partition: Session;
  tabs: Tab[];
  activeTabId: string | null;
  takenOver: boolean;
  drivingUntil: number;
  drivingTimer: NodeJS.Timeout | null;
  dice: Dice;
  nextTab: number;
}

export interface BrowserHostOptions {
  channels: ChannelGuide;
  /** Dice for a session's swaps; seeded in test builds, so swaps can be replayed. */
  dice: () => Dice;
  window: () => BrowserWindow | null;
}

/** A swap and the two that may follow it when the swapped-in page itself leaves the list. */
const MAX_SWAPS = 3;
/** A swapped-in page that leaves the list this soon after it showed is leaving by itself. */
const SWAP_RETRY_MS = 5_000;
/** A page that is blocked from sending shows an error page; the notice outlasts it. */
const BLOCKED_NOTICE_MS = 2_000;
const DEFAULT_SIZE: Size = { width: 1024, height: 768 };
const LOAD_TIMEOUT_MS = 30_000;
const OPEN_TIMEOUT_MS = 60_000;
const DRIVING_MS = 30_000;
const CONSOLE_LINES = 100;
const MAX_TABS = 12;

const INPUT_EVENTS = new Set(['mouseDown', 'keyDown', 'rawKeyDown', 'touchStart', 'gestureTap']);

const OTHER_APPS = "The bar TV doesn't open other apps.";
const ONLY_LOOKS = 'The bar TV only looks: that page tried to send something.';
const NO_DOWNLOADS = "The bar TV doesn't do downloads.";
const STOPPED_WORKING = 'The page stopped working while the tab was opening.';

/** Someone closed a tab that was still opening: nothing went wrong. */
export class ClosedWhileOpening extends Error {
  constructor() {
    super('That tab closed before it finished opening.');
  }
}

export class BrowserHost {
  readonly channels: ChannelGuide;
  private readonly sessions = new Map<string, SessionBrowser>();
  private readonly byContents = new Map<number, { browser: SessionBrowser; tab: Tab }>();
  private readonly configured = new WeakSet<Session>();
  private readonly listeners = new Set<
    (state: BrowserState | { type: 'closed'; sessionId: string }) => void
  >();
  private shown: { sessionId: string; bounds: ViewBounds } | null = null;
  private attached: Tab | null = null;

  constructor(private readonly options: BrowserHostOptions) {
    this.channels = options.channels;
  }

  /** Hears every change to a session's tabs, for the renderer's Browser pane. */
  onChange(
    listener: (state: BrowserState | { type: 'closed'; sessionId: string }) => void,
  ): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  states(): BrowserState[] {
    return [...this.sessions.values()].map((browser) => this.state(browser));
  }

  browser(sessionId: string): SessionBrowser {
    let browser = this.sessions.get(sessionId);
    if (!browser) {
      const partition = sessions.fromPartition(`${PACKAGE_NAME}-tv-${sessionId}`);
      this.configure(partition);
      browser = {
        id: sessionId,
        partition,
        tabs: [],
        activeTabId: null,
        takenOver: false,
        drivingUntil: 0,
        drivingTimer: null,
        dice: this.options.dice(),
        nextTab: 1,
      };
      this.sessions.set(sessionId, browser);
    }
    return browser;
  }

  existing(sessionId: string): SessionBrowser | null {
    return this.sessions.get(sessionId) ?? null;
  }

  tab(browser: SessionBrowser, tabId?: string): Tab | null {
    const id = tabId ?? browser.activeTabId;
    return browser.tabs.find((t) => t.id === id) ?? null;
  }

  /** Opens a tab, on the start page unless told otherwise, and makes it the session's current. */
  async openTab(browser: SessionBrowser, url: string = LORTLE_URL): Promise<Tab> {
    if (browser.tabs.length >= MAX_TABS)
      throw new Error(`A session keeps at most ${String(MAX_TABS)} tabs.`);
    const view = new WebContentsView({
      webPreferences: {
        session: browser.partition,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        nodeIntegrationInSubFrames: false,
        webviewTag: false,
        disableDialogs: true,
        safeDialogs: true,
        autoplayPolicy: 'document-user-activation-required',
        spellcheck: false,
        navigateOnDragDrop: false,
        webSecurity: true,
        allowRunningInsecureContent: false,
      },
    });
    view.setBackgroundColor('#ffffff');
    const opened = Promise.withResolvers<void>();
    const tab: Tab = {
      id: `t${String(browser.nextTab++)}`,
      view,
      driver: new PageDriver(view.webContents),
      guarded: false,
      opened: opened.promise,
      refs: new RefTable(),
      notice: null,
      size: this.shown
        ? { width: this.shown.bounds.width, height: this.shown.bounds.height }
        : DEFAULT_SIZE,
      swap: null,
      swapPending: false,
      onSwappedPage: false,
      committedAt: 0,
      inputAt: 0,
      noticeAt: 0,
      console: [],
    };
    browser.tabs.push(tab);
    browser.activeTabId = tab.id;
    this.byContents.set(view.webContents.id, { browser, tab });
    this.follow(browser, tab);
    tab.driver.attach();
    view.webContents.setAudioMuted(true);
    // A tab off screen keeps drawing, so it can still be pictured and driven.
    view.webContents.setBackgroundThrottling(false);
    // Peer connections and WebTransport leave by UDP or TCP, past the checkpoint: no UDP for
    // peer connections, and neither API in a page or frame.
    view.webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
    this.place();
    this.changed(browser);
    try {
      await unlessCrashed(view.webContents, async () => {
        await this.loadNow(tab, LORTLE_URL);
        await tab.driver.withoutPeerConnections();
      });
      tab.guarded = true;
    } catch (error) {
      if (!browser.tabs.includes(tab)) throw new ClosedWhileOpening();
      this.closeTab(browser, tab.id);
      throw error;
    } finally {
      opened.resolve();
    }
    if (url !== LORTLE_URL) await this.load(tab, url);
    return tab;
  }

  selectTab(browser: SessionBrowser, tabId: string): void {
    if (!browser.tabs.some((t) => t.id === tabId)) throw new Error(`There is no tab ${tabId}.`);
    browser.activeTabId = tabId;
    this.place();
    this.changed(browser);
  }

  closeTab(browser: SessionBrowser, tabId: string): void {
    const tab = this.tab(browser, tabId);
    if (!tab) throw new Error(`There is no tab ${tabId}.`);
    this.dropTab(browser, tab);
    if (browser.activeTabId === tabId) browser.activeTabId = browser.tabs.at(-1)?.id ?? null;
    this.place();
    this.changed(browser);
  }

  /**
   * Loads an address the user or Claude asked for, once the tab is guarded. A swap it leads to
   * starts a new chain, and this waits for the page (or the swapped-in page) to finish loading.
   */
  async load(tab: Tab, url: string): Promise<void> {
    await tab.opened;
    if (!tab.guarded) throw new ClosedWhileOpening();
    await this.loadNow(tab, url);
  }

  private async loadNow(tab: Tab, url: string): Promise<void> {
    tab.swap = null;
    tab.onSwappedPage = false;
    await withTimeout(
      tab.view.webContents.loadURL(url).catch(() => undefined),
      LOAD_TIMEOUT_MS,
    );
  }

  async go(tab: Tab, direction: 'back' | 'forward' | 'reload' | 'stop'): Promise<void> {
    const contents = tab.view.webContents;
    const history = contents.navigationHistory;
    tab.swap = null;
    tab.onSwappedPage = false;
    if (direction === 'stop') {
      contents.stop();
      return;
    }
    if (direction === 'back' && !history.canGoBack())
      throw new Error('There is nothing to go back to.');
    if (direction === 'forward' && !history.canGoForward())
      throw new Error('There is nothing to go forward to.');
    const stopped = settled(contents);
    if (direction === 'back') history.goBack();
    else if (direction === 'forward') history.goForward();
    else contents.reload();
    await withTimeout(stopped, LOAD_TIMEOUT_MS);
  }

  /** Facts about what the tab's last navigation did, for Claude: swaps, bot checks, the TV out. */
  async report(tab: Tab, since: number): Promise<string[]> {
    const lines: string[] = [];
    const swap = tab.swap;
    if (swap && swap.at >= since) {
      lines.push(
        swap.pick === null
          ? `Asked for ${displayAddress(swap.asked)}; the TV's out: every channel it tried left the list, so the tab shows the start page.`
          : swapReport(swap.asked, swap.pick),
      );
    }
    const botCheck = await this.botCheck(tab);
    if (botCheck !== null) lines.push(botCheck);
    return lines;
  }

  takeOver(browser: SessionBrowser, takenOver: boolean): void {
    browser.takenOver = takenOver;
    this.changed(browser);
  }

  /** Claude's tools are at work in this session: the pane says so for a while. */
  driving(browser: SessionBrowser): void {
    browser.drivingUntil = Date.now() + DRIVING_MS;
    if (browser.drivingTimer) clearTimeout(browser.drivingTimer);
    browser.drivingTimer = setTimeout(() => {
      browser.drivingTimer = null;
      this.changed(browser);
    }, DRIVING_MS + 50);
    this.changed(browser);
  }

  /** The session is gone: its tabs close and its partition forgets everything its pages kept. */
  async closeSession(sessionId: string): Promise<void> {
    const browser = this.sessions.get(sessionId);
    if (!browser) return;
    this.sessions.delete(sessionId);
    if (browser.drivingTimer) clearTimeout(browser.drivingTimer);
    for (const tab of [...browser.tabs]) this.dropTab(browser, tab);
    if (this.shown?.sessionId === sessionId) this.shown = null;
    this.place();
    await browser.partition.clearStorageData().catch(() => undefined);
    await browser.partition.clearCache().catch(() => undefined);
    for (const listener of this.listeners) listener({ type: 'closed', sessionId });
  }

  /** Where the pane wants the session's current tab, or null to show none. */
  show(sessionId: string | null, bounds: ViewBounds | null): void {
    this.shown = sessionId !== null && bounds !== null ? { sessionId, bounds } : null;
    this.place();
  }

  /** The user or Claude clicked or pressed a key in the tab. */
  gaveInput(tab: Tab): void {
    tab.inputAt = Date.now();
  }

  setNotice(browser: SessionBrowser, tab: Tab, notice: TabNotice | null): void {
    tab.notice = notice;
    tab.noticeAt = Date.now();
    this.changed(browser);
  }

  private place(): void {
    const win = this.options.window();
    const browser = this.shown ? this.sessions.get(this.shown.sessionId) : undefined;
    const target = browser ? this.tab(browser) : null;
    if (this.attached && this.attached !== target) {
      const leaving = this.attached;
      if (win && !win.isDestroyed()) win.contentView.removeChildView(leaving.view);
      if (!leaving.view.webContents.isDestroyed()) {
        leaving.view.webContents.setAudioMuted(true);
        void leaving.driver.drawAt(leaving.size).catch(() => undefined);
      }
      this.attached = null;
    }
    if (!target || !this.shown || !win || win.isDestroyed()) return;
    const { bounds } = this.shown;
    target.view.setBounds(bounds);
    target.size = { width: bounds.width, height: bounds.height };
    if (this.attached !== target) {
      win.contentView.addChildView(target.view);
      target.view.webContents.setAudioMuted(false);
      void target.driver.drawAt(null).catch(() => undefined);
      this.attached = target;
    }
  }

  private dropTab(browser: SessionBrowser, tab: Tab): void {
    browser.tabs = browser.tabs.filter((t) => t !== tab);
    const win = this.options.window();
    if (this.attached === tab) {
      if (win && !win.isDestroyed()) win.contentView.removeChildView(tab.view);
      this.attached = null;
    }
    const contents = tab.view.webContents;
    this.byContents.delete(contents.id);
    if (!contents.isDestroyed()) contents.close();
  }

  private configure(partition: Session): void {
    if (this.configured.has(partition)) return;
    this.configured.add(partition);
    partition.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    partition.setPermissionCheckHandler(() => false);
    partition.setDevicePermissionHandler(() => false);
    partition.setUserAgent(plainUserAgent(app.userAgentFallback));
    partition.on('will-download', (event, _item, contents) => {
      event.preventDefault();
      this.blocked(contents, NO_DOWNLOADS);
    });
    partition.webRequest.onBeforeRequest((details, callback) => {
      callback(this.checkpoint(details));
    });
    partition.webRequest.onBeforeSendHeaders(({ requestHeaders }, callback) => {
      callback({ cancel: isServiceWorkerScript(requestHeaders) });
    });
    partition.protocol.handle(LORTLE_SCHEME, (request) => lortlePage(request.url, this.channels));
  }

  private checkpoint(details: OnBeforeRequestListenerDetails): Electron.CallbackResponse {
    const checked = checkRequest(details, this.channels);
    const owner =
      details.webContentsId === undefined ? undefined : this.byContents.get(details.webContentsId);
    if (owner && !owner.tab.guarded && !details.url.startsWith(`${LORTLE_SCHEME}:`)) {
      return { cancel: true };
    }
    if (checked.action === 'allow') return {};
    if (checked.action === 'cancel') {
      if (owner && details.resourceType === 'mainFrame') {
        this.setNotice(owner.browser, owner.tab, { kind: 'blocked', text: ONLY_LOOKS });
      }
      return { cancel: true };
    }
    if (!owner) return { cancel: true };
    return { redirectURL: this.swap(owner.browser, owner.tab, details) };
  }

  /**
   * Picks the channel page an off-list address is swapped for. When the swapped-in page itself
   * leaves the list (its server redirects, or it sends the tab elsewhere), that is a retry of
   * the same swap, on another site; after two retries the tab gets the start page instead.
   */
  private swap(browser: SessionBrowser, tab: Tab, details: OnBeforeRequestListenerDetails): string {
    const previous = tab.swap;
    // A link someone clicked is a swap of its own; a page that moves on with no input is not.
    const leftByItself =
      tab.onSwappedPage &&
      Date.now() - tab.committedAt < SWAP_RETRY_MS &&
      tab.inputAt < tab.committedAt;
    const continues = previous !== null && (previous.requestId === details.id || leftByItself);
    const tried = continues && previous.pick ? [...previous.tried, previous.pick.site] : [];
    const asked = continues ? previous.asked : details.url;
    const pick = tried.length >= MAX_SWAPS ? null : pickChannel(this.channels, browser.dice, tried);
    tab.swap = { requestId: details.id, asked, pick, tried, at: Date.now() };
    tab.swapPending = true;
    return pick?.url ?? `${LORTLE_URL}?out=1`;
  }

  private follow(browser: SessionBrowser, tab: Tab): void {
    const contents = tab.view.webContents;
    contents.setWindowOpenHandler(({ url }) => {
      if (isWebOrStart(url)) void this.openTab(browser, url).catch(() => undefined);
      else this.blocked(contents, OTHER_APPS);
      return { action: 'deny' };
    });
    contents.on('will-navigate', (event) => {
      if (!isWebOrStart(event.url)) {
        event.preventDefault();
        this.blocked(contents, OTHER_APPS);
      } else if (!tab.guarded && !event.url.startsWith(`${LORTLE_SCHEME}:`)) {
        // A link on the start page, followed while the tab opens. The driver can't guard a tab
        // that is on its way to another page, so it goes there afterwards.
        event.preventDefault();
        void this.load(tab, event.url).catch(() => undefined);
      }
    });
    contents.on('did-navigate', (_event, url) => this.committed(browser, tab, url));
    contents.on('input-event', (_event, input) => {
      if (INPUT_EVENTS.has(input.type)) this.gaveInput(tab);
    });
    contents.on('did-navigate-in-page', () => this.changed(browser));
    contents.on('page-title-updated', () => this.changed(browser));
    contents.on('did-start-loading', () => this.changed(browser));
    contents.on('did-stop-loading', () => {
      this.changed(browser);
      void this.botCheck(tab).then((line) => {
        if (line !== null) this.setNotice(browser, tab, { kind: 'bot-check', text: line });
      });
    });
    contents.on('console-message', (details) => {
      tab.console.push(`[${details.level}] ${details.message}`);
      if (tab.console.length > CONSOLE_LINES)
        tab.console.splice(0, tab.console.length - CONSOLE_LINES);
    });
    contents.on('render-process-gone', () => this.changed(browser));
  }

  /** A page has committed in a tab: what the pane says about it, and its refs start over. */
  private committed(browser: SessionBrowser, tab: Tab, url: string): void {
    tab.refs.reset();
    tab.onSwappedPage = tab.swapPending;
    tab.swapPending = false;
    tab.committedAt = Date.now();
    // A tab off screen is drawn at a size of its own; a new page may come in a new renderer.
    if (this.attached !== tab) void tab.driver.drawAt(tab.size).catch(() => undefined);
    if (!isTopLevelAllowed(url, this.channels)) {
      // A page showed that the checkpoint never saw a request for (about:blank, say), or one
      // that slipped past it: change the channel.
      void this.load(tab, pickChannel(this.channels, browser.dice).url).catch(() => undefined);
      return;
    }
    const swap = tab.swap;
    const justBlocked =
      tab.notice?.kind === 'blocked' && Date.now() - tab.noticeAt < BLOCKED_NOTICE_MS;
    if (tab.onSwappedPage && swap) {
      tab.notice =
        swap.pick === null
          ? { kind: 'tv-out', text: "The TV's out." }
          : { kind: 'swap', text: swapNotice(swap.asked, swap.pick) };
    } else if (!justBlocked) {
      tab.notice = null;
    }
    this.changed(browser);
  }

  /**
   * What Claude hears when the tab shows a bot check, which it reports and never solves. Only
   * the page itself counts: ordinary forms carry invisible CAPTCHA frames too.
   */
  async botCheck(tab: Tab): Promise<string | null> {
    const contents = tab.view.webContents;
    if (contents.isDestroyed()) return null;
    const on = safeUrl(contents.getURL());
    const channel = on ? channelOf(on.hostname, this.channels) : null;
    if (!channel) return null;
    const text = await tab.driver.text().catch(() => '');
    return looksLikeBotCheck({ title: contents.getTitle(), text })
      ? botCheckReport(channel.channel)
      : null;
  }

  private blocked(contents: WebContents | undefined, text: string): void {
    const owner = contents ? this.byContents.get(contents.id) : undefined;
    if (owner) this.setNotice(owner.browser, owner.tab, { kind: 'blocked', text });
  }

  private changed(browser: SessionBrowser): void {
    if (!this.sessions.has(browser.id)) return;
    const state = this.state(browser);
    for (const listener of this.listeners) listener(state);
  }

  private state(browser: SessionBrowser): BrowserState {
    return {
      type: 'state',
      sessionId: browser.id,
      tabs: browser.tabs.map((tab) => tabInfo(tab)),
      activeTabId: browser.activeTabId,
      driving: browser.takenOver ? 'user' : Date.now() < browser.drivingUntil ? 'claude' : null,
    };
  }
}

function tabInfo(tab: Tab): TabInfo {
  const contents = tab.view.webContents;
  if (contents.isDestroyed()) {
    return {
      id: tab.id,
      title: '',
      url: '',
      loading: false,
      canGoBack: false,
      canGoForward: false,
      notice: null,
    };
  }
  const url = contents.getURL();
  const start = safeUrl(url);
  const title = start && isStartPage(start) ? 'Lörtle' : contents.getTitle() || displayAddress(url);
  return {
    id: tab.id,
    title,
    url,
    loading: contents.isLoading(),
    canGoBack: contents.navigationHistory.canGoBack(),
    canGoForward: contents.navigationHistory.canGoForward(),
    notice: tab.notice,
  };
}

function isWebOrStart(address: string): boolean {
  const url = safeUrl(address);
  if (!url) return false;
  return url.protocol === 'http:' || url.protocol === 'https:' || isStartPage(url);
}

function safeUrl(address: string): URL | null {
  try {
    return new URL(address);
  } catch {
    return null;
  }
}

/** Resolves once a navigation has finished, whether it loaded a page or stayed on this one. */
function settled(contents: WebContents): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      contents.off('did-stop-loading', done);
      contents.off('did-navigate-in-page', done);
      resolve();
    };
    contents.on('did-stop-loading', done);
    contents.on('did-navigate-in-page', done);
  });
}

/**
 * Fails when the tab's page crashes while `opening` runs, or never answers: the driver's commands
 * would wait for the page to come back, which it only does on the way to another.
 */
async function unlessCrashed(contents: WebContents, opening: () => Promise<void>): Promise<void> {
  const crashed = Promise.withResolvers<never>();
  const fail = () => crashed.reject(new Error(STOPPED_WORKING));
  contents.on('render-process-gone', fail);
  const timer = setTimeout(fail, OPEN_TIMEOUT_MS);
  try {
    await Promise.race([opening(), crashed.promise]);
  } finally {
    clearTimeout(timer);
    if (!contents.isDestroyed()) contents.off('render-process-gone', fail);
  }
}

async function withTimeout(promise: Promise<unknown>, ms: number): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  await Promise.race([
    promise,
    new Promise((resolve) => {
      timer = setTimeout(resolve, ms);
    }),
  ]);
  clearTimeout(timer);
}

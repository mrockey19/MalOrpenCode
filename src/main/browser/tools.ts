import { randomBytes } from 'node:crypto';
import type { WebContents } from 'electron';
import {
  browserToolInput,
  MAX_WAIT_MS,
  type BrowserToolName,
  type BrowserToolResult,
} from '../../shared/ports/browser';
import { addressFrom } from './address';
import { parseKey } from './driver';
import type { BrowserHost, SessionBrowser, Tab } from './host';
import { findInSnapshot, formatSnapshot, guardedField, untrusted } from './page-reading';

/**
 * Claude's browser tools, as main carries them out on a session's tabs. Everything a page says
 * (its text, its title, its console) comes back wrapped as untrusted; what the bar TV did (a
 * swap, a bot check, a refused field) comes back as plain facts.
 */

const USER_HAS_THE_WHEEL =
  'The user has the wheel: the browser tools wait until they hand it back.';
const NO_TABS = 'No tabs are open: use navigate to open a page.';
const HIDDEN_FOCUS = "refused: can't see which field has the focus";
const MAX_TEXT = 20_000;
/** How long a click or key press is watched for the page it may open. */
const NAVIGATION_GRACE_MS = 400;
const NAVIGATION_WAIT_MS = 15_000;

type Input = Record<string, unknown>;

export async function callBrowserTool(
  host: BrowserHost,
  sessionId: string,
  tool: BrowserToolName,
  input: unknown,
): Promise<BrowserToolResult> {
  const checked = browserToolInput(tool, input);
  if (!checked.success) {
    return failure(
      `The ${tool} tool can't take that: ${checked.error.issues[0]?.message ?? 'bad input'}.`,
    );
  }
  const browser = host.browser(sessionId);
  if (browser.takenOver) return failure(USER_HAS_THE_WHEEL);
  host.driving(browser);
  try {
    return await run(host, browser, tool, checked.data);
  } catch (error) {
    return failure(error instanceof Error ? error.message : String(error));
  }
}

async function run(
  host: BrowserHost,
  browser: SessionBrowser,
  tool: BrowserToolName,
  input: Input,
): Promise<BrowserToolResult> {
  if (tool === 'tabs') return tabs(host, browser, input);
  if (tool === 'navigate') return navigate(host, browser, input);
  const tab = host.tab(browser, str(input.tab));
  if (!tab)
    return failure(typeof input.tab === 'string' ? `There is no tab ${input.tab}.` : NO_TABS);
  const contents = tab.view.webContents;
  switch (tool) {
    case 'read_page': {
      const tree = await tab.driver.accessibilityTree();
      const snapshot = formatSnapshot(tree, tab.refs, {
        interactiveOnly: input.filter === 'interactive',
      });
      return ok(`Tab ${tab.id}:`, untrusted(snapshot, contents.getURL(), boundary()));
    }
    case 'find': {
      const found = findInSnapshot(
        await tab.driver.accessibilityTree(),
        tab.refs,
        str(input.query) ?? '',
      );
      return ok(untrusted(found, contents.getURL(), boundary()));
    }
    case 'click': {
      const refused = await host.botCheck(tab);
      if (refused !== null) return failure(refused);
      const ref = str(input.ref);
      const at =
        ref !== undefined ? await tab.driver.centerOf(backendNode(tab, ref)) : point(input);
      const outcome = await watch(host, browser, tab, () => tab.driver.click(at.x, at.y));
      return ok(
        `Clicked ${ref ?? `at ${String(Math.round(at.x))}, ${String(Math.round(at.y))}`}.`,
        ...outcome,
      );
    }
    case 'type': {
      const refused = await host.botCheck(tab);
      if (refused !== null) return failure(refused);
      const ref = str(input.ref);
      if (ref !== undefined) {
        const node = backendNode(tab, ref);
        const field = await tab.driver.field(node);
        const guarded = field ? guardedField(field) : null;
        if (guarded !== null) return failure(`refused: ${guarded} field`);
        await tab.driver.focus(node);
      }
      // Whatever the ref said, the text goes where the focus is now: that is what must pass.
      const focusRefusal = await typingRefusal(tab);
      if (focusRefusal !== null) return failure(focusRefusal);
      const text = str(input.text) ?? '';
      await tab.driver.insertText(text);
      const typed = `Typed ${String([...text].length)} characters${ref ? ` into ${ref}` : ''}.`;
      if (input.submit !== true) return ok(typed);
      const enter = parseKey('Enter');
      if (!enter) return ok(typed);
      const outcome = await watch(host, browser, tab, () => tab.driver.press(enter));
      return ok(`${typed} Pressed Enter.`, ...outcome);
    }
    case 'press_key': {
      const refused = await host.botCheck(tab);
      if (refused !== null) return failure(refused);
      const press = parseKey(str(input.key) ?? '');
      if (!press) return failure(`press_key doesn't know the key ${String(input.key)}.`);
      if (press.types) {
        // A key types nothing without a field: only a guarded field, or one it can't see, stops it.
        const focus = await tab.driver.focused();
        if (focus.kind === 'hidden') return failure(HIDDEN_FOCUS);
        const guarded = focus.kind === 'field' ? guardedField(focus) : null;
        if (guarded !== null) return failure(`refused: ${guarded} field`);
      }
      const outcome = await watch(host, browser, tab, () => tab.driver.press(press));
      return ok(`Pressed ${String(input.key)}.`, ...outcome);
    }
    case 'scroll': {
      const ticks = typeof input.amount === 'number' ? input.amount : 3;
      const ref = str(input.ref);
      const view = await tab.driver.viewport();
      const at =
        ref !== undefined
          ? await tab.driver.centerOf(backendNode(tab, ref))
          : { x: view.width / 2, y: view.height / 2 };
      const step = 100 * ticks;
      const deltas: Record<string, { x: number; y: number }> = {
        up: { x: 0, y: -step },
        down: { x: 0, y: step },
        left: { x: -step, y: 0 },
        right: { x: step, y: 0 },
      };
      const delta = deltas[str(input.direction) ?? 'down'] ?? { x: 0, y: step };
      await tab.driver.wheel(at.x, at.y, delta.x, delta.y);
      return ok(`Scrolled ${String(input.direction)}.`);
    }
    case 'screenshot': {
      const data = await tab.driver.screenshot();
      return {
        content: [
          {
            type: 'text',
            text: `A picture of tab ${tab.id}.\n${untrusted(contents.getURL(), contents.getURL(), boundary())}`,
          },
          { type: 'image', data, mimeType: 'image/png' },
        ],
        isError: false,
      };
    }
    case 'get_text': {
      const text = (await tab.driver.text()).trim();
      const shown =
        text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}\n(The text goes on.)` : text;
      return ok(untrusted(shown, contents.getURL(), boundary()));
    }
    case 'console': {
      const lines = tab.console.filter(
        (line) => input.errors_only !== true || line.startsWith('[error]'),
      );
      if (lines.length === 0) return ok('The console has nothing to show.');
      return ok(untrusted(lines.join('\n'), contents.getURL(), boundary()));
    }
    case 'wait_for':
      return waitFor(tab, input);
  }
}

async function tabs(
  host: BrowserHost,
  browser: SessionBrowser,
  input: Input,
): Promise<BrowserToolResult> {
  const id = str(input.tab);
  switch (input.action) {
    case 'new': {
      const tab = await host.openTab(browser);
      return ok(`Opened tab ${tab.id} on the start page. It is the current tab.`);
    }
    case 'select':
      if (id === undefined) return failure('Say which tab to select.');
      host.selectTab(browser, id);
      return ok(`Tab ${id} is the current tab.`);
    case 'close':
      if (id === undefined) return failure('Say which tab to close.');
      host.closeTab(browser, id);
      return ok(`Closed tab ${id}.`);
    default: {
      if (browser.tabs.length === 0) return ok('No tabs are open.');
      const list = browser.tabs
        .map((tab) => {
          const contents = tab.view.webContents;
          const current = tab.id === browser.activeTabId ? ' (current)' : '';
          return `${tab.id}${current}: ${contents.getURL()} "${contents.getTitle()}"`;
        })
        .join('\n');
      return ok(
        `Tabs in this session (${String(browser.tabs.length)}):`,
        untrusted(list, 'tab titles', boundary()),
      );
    }
  }
}

async function navigate(
  host: BrowserHost,
  browser: SessionBrowser,
  input: Input,
): Promise<BrowserToolResult> {
  const target = str(input.url) ?? '';
  const since = Date.now();
  const named = str(input.tab);
  let tab = host.tab(browser, named);
  if (named !== undefined && !tab) return failure(`There is no tab ${named}.`);
  if (target === 'back' || target === 'forward' || target === 'reload') {
    if (!tab) return failure(NO_TABS);
    await host.go(tab, target);
  } else {
    const address = addressFrom(target);
    if ('refused' in address) return failure(address.refused);
    if (tab) await host.load(tab, address.url);
    else tab = await host.openTab(browser, address.url);
  }
  return ok(...(await whereItIs(host, tab, since)));
}

/** Runs an input action and reports a page it led to: one in this tab or a new tab. */
async function watch(
  host: BrowserHost,
  browser: SessionBrowser,
  tab: Tab,
  action: () => Promise<void>,
): Promise<string[]> {
  const contents = tab.view.webContents;
  const since = Date.now();
  const tabsBefore = new Set(browser.tabs.map((t) => t.id));
  host.gaveInput(tab);
  let navigated = false;
  const started = (details: { isMainFrame: boolean; isSameDocument: boolean }) => {
    if (details.isMainFrame && !details.isSameDocument) navigated = true;
  };
  contents.on('did-start-navigation', started);
  try {
    await action();
    await sleep(NAVIGATION_GRACE_MS);
    if (navigated || contents.isLoading()) await loaded(contents, NAVIGATION_WAIT_MS);
  } finally {
    contents.off('did-start-navigation', started);
  }
  const lines = navigated ? await whereItIs(host, tab, since) : [];
  for (const opened of browser.tabs.filter((t) => !tabsBefore.has(t.id))) {
    await loaded(opened.view.webContents, NAVIGATION_WAIT_MS);
    lines.push(`It opened a new tab, ${opened.id}.`, ...(await whereItIs(host, opened, since)));
  }
  return lines;
}

async function whereItIs(host: BrowserHost, tab: Tab, since: number): Promise<string[]> {
  const contents = tab.view.webContents;
  const facts = await host.report(tab, since);
  const url = contents.getURL();
  // The address is the page's to choose (its path, a pushState), so it is page text too.
  return [
    ...facts,
    `Tab ${tab.id} shows:`,
    untrusted(`${url}\nTitle: ${contents.getTitle()}`, url, boundary()),
  ];
}

async function waitFor(tab: Tab, input: Input): Promise<BrowserToolResult> {
  const wanted = str(input.text);
  if (wanted === undefined) {
    if (typeof input.ms !== 'number')
      return failure('wait_for takes some text to wait for, or ms.');
    await sleep(Math.min(input.ms, MAX_WAIT_MS));
    return ok(`Waited ${String(input.ms)} ms.`);
  }
  const deadline =
    Date.now() + (typeof input.ms === 'number' ? Math.min(input.ms, MAX_WAIT_MS) : MAX_WAIT_MS);
  while (Date.now() < deadline) {
    const text = await tab.driver.text().catch(() => '');
    if (text.includes(wanted)) return ok(`The page shows "${wanted}".`);
    await sleep(250);
  }
  return failure(`The page didn't show "${wanted}" in time.`);
}

/**
 * Why text can't be typed where the focus is, or null when it can: the focus must be on a text
 * field MalÖrpenCode can see, and not a password, card or one-time-code field.
 */
async function typingRefusal(tab: Tab): Promise<string | null> {
  const focus = await tab.driver.focused();
  if (focus.kind === 'none') return "Nothing is focused to type into: give the field's ref.";
  if (focus.kind === 'hidden') return HIDDEN_FOCUS;
  const guarded = guardedField(focus);
  if (guarded !== null) return `refused: ${guarded} field`;
  if (!focus.typeable) return "refused: the focus isn't on a field to type into";
  return null;
}

function backendNode(tab: Tab, ref: string): number {
  const node = tab.refs.backendNode(ref);
  if (node === null)
    throw new Error(`There is no ${ref} on this page: read the page again for its refs.`);
  return node;
}

function point(input: Input): { x: number; y: number } {
  return { x: Number(input.x), y: Number(input.y) };
}

function loaded(contents: WebContents, ms: number): Promise<void> {
  if (contents.isDestroyed() || !contents.isLoading()) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      contents.off('did-stop-loading', done);
      resolve();
    }
    contents.on('did-stop-loading', done);
  });
}

function ok(...lines: string[]): BrowserToolResult {
  return { content: [{ type: 'text', text: lines.join('\n') }], isError: false };
}

function failure(text: string): BrowserToolResult {
  return { content: [{ type: 'text', text }], isError: true };
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function boundary(): string {
  return randomBytes(4).toString('hex');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

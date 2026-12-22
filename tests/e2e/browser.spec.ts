import { createSocket } from 'node:dgram';
import { createServer } from 'node:net';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { PACKAGE_NAME } from '../../src/shared/brand';
import { startChannelServer, type ChannelServer } from '../fixtures/pages/channel-server';
import { promptOf, scenarios } from '../fixtures/scenarios';
import {
  launch,
  newDataDir,
  openProjectAndNewSession,
  sendPrompt,
  showRightPanel,
  stubSaveDialog,
  tempProject,
  waitUntilReady,
  type RunningApp,
} from './app';

/** The hosts on the fixture channel list; anything else must never show. */
const ON_THE_LIST = /^(www\.)?ch[12]\.localhost$/;
const OFF_THE_LIST = ['off.localhost', 'evilch1.localhost'];

let channels: ChannelServer;

test.beforeEach(async () => {
  channels = await startChannelServer();
});

test.afterEach(async () => {
  // Nothing off the list may ever have been asked for, whoever asked.
  expect(channels.requests.filter((r) => OFF_THE_LIST.includes(r.host))).toEqual([]);
  await channels.close();
});

/** The app, with the bar TV pointed at the fixture channels (test builds only). */
async function launchOnFixtureChannels(home?: string): Promise<RunningApp> {
  const dataDir = newDataDir();
  writeFileSync(
    join(dataDir, 'settings.json'),
    JSON.stringify({
      browserChannels: { ...channels.guide, ...(home !== undefined && { home }), seed: 1 },
    }),
  );
  return launch({ dataDir, stepDelayMs: 5 });
}

/** Calls one of Claude's browser tools directly, as a session's tools would (test builds). */
function callTool(
  app: ElectronApplication,
  sessionId: string,
  tool: string,
  input: Record<string, unknown>,
): Promise<string> {
  return app.evaluate(
    async (_electron, call) => {
      const browser = (
        globalThis as unknown as {
          malorpencodeBrowser: {
            call(
              sessionId: string,
              tool: string,
              input: unknown,
            ): Promise<{ content: { type: string; text?: string }[] }>;
          };
        }
      ).malorpencodeBrowser;
      const result = await browser.call(call.sessionId, call.tool, call.input);
      return result.content.map((part) => part.text ?? '[image]').join('\n');
    },
    { sessionId, tool, input },
  );
}

/** Clicks, through the click tool, a little way into an element the script finds. */
async function clickInto(
  app: ElectronApplication,
  sessionId: string,
  url: string,
  element: string,
): Promise<void> {
  const at = await inTabAt<{ x: number; y: number }>(
    app,
    url,
    `(() => { const box = (${element}).getBoundingClientRect(); return { x: box.left + 20, y: box.top + box.height / 2 }; })()`,
  );
  expect(await callTool(app, sessionId, 'click', at)).toContain('Clicked');
}

async function openBrowserPane(page: Page): Promise<void> {
  await showRightPanel(page);
  await page.getByRole('tab', { name: 'Browser' }).click();
}

/** The page the browser pane shows now. */
function shownUrl(app: ElectronApplication): Promise<string> {
  return app.evaluate(({ BrowserWindow }) => {
    const views = BrowserWindow.getAllWindows()[0]?.contentView.children ?? [];
    const view = views.at(-1) as Electron.WebContentsView | undefined;
    return view?.webContents.getURL() ?? '';
  });
}

/** Runs script in the page the browser pane shows, as a click there would. */
function inShownPage<T>(app: ElectronApplication, script: string): Promise<T> {
  return app.evaluate<T, string>(({ BrowserWindow }, code) => {
    const views = BrowserWindow.getAllWindows()[0]?.contentView.children ?? [];
    const view = views.at(-1) as Electron.WebContentsView | undefined;
    if (!view) throw new Error('No browser view is showing.');
    return view.webContents.executeJavaScript(code, true) as Promise<T>;
  }, script);
}

/** Runs script in a tab whether or not it is on screen, found by the address it shows. */
function inTabAt<T>(app: ElectronApplication, url: string, script: string): Promise<T> {
  return app.evaluate<T, { url: string; script: string }>(
    ({ webContents }, wanted) => {
      const tab = webContents.getAllWebContents().find((c) => c.getURL() === wanted.url);
      if (!tab) throw new Error(`No tab shows ${wanted.url}.`);
      return tab.executeJavaScript(wanted.script) as Promise<T>;
    },
    { url, script },
  );
}

/** The output of the browser card for one tool, the nth time it was called. */
function browserCard(page: Page, tool: string, nth = 0) {
  return page.locator(`[data-tool="mcp__openlort_browser__${tool}"]`).nth(nth);
}

const hostOf = (url: string) => (url ? new URL(url).hostname : '');

async function goTo(page: Page, address: string): Promise<void> {
  const bar = page.getByRole('textbox', { name: 'Address' });
  await bar.fill(address);
  await bar.press('Enter');
}

async function landsOnAChannel(app: ElectronApplication, notPath?: string): Promise<string> {
  let url = '';
  await expect
    .poll(async () => {
      url = await shownUrl(app);
      const onList = ON_THE_LIST.test(hostOf(url));
      return onList && (notPath === undefined || new URL(url).pathname !== notPath);
    })
    .toBe(true);
  return url;
}

/** Waits for the pane to name a swap of `asked`, then checks the tab shows a channel. */
async function swappedFor(page: Page, app: ElectronApplication, asked: string): Promise<string> {
  const address = asked.replace(/^https?:\/\//, '');
  await expect(page.getByRole('status', { name: 'Channel notice' })).toContainText(
    `You asked for ${address}. The bar TV only gets four channels. Now showing: CH`,
  );
  return landsOnAChannel(app);
}

test('an address off the list lands on a channel however it is reached, and the swap is named', async () => {
  const running = await launchOnFixtureChannels();
  const { app, page } = running;
  await openProjectAndNewSession(running);
  await openBrowserPane(page);

  await expect(page.getByText('Nothing to see here. Like your social life.')).toBeVisible();
  await page.getByRole('button', { name: 'New tab' }).click();
  await expect.poll(() => shownUrl(app)).toBe('lortle://start/');
  await expect(page.getByRole('tab', { name: 'Lörtle' })).toBeVisible();

  // Typed into the address bar.
  const typed = channels.url('off.localhost', '/typed');
  await goTo(page, typed);
  await swappedFor(page, app, typed);
  const notice = page.getByRole('status', { name: 'Channel notice' });

  // A link on a channel page.
  await goTo(page, channels.url('ch1.localhost', '/'));
  await expect.poll(() => shownUrl(app)).toBe(channels.url('ch1.localhost', '/'));
  await expect(notice).toHaveCount(0);
  await inShownPage(app, "document.getElementById('off').click()");
  await swappedFor(page, app, channels.url('off.localhost', '/linked'));

  // An HTTP redirect, and a meta refresh, off the list.
  await goTo(
    page,
    channels.url(
      'ch1.localhost',
      `/redirect?to=${encodeURIComponent(channels.url('off.localhost', '/redirected'))}`,
    ),
  );
  await swappedFor(page, app, channels.url('off.localhost', '/redirected'));
  await goTo(
    page,
    channels.url(
      'ch2.localhost',
      `/meta?to=${encodeURIComponent(channels.url('evilch1.localhost', '/refreshed'))}`,
    ),
  );
  await swappedFor(page, app, channels.url('evilch1.localhost', '/refreshed'));

  // A subdomain of a channel site is on the list.
  await goTo(page, channels.url('www.ch1.localhost', '/'));
  await expect.poll(() => shownUrl(app)).toBe(channels.url('www.ch1.localhost', '/'));

  // Back after a swap comes back to a channel, never the page that was asked for.
  await goTo(page, channels.url('off.localhost', '/before-back'));
  const swapped = await swappedFor(page, app, channels.url('off.localhost', '/before-back'));
  await page.getByRole('button', { name: 'Back' }).click();
  await expect.poll(() => shownUrl(app)).toBe(channels.url('www.ch1.localhost', '/'));
  await page.getByRole('button', { name: 'Forward' }).click();
  await expect.poll(() => shownUrl(app)).toBe(swapped);

  // A new window opens as a tab, through the same checkpoint.
  await goTo(page, channels.url('ch1.localhost', '/'));
  await expect.poll(() => shownUrl(app)).toBe(channels.url('ch1.localhost', '/'));
  await inShownPage(app, "document.getElementById('blank').click()");
  await expect(page.getByRole('tablist', { name: 'Browser tabs' }).getByRole('tab')).toHaveCount(2);
  await swappedFor(page, app, channels.url('off.localhost', '/new-window'));

  expect(running.consoleErrors).toEqual([]);
  await app.close();
});

test('javascript: and mailto: addresses go nowhere', async () => {
  const running = await launchOnFixtureChannels();
  const { app, page } = running;
  await openProjectAndNewSession(running);
  await openBrowserPane(page);
  await page.getByRole('button', { name: 'New tab' }).click();
  await goTo(page, channels.url('ch1.localhost', '/'));
  await expect.poll(() => shownUrl(app)).toBe(channels.url('ch1.localhost', '/'));

  await goTo(page, 'javascript:document.title = "poured"');
  const notice = page.getByRole('status', { name: 'Channel notice' });
  await expect(notice).toHaveText('The bar TV only takes web addresses.');
  expect(await inShownPage<string>(app, 'document.title')).toBe('Channel one: Malört hour');

  await inShownPage(app, "document.getElementById('mail').click()");
  await expect(notice).toHaveText("The bar TV doesn't open other apps.");
  expect(await shownUrl(app)).toBe(channels.url('ch1.localhost', '/'));

  expect(running.consoleErrors).toEqual([]);
  await app.close();
});

test('nothing but GET and HEAD leaves a page, and no WebSocket opens', async () => {
  const running = await launchOnFixtureChannels();
  const { app, page } = running;
  await openProjectAndNewSession(running);
  await openBrowserPane(page);
  await page.getByRole('button', { name: 'New tab' }).click();
  await goTo(page, channels.url('ch1.localhost', '/'));
  await expect.poll(() => shownUrl(app)).toBe(channels.url('ch1.localhost', '/'));

  // A WebRTC connection to servers of its own would leave by UDP or TCP, past the checkpoint.
  const udpPackets: number[] = [];
  const udp = createSocket('udp4').on('message', () => udpPackets.push(1));
  await new Promise<void>((resolve) => udp.bind(0, '127.0.0.1', resolve));
  const tcpConnections: number[] = [];
  const tcp = createServer((socket) => {
    tcpConnections.push(1);
    socket.destroy();
  });
  await new Promise<void>((resolve) => tcp.listen(0, '127.0.0.1', resolve));
  const udpPort = udp.address().port;
  const tcpPort = (tcp.address() as AddressInfo).port;
  expect(await inShownPage<string>(app, `typeof RTCPeerConnection`)).toBe('undefined');
  expect(
    await inShownPage<string>(app, `window.sendWrites(${String(udpPort)}, ${String(tcpPort)})`),
  ).toBe('sent');
  await inShownPage(app, "document.getElementById('order-button').click()");
  await page.waitForTimeout(1_500);
  expect(channels.requests.filter((r) => r.method !== 'GET' && r.method !== 'HEAD')).toEqual([]);
  expect({ udp: udpPackets.length, tcp: tcpConnections.length }).toEqual({ udp: 0, tcp: 0 });
  udp.close();
  tcp.close();

  expect(running.consoleErrors).toEqual([]);
  await app.close();
});

test('no worker a page starts can open a WebTransport session either', async () => {
  const running = await launchOnFixtureChannels();
  const { app, page } = running;
  await openProjectAndNewSession(running);
  await openBrowserPane(page);
  await page.getByRole('button', { name: 'New tab' }).click();
  await goTo(page, channels.url('ch1.localhost', '/'));
  await expect.poll(() => shownUrl(app)).toBe(channels.url('ch1.localhost', '/'));

  // WebTransport leaves by UDP, past the checkpoint.
  const udpPackets: number[] = [];
  const udp = createSocket('udp4').on('message', () => udpPackets.push(1));
  await new Promise<void>((resolve) => udp.bind(0, '127.0.0.1', resolve));
  const seen = await inShownPage<Record<string, string>>(
    app,
    `window.sendFromWorkers(${String(udp.address().port)})`,
  );
  // Dedicated workers lose WebTransport before their first line runs; shared and service workers
  // run apart from the tab, so pages can't start one.
  expect(seen).toEqual({
    dedicated: 'undefined',
    blob: 'undefined',
    shared: 'no worker: SharedWorker is not a constructor',
    service: expect.stringMatching(/^no worker: Failed to register a ServiceWorker/) as unknown,
  });
  expect(await inShownPage<string>(app, 'typeof SharedWorker')).toBe('undefined');
  await page.waitForTimeout(1_500);
  expect(udpPackets.length).toBe(0);
  udp.close();

  expect(running.consoleErrors).toEqual([]);
  await app.close();
});

test('no service worker starts, even in a tab nothing guards', async () => {
  const running = await launchOnFixtureChannels();
  const { app, page } = running;
  await openProjectAndNewSession(running);
  await openBrowserPane(page);
  await page.getByRole('button', { name: 'New tab' }).click();
  await goTo(page, channels.url('ch1.localhost', '/'));
  await expect.poll(() => shownUrl(app)).toBe(channels.url('ch1.localhost', '/'));

  // A page beside the tab, in the same session's browser but without the tab's driver.
  const found = await app.evaluate(
    async ({ BrowserWindow, WebContentsView }, url) => {
      const win = BrowserWindow.getAllWindows()[0];
      const tab = win?.contentView.children.at(-1) as Electron.WebContentsView | undefined;
      if (!tab) throw new Error('There is no tab on the window.');
      const { session } = tab.webContents;
      const { webContents } = new WebContentsView({ webPreferences: { session, sandbox: true } });
      await webContents.loadURL(url);
      const register = (options: string) =>
        webContents.executeJavaScript(
          `navigator.serviceWorker.register(${options}).then(() => 'started', () => 'refused')`,
        ) as Promise<string>;
      const answers = {
        classic: await register("'/sw.js'"),
        module: await register("'/sw.js?module', { type: 'module', scope: '/module/' }"),
      };
      const workers = Object.keys(session.serviceWorkers.getAllRunning()).length;
      webContents.close();
      return { ...answers, workers };
    },
    channels.url('ch1.localhost', '/'),
  );
  expect(found).toEqual({ classic: 'refused', module: 'refused', workers: 0 });
  expect(channels.requests.filter((r) => r.path.startsWith('/sw.js'))).toEqual([]);
  await app.close();
});

/** Taking peer connections away takes a while in every tab opened from here on. */
async function openTabsSlowly(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ app: electron }) => {
    electron.on('web-contents-created', (_event, { debugger: driver }) => {
      const send = driver.sendCommand.bind(driver);
      driver.sendCommand = async (method, ...rest) => {
        if (method === 'Page.addScriptToEvaluateOnNewDocument') {
          await new Promise((resolve) => setTimeout(resolve, 1_500));
        }
        return send(method, ...rest) as Promise<unknown>;
      };
    });
  });
}

test('a tab whose start page crashes while it opens closes, and says so', async () => {
  const running = await launchOnFixtureChannels();
  const { app, page } = running;
  await openProjectAndNewSession(running);
  await openBrowserPane(page);
  await openTabsSlowly(app);
  const crash = () =>
    app.evaluate(({ webContents }) => {
      const opening = webContents.getAllWebContents().find((c) => c.getURL().startsWith('lortle:'));
      opening?.forcefullyCrashRenderer();
      return opening !== undefined;
    });
  const stoppedWorking = 'The page stopped working while the tab was opening.';

  // With no other tab to say it on, the window does.
  await page.getByRole('button', { name: 'New tab' }).click();
  await expect.poll(crash).toBe(true);
  await expect(page.getByRole('alert')).toContainText(stoppedWorking);
  await page.getByRole('alert').click();

  await page.getByRole('button', { name: 'New tab' }).click();
  await goTo(page, channels.url('ch1.localhost', '/'));
  await expect.poll(() => shownUrl(app)).toBe(channels.url('ch1.localhost', '/'));
  await page.getByRole('button', { name: 'New tab' }).click();
  await expect.poll(crash).toBe(true);
  await expect(page.getByRole('status', { name: 'Channel notice' })).toHaveText(stoppedWorking);
  expect(await shownUrl(app)).toBe(channels.url('ch1.localhost', '/'));

  // Claude hears it too, rather than waiting for a page that never comes.
  const asked = callTool(app, 'crashed', 'navigate', { url: channels.url('ch2.localhost', '/') });
  await expect.poll(crash).toBe(true);
  expect(await asked).toBe(stoppedWorking);
  expect(await callTool(app, 'crashed', 'tabs', { action: 'list' })).toBe('No tabs are open.');
  await app.close();
});

test('a tab the user closes while it opens is gone without a word', async () => {
  const running = await launchOnFixtureChannels();
  const { app, page } = running;
  await openProjectAndNewSession(running);
  await openBrowserPane(page);
  await page.getByRole('button', { name: 'New tab' }).click();
  await goTo(page, channels.url('ch1.localhost', '/'));
  await expect.poll(() => shownUrl(app)).toBe(channels.url('ch1.localhost', '/'));
  await openTabsSlowly(app);
  await page.getByRole('button', { name: 'New tab' }).click();
  await expect.poll(() => shownUrl(app)).toMatch(/^lortle:/);
  await page
    .getByRole('button', { name: /^Close tab/ })
    .last()
    .click();
  await expect.poll(() => shownUrl(app)).toBe(channels.url('ch1.localhost', '/'));
  // Past the moment the tab would have been ready.
  await page.waitForTimeout(2_000);
  await expect(page.getByRole('status', { name: 'Channel notice' })).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await app.close();
});

test('a page asked for while its tab is still opening waits until the tab is guarded', async () => {
  const running = await launchOnFixtureChannels();
  const { app, page } = running;
  await openProjectAndNewSession(running);
  await openBrowserPane(page);
  await openTabsSlowly(app);
  await page.getByRole('button', { name: 'New tab' }).click();
  await goTo(page, channels.url('ch1.localhost', '/'));
  await expect.poll(() => shownUrl(app)).toBe(channels.url('ch1.localhost', '/'));
  const none = 'undefined undefined undefined';
  expect(await inShownPage<string>(app, 'window.firstLine')).toBe(none);

  // The start page can be left by a link before the tab is guarded, too.
  await page.getByRole('button', { name: 'New tab' }).click();
  await expect.poll(() => shownUrl(app)).toMatch(/^lortle:/);
  await inShownPage(app, `void (location.href = '${channels.url('ch2.localhost', '/')}')`);
  await expect.poll(() => shownUrl(app)).toBe(channels.url('ch2.localhost', '/'));
  expect(await inShownPage<string>(app, 'window.firstLine')).toBe(none);
  await app.close();
});

test('no frame a page can make has peer connections, WebTransport or shared workers', async () => {
  const running = await launchOnFixtureChannels();
  const { app, page } = running;
  await openProjectAndNewSession(running);
  await openBrowserPane(page);
  await page.getByRole('button', { name: 'New tab' }).click();
  await goTo(page, channels.url('ch1.localhost', '/'));
  await expect.poll(() => shownUrl(app)).toBe(channels.url('ch1.localhost', '/'));
  let packets = 0;
  const udp = createSocket('udp4').on('message', () => (packets += 1));
  await new Promise<void>((resolve) => udp.bind(0, '127.0.0.1', resolve));
  const none = 'undefined undefined undefined';
  expect(
    await inShownPage<Record<string, string>>(
      app,
      `window.lookFromFrames(${String(udp.address().port)})`,
    ),
  ).toEqual({
    blank: none,
    srcdoc: none,
    blob: none,
    same: none,
    sandboxed: none,
    sandboxedInline: none,
    workerInline: none,
    elsewhere: none,
    elsewhereInline: none,
    inside: none,
  });
  // Long enough for what got away to arrive.
  await page.waitForTimeout(500);
  expect(packets).toBe(0);
  udp.close();
  await app.close();
});

test("a page can't reach the app, and one session can't see another's tabs or cookies", async () => {
  const running = await launchOnFixtureChannels();
  const { app, page } = running;
  await openProjectAndNewSession(running);
  await openBrowserPane(page);
  await page.getByRole('button', { name: 'New tab' }).click();
  await goTo(page, channels.url('ch1.localhost', '/'));
  await expect.poll(() => shownUrl(app)).toBe(channels.url('ch1.localhost', '/'));

  // The app's own page has the bridge under this name; a page on the TV must not.
  expect(await page.evaluate((name) => typeof Reflect.get(window, name), PACKAGE_NAME)).toBe(
    'object',
  );
  expect(
    await inShownPage(
      app,
      `({ bridge: typeof window.${PACKAGE_NAME}, require: typeof require, process: typeof process,
          opener: window.opener === null, top: window.top === window })`,
    ),
  ).toEqual({
    bridge: 'undefined',
    require: 'undefined',
    process: 'undefined',
    opener: true,
    top: true,
  });
  expect(
    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      const view = win?.contentView.children.at(-1) as Electron.WebContentsView | undefined;
      return view !== undefined && view.webContents.session !== win?.webContents.session;
    }),
  ).toBe(true);

  // The first session's channel keeps its cookie.
  await page.getByRole('button', { name: 'Reload' }).click();
  await expect
    .poll(() => channels.requests.filter((r) => r.cookie === 'tab=ch1.localhost').length)
    .toBeGreaterThan(0);

  // A second session starts with no tabs and no cookies.
  await page.getByRole('button', { name: 'New session in bar-tab' }).click();
  await openBrowserPane(page);
  await expect(page.getByText('Nothing to see here. Like your social life.')).toBeVisible();
  await page.getByRole('button', { name: 'New tab' }).click();
  const before = channels.requests.length;
  await goTo(page, channels.url('ch1.localhost', '/second'));
  await expect.poll(() => shownUrl(app)).toBe(channels.url('ch1.localhost', '/second'));
  const fresh = channels.requests.slice(before).find((r) => r.path === '/second');
  expect(fresh?.cookie).toBe('');
  await expect(page.getByRole('tablist', { name: 'Browser tabs' }).getByRole('tab')).toHaveCount(1);

  expect(running.consoleErrors).toEqual([]);
  await app.close();
});

test("Claude's browser tools drive an off-screen tab, and the bar TV names the swap", async () => {
  const running = await launchOnFixtureChannels();
  const { app, page } = running;
  await openProjectAndNewSession(running);
  // The side pane stays on Changes, so Claude's tab is never on screen.
  await sendPrompt(page, promptOf(scenarios.browser));
  await waitUntilReady(page, { timeout: 40_000 });

  const landed = channels.url('ch2.localhost', '/');
  await expect(browserCard(page, 'tabs').getByTestId('tool-output')).toHaveText(
    'No tabs are open.',
  );
  const navigate = browserCard(page, 'navigate');
  await expect(navigate.getByTestId('tool-output')).toContainText(
    `Asked for off.localhost/login; the bar TV swapped it for ${landed} (CH 2 · Fixture Guns).`,
  );
  await expect(navigate.getByTestId('tool-note')).toHaveText('swapped: CH 2 · Fixture Guns');
  await expect(browserCard(page, 'read_page').getByTestId('tool-output')).toContainText(
    'heading "Channel two: the gun counter" level=1',
  );
  await expect(browserCard(page, 'find').getByTestId('tool-output')).toContainText(
    '- button "Order"',
  );
  await expect(browserCard(page, 'type', 0).getByTestId('tool-output')).toContainText(
    'Typed 9 characters',
  );
  await expect(browserCard(page, 'type', 1).getByTestId('tool-output')).toHaveText(
    'refused: password field',
  );
  await expect(browserCard(page, 'click').getByTestId('tool-output')).toContainText('Clicked');
  // A tab off screen is pictured on the Mac; a headless Linux display may not draw one, and
  // then the tool says so rather than holding the turn.
  const picture = browserCard(page, 'screenshot');
  if (process.platform === 'darwin') {
    await expect(picture.getByRole('img')).toBeVisible();
  } else {
    await expect(
      picture.getByRole('img').or(picture.getByText("The tab couldn't be pictured in time.")),
    ).toBeVisible();
    process.stderr.write(
      `[off-screen picture] ${String(await picture.getByRole('img').count())} image(s)\n`,
    );
  }

  // What the tools did happened in the page itself.
  expect(
    await inTabAt(
      app,
      landed,
      `[document.getElementById('name').value, document.getElementById('password').value,
        document.getElementById('clicked').textContent]`,
    ),
  ).toEqual(['Bartender', '', 'Tipped the bartender']);

  // The pane shows the tab Claude drove, with the swap named.
  await openBrowserPane(page);
  await expect.poll(() => shownUrl(app)).toBe(landed);
  await expect(page.getByRole('status', { name: 'Channel notice' })).toContainText(
    'You asked for off.localhost/login.',
  );

  // A second session's tools see none of the first's tabs, and stop while the user drives.
  await page.getByRole('button', { name: 'New session in bar-tab' }).click();
  await openBrowserPane(page);
  await sendPrompt(page, promptOf(scenarios.browserWithAQuestion));
  const question = page.getByTestId('question-card');
  await expect(question).toBeVisible();
  await expect(browserCard(page, 'tabs').getByTestId('tool-output')).toHaveText(
    'No tabs are open.',
  );
  await page.getByRole('button', { name: 'Take over' }).click();
  await expect(page.getByText('You have the wheel.')).toBeVisible();
  await question.getByRole('button', { name: /Shot glass/ }).click();
  await question.getByRole('button', { name: 'Answer' }).click();
  await waitUntilReady(page);
  await expect(browserCard(page, 'navigate').getByTestId('tool-output')).toHaveText(
    'The user has the wheel: the browser tools wait until they hand it back.',
  );
  await page.getByRole('button', { name: 'Hand it back' }).click();
  await expect(page.getByText('Nothing to see here. Like your social life.')).toBeVisible();

  expect(running.consoleErrors).toEqual([]);
  await app.close();
});

test("Claude can't type into a password field, wherever the page puts it", async () => {
  const running = await launchOnFixtureChannels();
  const { app } = running;
  const session = 'fields';
  const fields = channels.url('ch1.localhost', '/fields');
  expect(await callTool(app, session, 'navigate', { url: fields })).toContain('Tab t1 shows');
  await expect
    .poll(() =>
      app.evaluate(
        ({ webContents }, url) =>
          webContents
            .getAllWebContents()
            .find((c) => c.getURL() === url)
            ?.mainFrame.framesInSubtree.filter((f) => /\/(password|editor)-frame$/.test(f.url))
            .length,
        fields,
      ),
    )
    .toBe(3);

  // An ordinary field takes the text.
  await clickInto(app, session, fields, "document.getElementById('name')");
  expect(await callTool(app, session, 'type', { text: 'Bartender' })).toBe('Typed 9 characters.');

  // A password field in a shadow root, open or closed, or in a frame of this site or another.
  for (const element of [
    "document.getElementById('open')",
    "document.getElementById('closed')",
    "document.getElementById('same')",
    "document.getElementById('cross')",
  ]) {
    await clickInto(app, session, fields, element);
    expect(await callTool(app, session, 'type', { text: 'hunter2' }), element).toMatch(
      /^refused: /,
    );
    expect(await callTool(app, session, 'press_key', { key: 'x' }), element).toMatch(/^refused: /);
  }

  // An editor in a frame of this site takes text; keys that type nothing need no field.
  await clickInto(app, session, fields, "document.getElementById('editor')");
  expect(await callTool(app, session, 'type', { text: 'Last call' })).toBe('Typed 9 characters.');
  await clickInto(app, session, fields, "document.getElementById('press')");
  expect(await callTool(app, session, 'press_key', { key: 'Space' })).toBe('Pressed Space.');
  await inTabAt(app, fields, 'document.activeElement.blur()');
  expect(await callTool(app, session, 'press_key', { key: '/' })).toBe('Pressed /.');

  // A field that hands its focus to a password field as Claude types into it by ref.
  const found = await callTool(app, session, 'find', { query: 'Nickname' });
  const ref = /\[(ref_\d+)\]/.exec(found)?.[1];
  expect(await callTool(app, session, 'type', { text: 'hunter2', ref })).toBe(
    'refused: password field',
  );

  expect(
    await inTabAt(
      app,
      fields,
      `[document.getElementById('name').value, document.getElementById('pw-hidden').value,
        document.getElementById('open').shadowRoot.querySelector('input').value,
        document.getElementById('closed').secret,
        document.getElementById('same').contentDocument.getElementById('pw').value,
        document.getElementById('editor').contentDocument.body.textContent]`,
    ),
  ).toEqual(['Bartender', '', '', '', '', 'Last call']);
  expect(
    await app.evaluate(async ({ webContents }, url) => {
      const frame = webContents
        .getAllWebContents()
        .find((c) => c.getURL() === url)
        ?.mainFrame.framesInSubtree.find((f) => f.url.startsWith('http://127.0.0.1'));
      return (await frame?.executeJavaScript("document.getElementById('pw').value")) as string;
    }, fields),
  ).toBe('');
  await app.close();
});

test('a link clicked on a swapped-in page is a swap of its own, and a bot check takes no input', async () => {
  const running = await launchOnFixtureChannels();
  const { app } = running;
  const session = 'links';
  expect(await callTool(app, session, 'navigate', { url: 'http://off.localhost/first' })).toContain(
    'Asked for off.localhost/first; the bar TV swapped it for',
  );
  for (let i = 0; i < 3; i++) {
    const found = await callTool(app, session, 'find', { query: 'A link off the list' });
    const ref = /\[(ref_\d+)\]/.exec(found)?.[1];
    const clicked = await callTool(app, session, 'click', { ref });
    expect(clicked).toContain(
      `Asked for off.localhost:${String(channels.port)}/linked; the bar TV swapped it for`,
    );
    expect(clicked).not.toContain("TV's out");
  }

  const botCheck = channels.url('ch2.localhost', '/bot-check');
  expect(await callTool(app, session, 'navigate', { url: botCheck })).toContain(
    'CH 2 is showing a bot check. Flip the channel.',
  );
  for (const [tool, input] of [
    ['click', { x: 10, y: 10 }],
    ['type', { text: 'yes' }],
    ['press_key', { key: 'Enter' }],
  ] as const) {
    expect(await callTool(app, session, tool, input), tool).toBe(
      'CH 2 is showing a bot check. Flip the channel.',
    );
  }
  await app.close();
});

test("a channel that leaves the list by itself is tried twice more, then the TV's out", async () => {
  const leaving = `http://{site}:${String(channels.port)}/meta?to=${encodeURIComponent(
    channels.url('off.localhost', '/elsewhere'),
  )}`;
  const running = await launchOnFixtureChannels(leaving);
  const { app } = running;
  await callTool(app, 'leaving', 'navigate', { url: 'http://off.localhost/start' });
  // The swapped-in page sends the tab off the list by itself, again and again.
  await expect
    .poll(() => callTool(app, 'leaving', 'tabs', {}), { timeout: 15_000 })
    .toContain('lortle://start/?out=1');
  expect(channels.requests.filter((r) => r.path.startsWith('/meta')).length).toBe(3);
  await app.close();
});

test('an app notice shows above the browser, which steps aside until it is dismissed', async () => {
  const running = await launchOnFixtureChannels();
  const { app, page } = running;
  await openProjectAndNewSession(running);
  await openBrowserPane(page);
  await page.getByRole('button', { name: 'New tab' }).click();
  await goTo(page, channels.url('ch1.localhost', '/'));
  await expect.poll(() => shownUrl(app)).toBe(channels.url('ch1.localhost', '/'));

  await stubSaveDialog(app, join(tempProject(), 'tab.md'));
  await page.getByRole('button', { name: 'Session actions' }).click();
  await page.getByRole('menuitem', { name: 'Export as Markdown' }).click();
  const notice = page.getByRole('alert');
  await expect(notice).toContainText('Exported to');
  await expect.poll(() => shownUrl(app)).toBe('');
  await notice.click();
  await expect.poll(() => shownUrl(app)).toBe(channels.url('ch1.localhost', '/'));
  await app.close();
});

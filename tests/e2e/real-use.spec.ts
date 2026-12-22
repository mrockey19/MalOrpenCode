import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { startChannelServer } from '../fixtures/pages/channel-server';
import { promptOf, scenarios } from '../fixtures/scenarios';
import {
  askQuestion,
  dismissQuestion,
  driverSwitch,
  launch,
  newDataDir,
  openProjectAndNewSession,
  sendPrompt,
  showRightPanel,
  tempProject,
  terminalText,
  waitUntilReady,
} from './app';

const SIZES = [
  { width: 900, height: 600 },
  { width: 1280, height: 800 },
  { width: 1728, height: 1117 },
];
const SHOTS = 'test-results/real-use';

/** The fixture project as a git repository, so Claude's edit shows in Changes. */
function gitProject(): string {
  const dir = tempProject({ 'tab.txt': 'one Malört\n' });
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'bar@example.com');
  git('config', 'user.name', 'Bar');
  git('add', '-A');
  git('commit', '-q', '-m', 'first round');
  return dir;
}

/**
 * The browser view is drawn by main, above the page, so a page screenshot leaves it out: this
 * keeps a picture of the view itself beside the window's.
 */
async function screenshotBrowserView(app: ElectronApplication, path: string): Promise<void> {
  const png = await app.evaluate(async ({ BrowserWindow }) => {
    const view = BrowserWindow.getAllWindows()[0]?.contentView.children.at(-1) as
      Electron.WebContentsView | undefined;
    if (!view) return null;
    const shot = (await view.webContents.debugger.sendCommand('Page.captureScreenshot', {
      format: 'png',
    })) as { data: string };
    return shot.data;
  });
  expect(png).not.toBeNull();
  writeFileSync(path, Buffer.from(png ?? '', 'base64'));
}

/** Nothing scrolls sideways, and the session title is never squeezed to a stub. */
async function fitsTheWindow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  const title = await page.getByRole('heading', { level: 1 }).boundingBox();
  expect(title?.width ?? 0).toBeGreaterThanOrEqual(150);
}

for (const size of SIZES) {
  const label = `${String(size.width)}x${String(size.height)}`;

  test(`real use at ${label}`, async () => {
    mkdirSync(SHOTS, { recursive: true });
    const channels = await startChannelServer();
    const dataDir = newDataDir();
    writeFileSync(
      join(dataDir, 'settings.json'),
      JSON.stringify({ browserChannels: { ...channels.guide, seed: 1 } }),
    );
    const running = await launch({ dataDir, stepDelayMs: 5 });
    const { app, page } = running;
    await app.evaluate(({ BrowserWindow }, { width, height }) => {
      BrowserWindow.getAllWindows()[0]?.setContentSize(width, height);
    }, size);
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(size.width);

    await page.screenshot({ path: `${SHOTS}/${label}-empty.png` });
    await openProjectAndNewSession(running, gitProject());
    await page.screenshot({ path: `${SHOTS}/${label}-new-session.png` });
    // Both panels are open throughout, in the smallest window too.
    await showRightPanel(page);
    await expect(page.getByRole('navigation', { name: 'Projects and sessions' })).toBeVisible();

    await sendPrompt(page, promptOf(scenarios.plainReply));
    await waitUntilReady(page);
    await expect(page.getByTestId('live-phrase')).toHaveCount(0);
    for (const scenario of [scenarios.bashPermission, scenarios.subagent, scenarios.mcpTool]) {
      await sendPrompt(page, promptOf(scenario));
      await waitUntilReady(page);
    }
    await expect(page.locator('[data-tool="Agent"]')).toContainText('Read');
    await page.screenshot({ path: `${SHOTS}/${label}-conversation.png` });

    // The bar: his bottle in the header and its card, and what Claude was told with a shot.
    await expect(page.getByTestId('bar-tab')).toBeInViewport();
    await expect(await driverSwitch(page)).toBeInViewport();
    await page.screenshot({ path: `${SHOTS}/${label}-bottle.png` });
    await page.keyboard.press('Escape');
    await page.getByTestId('bar-event').first().locator('summary').click();
    await expect(page.getByLabel('What Claude was told').first()).toContainText('<bar-tab>');
    await page.screenshot({ path: `${SHOTS}/${label}-bar.png` });

    // The panes beside the session: Claude's edit in Changes, a file, a terminal.
    await sendPrompt(page, promptOf(scenarios.editFile));
    await waitUntilReady(page);
    await expect(page.getByRole('region', { name: 'Changes in tab.txt' })).toContainText(
      'two Malörts',
    );
    await fitsTheWindow(page);
    await page.screenshot({ path: `${SHOTS}/${label}-changes.png` });
    await page.getByRole('tab', { name: 'Files' }).click();
    await page
      .getByRole('list', { name: 'Project files' })
      .getByRole('button', { name: 'README.md' })
      .click();
    await expect(page.getByTestId('code-view')).toContainText('Bar tab');
    await page.screenshot({ path: `${SHOTS}/${label}-files.png` });
    await page.getByRole('tab', { name: 'Terminal' }).click();
    await expect(page.getByRole('tablist', { name: 'Terminals' }).getByRole('tab')).not.toHaveText(
      /Terminal/,
    );
    const tab = (await page.getByTestId('terminal').getAttribute('data-tab')) ?? '';
    await page.keyboard.type('echo cheers\n');
    await expect.poll(() => terminalText(page, tab), { timeout: 20_000 }).toMatch(/^cheers\s*$/m);
    await page.screenshot({ path: `${SHOTS}/${label}-terminal.png` });

    // The bar TV: Claude drives it, then the user types an address off the list.
    await page.getByRole('tab', { name: 'Browser' }).click();
    await expect(page.getByText('Nothing to see here. Like your social life.')).toBeVisible();
    await sendPrompt(page, promptOf(scenarios.browser));
    await waitUntilReady(page);
    await expect(
      page.locator('[data-tool="mcp__openlort_browser__screenshot"]').getByRole('img'),
    ).toBeVisible();
    await expect(page.getByRole('status', { name: 'Channel notice' })).toContainText(
      'You asked for off.localhost/login.',
    );
    const address = page.getByRole('textbox', { name: 'Address' });
    await address.fill('http://off.localhost/real-use');
    await address.press('Enter');
    await expect(page.getByRole('status', { name: 'Channel notice' })).toContainText(
      'You asked for off.localhost/real-use.',
    );
    await fitsTheWindow(page);
    await page.screenshot({ path: `${SHOTS}/${label}-browser.png` });
    await screenshotBrowserView(app, `${SHOTS}/${label}-browser-view.png`);
    await page.getByRole('tab', { name: 'Changes' }).click();

    await askQuestion(page);
    await page.screenshot({ path: `${SHOTS}/${label}-question.png` });
    await dismissQuestion(page);
    await waitUntilReady(page);

    // The workspace around the conversation: a fork in the sidebar, the palette, settings.
    await page.getByRole('button', { name: 'Fork from here' }).nth(1).click();
    await expect(page.getByTestId('session-row').filter({ hasText: /^↳/ })).toHaveCount(1);
    await page.screenshot({ path: `${SHOTS}/${label}-fork.png` });
    await page.keyboard.press('ControlOrMeta+K');
    await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/${label}-palette.png` });
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByRole('region', { name: 'Settings' })).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/${label}-settings.png` });
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.getByRole('combobox', { name: 'Model' })).toBeInViewport();

    // The same window in the other two themes, Back Label and MalÖrpenCode Enterprise.
    for (const theme of ['back-label', 'enterprise'] as const) {
      await page.getByRole('button', { name: 'Settings' }).click();
      await page.getByRole('combobox', { name: 'Theme' }).selectOption(theme);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await page.screenshot({ path: `${SHOTS}/${label}-${theme}-settings.png` });
      await page.getByRole('button', { name: 'Back' }).click();
      await expect(page.getByRole('combobox', { name: 'Model' })).toBeInViewport();
      await fitsTheWindow(page);
      await page.screenshot({ path: `${SHOTS}/${label}-${theme}-conversation.png` });
      await page.getByRole('tab', { name: 'Terminal' }).click();
      await page.screenshot({ path: `${SHOTS}/${label}-${theme}-terminal.png` });
      await page.getByRole('tab', { name: 'Changes' }).click();
    }
    await expect(page.getByTestId('wordmark')).toHaveText('MalÖrpenCode Enterprise');

    await fitsTheWindow(page);
    expect(running.consoleErrors).toEqual([]);
    await app.close();
    expect(channels.requests.filter((r) => r.host === 'off.localhost')).toEqual([]);
    await channels.close();
  });
}

test('real use at the smallest window, with a long session title', async () => {
  mkdirSync(SHOTS, { recursive: true });
  const running = await launch({ stepDelayMs: 5 });
  const { app, page } = running;
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(900, 600);
  });
  await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(900);
  await openProjectAndNewSession(running);
  await sendPrompt(page, promptOf(scenarios.bashPermission));
  await waitUntilReady(page);
  await page.screenshot({ path: `${SHOTS}/900x600-long-title.png` });

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  await expect(page.getByRole('button', { name: 'Send' })).toBeInViewport();
  for (const picker of ['Model', 'Effort']) {
    await expect(page.getByRole('combobox', { name: picker })).toBeInViewport();
  }

  // With both panels open, every control is still there to click, not under one of them.
  await showRightPanel(page);
  await expect(page.getByRole('navigation', { name: 'Projects and sessions' })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/900x600-panes.png` });
  await fitsTheWindow(page);
  for (const control of [
    page.getByRole('combobox', { name: 'Model' }),
    page.getByRole('combobox', { name: 'Effort' }),
    page.getByRole('button', { name: 'Session actions' }),
    page.getByRole('button', { name: 'Hide the left panel' }),
    page.getByRole('button', { name: 'Hide the right panel' }),
    page.getByRole('button', { name: 'Send' }),
    page.getByTestId('bar-tab'),
  ]) {
    expect(await isClickable(control)).toBe(true);
  }
  expect(running.consoleErrors).toEqual([]);
  await app.close();
});

test('the bar tab fits the smallest window at Old Style Veteran, panes open', async () => {
  mkdirSync(SHOTS, { recursive: true });
  const running = await launch({
    settings: { tolerance: 'veteran' },
    bar: { startTab: { level: 16 } },
  });
  const { app, page } = running;
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(900, 600);
  });
  await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(900);
  await openProjectAndNewSession(running);
  await showRightPanel(page);
  await expect(page.getByTestId('bar-tab')).toHaveAttribute('data-level', '16');
  await page.screenshot({ path: `${SHOTS}/900x600-veteran.png` });
  await fitsTheWindow(page);
  // The bottle and its state show whole: they end before the side pane begins.
  const meter = await page.getByTestId('bar-tab').boundingBox();
  const pane = await page.getByRole('complementary', { name: 'Project panes' }).boundingBox();
  expect((meter?.x ?? 0) + (meter?.width ?? 0)).toBeLessThanOrEqual(pane?.x ?? 0);
  expect(await isClickable(page.getByTestId('bar-tab'))).toBe(true);
  expect(await isClickable(await driverSwitch(page))).toBe(true);
  expect(running.consoleErrors).toEqual([]);
  await app.close();
});

/** Whether a click at the middle of the control lands on it, not on something drawn over it. */
async function isClickable(control: Locator): Promise<boolean> {
  return control.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return hit !== null && (hit === element || element.contains(hit));
  });
}

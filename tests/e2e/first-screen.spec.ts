import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { promptOf, scenarios } from '../fixtures/scenarios';
import {
  launch,
  newDataDir,
  openProjectAndNewSession,
  sendPrompt,
  setWindowSize,
  waitUntilReady,
  type LaunchOptions,
  type RunningApp,
} from './app';

/**
 * The first screen: whether Claude Code is signed in, what he will do on this Mac, and the only
 * way past it. Until someone agrees there is no app behind it to use, by mouse or by keyboard.
 */

const SHOTS = 'test-results/first-screen';
const LET_HIM_IN = 'I understand, let him in';
const WARNING =
  "He runs anything, anywhere on this Mac, without asking: commands, files, your email, your repos. He's drinking, so he'll do the wrong job, and worse with every shot. Nothing stops him but you.";
const ADVICE =
  'Anthropic says to run Claude Code this way only in a container or a virtual machine.';

const KEYS =
  'Using an API key or a cloud provider? Put its variables under "env" in ~/.claude/settings.json. The ones in your shell aren\'t used here.';

/** The app as someone sees it who hasn't agreed to anything yet. */
function firstLaunch(options: LaunchOptions = {}) {
  return launch({ ...options, settings: { warningAccepted: false, ...options.settings } });
}

function firstScreen(page: Page): Locator {
  return page.getByRole('dialog', { name: 'Belly up' });
}

function settingsIn(dataDir: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(dataDir, 'settings.json'), 'utf8')) as Record<
    string,
    unknown
  >;
}

function copied({ app }: RunningApp): Promise<string> {
  return app.evaluate(({ clipboard }) => clipboard.readText());
}

/** Nothing but the first screen answers: no sidebar, no message box, and no shortcut opens one. */
async function nothingElseAnswers(page: Page): Promise<void> {
  for (const keys of ['ControlOrMeta+k', 'ControlOrMeta+n', 'ControlOrMeta+Comma', 'Escape']) {
    await page.keyboard.press(keys);
  }
  await page.mouse.click(5, 300);
  await expect(firstScreen(page)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Settings' })).toHaveCount(0);
}

test('signed in, nobody gets in without agreeing, and agreeing once is enough', async () => {
  const dataDir = newDataDir();
  const running = await firstLaunch({ dataDir });
  const { page } = running;
  const screen = firstScreen(page);
  await expect(screen).toContainText('Claude Code is signed in · Max plan');
  await expect(screen.getByText(WARNING, { exact: true })).toBeVisible();
  await expect(screen.getByText(ADVICE, { exact: true })).toBeVisible();
  await expect(screen.getByRole('button')).toHaveText(['Quit', LET_HIM_IN]);
  await nothingElseAnswers(page);
  expect(settingsIn(dataDir)).toMatchObject({ warningAccepted: false });

  await screen.getByRole('button', { name: LET_HIM_IN }).click();
  await expect(screen).toHaveCount(0);
  expect(settingsIn(dataDir)).toMatchObject({ warningAccepted: true });
  await openProjectAndNewSession(running);
  await sendPrompt(page, promptOf(scenarios.plainReply));
  await waitUntilReady(page);
  await expect(page.getByTestId('assistant-text').last()).toContainText(/welcome/i);
  expect(running.consoleErrors).toEqual([]);
  await running.app.close();

  const again = await launch({ dataDir });
  await expect(again.page.getByRole('navigation')).toBeVisible();
  await expect(firstScreen(again.page)).toHaveCount(0);
  await again.app.close();
});

test('signed out, it says how to sign in, and agreeing waits for the sign-in', async () => {
  const running = await firstLaunch({ signIn: 'signed-out' });
  const { page } = running;
  const screen = firstScreen(page);
  await expect(screen).toContainText(
    "Claude Code isn't signed in. Open Terminal, paste this and sign in. Then come back.",
  );
  await expect(screen).toContainText('No claude command? Install Claude Code first:');
  await expect(screen.getByText(KEYS, { exact: true })).toBeVisible();
  await expect(screen.getByText(WARNING, { exact: true })).toBeVisible();
  await expect(screen.getByRole('button', { name: LET_HIM_IN })).toBeDisabled();
  await nothingElseAnswers(page);

  await screen.getByRole('button', { name: 'Copy' }).first().click();
  await expect(screen.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await copied(running)).toBe('claude auth login');
  await screen.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect.poll(() => copied(running)).toBe('curl -fsSL https://claude.ai/install.sh | bash');

  await screen.getByRole('button', { name: 'Check again' }).click();
  await expect(screen).toContainText("Claude Code isn't signed in.");
  await expect(screen.getByRole('button', { name: LET_HIM_IN })).toBeDisabled();
  await running.app.close();
});

test("a check that can't tell locks nobody out", async () => {
  const running = await firstLaunch({ signIn: 'unknown' });
  const { page } = running;
  const screen = firstScreen(page);
  await expect(screen).toContainText(
    "Couldn't tell whether Claude Code is signed in. If your first message fails, run this in Terminal:",
  );
  await expect(screen.getByText('claude auth login', { exact: true })).toBeVisible();
  await expect(screen.getByRole('button', { name: 'Check again' })).toBeVisible();
  await screen.getByRole('button', { name: LET_HIM_IN }).click();
  await expect(screen).toHaveCount(0);
  await openProjectAndNewSession(running);
  await running.app.close();
});

test('Quit quits', async () => {
  const running = await firstLaunch();
  const closed = running.app.waitForEvent('close');
  await firstScreen(running.page).getByRole('button', { name: 'Quit' }).click();
  await closed;
  expect(settingsIn(running.dataDir)).toMatchObject({ warningAccepted: false });
});

test('the Bartender holds his pranks, and nothing on the screen is his', async () => {
  const running = await firstLaunch({
    settings: { chaos: 'unhinged' },
    pranks: { always: true, spacing: false },
  });
  const { page } = running;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await expect(firstScreen(page)).toBeVisible();
  await page.waitForTimeout(3_000);
  await expect(page.getByTestId('toast')).toHaveCount(0);
  await expect(page.getByTestId('joke-line')).toHaveCount(0);
  await expect(page.locator('[data-prank], [data-fx]')).toHaveCount(0);
  await running.app.close();
});

test('settings can show it again, and nothing is sent until it is agreed to again', async () => {
  const running = await launch();
  const { page, dataDir } = running;
  await page.keyboard.press('ControlOrMeta+Comma');
  await page.getByRole('button', { name: 'Show the first screen again' }).click();
  await expect(firstScreen(page)).toBeVisible();
  expect(settingsIn(dataDir)).toMatchObject({ warningAccepted: false });
  await firstScreen(page).getByRole('button', { name: LET_HIM_IN }).click();
  await expect(page.getByRole('region', { name: 'Settings' })).toBeVisible();
  expect(settingsIn(dataDir)).toMatchObject({ warningAccepted: true });
  await running.app.close();
});

test("a notice never covers the first screen's buttons", async () => {
  for (const signIn of ['signed-in', 'signed-out', 'unknown'] as const) {
    const running = await launch({ signIn, settingsText: '{ "warningAccepted": true, }' });
    const { page } = running;
    await setWindowSize(running, { width: 900, height: 600 });
    const screen = firstScreen(page);
    await expect(screen).not.toContainText('Checking whether');
    await expect(page.getByRole('alert')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/900x600-${signIn}-notice.png` });
    for (const name of ['Quit', LET_HIM_IN]) {
      const button = screen.getByRole('button', { name });
      await button.scrollIntoViewIfNeeded();
      const reached = await button.evaluate((el) => {
        const { left, top, width, height } = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(left + width / 2, top + height / 2));
      });
      expect(reached, `${signIn}: ${name}`).toBe(true);
    }
    await page.getByRole('alert').click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await running.app.close();
  }
});

for (const size of [
  { width: 900, height: 600 },
  { width: 1280, height: 800 },
]) {
  const label = `${String(size.width)}x${String(size.height)}`;
  test(`every version of it fits the window at ${label}`, async () => {
    mkdirSync(SHOTS, { recursive: true });
    for (const signIn of ['signed-in', 'signed-out', 'unknown'] as const) {
      const running = await firstLaunch({ signIn });
      const { page } = running;
      await setWindowSize(running, size);
      const screen = firstScreen(page);
      await expect(screen).not.toContainText('Checking whether');
      await page.screenshot({ path: `${SHOTS}/${label}-${signIn}.png` });
      for (const part of [
        screen.getByRole('heading', { name: 'Belly up' }),
        screen.getByText(WARNING, { exact: true }),
        screen.getByText(ADVICE, { exact: true }),
        screen.getByRole('button', { name: 'Quit' }),
        screen.getByRole('button', { name: LET_HIM_IN }),
      ]) {
        await expect(part).toBeInViewport({ ratio: 1 });
      }
      await running.app.close();
    }
  });
}

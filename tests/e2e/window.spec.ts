import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { startChannelServer, type ChannelServer } from '../fixtures/pages/channel-server';
import { promptOf, scenarios } from '../fixtures/scenarios';
import {
  askQuestion,
  launch,
  newDataDir,
  newSessionOpen,
  openFolder,
  openProjectAndNewSession,
  rightPanel,
  sendPrompt,
  setWindowSize,
  showRightPanel,
  stubFolderPicker,
  tempProject,
  waitUntilReady,
  type RunningApp,
} from './app';

/**
 * The window itself: what opens over the page stays inside the window and above the bar TV, the
 * two panels fold and are remembered, and the message box sends on Enter.
 */

const SHOTS = resolve(import.meta.dirname, '../../test-results/window');
const SIZES = [
  { width: 900, height: 600 },
  { width: 1280, height: 800 },
];

let channels: ChannelServer;
test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  channels = await startChannelServer();
});
test.afterAll(() => channels.close());

/** Whether the bar TV's native view is on the window, drawn over the page. */
function tvIsDrawn(app: ElectronApplication): Promise<boolean> {
  return app.evaluate(
    ({ BrowserWindow }) => (BrowserWindow.getAllWindows()[0]?.contentView.children.length ?? 0) > 0,
  );
}

/** A session at a window size with the bar TV on, showing a channel page. */
async function withTheTvOn(size: { width: number; height: number }): Promise<RunningApp> {
  const dataDir = newDataDir();
  writeFileSync(
    join(dataDir, 'settings.json'),
    JSON.stringify({ browserChannels: { ...channels.guide, seed: 1 } }),
  );
  const running = await launch({ dataDir, stepDelayMs: 5 });
  await setWindowSize(running, size);
  await openProjectAndNewSession(running);
  const { app, page } = running;
  await showRightPanel(page);
  await page.getByRole('tab', { name: 'Browser' }).click();
  await page.getByRole('button', { name: 'New tab' }).click();
  await expect.poll(() => tvIsDrawn(app)).toBe(true);
  return running;
}

interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
const rectOf = (locator: Locator): Promise<Rect> =>
  locator.evaluate((element) => {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    return { left, top, right, bottom };
  });

/** Whole inside the window by its margin, with nothing of the page over any part of it. */
async function isWholeAndOnTop(floating: Locator): Promise<void> {
  await expect(floating).toBeVisible();
  const found = await floating.evaluate((element) => {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    const inset = 3;
    const points: [number, number][] = [
      [left + inset, top + inset],
      [right - inset, top + inset],
      [left + inset, bottom - inset],
      [right - inset, bottom - inset],
      [(left + right) / 2, (top + bottom) / 2],
    ];
    return {
      inside:
        left >= 8 && top >= 8 && right <= window.innerWidth - 8 && bottom <= window.innerHeight - 8,
      covered: points.filter(([x, y]) => !element.contains(document.elementFromPoint(x, y))),
      box: { left, top, right, bottom },
    };
  });
  expect(found, JSON.stringify(found.box)).toMatchObject({ inside: true, covered: [] });
}

for (const size of SIZES) {
  const label = `${String(size.width)}x${String(size.height)}`;

  test(`menus and lists open whole and above the bar TV at ${label}`, async () => {
    const running = await withTheTvOn(size);
    const { app, page } = running;
    await sendPrompt(page, promptOf(scenarios.mcpTool));
    await waitUntilReady(page);
    // Enough sessions to fill the sidebar, so the last one's menu has no room under it.
    const more = page.getByRole('button', { name: /^New session in / });
    for (let i = 0; i < 16; i += 1) await more.click();
    const rows = page.getByTestId('session-row');
    await expect(rows).toHaveCount(17);
    await rows.last().scrollIntoViewIfNeeded();

    const openers: { opener: Locator; through?: Locator; floating: Locator }[] = [
      {
        opener: page.getByRole('button', { name: 'Add a project' }),
        floating: page.getByRole('menu', { name: 'Add a project' }),
      },
      {
        opener: page.getByRole('button', { name: 'Project actions' }),
        floating: page.getByRole('menu', { name: 'Project actions' }),
      },
      {
        opener: rows.last().getByRole('button', { name: 'More actions' }),
        floating: page.getByRole('menu', { name: 'More actions' }),
      },
      {
        opener: page.getByRole('button', { name: 'Session actions' }),
        floating: page.getByRole('menu', { name: 'Session actions' }),
      },
    ];
    // The session with an MCP server: its menu leads to the list of them.
    await rows.last().getByRole('button').first().click();
    openers.push(
      {
        opener: page.getByTestId('bar-tab'),
        floating: page.getByRole('dialog', { name: 'Bar tab' }),
      },
      {
        opener: page.getByRole('button', { name: 'Session actions' }),
        through: page.getByRole('menuitem', { name: /^MCP servers: \d+ of \d+ connected$/ }),
        floating: page.getByRole('dialog', { name: 'MCP servers' }),
      },
    );

    for (const { opener, through, floating } of openers) {
      await expect.poll(() => tvIsDrawn(app)).toBe(true);
      await opener.click();
      await through?.click();
      await isWholeAndOnTop(floating);
      await expect.poll(() => tvIsDrawn(app)).toBe(false);
      // Escape closes it, hands focus back and lets the TV return.
      await page.keyboard.press('Escape');
      await expect(floating).toHaveCount(0);
      await expect(opener).toBeFocused();
      // So does a click anywhere else.
      await opener.click();
      await through?.click();
      await expect(floating).toBeVisible();
      await page.getByRole('heading', { level: 1 }).click();
      await expect(floating).toHaveCount(0);
      await expect(opener).toBeFocused();
    }

    const box = page.getByRole('textbox', { name: 'Message' });
    for (const [typed, list] of [
      ['@', 'Files'],
      ['/', 'Commands'],
    ] as const) {
      await expect.poll(() => tvIsDrawn(app)).toBe(true);
      await box.fill(typed);
      const floating = page.getByRole('listbox', { name: list });
      await isWholeAndOnTop(floating);
      await expect.poll(() => tvIsDrawn(app)).toBe(false);
      await page.screenshot({ path: `${SHOTS}/${label}-${list.toLowerCase()}.png` });
      await page.keyboard.press('Escape');
      await expect(floating).toHaveCount(0);
      await expect(box).toBeFocused();
      await box.fill('');
    }

    await page.getByRole('button', { name: 'Session actions' }).click();
    await page.screenshot({ path: `${SHOTS}/${label}-menu.png` });
    expect(running.consoleErrors).toEqual([]);
    await app.close();
  });

  test(`tooltips open whole and clear of the bar TV at ${label}`, async () => {
    const running = await withTheTvOn(size);
    const { app, page } = running;
    // A long command on its tool card and a long address on the TV's tab: tooltips big enough to
    // reach the TV, and one with more to say than the window has room for.
    await sendPrompt(page, promptOf(scenarios.longCommand));
    await waitUntilReady(page);
    const address = page.getByRole('textbox', { name: 'Address' });
    await address.fill(channels.url('ch1.localhost', `/?round=${'neat-'.repeat(30)}`));
    await address.press('Enter');
    await expect(page.locator('[data-tip*="neat-neat-"]')).toBeVisible();
    // Nothing leaves a tooltip to the system, which knows nothing of the TV.
    await expect(page.locator('[title]:not(option)')).toHaveCount(0);
    const tv = await rectOf(page.getByTestId('browser-slot'));
    const tooltip = page.getByRole('tooltip');
    const tipped = page.locator('[data-tip]:visible');
    const count = await tipped.count();
    expect(count).toBeGreaterThan(3);
    for (let i = 0; i < count; i += 1) {
      const text = (await tipped.nth(i).getAttribute('data-tip')) ?? '';
      // Another app's window opening over this one ends a hover, so it may take a second try, and
      // everything is measured in the same try, while the tooltip is up.
      const shown = { at: { left: 0, top: 0, right: 0, bottom: 0 }, cutOff: 0, tvDrawn: false };
      await expect(async () => {
        await page.mouse.move(size.width / 2, size.height - 2);
        await expect(tooltip).toHaveCount(0);
        await tipped.nth(i).hover();
        await expect(tooltip).toHaveText(text, { timeout: 1_500 });
        shown.tvDrawn = await tvIsDrawn(app);
        Object.assign(
          shown,
          await tooltip.evaluate(
            (tip) => {
              if (!tip.isConnected) throw new Error('The tooltip closed before it was measured.');
              const { left, top, right, bottom } = tip.getBoundingClientRect();
              return {
                at: { left, top, right, bottom },
                cutOff: tip.scrollHeight - tip.clientHeight,
              };
            },
            undefined,
            { timeout: 1_500 },
          ),
        );
      }).toPass();
      const { at, cutOff, tvDrawn } = shown;
      expect(at.left).toBeGreaterThanOrEqual(8);
      expect(at.top).toBeGreaterThanOrEqual(8);
      expect(at.right).toBeLessThanOrEqual(size.width - 8);
      expect(at.bottom).toBeLessThanOrEqual(size.height - 8);
      const underTv =
        at.left < tv.right && at.right > tv.left && at.top < tv.bottom && at.bottom > tv.top;
      expect(underTv, JSON.stringify({ at, tv })).toBe(false);
      // Whatever it says ends in the tooltip, not past its edge.
      expect(cutOff, text.slice(0, 40)).toBeLessThanOrEqual(0);
      expect(tvDrawn).toBe(true);
    }
    expect(running.consoleErrors).toEqual([]);
    await app.close();
  });
}

test('folding the left panel leaves nothing of it open unseen', async () => {
  const running = await withTheTvOn({ width: 1280, height: 800 });
  const { app, page } = running;
  const left = page.getByRole('navigation', { name: 'Projects and sessions' });

  // A menu closes with the panel it is in, and the TV comes back.
  await page.getByRole('button', { name: 'Project actions' }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await expect.poll(() => tvIsDrawn(app)).toBe(false);
  await page.keyboard.press('ControlOrMeta+b');
  await expect(left).toBeHidden();
  await expect(page.locator('[role="menu"]')).toHaveCount(0);
  await expect.poll(() => tvIsDrawn(app)).toBe(true);
  await page.keyboard.press('ControlOrMeta+b');
  await expect(left).toBeVisible();

  // A question waits for its answer: neither panel folds from under it.
  await page.getByTestId('session-row').first().hover();
  await page.getByRole('button', { name: 'More actions' }).first().click();
  await page.getByRole('menuitem', { name: /^Delete/ }).click();
  const question = page.getByRole('dialog');
  await expect(question).toBeVisible();
  await page.keyboard.press('ControlOrMeta+b');
  await page.keyboard.press('ControlOrMeta+Shift+b');
  // The keyboard reaches the strip's buttons behind it, too.
  await page.getByRole('button', { name: 'Hide the left panel' }).press('Enter');
  await expect(question).toBeVisible();
  await expect(left).toBeVisible();
  await expect(rightPanel(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(question).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+b');
  await expect(left).toBeHidden();
  expect(running.consoleErrors).toEqual([]);
  await app.close();
});

test('an open menu stays with its button as a panel folds beside it', async () => {
  const running = await launch();
  const { app, page } = running;
  await setWindowSize(running, { width: 1280, height: 800 });
  await openProjectAndNewSession(running);
  const button = page.getByRole('button', { name: 'Session actions' });
  await button.click();
  const apart = async () => {
    const [at, menu] = [await rectOf(button), await rectOf(page.getByRole('menu'))];
    return { across: menu.right - at.right, down: menu.top - at.bottom };
  };
  const before = { at: await rectOf(button), apart: await apart() };
  await page.keyboard.press('ControlOrMeta+Shift+b');
  await expect.poll(async () => (await rectOf(button)).left).not.toBe(before.at.left);
  await expect.poll(apart).toEqual(before.apart);
  await app.close();
});

test("a project's folder never covers its open menu", async () => {
  const running = await launch();
  const { app, page } = running;
  await openProjectAndNewSession(running);
  const name = page.getByTestId('project-name');
  const tooltip = page.getByRole('tooltip');
  await expect(async () => {
    await page.mouse.move(600, 500);
    await name.hover();
    await expect(tooltip).toBeVisible({ timeout: 1_500 });
  }).toPass();
  await page.getByRole('button', { name: 'Project actions' }).click();
  const items = page.getByRole('menuitem');
  for (const over of [items.nth(1), name]) {
    await over.hover();
    // Longer than a tooltip waits before it opens.
    await page.waitForTimeout(800);
    await expect(tooltip).toHaveCount(0);
    await expect(items.first()).toBeVisible();
  }
  await app.close();
});

test('a menu works from the keyboard', async () => {
  const running = await launch();
  const { app, page } = running;
  await openProjectAndNewSession(running);
  const opener = page.getByRole('button', { name: 'Session actions' });
  await opener.focus();
  await page.keyboard.press('Enter');
  // Every item, the ones that do something and the ones that choose.
  const items = page.getByRole('menu', { name: 'Session actions' }).locator('button');
  await expect(items.first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(items.nth(1)).toBeFocused();
  await page.keyboard.press('End');
  await expect(items.last()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(items.first()).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(items.last()).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(items).toHaveCount(0);
  await expect(opener).toBeFocused();
  await app.close();
});

test("a button that can't be pressed still says why", async () => {
  const running = await launch({ stepDelayMs: 5 });
  const { app, page } = running;
  await openProjectAndNewSession(running);
  await askQuestion(page);
  // The turn waits on its question, so the message can't be rewound to yet.
  const rewind = page.getByRole('button', { name: /^Rewind/ }).first();
  await expect(rewind).toBeDisabled();
  await expect(async () => {
    await page.mouse.move(2, 2);
    await rewind.hover({ force: true });
    await expect(page.getByRole('tooltip')).toHaveText('Wait for the turn to finish', {
      timeout: 1_500,
    });
  }).toPass();
  await app.close();
});

test('the strip across the top moves the window and folds a panel from each end', async () => {
  const running = await launch();
  const { app, page } = running;
  await setWindowSize(running, { width: 1280, height: 800 });
  await openProjectAndNewSession(running);

  const strip = page.getByTestId('title-strip');
  expect(await strip.boundingBox()).toEqual({ x: 0, y: 0, width: 1280, height: 40 });
  const dragged = (locator: Locator) =>
    locator.evaluate((element) => getComputedStyle(element).getPropertyValue('app-region'));
  expect(await dragged(strip)).toBe('drag');
  // Nothing under it moves the window, so no click there is lost to a drag.
  const others = await page.evaluate(
    () =>
      [...document.querySelectorAll('body *')].filter(
        (element) => getComputedStyle(element).getPropertyValue('app-region') === 'drag',
      ).length,
  );
  expect(others).toBe(1);

  const left = page.getByRole('navigation', { name: 'Projects and sessions' });
  const main = page.getByRole('main');
  await expect(left).toBeVisible();
  const hideLeft = page.getByRole('button', { name: 'Hide the left panel' });
  expect(await dragged(hideLeft)).toBe('no-drag');
  await hideLeft.click();
  await expect(left).toBeHidden();
  expect((await main.boundingBox())?.x).toBe(0);
  await page.keyboard.press('ControlOrMeta+b');
  await expect(left).toBeVisible();
  expect((await main.boundingBox())?.x).toBe(264);

  const right = rightPanel(page);
  await showRightPanel(page);
  await page.keyboard.press('ControlOrMeta+Shift+b');
  await expect(right).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+Shift+b');
  await expect(right).toBeVisible();
  await page.getByRole('button', { name: 'Hide the right panel' }).click();
  await expect(right).toHaveCount(0);

  // Searching needs the left panel, so it comes back for that.
  await hideLeft.click();
  await page.keyboard.press('ControlOrMeta+Shift+f');
  await expect(page.getByRole('searchbox', { name: 'Search sessions' })).toBeFocused();
  expect(running.consoleErrors).toEqual([]);
  await app.close();
});

test('folded panels stay folded after a restart, and open ones open', async () => {
  const dataDir = newDataDir();
  const left = (page: Page) => page.getByRole('navigation', { name: 'Projects and sessions' });
  const first = await launch({ dataDir });
  await openProjectAndNewSession(first);
  await first.page.getByRole('button', { name: /^(Show|Hide) the right panel$/ }).waitFor();
  const startedOpen = await rightPanel(first.page).isVisible();
  await first.page.keyboard.press('ControlOrMeta+Shift+b');
  await expect(rightPanel(first.page)).toBeVisible({ visible: !startedOpen });
  await first.page.keyboard.press('ControlOrMeta+b');
  await expect(left(first.page)).toBeHidden();
  await expect
    .poll(() => JSON.parse(readFileSync(join(dataDir, 'settings.json'), 'utf8')) as unknown)
    .toMatchObject({ leftPanelOpen: false, rightPanelOpen: !startedOpen });
  await first.app.close();

  const second = await launch({ dataDir });
  await expect(left(second.page)).toBeHidden();
  // With no session on screen there is nothing for the right panel to show.
  await expect(second.page.getByRole('button', { name: 'Show the right panel' })).toBeDisabled();
  await second.page.getByRole('button', { name: 'Show the left panel' }).click();
  await second.page.getByTestId('session-row').first().getByRole('button').first().click();
  await newSessionOpen(second.page);
  await expect(rightPanel(second.page)).toBeVisible({ visible: !startedOpen });
  await second.app.close();
});

test('New session leads to the main page with the project on screen, and recent folders come back', async () => {
  const running = await launch();
  const { app, page } = running;
  // New sessions are called that too, further down.
  const start = page.getByRole('button', { name: 'New session', exact: true }).first();
  // With no project on screen, the page has none picked.
  await expect(start).toHaveAttribute('data-tip', 'Without a project');
  await openProjectAndNewSession(running);
  const other = tempProject();
  const otherName = basename(other);
  await stubFolderPicker(app, other);
  await openFolder(page);
  await page.getByRole('button', { name: `New session in ${otherName}` }).click();
  const sessions = page.getByRole('list', { name: `Sessions in ${otherName}` });
  await expect(sessions.getByTestId('session-row')).toHaveCount(1);
  await newSessionOpen(page);
  await expect(start).toHaveAttribute('data-tip', `In ${otherName}`);
  await start.click();
  await expect(page.getByRole('button', { name: `Project: ${otherName}` })).toBeVisible();
  await expect(sessions.getByTestId('session-row')).toHaveCount(1);

  const section = page.getByRole('region', { name: otherName });
  await section.getByRole('button', { name: 'Project actions' }).click();
  await page.getByRole('menuitem', { name: 'Remove from sidebar' }).click();
  await expect(section).toHaveCount(0);
  await page.getByRole('button', { name: 'Add a project' }).click();
  await page.getByRole('menuitem', { name: otherName }).click();
  await expect(section).toBeVisible();

  // Two folders of one name are two items, also when the list changes while it is open.
  const twins = [tempProject(), tempProject()].map((dir) => join(dir, 'twin'));
  for (const twin of twins) {
    mkdirSync(twin);
    await stubFolderPicker(app, twin);
    await openFolder(page);
    const added = page.getByRole('region', { name: 'twin' });
    await added.getByRole('button', { name: 'Project actions' }).click();
    await page.getByRole('menuitem', { name: 'Remove from sidebar' }).click();
    await expect(added).toHaveCount(0);
  }
  // Opened last, so once removed it goes in ahead of them.
  await stubFolderPicker(app, other);
  await openFolder(page);
  await expect(page.getByRole('region').first()).toHaveAccessibleName(otherName);
  await section.getByRole('button', { name: 'Project actions' }).click();
  // In one go, so the menu is open before the engine has answered.
  await page.evaluate(() => {
    const remove = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      (item) => item.textContent === 'Remove from sidebar',
    );
    remove?.click();
    document.querySelector<HTMLElement>('[aria-label="Add a project"]')?.click();
  });
  await expect(page.getByRole('menuitem', { name: otherName })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'twin' })).toHaveCount(2);
  // With New project… and Open a folder….
  await expect(page.getByRole('menuitem')).toHaveCount(5);
  expect(running.consoleErrors).toEqual([]);
  await app.close();
});

test('Enter sends, Shift+Enter breaks the line, and Enter first finishes what is being picked', async () => {
  const running = await launch({ stepDelayMs: 5 });
  const { app, page } = running;
  await openProjectAndNewSession(running);
  const box = page.getByRole('textbox', { name: 'Message' });
  const turns = page.getByTestId('user-turn');
  await expect(page.getByText('send · ')).toHaveText(
    /↵ send · .*↵ new line · @ files · \/ commands$/,
  );

  // Nothing to send: Enter neither sends nor leaves an empty line behind.
  await box.press('Enter');
  await expect(box).toHaveValue('');
  await box.pressSequentially('one');
  await box.press('Shift+Enter');
  await box.pressSequentially('two');
  await expect(box).toHaveValue('one\ntwo');
  await expect(turns).toHaveCount(0);
  await box.press('Enter');
  await expect(turns).toHaveCount(1);
  await expect(turns.first()).toContainText('one\ntwo');
  await expect(box).toHaveValue('');
  await waitUntilReady(page);

  // With a list open, Enter takes the suggestion, and Shift+Enter still breaks the line.
  await box.pressSequentially('@READ');
  await expect(page.getByRole('listbox', { name: 'Files' })).toBeVisible();
  await box.press('Shift+Enter');
  await expect(box).toHaveValue('@READ\n');
  await box.fill('');
  await box.pressSequentially('@READ');
  await expect(page.getByRole('listbox', { name: 'Files' })).toBeVisible();
  // Held down long enough to repeat, it still only picks.
  await box.focus();
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(box).toHaveValue('@README.md ');
  await expect(turns).toHaveCount(1);
  await box.press('ControlOrMeta+Enter');
  await expect(turns).toHaveCount(2);
  await waitUntilReady(page);

  // Typing with an input method, Enter settles the word; it is not yet a message.
  await box.focus();
  const input = await page.context().newCDPSession(page);
  await input.send('Input.imeSetComposition', {
    text: 'かんぱい',
    selectionStart: 4,
    selectionEnd: 4,
  });
  await expect(box).toHaveValue('かんぱい');
  await box.press('Enter');
  await expect(box).toHaveValue(/^かんぱい/);
  await expect(turns).toHaveCount(2);
  expect(running.consoleErrors).toEqual([]);
  await app.close();
});

test('a send shortcut the user set is the only one', async () => {
  const running = await launch({ settings: { keymap: { send: 'Mod+Enter' } } });
  const { app, page } = running;
  await openProjectAndNewSession(running);
  const box = page.getByRole('textbox', { name: 'Message' });
  await box.pressSequentially('one');
  await box.press('Enter');
  await box.pressSequentially('two');
  await expect(box).toHaveValue('one\ntwo');
  await expect(page.getByTestId('user-turn')).toHaveCount(0);
  await box.press('ControlOrMeta+Enter');
  await expect(page.getByTestId('user-turn')).toHaveCount(1);
  await app.close();
});

test('the header is one row until the conversation is too narrow for it', async () => {
  const running = await launch({
    settings: { rightPanelOpen: false },
    bar: { startTab: { level: 11 } },
  });
  const { app, page } = running;
  await setWindowSize(running, { width: 900, height: 600 });
  await openProjectAndNewSession(running);
  const header = page.getByRole('heading', { level: 1 }).locator('xpath=ancestor::header');
  const height = async () => (await header.boundingBox())?.height ?? 0;
  expect(await height()).toBeLessThan(52);
  await showRightPanel(page);
  // Then two: the pickers go under the title.
  await expect.poll(height).toBeGreaterThan(52);
  expect(await height()).toBeLessThan(90);
  await app.close();
});

/** Whether what a picker shows fits in it, beside its arrow. */
function showsWhole(picker: Locator): Promise<boolean> {
  return picker.evaluate((select: HTMLSelectElement) => {
    const copy = document.createElement('select');
    copy.className = select.className;
    copy.add(new Option(select.selectedOptions[0]?.text ?? ''));
    copy.style.maxWidth = 'none';
    copy.style.position = 'absolute';
    select.after(copy);
    const needed = copy.getBoundingClientRect().width;
    copy.remove();
    return select.getBoundingClientRect().width >= needed;
  });
}

test('nothing in the header is cut off in the narrowest conversation, drunk, driving or asleep', async () => {
  for (const [name, startTab] of [
    ['hammered', { level: 11 }],
    ['driving', { level: 3, designatedDriver: true }],
    ['asleep', { level: 15 }],
  ] as const) {
    const running = await launch({ stepDelayMs: 5, bar: { startTab } });
    const { app, page } = running;
    await setWindowSize(running, { width: 900, height: 600 });
    await openProjectAndNewSession(running);
    await showRightPanel(page);
    if (name === 'asleep') {
      await sendPrompt(page, promptOf(scenarios.plainReply));
      await expect(page.getByTestId('nap-timer')).toBeVisible();
    }
    const model = page.getByRole('combobox', { name: 'Model' });
    const effort = page.getByRole('combobox', { name: 'Effort' });
    expect([await showsWhole(model), await showsWhole(effort)], `${name}, unset`).toEqual([
      true,
      true,
    ]);
    const versioned = await model.locator('option').filter({ hasText: /Opus/ }).last().innerText();
    await model.selectOption({ label: versioned });
    await effort.selectOption('medium');
    expect([await showsWhole(model), await showsWhole(effort)], `${name}, picked`).toEqual([
      true,
      true,
    ]);

    const header = page.getByRole('heading', { level: 1 }).locator('xpath=ancestor::header');
    const around = await header.boundingBox();
    expect(around?.height, name).toBeLessThan(90);
    const right = (box: typeof around) => (box?.x ?? 0) + (box?.width ?? 0);
    const menu = await page.getByRole('button', { name: 'Session actions' }).boundingBox();
    const tab = await page.getByTestId('bar-tab').boundingBox();
    for (const box of [await model.boundingBox(), await effort.boundingBox(), tab, menu]) {
      expect(right(box), name).toBeLessThanOrEqual(right(around));
    }
    // His bottle and the menu stay together at the right end, beside the title.
    expect(Math.abs((menu?.y ?? 0) - (tab?.y ?? 99))).toBeLessThan(12);
    expect(right(menu)).toBeGreaterThan(right(around) - 20);
    const title = await page.getByRole('heading', { level: 1 }).boundingBox();
    expect(title?.width, name).toBeGreaterThan(100);
    await page.screenshot({ path: `${SHOTS}/900x600-header-${name}.png` });
    await app.close();
  }
});

test('the message box keeps its room while he finishes his last job and sleeps it off', async () => {
  const running = await launch({ stepDelayMs: 5, bar: { startTab: { level: 11 }, napMs: 60_000 } });
  const { app, page } = running;
  await setWindowSize(running, { width: 900, height: 600 });
  await openProjectAndNewSession(running);
  await showRightPanel(page);
  const box = page.getByRole('textbox', { name: 'Message' });
  const width = async () => (await box.boundingBox())?.width ?? 0;

  await askQuestion(page);
  await expect(page.getByTestId('asleep')).toBeVisible();
  await box.fill('please fix the header next');
  await page.screenshot({ path: `${SHOTS}/900x600-last-job.png` });
  expect(await width()).toBeGreaterThan(100);
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.getByTestId('asleep')).toContainText('asleep');
  await page.screenshot({ path: `${SHOTS}/900x600-napping.png` });
  expect(await width()).toBeGreaterThan(150);
  await app.close();
});

for (const size of SIZES) {
  const label = `${String(size.width)}x${String(size.height)}`;
  test(`a notice covers nothing of a session at ${label}`, async () => {
    const running = await launch({ stepDelayMs: 60_000, settings: { rightPanelOpen: false } });
    const { page } = running;
    await setWindowSize(running, size);
    await openProjectAndNewSession(running);
    await sendPrompt(page, promptOf(scenarios.plainReply));
    const box = page.getByRole('textbox', { name: 'Message' });
    await box.fill('x'.repeat(200_001));
    await box.press('Enter');
    await expect(page.getByRole('alert')).toContainText('most one can hold');
    await box.fill('One more.');
    await page.screenshot({ path: `${SHOTS}/${label}-session-notice.png` });
    for (const name of ['Queue', 'Session actions', 'Show the right panel', 'Stop']) {
      // A click that would land on something else fails.
      await page.getByRole('button', { name, exact: true }).click({ trial: true, timeout: 2_000 });
    }
    await page.getByRole('button', { name: 'Stop' }).click();
    await waitUntilReady(page);
    await expect(page.getByRole('alert')).toBeVisible();
    await running.app.close();
  });
}

test('the cursor goes back to where it was when a dialog closes', async () => {
  const running = await launch({ stepDelayMs: 5 });
  const { page } = running;
  const box = page.getByRole('textbox', { name: 'Message' });
  const palette = page.getByRole('dialog', { name: 'Command palette' });
  const typesOn = async () => {
    await page.keyboard.type('hello');
    await expect(box).toHaveValue('hello');
    await box.fill('');
  };

  await expect(box).toBeFocused();
  for (const close of [
    () => page.keyboard.press('Escape'),
    () => page.keyboard.press('ControlOrMeta+k'),
    () => page.mouse.click(10, 300),
  ]) {
    await page.keyboard.press('ControlOrMeta+k');
    await expect(palette).toBeVisible();
    await close();
    await expect(palette).toHaveCount(0);
    await typesOn();
  }

  // Opened from a menu item, which is gone by then.
  await page.getByRole('button', { name: 'Add a project' }).click();
  await page.getByRole('menuitem', { name: 'New project…' }).click();
  await page.getByRole('dialog', { name: 'New project' }).press('Escape');
  await typesOn();

  // What the palette opens keeps the cursor it took.
  await page.keyboard.press('ControlOrMeta+k');
  await page.keyboard.type('New project');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('textbox', { name: 'Name' })).toBeFocused();
  await page.keyboard.press('Escape');
  await typesOn();

  await openProjectAndNewSession(running);
  const search = page.getByRole('searchbox', { name: 'Search sessions' });
  await search.focus();
  await page.keyboard.press('ControlOrMeta+k');
  await page.keyboard.press('Escape');
  await expect(palette).toHaveCount(0);
  await expect(search).toBeFocused();
  expect(running.consoleErrors).toEqual([]);
  await running.app.close();
});

test('a notice holds a path of any length', async () => {
  const long = 'a'.repeat(200);
  const fits = async (page: Page, said: string) => {
    const notice = page.getByRole('alert');
    await expect(notice).toContainText(said);
    await expect(notice).toContainText(long);
    const { over, right } = await notice.evaluate((el) => ({
      over: el.scrollWidth - el.clientWidth,
      right: el.getBoundingClientRect().right - window.innerWidth,
    }));
    expect(over).toBeLessThanOrEqual(0);
    expect(right).toBeLessThanOrEqual(0);
  };

  // In the app: a folder that can't be made, since a file is in its way.
  const inTheWay = join(tempProject({ [long]: '' }), long);
  const running = await launch({ settings: { projectsFolder: inTheWay } });
  await setWindowSize(running, { width: 900, height: 600 });
  await running.page.getByRole('button', { name: 'Add a project' }).click();
  await running.page.getByRole('menuitem', { name: 'New project…' }).click();
  await running.page.getByRole('textbox', { name: 'Name' }).fill('Neighborhood');
  await running.page.getByRole('button', { name: 'Create' }).click();
  await fits(running.page, "Couldn't make a folder in");
  await running.page.screenshot({ path: `${SHOTS}/900x600-long-notice.png` });
  await running.app.close();

  // On the first screen: a setting it can't use, named in full.
  const first = await launch({ settings: { warningAccepted: false, soberFolders: [long] } });
  await setWindowSize(first, { width: 900, height: 600 });
  await fits(first.page, 'soberFolders');
  await first.app.close();
});

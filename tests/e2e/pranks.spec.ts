import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { promptOf, scenarios } from '../fixtures/scenarios';
import {
  dismissQuestion,
  handOverTheKeys,
  launch,
  newDataDir,
  newSessionOpen,
  openFolder,
  openProjectAndNewSession,
  pickMode,
  sendPrompt,
  stubFolderPicker,
  tempProject,
  type LaunchOptions,
  type RunningApp,
  waitUntilReady,
} from './app';

/**
 * The Bartender's pranks on scripted sessions, with every chance made to come up (a gag on every
 * click of a gag target, a rename on launch) and no wait between them, so what a test sees is
 * certain: sober zones stay sober at every tier, a rename touches nothing on disk, slurring stays
 * off the clipboard, and a deck doesn't repeat until it runs out, across a restart too.
 */

const UNHINGED = { pranks: { always: true, spacing: false } } as const;

/**
 * Launches with the window counting as focused, as it is for someone using it: pranks hold while
 * the window is in the background, and test windows started side by side take turns at the focus.
 */
async function start(options: LaunchOptions): Promise<RunningApp> {
  const running = await launch(options);
  const cdp = await running.page.context().newCDPSession(running.page);
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  return running;
}

function gagDialog(page: Page): Locator {
  return page.getByRole('dialog', { name: 'The Bartender' });
}

/** Answers the gag that a click on a gag target brought up. */
async function answerGag(page: Page, does: 'go-ahead' | 'cancel'): Promise<string> {
  const dialog = gagDialog(page);
  await expect(dialog).toBeVisible();
  const line = (await dialog.getByTestId('gag-line').textContent()) ?? '';
  await dialog.locator(`button[data-does="${does}"]`).click();
  await expect(dialog).toBeHidden();
  return line;
}

/** Clicks a gag target, and goes ahead past the gag if one comes up. */
async function clickPast(page: Page, target: Locator): Promise<void> {
  await target.click();
  const dialog = gagDialog(page);
  await expect
    .poll(async () => (await dialog.count()) > 0 || (await target.count()) === 0, {
      timeout: 2_000,
    })
    .toBe(true)
    .catch(() => undefined);
  if ((await dialog.count()) > 0) await answerGag(page, 'go-ahead');
}

/** Sets the chaos dial through the settings page. */
async function setChaos(page: Page, level: 'off' | 'unhinged'): Promise<void> {
  await clickPast(page, page.getByRole('button', { name: 'Settings', exact: true }));
  await page.getByRole('combobox', { name: 'Chaos dial' }).selectOption(level);
  await page.getByRole('button', { name: 'Back' }).click();
}

/** Sends a prompt with the Send button, so no keystroke starts the typing hold. */
async function send(page: Page, prompt: string): Promise<void> {
  const turns = page.getByTestId('user-turn');
  const before = await turns.count();
  await page.getByRole('textbox', { name: 'Message' }).fill(prompt);
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(turns).toHaveCount(before + 1);
}

function paneTab(page: Page, name: 'Changes' | 'Files'): Locator {
  return page.getByRole('tab', { name, exact: true });
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

function overlaps(a: Box | null, b: Box | null): boolean {
  if (a === null || b === null) return false;
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

async function box(locator: Locator) {
  return (await locator.count()) > 0 && (await locator.first().isVisible())
    ? locator.first().boundingBox()
    : null;
}

/** Nothing the Bartender shows sits on a sober zone: the card, Send, Stop, his bottle's card. */
async function nothingOnSoberZones(page: Page): Promise<void> {
  const zones = await Promise.all(
    [
      page.getByTestId('approval-card'),
      page.getByRole('button', { name: 'Send' }),
      page.getByRole('button', { name: 'Stop' }),
      page.getByTestId('bar-tab'),
    ].map(box),
  );
  for (const toast of await page.getByTestId('toast').all()) {
    const shown = await toast.boundingBox();
    for (const zone of zones) expect(overlaps(shown, zone)).toBe(false);
  }
}

/** With a card open: no gag on a gag target, no pop-up or toast, and the card plain. */
async function soberWhileCardIsOpen(page: Page): Promise<void> {
  const card = page.getByTestId('approval-card');
  const wrapper = card.locator('xpath=ancestor::*[@data-sober][1]');
  await expect(wrapper).toHaveAttribute('data-sober', 'true');
  await expect(wrapper).not.toHaveAttribute('data-fx', /.+/);
  await expect(card.locator('[data-real]')).toHaveCount(0);
  await expect(card.locator('[data-prank]')).toHaveCount(0);
  const target =
    (await paneTab(page, 'Files').getAttribute('aria-selected')) === 'true'
      ? paneTab(page, 'Changes')
      : paneTab(page, 'Files');
  await target.click();
  await expect(target).toHaveAttribute('aria-selected', 'true');
  await expect(gagDialog(page)).toHaveCount(0);
  await expect(page.getByTestId('toast')).toHaveCount(0);
  await nothingOnSoberZones(page);
}

test('no gag opens over a question he asks once his turn is over', async () => {
  const running = await start(UNHINGED);
  const { page } = running;
  await openProjectAndNewSession(running);
  await setChaos(page, 'unhinged');
  await send(page, promptOf(scenarios.goesOn));
  await expect(page.getByTestId('question-card')).toBeVisible();
  const target =
    (await paneTab(page, 'Files').getAttribute('aria-selected')) === 'true' ? 'Changes' : 'Files';
  await paneTab(page, target).click();
  await expect(paneTab(page, target)).toHaveAttribute('aria-selected', 'true');
  await expect(gagDialog(page)).toHaveCount(0);
  await expect(page.getByTestId('question-card')).toBeVisible();
  await running.app.close();
});

test('on Unhinged at every tier, pranks never touch a sober zone', async () => {
  test.setTimeout(180_000);
  const running = await start({
    settings: { tolerance: 'lightweight', showModePicker: true },
    bar: { napMs: 3_000, tickMs: 500 },
    ...UNHINGED,
  });
  const { page } = running;
  await openProjectAndNewSession(running);
  // In a mode that asks, Claude Code puts a real approval card up for every push.
  await pickMode(page, 'Ask first');
  await setChaos(page, 'unhinged');

  // No pop-up within 10 seconds of typing.
  await page.getByRole('textbox', { name: 'Message' }).press('x');
  await paneTab(page, 'Files').click();
  await expect(paneTab(page, 'Files')).toHaveAttribute('aria-selected', 'true');
  await expect(gagDialog(page)).toHaveCount(0);
  await page.waitForTimeout(10_500);
  await paneTab(page, 'Changes').click();
  // A gag says what each button does, and neither approves anything: cancel keeps the tab.
  await expect(gagDialog(page).locator('small')).toHaveText([
    'goes ahead with the click',
    'cancels it',
  ]);
  await answerGag(page, 'cancel');
  await expect(paneTab(page, 'Files')).toHaveAttribute('aria-selected', 'true');

  const states = new Set<string>();
  for (let shot = 0; shot < 7; shot++) {
    await send(page, promptOf(scenarios.gitPush));
    await expect(page.getByTestId('approval-card')).toBeVisible();
    states.add((await page.getByTestId('bar-tab').getAttribute('data-state')) ?? '');
    await soberWhileCardIsOpen(page);
    await page.getByTestId('approval-card').getByRole('button', { name: 'Deny' }).click();
    await waitUntilReady(page);
    // Stop, Deny and Send never carry a gag; cards, errors and Stop lines never sway.
    for (const zone of [
      '[data-testid="turn-end"]',
      '[data-testid="approval-resolved"]',
      '[role="alert"]',
    ]) {
      await expect(page.locator(`[data-fx] ${zone}`)).toHaveCount(0);
    }
    await expect(
      page.locator('[data-prank]').filter({ hasText: /^(Send|Stop|Deny|Allow once)$/ }),
    ).toHaveCount(0);
    await nothingOnSoberZones(page);
    // Out of a sober zone, the gag comes back.
    const other =
      (await paneTab(page, 'Files').getAttribute('aria-selected')) === 'true' ? 'Changes' : 'Files';
    await paneTab(page, other).click();
    await answerGag(page, 'go-ahead');
    await expect(paneTab(page, other)).toHaveAttribute('aria-selected', 'true');
  }
  expect([...states]).toEqual(
    expect.arrayContaining(['malort-face', 'buzzed', 'lit', 'hammered', 'blackout']),
  );

  // He wakes Hungover: a card then is just as sober.
  await expect(page.getByTestId('bar-tab')).toHaveAttribute('data-state', 'hungover', {
    timeout: 15_000,
  });
  await send(page, promptOf(scenarios.gitPush));
  await expect(page.getByTestId('approval-card')).toBeVisible();
  await soberWhileCardIsOpen(page);
  await page.getByTestId('approval-card').getByRole('button', { name: 'Deny' }).click();
  await waitUntilReady(page);

  // The designated driver is a sober zone: no gag while he drives.
  await handOverTheKeys(page);
  const other =
    (await paneTab(page, 'Files').getAttribute('aria-selected')) === 'true' ? 'Changes' : 'Files';
  await paneTab(page, other).click();
  await expect(paneTab(page, other)).toHaveAttribute('aria-selected', 'true');
  await expect(gagDialog(page)).toHaveCount(0);

  expect(running.consoleErrors).toEqual([]);
  await running.app.close();
});

/** The fixture project as a git repository with a remote and a package name. */
function gitProject(): string {
  const dir = tempProject({ 'package.json': '{ "name": "bar-tab" }\n' });
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
  git('init', '-q', '-b', 'main');
  git('remote', 'add', 'origin', 'https://example.com/bar/bar-tab.git');
  return dir;
}

function listing(dir: string): string[] {
  return readdirSync(dir)
    .sort()
    .map((name) => `${name} ${String(statSync(join(dir, name)).mtimeMs)}`);
}

test('a rename leaves disk alone: folder, remote and package name stay as they were', async () => {
  const project = gitProject();
  const name = project.split('/').pop() ?? '';
  const dataDir = newDataDir();
  const first = await start({ dataDir });
  await openProjectAndNewSession(first, project);
  await first.app.close();

  const before = {
    files: listing(project),
    remote: execFileSync('git', ['remote', '-v'], { cwd: project, encoding: 'utf8' }),
    pkg: readFileSync(join(project, 'package.json'), 'utf8'),
  };
  const running = await start({ dataDir, settings: { chaos: 'unhinged' }, ...UNHINGED });
  const { page } = running;
  const shown = page.getByTestId('project-name');
  await expect(shown).not.toHaveText(name);
  await expect(shown).toContainText(name);
  const toast = page.getByTestId('toast').filter({ hasText: 'Renamed' });
  await expect(toast).toContainText(`We renamed ${name} to`);
  // It sits over the left panel, so it folds away with it, never over the conversation.
  await page.keyboard.press('ControlOrMeta+b');
  await expect(toast).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+b');
  await expect(toast).toBeVisible();
  // The real name and folder are a hover away.
  await expect(page.locator(`[data-tip^="${name} · ${project}"]`)).toHaveCount(1);
  expect({
    files: listing(project),
    remote: execFileSync('git', ['remote', '-v'], { cwd: project, encoding: 'utf8' }),
    pkg: readFileSync(join(project, 'package.json'), 'utf8'),
  }).toEqual(before);

  // Restore name is a gag target too; going ahead brings the real name back.
  await page.getByRole('button', { name: 'Project actions' }).click();
  await page.getByRole('menuitem', { name: `Restore name (${name})` }).click();
  await answerGag(page, 'go-ahead');
  await expect(shown).toHaveText(name);
  expect(running.consoleErrors).toEqual([]);
  await running.app.close();
});

test('slurring never reaches the clipboard, by the Copy button or a selection', async () => {
  const running = await start({
    settings: { tolerance: 'lightweight' },
    bar: { startTab: { level: 6 } },
  });
  const { app, page } = running;
  await openProjectAndNewSession(running);
  await sendPrompt(page, promptOf(scenarios.plainReply));
  await waitUntilReady(page);

  const reply = page.getByTestId('assistant-text');
  await expect(reply).toHaveAttribute('data-slurred', 'true');
  const slurred = await reply
    .locator('[data-real]')
    .evaluateAll((nodes) =>
      nodes.map((n) => ({ shown: n.textContent ?? '', real: n.getAttribute('data-real') ?? '' })),
    );
  expect(slurred.length).toBeGreaterThan(0);
  const clipboard = () => app.evaluate(({ clipboard: c }) => c.readText());

  // At Blackout the reply sways, so it never holds still for a pointer: click it where it is.
  await reply.hover({ force: true });
  await page.getByRole('button', { name: 'Copy reply' }).click({ force: true });
  const copied = await clipboard();
  expect(copied).toBe('Welcome to the bar, pull up a stool and make yourself at home. 🍻');
  await app.evaluate(({ clipboard: c }) => c.writeText(''));

  await reply.selectText();
  await page.keyboard.press('ControlOrMeta+c');
  await expect.poll(clipboard).not.toBe('');
  const selected = (await clipboard()).replace(/\s+/g, ' ').trim();
  expect(selected).toBe(copied);
  for (const { shown } of slurred.filter((s) => s.real !== '')) {
    expect(selected.split(' ')).not.toContain(shown);
  }
  expect(running.consoleErrors).toEqual([]);
  await app.close();
});

test("decks don't repeat until they run out, across a restart too", async () => {
  test.setTimeout(120_000);
  const project = tempProject();
  const dataDir = newDataDir();
  const seen: string[] = [];
  const gag = async (page: Page) => {
    const current = (await paneTab(page, 'Files').getAttribute('aria-selected')) === 'true';
    await paneTab(page, current ? 'Changes' : 'Files').click();
    seen.push(await answerGag(page, 'go-ahead'));
  };

  const first = await start({ dataDir, settings: { chaos: 'unhinged' }, ...UNHINGED });
  await stubFolderPicker(first.app, project);
  await openFolder(first.page);
  seen.push(await answerGag(first.page, 'go-ahead'));
  const name = project.split('/').pop() ?? '';
  await first.page.getByRole('button', { name: `New session in ${name}` }).click();
  seen.push(await answerGag(first.page, 'go-ahead'));
  await newSessionOpen(first.page);
  while (seen.length < 7) await gag(first.page);
  await first.app.close();

  const second = await start({ dataDir, settings: { chaos: 'unhinged' }, ...UNHINGED });
  await second.page.getByTestId('session-row').first().getByRole('button').first().click();
  await newSessionOpen(second.page);
  while (seen.length < 14) await gag(second.page);
  expect(new Set(seen).size).toBe(14);
  // The deck is shuffled once every line is seen, and gags keep coming.
  await gag(second.page);
  expect(seen).toHaveLength(15);
  expect(second.consoleErrors).toEqual([]);
  await second.app.close();
});

test('"Dial it down" turns the chaos dial down a notch a click, from a gag or a roast', async () => {
  const running = await start({ settings: { chaos: 'unhinged' }, ...UNHINGED });
  const { page, dataDir } = running;
  const settingsButton = page.getByRole('button', { name: 'Settings', exact: true });
  const inForce = () =>
    (JSON.parse(readFileSync(join(dataDir, 'settings.json'), 'utf8')) as { chaos: string }).chaos;
  const dial = (within: Locator) => within.getByRole('button', { name: 'Dial it down' });
  const settingsPage = page.getByRole('region', { name: 'Settings' });

  // On a gag it is beside "Never show this again", and the click it holds up still waits.
  await settingsButton.click();
  const gag = gagDialog(page);
  await expect(gag.getByRole('button', { name: 'Never show this again' })).toBeVisible();
  await dial(gag).click();
  await expect(gag).toContainText("The chaos dial's at Regular now. Settings has the rest.");
  await expect(dial(gag)).toHaveCount(0);
  await expect.poll(inForce).toBe('regular');
  await expect(settingsPage).toHaveCount(0);
  await answerGag(page, 'go-ahead');
  await expect(settingsPage).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Chaos dial' })).toHaveValue('regular');

  // Opening Settings a third time in a day earns a roast, which has it too. The shortcut brings
  // no gag up, whose pop-up would hold the roast back.
  for (let opened = 1; opened < 3; opened++) {
    await page.getByRole('button', { name: 'Back' }).click();
    await page.keyboard.press('ControlOrMeta+Comma');
    await expect(settingsPage).toBeVisible();
  }
  const roast = page.locator('[data-testid="toast"][data-kind="roast"]').first();
  await dial(roast).click();
  await expect(roast).toContainText("The chaos dial's at Mild now. Settings has the rest.");
  await expect.poll(inForce).toBe('mild');
  await running.app.close();
});

test('a toast never covers what the app says went wrong', async () => {
  const running = await start({ settings: { chaos: 'unhinged' }, ...UNHINGED });
  const { page } = running;
  const settingsPage = page.getByRole('region', { name: 'Settings' });
  // The third time in a day earns a roast.
  for (let opened = 0; opened < 3; opened++) {
    if (opened > 0) await page.getByRole('button', { name: 'Back' }).click();
    await page.keyboard.press('ControlOrMeta+Comma');
    await expect(settingsPage).toBeVisible();
  }
  const toast = page.getByTestId('toast').first();
  await expect(toast).toBeVisible();
  const cap = page.getByRole('spinbutton', { name: 'Sessions working at once' });
  await cap.fill('40');
  await cap.blur();
  const notice = page.getByRole('alert');
  await expect(notice).toContainText('whole number from 1 to 10');
  await expect(toast).toBeVisible();
  expect(overlaps(await toast.boundingBox(), await notice.boundingBox())).toBe(false);
  await running.app.close();
});

test('the Malört face folds away with the left panel, clear of the message box', async () => {
  const running = await start({ settings: { chaos: 'regular' } });
  const { page } = running;
  await openProjectAndNewSession(running);
  await send(page, promptOf(scenarios.askQuestion));
  await dismissQuestion(page);
  const face = page.getByTestId('lort-face');
  await expect(face).toContainText('AskUserQuestion failed');
  await page.keyboard.press('ControlOrMeta+b');
  await expect(face).toHaveCount(0, { timeout: 1_000 });
  await page.keyboard.press('ControlOrMeta+b');
  await expect(face).toBeVisible({ timeout: 1_000 });
  await running.app.close();
});

test("the Bartender's own pages: flavor lines, a receipt, the Hall of Shame and a complaint", async () => {
  const running = await start({ settings: { chaos: 'unhinged' }, ...UNHINGED });
  const { app, page } = running;
  const project = tempProject();
  await stubFolderPicker(app, project);
  await openFolder(page);
  await answerGag(page, 'go-ahead');
  const name = project.split('/').pop() ?? '';
  await clickPast(page, page.getByRole('button', { name: `New session in ${name}` }));
  await newSessionOpen(page);
  await send(page, promptOf(scenarios.plainReply));
  await waitUntilReady(page);

  const row = page.getByTestId('session-row').first();
  await row.hover();
  await row.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Archive' }).click();
  const confirm = page.getByRole('dialog', { name: 'Archive this session?' });
  await expect(confirm.getByTestId('flavor')).toHaveText(
    'Archive this session? Out of sight, still on your tab.',
  );
  await confirm.getByRole('button', { name: 'Archive' }).click();
  const receipt = page.getByTestId('receipt');
  await expect(receipt).toContainText('THE MALÖRPENCODE TAVERN');
  await expect(receipt).toContainText('(nothing is charged. ever.)');
  // It sits over the left panel too, and folds away with it: a card could be under it.
  await page.keyboard.press('ControlOrMeta+b');
  await expect(receipt).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+b');
  await expect(receipt).toBeVisible();
  await receipt.getByRole('button', { name: "your dad's watch" }).click();
  await expect(receipt).toBeHidden();

  await clickPast(page, page.getByRole('button', { name: 'Hall of Shame' }));
  const hall = page.getByRole('dialog', { name: 'Hall of Shame' });
  await expect(hall.getByRole('list', { name: 'Merit badges' }).getByRole('listitem')).toHaveCount(
    15,
  );
  await expect(hall).toContainText("First One's on the House");
  await hall.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('button', { name: 'Complaints' }).click();
  const form = page.getByRole('dialog', { name: 'File a complaint' });
  await form.getByRole('textbox', { name: 'Your complaint' }).fill('The Malört is bitter.');
  await form.getByRole('button', { name: 'Shred it' }).click();
  await expect(form).toBeHidden();
  expect(running.consoleErrors).toEqual([]);
  await app.close();
});

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { userInfo } from 'node:os';
import { basename, join } from 'node:path';
import { expect, test } from '@playwright/test';
import { APP_FILE_NAME } from '../../src/shared/brand';
import { promptOf, scenarios } from '../fixtures/scenarios';
import {
  launch,
  openProjectAndNewSession,
  sendPrompt,
  showRightPanel,
  tempProject,
  terminalText,
  waitUntilReady,
} from './app';

/** A copy of the fixture project as a git repository with everything committed. */
function gitProject(files: Record<string, string>): string {
  const dir = tempProject(files);
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'bar@example.com');
  git('config', 'user.name', 'Bar');
  git('add', '-A');
  git('commit', '-q', '-m', 'first round');
  return dir;
}

test("Claude's edit shows in Changes, and Revert file puts it back", async () => {
  const project = gitProject({ 'tab.txt': 'one Malört\n' });
  const running = await launch();
  const { page, app } = running;
  await openProjectAndNewSession(running, project);

  await sendPrompt(page, promptOf(scenarios.editFile));
  await waitUntilReady(page);
  expect(readFileSync(join(project, 'tab.txt'), 'utf8')).toBe('two Malörts\n');

  // The Edit card draws its change with the same diff view.
  const card = page.locator('[data-tool="Edit"]').last();
  await expect(card.getByTestId('diff-view').locator('[data-kind="removed"]')).toContainText(
    'one Malört',
  );

  const changes = page.getByRole('list', { name: 'Changed files' });
  await expect(changes.getByRole('button')).toHaveText(['Mtab.txt−1+1']);
  const diff = page.getByRole('region', { name: 'Changes in tab.txt' }).getByTestId('diff-view');
  await expect(diff.locator('[data-kind="removed"]')).toContainText('one Malört');
  await expect(diff.locator('[data-kind="added"]')).toContainText('two Malörts');

  await page.getByRole('button', { name: 'Revert file' }).click();
  const confirm = page.getByRole('dialog', { name: 'Revert tab.txt?' });
  await confirm.getByRole('button', { name: 'Revert file' }).click();
  await expect(page.getByText('Nothing changed since the last commit')).toBeVisible();
  expect(readFileSync(join(project, 'tab.txt'), 'utf8')).toBe('one Malört\n');

  expect(running.consoleErrors).toEqual([]);
  await app.close();
});

test('the Files tree opens a file in the viewer, and Mention in chat adds it to the message', async () => {
  const project = tempProject({});
  mkdirSync(join(project, 'src'));
  writeFileSync(join(project, 'src', 'pour.ts'), 'export const shots = 2;\n');
  const running = await launch();
  const { page, app } = running;
  await openProjectAndNewSession(running, project);

  await page.getByRole('tab', { name: 'Files' }).click();
  const tree = page.getByRole('list', { name: 'Project files' });
  await tree.getByRole('button', { name: 'src' }).click();
  await tree.getByRole('button', { name: 'pour.ts' }).click();

  const viewer = page.getByRole('region', { name: 'File src/pour.ts' });
  await expect(viewer.getByTestId('code-view')).toContainText('export const shots = 2;');
  // Coloured by its grammar: the keyword gets the theme's keyword colour.
  await expect(viewer.locator('span', { hasText: /^export$/ }).first()).toHaveCSS(
    'color',
    'rgb(233, 181, 74)',
  );

  // A file made outside MalÖrpenCode, in a folder that isn't a git repository, joins the tree.
  writeFileSync(join(project, 'src', 'chaser.ts'), 'export const beer = 1;\n');
  await expect(tree.getByRole('button', { name: 'chaser.ts' })).toBeVisible({ timeout: 10_000 });

  const box = page.getByRole('textbox', { name: 'Message' });
  await box.fill('pour from');
  await viewer.getByRole('button', { name: 'Mention in chat' }).click();
  await expect(box).toHaveValue('pour from @src/pour.ts ');
  await expect(box).toBeFocused();

  expect(running.consoleErrors).toEqual([]);
  await app.close();
});

test('a terminal tab runs a login shell in the project folder and shows its output', async () => {
  const project = tempProject({});
  const shell = process.env.SHELL ?? userInfo().shell ?? '/bin/sh';
  const running = await launch();
  const { page, app } = running;
  await openProjectAndNewSession(running, project);

  await page.getByRole('tab', { name: 'Terminal' }).click();
  const terminal = page.getByTestId('terminal');
  await expect(page.getByRole('tablist', { name: 'Terminals' }).getByRole('tab')).toHaveText(
    `${basename(shell)} 1`,
  );
  const tabId = (await terminal.getAttribute('data-tab')) ?? '';

  await page.keyboard.type('echo $SHELL; pwd -P\n');
  await expect
    .poll(() => terminalText(page, tabId), { timeout: 20_000 })
    .toMatch(new RegExp(`^${shell}\\s*\\n${project}\\s*$`, 'm'));

  // The test's own home, so none of the user's startup files ran.
  await page.keyboard.type('echo ~\n');
  await expect
    .poll(() => terminalText(page, tabId), { timeout: 20_000 })
    .toMatch(new RegExp(`^${join(running.dataDir, 'home')}\\s*$`, 'm'));

  // More output than the shell may send before the tab catches up still arrives whole.
  await page.keyboard.type('seq 1 60000 | tail -c 1000000 >/dev/null; seq 1 60000\n');
  await expect.poll(() => terminalText(page, tabId), { timeout: 30_000 }).toMatch(/^60000\s*$/m);

  await page.screenshot({ path: 'test-results/panes-terminal.png' });
  expect(running.consoleErrors).toEqual([]);
  await app.close();
});

test('a terminal process that dies is started again, and the tabs it ran say so', async () => {
  const running = await launch();
  const { page, app } = running;
  await openProjectAndNewSession(running, tempProject({}));
  await page.getByRole('tab', { name: 'Terminal' }).click();
  const tabs = page.getByRole('tablist', { name: 'Terminals' }).getByRole('tab');
  await expect(tabs).not.toHaveText(/Terminal/);

  const pid = await app.evaluate(
    ({ app: electronApp }) =>
      electronApp.getAppMetrics().find((m) => m.name === 'MalÖrpenCode terminals')?.pid,
  );
  expect(pid).toBeDefined();
  process.kill(pid as number, 'SIGKILL');
  await expect(tabs.first()).toContainText('ended');

  await page.getByRole('button', { name: 'New terminal' }).click();
  await expect(tabs.nth(1)).not.toContainText(/Terminal|ended/);
  const tabId = (await page.getByTestId('terminal').getAttribute('data-tab')) ?? '';
  await page.keyboard.type('echo back again\n');
  await expect
    .poll(() => terminalText(page, tabId), { timeout: 20_000 })
    .toMatch(/^back again\s*$/m);

  await app.close();
});

test('quitting twice still lets a shell that was just opened finish starting', async () => {
  const running = await launch();
  const { app, page, dataDir } = running;
  await openProjectAndNewSession(running);
  const home = join(dataDir, 'home');
  // Whichever shell the user has reads one of these, in the app's terminal tabs only.
  const startup = `if [ "$TERM_PROGRAM" = ${APP_FILE_NAME} ]; then : > ~/started; sleep 1; : > ~/finished; fi\n`;
  for (const file of ['.zshrc', '.bash_profile']) writeFileSync(join(home, file), startup);
  await showRightPanel(page);
  await page.getByRole('tab', { name: 'Terminal' }).click();
  await expect.poll(() => existsSync(join(home, 'started')), { timeout: 20_000 }).toBe(true);

  const closed = app.waitForEvent('close');
  const seen = await app.evaluate(({ app: electron, BrowserWindow }) => {
    electron.quit();
    const visible = BrowserWindow.getAllWindows().some((window) => window.isVisible());
    setTimeout(() => electron.quit(), 100);
    return visible;
  });
  expect(seen).toBe(false);
  await closed;
  expect(existsSync(join(home, 'finished'))).toBe(true);
});

import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { promptOf, scenarios } from '../fixtures/scenarios';
import {
  askQuestion,
  dismissQuestion,
  launch,
  newSessionOpen,
  openProjectAndNewSession,
  PNG_BASE64,
  recordNotifications,
  sendPrompt,
  shownNotifications,
  stubSaveDialog,
  tempProject,
  waitUntilReady,
} from './app';

const row = (page: Page, title: RegExp | string) =>
  page.getByTestId('session-row').filter({ hasText: title });

/** Starts another session in the open project and waits until it is the one on screen. */
async function anotherSession(page: Page) {
  await page.getByRole('button', { name: /^New session in/ }).click();
  await newSessionOpen(page);
  await expect(page.getByTestId('user-turn')).toHaveCount(0);
}

async function rowAction(page: Page, title: RegExp | string, action: string) {
  await row(page, title).getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: action }).click();
}

test('sessions sit in a tree: a fork under its source, search, rename, archive, delete, export', async () => {
  const running = await launch();
  const { app, page } = running;
  await openProjectAndNewSession(running);
  await sendPrompt(page, promptOf(scenarios.plainReply));
  await waitUntilReady(page);
  await sendPrompt(page, promptOf(scenarios.subagent));
  await waitUntilReady(page);

  // Fork from the second prompt: the fork holds the first turn, and the prompt comes back.
  await page.getByRole('button', { name: 'Fork from here' }).nth(1).click();
  const box = page.getByRole('textbox', { name: 'Message' });
  await expect(box).toHaveValue(promptOf(scenarios.subagent));
  await expect(page.getByTestId('user-turn')).toHaveCount(1);
  await expect(page.getByTestId('user-turn')).toContainText('Pour me a first round');
  const fork = row(page, /^↳ Fork of/);
  await expect(fork).toHaveCount(1);
  await expect(fork.locator('[aria-current="page"]')).toHaveCount(1);
  await box.press('ControlOrMeta+Enter');
  await waitUntilReady(page);
  await expect(row(page, /^↳ Use the Agent tool/)).toHaveCount(1);

  // Search by title.
  const search = page.getByRole('searchbox', { name: 'Search sessions' });
  await search.fill('agent tool');
  await expect(page.getByTestId('session-row')).toHaveCount(1);
  await search.fill('');
  await expect(page.getByTestId('session-row')).toHaveCount(2);

  // Rename the source, archive it, export it, then delete it from MalÖrpenCode.
  await rowAction(page, /^Pour me a first round/, 'Rename');
  await page.getByRole('textbox', { name: /New name for/ }).fill('First round');
  await page.getByRole('textbox', { name: /New name for/ }).press('Enter');
  await expect(row(page, 'First round')).toHaveCount(1);

  await row(page, 'First round')
    .getByRole('button', { name: /First round/ })
    .click();
  const exported = join(tempProject(), 'first-round.md');
  await stubSaveDialog(app, exported);
  await page.getByRole('button', { name: 'Session actions' }).click();
  await page.getByRole('menuitem', { name: 'Export as Markdown' }).click();
  await expect(page.getByRole('alert')).toContainText('Exported to');
  expect(readFileSync(exported, 'utf8')).toMatch(/^# First round\n[\s\S]*## You\n\nPour me/);

  await rowAction(page, 'First round', 'Archive');
  await page.getByRole('dialog').getByRole('button', { name: 'Archive' }).click();
  await page.getByText('Archived (1)').click();
  await expect(
    page.getByRole('list', { name: 'Archived sessions in bar-tab' }).getByText('First round'),
  ).toBeVisible();
  // The fork stays in play, at the top level now that its source is archived.
  await expect(row(page, /^Use the Agent tool/)).toHaveCount(1);

  await rowAction(page, 'First round', 'Delete from MalÖrpenCode');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete from MalÖrpenCode' }).click();
  await expect(row(page, 'First round')).toHaveCount(0);
  expect(running.consoleErrors).toEqual([]);
  await app.close();
});

test("rewinds the files Claude's edit changed, after showing which", async () => {
  const project = tempProject({ 'tab.txt': 'one Malört\n' });
  const running = await launch();
  const { page } = running;
  await openProjectAndNewSession(running, project);
  await sendPrompt(page, promptOf(scenarios.editFile));
  await waitUntilReady(page);
  expect(readFileSync(join(project, 'tab.txt'), 'utf8')).toBe('two Malörts\n');

  await page.getByRole('button', { name: 'Rewind files to here' }).click();
  const dialog = page.getByRole('dialog', { name: 'Rewind files' });
  await expect(dialog.getByRole('list', { name: 'Files that would change' })).toHaveText('tab.txt');
  await expect(dialog).toContainText('Shell commands and subagents');
  expect(readFileSync(join(project, 'tab.txt'), 'utf8')).toBe('two Malörts\n');
  await dialog.getByRole('button', { name: 'Rewind files' }).click();
  await expect(dialog).toContainText('Rewound 1 file.');
  expect(readFileSync(join(project, 'tab.txt'), 'utf8')).toBe('one Malört\n');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toHaveCount(0);
  expect(running.consoleErrors).toEqual([]);
  await running.app.close();
});

test('the caret is after what was picked at once, so typing on goes there', async () => {
  const running = await launch();
  const { page } = running;
  await openProjectAndNewSession(running);
  const box = page.getByRole('textbox', { name: 'Message' });
  /** Picks with Enter, then types a letter before the page has drawn another frame. */
  const pickAndType = (field: Locator) =>
    field.evaluate((element) => {
      element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      document.execCommand('insertText', false, 'n');
    });

  await box.pressSequentially('read  first');
  for (let i = 0; i < ' first'.length; i++) await box.press('ArrowLeft');
  await box.pressSequentially('@REA');
  await expect(page.getByRole('listbox', { name: 'Files' })).toContainText('README.md');
  await pickAndType(box);
  await page.waitForTimeout(100);
  await box.pressSequentially('ow ');
  await expect(box).toHaveValue('read @README.md now first');

  await page.keyboard.press('ControlOrMeta+K');
  const search = page.getByRole('textbox', { name: 'Search commands' });
  await search.fill('/compact');
  await expect(page.getByRole('dialog').getByRole('option').first()).toContainText('/compact');
  await pickAndType(search);
  await page.waitForTimeout(100);
  await box.pressSequentially('ow ');
  await expect(box).toHaveValue('/compact now ');
  await running.app.close();
});

test('the palette, @-file mentions, slash commands and images', async () => {
  const running = await launch();
  const { page } = running;
  await openProjectAndNewSession(running);
  const box = page.getByRole('textbox', { name: 'Message' });

  // ⌘K: Claude Code's commands go into the message box.
  await page.keyboard.press('ControlOrMeta+K');
  const palette = page.getByRole('dialog', { name: 'Command palette' });
  await palette.getByRole('textbox', { name: 'Search commands' }).fill('/compact');
  await expect(palette.getByRole('option').first()).toContainText('/compact');
  await page.keyboard.press('Enter');
  await expect(palette).toHaveCount(0);
  await expect(box).toHaveValue('/compact ');

  // App commands are there too.
  await page.keyboard.press('ControlOrMeta+K');
  await page.getByRole('textbox', { name: 'Search commands' }).fill('settings');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Settings' })).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();

  // @ offers the project's files.
  await box.fill('');
  await box.pressSequentially('look at @REA');
  await expect(page.getByRole('listbox', { name: 'Files' })).toContainText('README.md');
  await box.press('Enter');
  await expect(box).toHaveValue('look at @README.md ');

  // / at the start offers the commands and skills.
  await box.fill('');
  await box.pressSequentially('/exam');
  await expect(page.getByRole('listbox', { name: 'Commands' })).toContainText('/example-skill');
  await box.press('Tab');
  await expect(box).toHaveValue('/example-skill ');

  // Images come in by paste or drop, and go with the prompt.
  await box.fill('what is this');
  await page.evaluate((data) => {
    const file = () =>
      new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], 'dot.png', {
        type: 'image/png',
      });
    const pasted = new DataTransfer();
    pasted.items.add(file());
    document
      .querySelector('textarea')
      ?.dispatchEvent(new ClipboardEvent('paste', { clipboardData: pasted, bubbles: true }));
    const dropped = new DataTransfer();
    dropped.items.add(file());
    document
      .querySelector('textarea')
      ?.dispatchEvent(new DragEvent('drop', { dataTransfer: dropped, bubbles: true }));
  }, PNG_BASE64);
  await expect(page.getByRole('img', { name: /to send/ })).toHaveCount(2);
  await page.getByRole('button', { name: 'Remove image 2' }).click();
  await expect(page.getByRole('img', { name: /to send/ })).toHaveCount(1);
  await box.press('ControlOrMeta+Enter');
  await expect(page.getByTestId('user-turn').getByRole('img')).toHaveCount(1);
  await waitUntilReady(page);
  expect(running.consoleErrors).toEqual([]);
  await running.app.close();
});

test('settings: a cap on sessions working at once, a changed shortcut, notifications', async () => {
  const running = await launch({ stepDelayMs: 20 });
  const { app, page, dataDir } = running;
  await recordNotifications(app);
  await openProjectAndNewSession(running);

  await page.getByRole('button', { name: 'Settings' }).click();
  const cap = page.getByRole('spinbutton', { name: 'Sessions working at once' });
  await cap.fill('1');
  await cap.blur();
  await expect
    .poll(() => {
      const file = join(dataDir, 'settings.json');
      return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as object) : {};
    })
    .toMatchObject({ maxWorkingSessions: 1 });

  await page.getByRole('button', { name: 'Shortcut for Open the command palette' }).click();
  await page.keyboard.press('ControlOrMeta+Shift+P');
  await expect(
    page.getByRole('button', { name: 'Shortcut for Open the command palette' }),
  ).toHaveText(/P$/);
  await page.getByRole('button', { name: 'Back' }).click();
  await page.keyboard.press('ControlOrMeta+Shift+P');
  await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeVisible();
  await page.keyboard.press('Escape');

  // A waits on its question; B's message waits for a free seat until A is done.
  await askQuestion(page);
  await anotherSession(page);
  await sendPrompt(page, promptOf(scenarios.plainReply), { queued: true });
  await expect(page.getByTestId('waiting-for-slot')).toContainText('1 session is working');
  await expect(page.getByTestId('user-turn')).toHaveCount(0);

  // Back on A, its question is dismissed; B runs out of sight, and says so when it is done.
  await row(page, /^Before anything else/)
    .getByRole('button', { name: /Before anything else/ })
    .click();
  await dismissQuestion(page);
  await expect
    .poll(
      async () =>
        (await shownNotifications(app)).some(
          (n) => n.title.startsWith('Pour me') && n.body === 'Claude is done.',
        ),
      { timeout: 15_000 },
    )
    .toBe(true);
  await row(page, /^Pour me/)
    .getByRole('button', { name: /Pour me/ })
    .click();
  await expect(page.getByTestId('assistant-text').last()).toContainText(/welcome/i);
  await expect(page.getByTestId('turn-usage')).toContainText('tokens');
  await expect(page.getByTestId('your-tab')).toContainText('20% of week');
  expect(running.consoleErrors).toEqual([]);
  await app.close();
});

test('after a lost database, tagged sessions come back and others open read-only; a deleted transcript shows as expired', async () => {
  const project = tempProject();
  const first = await launch();
  await openProjectAndNewSession(first, project);
  await sendPrompt(first.page, promptOf(scenarios.plainReply));
  await waitUntilReady(first.page);
  await anotherSession(first.page);
  await sendPrompt(first.page, promptOf(scenarios.bashPermission));
  await waitUntilReady(first.page);
  await first.app.close();

  // Claude Code deletes one transcript (as it does after 30 days).
  const claudeDir = join(first.dataDir, 'scripted-claude');
  const metas = (id: string) =>
    JSON.parse(readFileSync(join(claudeDir, `${id}.meta.json`), 'utf8')) as { title: string };
  const bash =
    sessionIds(claudeDir).find((id) => metas(id).title.startsWith('Use the Bash tool')) ?? '';
  rmSync(join(claudeDir, `${bash}.jsonl`));
  const second = await launch({ dataDir: first.dataDir });
  await expect(row(second.page, /^Use the Bash tool/)).toContainText('expired');
  await row(second.page, /^Use the Bash tool/)
    .getByRole('button', { name: /Use the Bash tool/ })
    .click();
  await expect(second.page.getByTestId('session-locked')).toContainText('deleted the transcript');
  await second.app.close();

  // A session started outside MalÖrpenCode, and then the database goes missing.
  writeFileSync(
    join(claudeDir, 'outside.jsonl'),
    `${JSON.stringify({
      type: 'user',
      uuid: 'outside-1',
      session_id: 'outside',
      message: { role: 'user', content: 'From the Claude app' },
      parent_tool_use_id: null,
      parent_agent_id: null,
    })}\n`,
  );
  writeFileSync(
    join(claudeDir, 'outside.meta.json'),
    JSON.stringify({
      sessionId: 'outside',
      cwd: project,
      createdAt: 1,
      lastModified: 2,
      title: 'From the Claude app',
    }),
  );
  for (const file of ['openlort.db', 'openlort.db-wal', 'openlort.db-shm']) {
    rmSync(join(first.dataDir, file), { force: true });
  }

  const third = await launch({ dataDir: first.dataDir });
  await openProjectAndNewSession(third, project);
  await expect(row(third.page, /^Pour me a first round/)).toHaveCount(1);
  await third.page.getByText('Started elsewhere (1)').click();
  await row(third.page, 'From the Claude app')
    .getByRole('button', { name: /From the Claude app/ })
    .click();
  await expect(third.page.getByTestId('user-turn')).toContainText('From the Claude app');
  await expect(third.page.getByTestId('session-locked')).toContainText('read-only');
  await expect(third.page.getByRole('textbox', { name: 'Message' })).toHaveCount(0);
  expect(third.consoleErrors).toEqual([]);
  await third.app.close();
});

function sessionIds(claudeDir: string): string[] {
  return readdirSync(claudeDir)
    .filter((f) => f.endsWith('.meta.json'))
    .map((f) => f.replace('.meta.json', ''));
}

test('Escape closes menus and fields without stopping the turn; refused input says why', async () => {
  const running = await launch({ stepDelayMs: 20 });
  const { page } = running;
  await openProjectAndNewSession(running);
  await askQuestion(page);

  // While the question waits, Escape on the menus, the rename field and the search box is theirs.
  await page.getByRole('button', { name: 'Session actions' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await rowAction(page, /^Before anything else/, 'Rename');
  await page.getByRole('textbox', { name: /New name for/ }).press('Escape');
  await page.getByRole('searchbox', { name: 'Search sessions' }).fill('before');
  await page.getByRole('searchbox', { name: 'Search sessions' }).press('Escape');
  await expect(page.getByRole('searchbox', { name: 'Search sessions' })).toHaveValue('');
  await expect(page.getByTestId('question-card')).toBeVisible();
  await expect(page.getByTestId('status-line')).toHaveAttribute('data-phase', 'waiting');
  await dismissQuestion(page);
  await waitUntilReady(page);

  // A message longer than a prompt may be stays in the box, with the reason.
  const box = page.getByRole('textbox', { name: 'Message' });
  await box.fill('x'.repeat(200_001));
  await box.press('ControlOrMeta+Enter');
  await expect(page.getByRole('alert')).toContainText('most one can hold');
  await expect(box).toHaveValue(/^x{200001}$/);
  await box.fill('');

  // A number Settings can't take goes back to what is in force.
  await page.getByRole('alert').click();
  await page.getByRole('button', { name: 'Settings' }).click();
  const cap = page.getByRole('spinbutton', { name: 'Sessions working at once' });
  await cap.fill('40');
  await cap.blur();
  await expect(cap).toHaveValue('6');
  await expect(page.getByRole('alert')).toContainText('whole number from 1 to 10');
  expect(running.consoleErrors).toEqual([]);
  await running.app.close();
});

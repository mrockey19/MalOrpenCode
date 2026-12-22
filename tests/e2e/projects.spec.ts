import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { promptOf, scenarios } from '../fixtures/scenarios';
import {
  driverSwitch,
  foldersIn,
  launchAtHome,
  looseSessions,
  newSessionOpen,
  openFolder,
  sendPrompt,
  setWindowSize,
  showRightPanel,
  stubFolderPicker,
  tempProject,
  terminalText,
  waitUntilReady,
} from './app';

/** Projects made in the app, sessions without one, and the folders behind both. */

const SHOTS = 'test-results/projects';

const sidebar = (page: Page) => page.getByRole('navigation', { name: 'Projects and sessions' });
const projectNames = (page: Page) => page.getByTestId('project-name');

async function startNewProject(page: Page) {
  await page.getByRole('button', { name: 'Add a project' }).click();
  await page.getByRole('menuitem', { name: 'New project…' }).click();
  const dialog = page.getByRole('dialog', { name: 'New project' });
  await expect(dialog.getByRole('textbox', { name: 'Name' })).toBeFocused();
  return dialog;
}

async function startWithoutProject(page: Page) {
  const before = await looseSessions(page).count();
  await page.getByRole('button', { name: 'New session without a project' }).click();
  await expect(looseSessions(page)).toHaveCount(before + 1);
  await newSessionOpen(page);
}

test("what is typed after Create goes to the new project's session, never to the old one", async () => {
  const { page, app } = await launchAtHome();
  await startWithoutProject(page);
  await sendPrompt(page, promptOf(scenarios.plainReply));
  await waitUntilReady(page);
  const box = page.getByRole('textbox', { name: 'Message' });

  await page.keyboard.press('ControlOrMeta+k');
  await page.keyboard.type('New project');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'New project' })).toBeVisible();
  await page.keyboard.type('Sign shop');
  await page.keyboard.press('Enter');
  await page.keyboard.type('x');
  await page.keyboard.press('Enter');
  await expect(projectNames(page)).toHaveText(['Sign shop']);
  await newSessionOpen(page);
  await expect(box).toBeFocused();
  await page.keyboard.type('hang the sign');
  await expect(box).toHaveValue(/hang the sign$/);

  await looseSessions(page).first().click();
  await expect(page.getByTestId('user-turn')).toHaveText([promptOf(scenarios.plainReply)]);
  await expect(box).toHaveValue('');
  await app.close();
});

test('a new project gets a folder, a git repository and a first session', async () => {
  const { page, app, projects, consoleErrors } = await launchAtHome();
  mkdirSync(join(projects, 'Trail-log'), { recursive: true });

  const dialog = await startNewProject(page);
  const name = dialog.getByRole('textbox', { name: 'Name' });
  const create = dialog.getByRole('button', { name: 'Create' });
  await expect(create).toBeDisabled();
  await name.fill('...');
  await expect(dialog.getByRole('status')).toHaveText('Give it at least one letter or number.');
  await expect(create).toBeDisabled();
  await name.fill('Trail log');
  await expect(dialog.getByRole('status')).toHaveText(
    "That name's taken, so this one goes in ~/MalOrpenCode/Projects/Trail-log-2.",
  );
  await name.fill('Neighborhood newsletter');
  await expect(dialog.getByRole('status')).toHaveText(
    'Goes in ~/MalOrpenCode/Projects/Neighborhood-newsletter',
  );
  expect(foldersIn(projects)).toEqual(['Trail-log']);
  await name.press('Enter');

  await expect(dialog).toHaveCount(0);
  await expect(projectNames(page)).toHaveText(['Neighborhood newsletter']);
  const folder = join(projects, 'Neighborhood-newsletter');
  expect(existsSync(join(folder, '.git', 'HEAD'))).toBe(true);
  await newSessionOpen(page);
  await sendPrompt(page, promptOf(scenarios.plainReply));
  await waitUntilReady(page);
  await showRightPanel(page);
  await expect(page.getByText('Nothing changed since the last commit')).toBeVisible();

  // Cancelling makes nothing, and the next time starts with an empty name.
  const again = await startNewProject(page);
  await again.getByRole('textbox', { name: 'Name' }).fill('Never mind');
  await again.getByRole('button', { name: 'Cancel' }).click();
  await expect((await startNewProject(page)).getByRole('textbox', { name: 'Name' })).toHaveValue(
    '',
  );
  expect(foldersIn(projects)).toEqual(['Neighborhood-newsletter', 'Trail-log']);

  expect(consoleErrors).toEqual([]);
  await app.close();
});

test('a session starts without a project, and becomes one where it stands', async () => {
  const first = await launchAtHome();
  const { page, napkins } = first;
  await expect(page.getByTestId('no-projects')).toHaveCount(0);
  // With no project picked, the main page's first message starts one.
  await sendPrompt(page, promptOf(scenarios.plainReply));
  await expect(looseSessions(page)).toHaveCount(1);
  await expect(projectNames(page)).toHaveCount(0);
  await waitUntilReady(page);
  const [folder = ''] = foldersIn(napkins);
  expect(folder).toMatch(/^\d{4}-\d{2}-\d{2}$/);

  await showRightPanel(page);
  await expect(
    page.getByText(
      'No project here, so there are no changes to track. What he made is under Files.',
    ),
  ).toBeVisible();
  writeFileSync(join(napkins, folder, 'route.txt'), 'over the pass\n');
  await page.getByRole('tab', { name: 'Files' }).click();
  await expect(page.getByRole('list', { name: 'Project files' })).toContainText('route.txt');

  // The + over them starts another, in a folder of its own.
  await startWithoutProject(page);
  await expect.poll(() => foldersIn(napkins)).toEqual([folder, `${folder}-2`]);
  await first.app.close();

  const second = await launchAtHome({ dataDir: first.dataDir });
  const reopened = second.page;
  await expect(looseSessions(reopened)).toHaveCount(2);
  const row = looseSessions(reopened).filter({ hasText: promptOf(scenarios.plainReply) });
  await row.getByRole('button', { name: 'More actions' }).click();
  await reopened.getByRole('menuitem', { name: 'Make this a project…' }).click();
  const dialog = reopened.getByRole('dialog', { name: 'Make this a project' });
  await expect(dialog.getByRole('status')).toContainText(`Stays in ${join(napkins, folder)}`);
  await dialog.getByRole('textbox', { name: 'Name' }).fill('Trail log');
  await dialog.getByRole('button', { name: 'Make it a project' }).click();

  await expect(projectNames(reopened)).toHaveText(['Trail log']);
  await expect(looseSessions(reopened)).toHaveCount(1);
  await expect(
    reopened.getByRole('region', { name: 'Trail log' }).getByTestId('session-row'),
  ).toHaveCount(1);
  expect(foldersIn(join(napkins, folder))).toEqual(['.git', 'route.txt']);
  await reopened
    .getByRole('region', { name: 'Trail log' })
    .getByTestId('session-row')
    .getByRole('button')
    .first()
    .click();
  await expect(reopened.getByTestId('user-turn')).toHaveCount(1);
  await showRightPanel(reopened);
  await expect(reopened.getByRole('list', { name: 'Changed files' })).toContainText('route.txt');

  expect([...first.consoleErrors, ...second.consoleErrors]).toEqual([]);
  await second.app.close();
});

test('naming a project leaves the focus where it was put', async () => {
  const { page, app } = await launchAtHome();
  const dialog = await startNewProject(page);
  // The button is reached before the folder the name would get has come back.
  await dialog.evaluate((box) => {
    const name = box.querySelector('input');
    // The input's own setter: React hears of a value set past the one it keeps on the element.
    Reflect.set(HTMLInputElement.prototype, 'value', 'Trail log', name);
    name?.dispatchEvent(new Event('input', { bubbles: true }));
    box.querySelector('button')?.focus();
  });
  await expect(dialog.getByRole('status')).toHaveText('Goes in ~/MalOrpenCode/Projects/Trail-log');
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await app.close();
});

test("the app's shortcuts wait while a project is being named", async () => {
  const { page, app } = await launchAtHome();
  const dialog = await startNewProject(page);
  const name = dialog.getByRole('textbox', { name: 'Name' });
  for (const keys of ['k', 'n', 'Comma', 'Shift+F']) {
    await page.keyboard.press(`ControlOrMeta+${keys}`);
  }
  await page.keyboard.type('Trail log');
  await expect(name).toHaveValue('Trail log');
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(page.getByRole('region', { name: 'Settings' })).toHaveCount(0);
  await expect(looseSessions(page)).toHaveCount(0);

  // The palette, a dialog too, still closes with its own keys.
  await page.keyboard.press('Escape');
  const palette = page.getByRole('dialog', { name: 'Command palette' });
  await page.keyboard.press('ControlOrMeta+k');
  await expect(palette).toBeVisible();
  await page.keyboard.press('ControlOrMeta+k');
  await expect(palette).toHaveCount(0);
  await app.close();
});

test('the folder and terminals of a session without a project go with it, unless something is in it', async () => {
  const { page, app, napkins, consoleErrors } = await launchAtHome();
  const deleteOpenSession = async () => {
    const row = looseSessions(page).filter({ has: page.locator('[aria-current="page"]') });
    await row.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'Delete from MalÖrpenCode' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Delete from MalÖrpenCode' })
      .click();
  };

  await startWithoutProject(page);
  await showRightPanel(page);
  await page.getByRole('tab', { name: 'Terminal' }).click();
  const tab = (await page.getByTestId('terminal').getAttribute('data-tab')) ?? '';
  await expect(page.getByRole('tablist', { name: 'Terminals' }).getByRole('tab')).not.toHaveText(
    /Terminal/,
  );
  await page.keyboard.type('pwd\n');
  await expect
    .poll(() => terminalText(page, tab).then((text) => text.includes(napkins)), { timeout: 20_000 })
    .toBe(true);
  await deleteOpenSession();
  await expect(looseSessions(page)).toHaveCount(0);
  await expect.poll(() => foldersIn(napkins)).toEqual([]);
  await expect.poll(() => terminalText(page, tab)).toBe('');

  await startWithoutProject(page);
  const [folder = ''] = foldersIn(napkins);
  writeFileSync(join(napkins, folder, 'keep.txt'), 'mine\n');
  await deleteOpenSession();
  await expect(looseSessions(page)).toHaveCount(0);
  expect(foldersIn(join(napkins, folder))).toEqual(['keep.txt']);

  expect(consoleErrors).toEqual([]);
  await app.close();
});

test('Settings says where new projects go, and which folders keep him sober', async () => {
  const { page, app, consoleErrors } = await launchAtHome();
  const work = tempProject();
  const name = work.split('/').pop() ?? '';
  await stubFolderPicker(app, work);
  await openFolder(page);
  const actions = page
    .getByRole('region', { name, exact: true })
    .getByRole('button', { name: 'Project actions' });

  await page.getByRole('button', { name: 'Settings' }).click();
  const settings = page.getByRole('region', { name: 'Settings' });
  await expect(settings.getByTestId('projects-folder')).toHaveText('~/MalOrpenCode/Projects');
  await settings.getByRole('button', { name: 'Change where new projects go' }).click();
  await expect(settings.getByTestId('projects-folder')).toHaveText(work);
  await settings.getByRole('button', { name: 'Add a folder…' }).click();
  const folders = settings.getByRole('list', { name: 'Sober folders' });
  await expect(folders.getByRole('listitem')).toHaveCount(1);
  await expect(folders).toContainText(work);
  await expect(settings.getByTestId('versions')).toHaveText(
    /^MalÖrpenCode \d+\.\d+\.\d+ · Claude Code \d+\.\d+\.\d+ · Not connected to Jeppson's Malört, OpenCode or Anthropic\.$/,
  );

  // A project that was there before is sober now, and its own switches are out of the way.
  await actions.click();
  await expect(page.getByRole('menuitem')).toHaveText(['Remove from sidebar']);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: `New session in ${name}` }).click();
  await expect(await driverSwitch(page)).toBeChecked();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Settings' }).click();
  await settings.getByRole('button', { name: `Remove ${work}` }).click();
  await expect(folders.getByRole('listitem')).toHaveCount(0);
  await page.getByRole('button', { name: `New session in ${name}` }).click();
  await expect(await driverSwitch(page)).not.toBeChecked();
  await page.keyboard.press('Escape');

  expect(consoleErrors).toEqual([]);
  await app.close();
});

for (const size of [
  { width: 900, height: 600 },
  { width: 1280, height: 800 },
]) {
  const label = `${String(size.width)}x${String(size.height)}`;

  test(`projects and sessions without one fit the window at ${label}`, async () => {
    mkdirSync(SHOTS, { recursive: true });
    const running = await launchAtHome();
    const { page, app } = running;
    await setWindowSize(running, size);
    await page.screenshot({ path: `${SHOTS}/${label}-nothing-yet.png` });

    await page.getByRole('button', { name: 'Add a project' }).click();
    await page.screenshot({ path: `${SHOTS}/${label}-menu.png` });
    await page.keyboard.press('Escape');
    const dialog = await startNewProject(page);
    await dialog.getByRole('textbox', { name: 'Name' }).fill('Neighborhood newsletter');
    await expect(dialog.getByRole('status')).toContainText('Goes in');
    await page.screenshot({ path: `${SHOTS}/${label}-new-project.png` });
    await dialog.getByRole('button', { name: 'Create' }).click();
    await expect(projectNames(page)).toHaveCount(1);
    await sendPrompt(page, promptOf(scenarios.plainReply));
    await waitUntilReady(page);

    await startWithoutProject(page);
    await sendPrompt(page, promptOf(scenarios.plainReply));
    await waitUntilReady(page);
    await showRightPanel(page);
    await page.screenshot({ path: `${SHOTS}/${label}-no-project.png` });
    await page.getByRole('button', { name: 'Session actions' }).click();
    await page.getByRole('menuitem', { name: 'Make this a project…' }).click();
    await page.screenshot({ path: `${SHOTS}/${label}-make-project.png` });
    await page.keyboard.press('Escape');

    await stubFolderPicker(app, tempProject());
    await page.getByRole('button', { name: 'Settings' }).click();
    const settings = page.getByRole('region', { name: 'Settings' });
    await settings.getByRole('button', { name: 'Add a folder…' }).click();
    await expect(settings.getByRole('button', { name: /^Remove / })).toBeVisible();
    await settings.getByRole('heading', { name: 'Folders', exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/${label}-settings.png` });
    await settings.getByTestId('versions').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/${label}-settings-end.png` });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
    await expect(sidebar(page)).toBeVisible();

    expect(running.consoleErrors).toEqual([]);
    await app.close();
  });
}

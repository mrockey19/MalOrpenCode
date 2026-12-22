import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { promptOf, scenarios } from '../fixtures/scenarios';
import {
  askQuestion,
  enginePid,
  foldersIn,
  killEngine,
  launch,
  launchAtHome,
  looseSessions,
  openFolder,
  openProjectAndNewSession,
  PNG_BASE64,
  sendPrompt,
  setWindowSize,
  stubFolderPicker,
  tempProject,
  waitUntilReady,
  type RunningApp,
} from './app';

/** The page the app opens on: a message box whose first message starts a session. */

const FIRST = promptOf(scenarios.plainReply);
const NEXT = promptOf(scenarios.subagent);

const box = (page: Page) => page.getByRole('textbox', { name: 'Message' });
const picker = (page: Page) => page.getByRole('button', { name: /^Project: / });
const newSession = (page: Page) =>
  page.getByRole('button', { name: 'New session', exact: true }).first();
const rows = (page: Page) => page.getByTestId('session-row');
const turns = (page: Page) => page.getByTestId('user-turn');
const onPage = (page: Page) => page.getByRole('heading', { level: 1, name: 'Pull up a stool' });

async function pick(page: Page, project: string): Promise<void> {
  await picker(page).click();
  await page.getByRole('menuitemradio', { name: project, exact: true }).click();
  await expect(picker(page)).toHaveAccessibleName(`Project: ${project}`);
}

async function addProject({ app, page }: RunningApp): Promise<string> {
  const folder = tempProject();
  await stubFolderPicker(app, folder);
  await openFolder(page);
  await expect(page.getByRole('region', { name: basename(folder) })).toBeVisible();
  return basename(folder);
}

/** The engine stops answering, as if it hung, until it is told to go on or is killed. */
async function holdEngine({ app }: RunningApp): Promise<{ goOn: () => void }> {
  const pid = await enginePid(app);
  if (pid === null) throw new Error('no engine is running');
  process.kill(pid, 'SIGSTOP');
  return { goOn: () => process.kill(pid, 'SIGCONT') };
}

/** Pastes images into the message box, and waits until it holds as many as it should by then. */
async function pasteImages(page: Page, count: number, total = count): Promise<void> {
  await page.evaluate(
    ({ data, count: many }) => {
      const pasted = new DataTransfer();
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      for (let i = 0; i < many; i += 1) {
        pasted.items.add(new File([bytes], `dot-${String(i)}.png`, { type: 'image/png' }));
      }
      document
        .querySelector('textarea')
        ?.dispatchEvent(new ClipboardEvent('paste', { clipboardData: pasted, bubbles: true }));
    },
    { data: PNG_BASE64, count },
  );
  await expect(page.getByRole('img', { name: /^Image \d+ to send$/ })).toHaveCount(total);
}

/** One session holds the message, once, and no message box does. */
async function wentOnce(page: Page, message: string): Promise<void> {
  await expect(turns(page)).toHaveText([message]);
  await waitUntilReady(page);
  await expect(rows(page).filter({ hasText: message })).toHaveCount(1);
  await expect(box(page)).toHaveValue('');
  await newSession(page).click();
  await expect(onPage(page)).toBeVisible();
  await expect(box(page)).toHaveValue('');
}

test('a first message starts a session without a project, and nothing is there before it', async () => {
  const { page, app, napkins, consoleErrors } = await launchAtHome();
  await expect(onPage(page)).toBeVisible();
  await expect(page.getByTestId('tagline')).not.toBeEmpty();
  await expect(box(page)).toBeFocused();
  await expect(picker(page)).toHaveText(/No project/);
  await expect(page.getByTestId('main-page')).not.toContainText('@ files');

  // Typed at once, with no click first; without a project @ and / have nothing to offer.
  await page.keyboard.type('/');
  await expect(box(page)).toHaveValue('/');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await box(page).fill('');
  await page.keyboard.type(FIRST);
  // New session, its shortcut and the palette's all lead back here, and lose nothing.
  await newSession(page).click();
  await expect(box(page)).toBeFocused();
  await page.keyboard.press('ControlOrMeta+n');
  await page.keyboard.press('ControlOrMeta+k');
  await page.getByRole('textbox', { name: 'Search commands' }).fill('New session');
  await page.keyboard.press('Enter');
  await expect(box(page)).toBeFocused();
  await expect(box(page)).toHaveValue(FIRST);
  await expect(rows(page)).toHaveCount(0);
  expect(foldersIn(dirname(napkins))).toEqual([]);

  await page.keyboard.press('Enter');
  await expect(turns(page)).toHaveText([FIRST]);
  await expect(looseSessions(page)).toHaveCount(1);
  expect(foldersIn(napkins)).toHaveLength(1);
  await waitUntilReady(page);
  // And the next one, with no click either.
  await page.keyboard.type(NEXT);
  await page.keyboard.press('Enter');
  await expect(turns(page)).toHaveText([FIRST, NEXT]);
  await waitUntilReady(page);
  await expect(rows(page)).toHaveCount(1);

  // From a session without a project the page has none picked, and is blank again.
  await page.keyboard.press('ControlOrMeta+n');
  await expect(onPage(page)).toBeVisible();
  await expect(box(page)).toHaveValue('');
  await expect(picker(page)).toHaveText(/No project/);
  expect(consoleErrors).toEqual([]);
  await app.close();
});

test('a first message goes to the project picked for it, which a waiting one keeps', async () => {
  const running = await launchAtHome();
  const { page, app, napkins, consoleErrors } = running;
  // A folder opened from the page is picked there.
  await box(page).fill('is any of it');
  const first = await addProject(running);
  await expect(picker(page)).toHaveAccessibleName(`Project: ${first}`);
  await expect(box(page)).toHaveValue('is any of it');
  const second = await addProject(running);
  await expect(picker(page)).toHaveAccessibleName(`Project: ${second}`);

  await picker(page).click();
  const choices = page.getByRole('menuitemradio');
  await expect(choices).toHaveText(['No project', second, first]);
  await expect(choices.nth(1)).toBeChecked();
  await page.keyboard.press('Escape');
  await pick(page, 'No project');
  await pick(page, first);
  await expect(box(page)).toBeFocused();

  // Its files and Claude Code's commands are there to pick from, as in a session.
  await expect(page.getByTestId('main-page')).toContainText('@ files · / commands');
  await box(page).fill('');
  await page.keyboard.type('@READ');
  await expect(page.getByRole('listbox', { name: 'Files' })).toContainText('README.md');
  await page.keyboard.press('Escape');
  await box(page).fill('');
  await page.keyboard.type('/');
  await expect(page.getByRole('listbox', { name: 'Commands' })).toBeVisible();
  await page.keyboard.press('Escape');

  // The message was written for the first project, wherever the user has been since.
  await box(page).fill(FIRST);
  await page.getByRole('button', { name: `New session in ${second}` }).click();
  await expect(page.getByRole('list', { name: `Sessions in ${second}` })).toContainText(
    'New session',
  );
  await newSession(page).click();
  await expect(picker(page)).toHaveAccessibleName(`Project: ${first}`);
  await expect(box(page)).toHaveValue(FIRST);
  await box(page).press('Enter');
  await expect(turns(page)).toHaveText([FIRST]);
  await waitUntilReady(page);
  await expect(page.getByRole('list', { name: `Sessions in ${first}` })).toContainText(FIRST);
  await expect(rows(page)).toHaveCount(2);
  expect(foldersIn(napkins)).toEqual([]);

  // Blank again, it takes the project on screen; one taken out of the left panel can't stay picked.
  await newSession(page).click();
  await expect(picker(page)).toHaveAccessibleName(`Project: ${first}`);
  await box(page).fill(NEXT);
  const section = page.getByRole('region', { name: first });
  await section.getByRole('button', { name: 'Project actions' }).click();
  await page.getByRole('menuitem', { name: 'Remove from sidebar' }).click();
  await expect(picker(page)).toHaveAccessibleName('Project: No project');
  await expect(box(page)).toHaveValue(NEXT);
  expect(consoleErrors).toEqual([]);
  await app.close();
});

test('a first message that can’t start stays in the box, images and all, and says why', async () => {
  const { page, app, napkins, consoleErrors } = await launchAtHome();
  // A file where the folders go.
  mkdirSync(dirname(napkins), { recursive: true });
  writeFileSync(napkins, '');
  await box(page).fill(FIRST);
  await pasteImages(page, 1);
  const image = page.getByRole('img', { name: 'Image 1 to send' });
  await page.getByRole('button', { name: 'Send' }).click();

  const notice = page.getByRole('alert');
  await expect(notice).toContainText(/^Couldn't make a folder for it: .+\. Your message is still/);
  await expect(box(page)).toHaveValue(FIRST);
  await expect(box(page)).toBeEditable();
  await expect(image).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
  await notice.click();

  rmSync(napkins);
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(turns(page).getByRole('img')).toHaveCount(1);
  await wentOnce(page, FIRST);
  await expect(image).toHaveCount(0);
  expect(consoleErrors).toEqual([]);
  await app.close();
});

test('messages handed back with more images than one can hold stay in the box', async () => {
  const running = await launch({ stepDelayMs: 60_000 });
  const { page, app } = running;
  const images = page.getByRole('img', { name: /^Image \d+ to send$/ });
  await openProjectAndNewSession(running);
  await sendPrompt(page, FIRST);
  for (const text of ['The first dozen.', 'The second.']) {
    await box(page).fill(text);
    await pasteImages(page, 12);
    await page.getByRole('button', { name: 'Queue', exact: true }).click();
    await expect(images).toHaveCount(0);
  }
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(box(page)).toHaveValue('The first dozen.\n\nThe second.');
  await expect(images).toHaveCount(24);
  await waitUntilReady(page);

  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'That message has 24 images; the most one can hold is 20. It is still in the box.',
  );
  await expect(box(page)).toHaveValue('The first dozen.\n\nThe second.');
  await expect(images).toHaveCount(24);
  // One more doesn't fit, and takes none of these away.
  await pasteImages(page, 1, 24);
  await expect(page.getByRole('alert')).toHaveText('At most 20 images per message.');
  await expect(images).toHaveCount(24);
  for (let i = 0; i < 4; i += 1) {
    await page.getByRole('button', { name: 'Remove image 1', exact: true }).click();
  }
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(turns(page).last().getByRole('img')).toHaveCount(20);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await app.close();
});

test('a held Enter sends one first message, and nothing in the session it opens', async () => {
  const { page, app } = await launchAtHome();
  await box(page).fill(FIRST);
  for (let i = 0; i < 4; i += 1) await page.keyboard.down('Enter');
  await expect(turns(page)).toHaveText([FIRST]);
  for (let i = 0; i < 4; i += 1) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await wentOnce(page, FIRST);
  await expect(rows(page)).toHaveCount(1);
  await app.close();
});

test('a first message takes no edit until it is answered, and leaves the user where they went', async () => {
  const running = await launch({ stepDelayMs: 5 });
  const { page, app } = running;
  await openProjectAndNewSession(running);
  await sendPrompt(page, NEXT);
  await waitUntilReady(page);
  await newSession(page).click();
  await box(page).fill(FIRST);

  const { goOn } = await holdEngine(running);
  await page.keyboard.press('Enter');
  await expect(box(page)).not.toBeEditable();
  await expect(page.getByRole('button', { name: 'Send' })).toBeDisabled();
  await expect(picker(page)).toBeDisabled();
  await page.keyboard.type('and another thing');
  await page.keyboard.press('Enter');
  await expect(box(page)).toHaveValue(FIRST);
  // Long titles are cut short.
  const other = NEXT.slice(0, 40);
  await rows(page).filter({ hasText: other }).getByRole('button').first().click();
  await expect(turns(page)).toHaveText([NEXT]);
  goOn();

  const started = rows(page).filter({ hasText: FIRST });
  await expect(started).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(other);
  await expect(turns(page)).toHaveText([NEXT]);
  await expect(box(page)).toHaveValue('');
  await started.getByRole('button').first().click();
  await wentOnce(page, FIRST);
  await app.close();
});

test('the session a first message opens leaves the cursor where the user types by then', async () => {
  const running = await launch({ stepDelayMs: 5 });
  const { page, app } = running;
  await box(page).fill(FIRST);
  const { goOn } = await holdEngine(running);
  await page.keyboard.press('Enter');
  await expect(box(page)).not.toBeEditable();
  await page.keyboard.press('ControlOrMeta+k');
  await page.keyboard.type('sett');
  goOn();
  await expect(turns(page)).toHaveText([FIRST]);
  await page.keyboard.type('ings');
  await expect(page.getByRole('textbox', { name: 'Search commands' })).toHaveValue('settings');
  await page.keyboard.press('Escape');
  await expect(box(page)).toHaveValue('');
  await waitUntilReady(page);

  await newSession(page).click();
  await box(page).fill(NEXT);
  const again = await holdEngine(running);
  await page.keyboard.press('Enter');
  await expect(box(page)).not.toBeEditable();
  const search = page.getByRole('searchbox', { name: 'Search sessions' });
  await search.click();
  await page.keyboard.type('sto');
  again.goOn();
  await expect(turns(page)).toHaveText([NEXT]);
  await page.keyboard.type('ol');
  await expect(search).toHaveValue('stool');
  await expect(box(page)).toHaveValue('');
  await app.close();
});

test("the window can't be reloaded, which would lose what waits here", async () => {
  const { app } = await launch();
  const roles = await app.evaluate(({ Menu }) => {
    const all: string[] = [];
    const walk = (menu: Electron.Menu | null | undefined) => {
      for (const item of menu?.items ?? []) {
        if (typeof item.role === 'string') all.push(item.role.toLowerCase());
        walk(item.submenu);
      }
    };
    walk(Menu.getApplicationMenu());
    return all;
  });
  expect(roles).not.toContain('reload');
  expect(roles).not.toContain('forcereload');
  // What the menu is needed for is there: without these roles their shortcuts do nothing.
  expect(roles).toEqual(
    expect.arrayContaining(['quit', 'close', 'undo', 'cut', 'copy', 'paste', 'selectall']),
  );
  await app.close();
});

test('a folder opened or picked here starts nothing of its own until / asks for its commands', async () => {
  const running = await launch();
  const { page, app } = running;
  // Claude Code runs what a folder's own settings name as it starts there, to list its commands.
  await page.evaluate(() => {
    const asked: string[] = [];
    Object.assign(window, { asked });
    const send = Reflect.get(MessagePort.prototype, 'postMessage') as (message: unknown) => void;
    MessagePort.prototype.postMessage = new Proxy(send, {
      apply(post, port, args: [{ type?: string } | null]) {
        const type = args[0]?.type;
        if (type !== undefined) asked.push(type);
        Reflect.apply(post, port, args);
      },
    });
  });
  const asked = () => page.evaluate(() => (window as unknown as { asked: string[] }).asked);
  const first = await addProject(running);
  await expect(picker(page)).toHaveAccessibleName(`Project: ${first}`);
  await addProject(running);
  await pick(page, first);
  await box(page).fill('have a look');
  expect(await asked()).toContain('open-project');
  expect(await asked()).not.toContain('request-catalog');

  await box(page).fill('');
  await page.keyboard.type('/');
  await expect(page.getByRole('listbox', { name: 'Commands' })).toBeVisible();
  expect((await asked()).filter((type) => type === 'request-catalog')).toHaveLength(1);
  await app.close();
});

test('the wall goes once the page grows into it', async () => {
  const running = await launch();
  const { page, app } = running;
  await setWindowSize(running, { width: 900, height: 600 });
  const wall = page.getByTestId('main-page').locator('[data-decor="wall"] svg');
  await expect(wall.last()).toBeVisible();
  const clear = async () => {
    const title = await onPage(page).boundingBox();
    for (const thing of await wall.all()) {
      const hung = (await thing.isVisible()) ? await thing.boundingBox() : null;
      if (hung !== null && title !== null) {
        expect(hung.y + hung.height).toBeLessThanOrEqual(title.y);
      }
    }
  };
  await clear();
  for (const total of [4, 8, 12, 16, 20]) {
    await pasteImages(page, 4, total);
    await clear();
  }
  await expect(wall.last()).toBeHidden();
  await app.close();
});

test('an engine that dies before it answers leaves the first message in the box', async () => {
  const running = await launchAtHome();
  const { page, app, napkins } = running;
  await box(page).fill(FIRST);
  await holdEngine(running);
  await page.keyboard.press('Enter');
  await expect(box(page)).not.toBeEditable();
  await killEngine(app);

  await expect(page.getByRole('alert')).toContainText("MalÖrpenCode's engine restarted");
  await expect(box(page)).toBeEditable();
  await expect(box(page)).toHaveValue(FIRST);
  await expect(rows(page)).toHaveCount(0);
  expect(foldersIn(napkins)).toEqual([]);
  await box(page).press('Enter');
  await wentOnce(page, FIRST);
  await app.close();
});

test('a first message sent while the engine is down reaches the new one, once', async () => {
  const { page, app } = await launchAtHome();
  // The second crash in a row waits a second before the engine starts again.
  await killEngine(app);
  await expect(page.getByRole('alert')).toBeVisible();
  await expect.poll(() => enginePid(app)).not.toBeNull();
  await killEngine(app);
  await page.waitForTimeout(500);

  await box(page).fill(FIRST);
  await page.keyboard.press('Enter');
  await wentOnce(page, FIRST);
  await expect(rows(page)).toHaveCount(1);
  await app.close();
});

test('an engine that dies before Claude Code has the first message leaves it in its session', async () => {
  const running = await launch({ settings: { maxWorkingSessions: 1 } });
  const { page, app } = running;
  await openProjectAndNewSession(running);
  await askQuestion(page);
  await newSession(page).click();
  await box(page).fill(FIRST);
  await page.keyboard.press('Enter');
  // Its session is there, and the message waits for a seat.
  await expect(page.getByTestId('waiting-for-slot')).toBeVisible();
  await expect(page.getByTestId('queued')).toHaveCount(1);
  await killEngine(app);

  await expect(page.getByRole('alert')).toContainText("MalÖrpenCode's engine restarted");
  await expect(page.getByTestId('queued')).toHaveCount(0);
  await expect(box(page)).toHaveValue(FIRST);
  await expect(turns(page)).toHaveCount(0);
  await box(page).press('Enter');
  await wentOnce(page, FIRST);
  await expect(rows(page)).toHaveCount(2);
  await app.close();
});

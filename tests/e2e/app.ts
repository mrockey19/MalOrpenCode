import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import {
  _electron as electron,
  expect,
  type ElectronApplication,
  type Locator,
  type Page,
} from '@playwright/test';
import { tempDir } from '../../scripts/temp-run';
import { DATA_DIR_VARIABLE, ENGINE_VARIABLE } from '../../src/shared/brand';
import { promptOf, scenarios } from '../fixtures/scenarios';

/** Launches the test build of MalÖrpenCode on the scripted engine, with its own data folder. */

export const FIXTURE_PROJECT = resolve(import.meta.dirname, '../fixtures/projects/bar-tab');
/** A 1×1 PNG. */
export const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const MAIN = resolve(import.meta.dirname, '../../out-test/main/index.js');

export interface LaunchOptions {
  dataDir?: string;
  stepDelayMs?: number;
  signIn?: 'signed-in' | 'signed-out' | 'unknown';
  /** settings.json to start with, written into the data folder. */
  settings?: Record<string, unknown>;
  /** settings.json as someone left it, word for word, in place of `settings`. */
  settingsText?: string;
  /** How the bar runs in the test build: dice seed, starting tab, nap length, a failing gate. */
  bar?: {
    seed?: number;
    tickMs?: number;
    napMs?: number;
    gateThrows?: boolean;
    startTab?: { level?: number; toolCalls?: number; designatedDriver?: boolean };
  };
  /**
   * How the Bartender's pranks run in the test build: `always` makes every chance come up,
   * `spacing` false lets them come back to back. Pranks are only on when a test sets the chaos
   * dial in `settings`; otherwise the app starts at Off, so nothing pops up uninvited. The
   * first screen's warning is likewise taken as accepted unless `settings` says otherwise.
   */
  pranks?: { seed?: number; always?: boolean; spacing?: boolean };
}

export interface RunningApp {
  app: ElectronApplication;
  page: Page;
  dataDir: string;
  consoleErrors: string[];
}

export function newDataDir(): string {
  return tempDir('e2e');
}

/** A copy of the fixture project in the temp folder, for tests whose sessions change files. */
export function tempProject(files: Record<string, string> = {}): string {
  const dir = realpathSync(tempDir('e2e-project'));
  cpSync(FIXTURE_PROJECT, dir, { recursive: true });
  for (const [path, content] of Object.entries(files)) writeFileSync(join(dir, path), content);
  return dir;
}

/**
 * A home folder in the data folder, for the login shells a test's app starts: they must never run
 * the startup files of whoever runs the tests, nor touch the tools those start.
 */
export function shellHome(dataDir: string): string {
  const home = join(dataDir, 'home');
  mkdirSync(home, { recursive: true });
  // Without one, zsh greets a new user with questions.
  writeFileSync(join(home, '.zshrc'), '');
  return home;
}

export async function launch(options: LaunchOptions = {}): Promise<RunningApp> {
  const dataDir = options.dataDir ?? newDataDir();
  const settingsFile = join(dataDir, 'settings.json');
  const written = existsSync(settingsFile)
    ? (JSON.parse(readFileSync(settingsFile, 'utf8')) as Record<string, unknown>)
    : {};
  writeFileSync(
    settingsFile,
    options.settingsText ??
      JSON.stringify({
        chaos: 'off',
        warningAccepted: true,
        ...written,
        ...(options.settings ?? {}),
      }),
  );
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] =>
        entry[1] !== undefined && !/^(CLAUDE|ANTHROPIC)/.test(entry[0]),
    ),
  );
  const app = await electron.launch({
    // The folder is on the command line too, so the end of the run finds an app still open.
    args: [MAIN, `--user-data-dir=${dataDir}`],
    env: {
      ...env,
      HOME: shellHome(dataDir),
      [ENGINE_VARIABLE]: 'scripted',
      [DATA_DIR_VARIABLE]: dataDir,
      MALORPENCODE_SCRIPTED_DELAY_MS: String(options.stepDelayMs ?? 15),
      ...(options.signIn === 'signed-out' && { MALORPENCODE_SCRIPTED_SIGNED_OUT: '1' }),
      ...(options.signIn === 'unknown' && { MALORPENCODE_SCRIPTED_SIGN_IN_ERROR: 'no answer' }),
      ...(options.bar && { MALORPENCODE_TEST_BAR: JSON.stringify(options.bar) }),
      ...(options.pranks && { MALORPENCODE_TEST_PRANKS: JSON.stringify(options.pranks) }),
    },
  });
  // In CI, where a failure can't be watched, the app's own output goes to the test log.
  if (process.env.CI) {
    const echo = (stream: string) => (chunk: unknown) =>
      process.stderr.write(`[app ${stream}] ${String(chunk)}`);
    app.process().stdout?.on('data', echo('stdout'));
    app.process().stderr?.on('data', echo('stderr'));
  }
  const page = await app.firstWindow();
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
    if (process.env.CI && message.type() === 'warning') {
      process.stderr.write(`[page warning] ${message.text()}\n`);
    }
  });
  page.on('pageerror', (error) => consoleErrors.push(error.message));
  // The window is shown once it has painted; wait for that, so screenshots have something to take.
  await expect
    .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isVisible()))
    .toBe(true);
  await expect(page.locator('[data-ready="true"]')).toBeAttached();
  return { app, page, dataDir, consoleErrors };
}

/** The app, with the folders the test build makes in a home of its own. */
export async function launchAtHome(options: LaunchOptions = {}) {
  const running = await launch({ stepDelayMs: 5, ...options });
  const made = join(realpathSync(running.dataDir), 'home', 'MalOrpenCode');
  return { ...running, projects: join(made, 'Projects'), napkins: join(made, 'Napkins') };
}

export function foldersIn(dir: string): string[] {
  return existsSync(dir) ? readdirSync(dir).sort() : [];
}

/** The sessions the left panel lists without a project. */
export function looseSessions(page: Page): Locator {
  return page.getByRole('region', { name: 'No project' }).getByTestId('session-row');
}

/** Sets the size of the window's page, and waits until the page has it. */
export async function setWindowSize(
  { app, page }: RunningApp,
  size: { width: number; height: number },
): Promise<void> {
  await app.evaluate(({ BrowserWindow }, { width, height }) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(width, height);
  }, size);
  await expect
    .poll(() => page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight })))
    .toEqual(size);
}

/** Answers the native folder picker with a folder, as if the user had chosen it. */
export async function stubFolderPicker(app: ElectronApplication, folder: string): Promise<void> {
  await app.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [path] });
  }, folder);
}

export async function openProjectAndNewSession(
  running: RunningApp,
  folder = FIXTURE_PROJECT,
): Promise<void> {
  const { app, page } = running;
  await stubFolderPicker(app, folder);
  await openFolder(page);
  const name = folder.split('/').pop() ?? '';
  await page.getByRole('button', { name: `New session in ${name}` }).click();
  await newSessionOpen(page);
}

/** Waits until a new session is on screen, by its own title: others can have a message box too. */
export async function newSessionOpen(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name: 'New session' })).toBeVisible();
}

/** Opens the folder the picker answers with, from the sidebar's Projects +. */
export async function openFolder(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Add a project' }).click();
  await page.getByRole('menuitem', { name: 'Open a folder…' }).click();
}

/** The designated-driver switch, on the card his bottle opens. */
export async function driverSwitch(page: Page): Promise<Locator> {
  const card = page.getByRole('dialog', { name: 'Bar tab' });
  if ((await card.count()) === 0) await page.getByTestId('bar-tab').click();
  return card.getByRole('switch', { name: 'Designated driver' });
}

/** Turns the designated driver on and puts the card away. */
export async function handOverTheKeys(page: Page): Promise<void> {
  const driver = await driverSwitch(page);
  await driver.click();
  await expect(driver).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Bar tab' })).toHaveCount(0);
}

/** Whether the switch can be used, looked up on the card, which is put away again. */
export async function canHandOverTheKeys(page: Page): Promise<boolean> {
  const enabled = await (await driverSwitch(page)).isEnabled();
  await page.keyboard.press('Escape');
  return enabled;
}

/** Picks a permission mode from the header's menu, in an app started with showModePicker. */
export async function pickMode(page: Page, mode: string): Promise<void> {
  await page.getByRole('button', { name: 'Session actions' }).click();
  await page.getByRole('menuitemradio', { name: mode }).click();
}

/** Unfolds the right panel, unless it is already open. */
export async function showRightPanel(page: Page): Promise<void> {
  const show = page.getByRole('button', { name: 'Show the right panel' });
  if (await show.isVisible()) await show.click();
  await expect(rightPanel(page)).toBeVisible();
}

export function rightPanel(page: Page): Locator {
  return page.getByRole('complementary', { name: 'Project panes' });
}

/** Answers the native save dialog with a path, as if the user had chosen it. */
export async function stubSaveDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = () => Promise.resolve({ canceled: false, filePath });
  }, path);
}

/**
 * Keeps the notifications main shows, instead of showing them, for `shownNotifications`. Where
 * the system has no notification service (a Linux runner without D-Bus), main would skip them,
 * so this says notifications are supported.
 */
export async function recordNotifications(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ Notification }) => {
    const shown: { title: string; body: string }[] = [];
    (globalThis as { shownNotifications?: typeof shown }).shownNotifications = shown;
    Notification.isSupported = () => true;
    Notification.prototype.show = function (this: Electron.Notification) {
      shown.push({ title: this.title, body: this.body });
    };
  });
}

export function shownNotifications(app: ElectronApplication) {
  return app.evaluate(
    () =>
      (globalThis as { shownNotifications?: { title: string; body: string }[] })
        .shownNotifications ?? [],
  );
}

/** Sends a prompt and waits until its turn has started, or, with `queued`, until it is queued. */
export async function sendPrompt(
  page: Page,
  prompt: string,
  { queued = false }: { queued?: boolean } = {},
): Promise<void> {
  const turns = page.getByTestId('user-turn');
  const before = await turns.count();
  const box = page.getByRole('textbox', { name: 'Message' });
  await box.fill(prompt);
  await box.press('ControlOrMeta+Enter');
  if (queued) await expect(page.getByTestId('queued').last()).toContainText(prompt.slice(0, 20));
  else await expect(turns).toHaveCount(before + 1);
}

/** Waits for the current turn to end. */
export async function waitUntilReady(
  page: Page,
  { timeout = 20_000 }: { timeout?: number } = {},
): Promise<void> {
  await expect(page.getByTestId('status-line')).toHaveAttribute('data-phase', /idle|stopped/, {
    timeout,
  });
}

/** Has Claude ask a question, whose card holds the turn until it is answered. */
export async function askQuestion(page: Page): Promise<Locator> {
  await sendPrompt(page, promptOf(scenarios.askQuestion));
  const card = page.getByTestId('question-card');
  await expect(card).toBeVisible();
  return card;
}

/** Dismisses the question on screen; the scripted turn ends with it. */
export async function dismissQuestion(page: Page): Promise<void> {
  await page.getByTestId('question-card').getByRole('button', { name: 'Dismiss' }).click();
}

/** The engine utility process's id, or null while none is running. */
export function enginePid(app: ElectronApplication): Promise<number | null> {
  return app.evaluate(
    ({ app: electronApp }) =>
      electronApp.getAppMetrics().find((metric) => metric.name === 'MalÖrpenCode engine')?.pid ??
      null,
  );
}

/** Kills the engine as a crash would, and waits until the app has seen it go. */
export async function killEngine(app: ElectronApplication): Promise<void> {
  const pid = await enginePid(app);
  if (pid === null) throw new Error('no engine is running');
  process.kill(pid, 'SIGKILL');
  await expect.poll(() => enginePid(app)).not.toBe(pid);
}

/** What a terminal tab holds, screen and scrollback: the WebGL renderer draws no DOM text. */
export function terminalText(page: Page, tabId: string): Promise<string> {
  return page.evaluate(
    (id) =>
      (
        window as unknown as { malorpencodeTerminalText: (tab: string) => string }
      ).malorpencodeTerminalText(id),
    tabId,
  );
}

/** The bar's lines in the transcript, each with what Claude was told with it. */
export async function barLines(
  page: Page,
): Promise<{ type: string; label: string; told: string }[]> {
  return page.getByTestId('bar-event').evaluateAll((nodes) =>
    nodes.map((node) => ({
      type: node.getAttribute('data-type') ?? '',
      label: (node.querySelector('summary')?.textContent ?? node.textContent ?? '').trim(),
      told: node.querySelector('pre')?.textContent ?? '',
    })),
  );
}

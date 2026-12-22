import { mkdtempSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  MessageChannelMain,
  Notification,
  protocol,
  session,
  utilityProcess,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
  type MessagePortMain,
  type UtilityProcess,
} from 'electron';
import { guardInlineFrames } from './browser/features';
import { BrowserHost } from './browser/host';
import { serveEngine, serveRenderer } from './browser/ports';
import { appMenu } from './menu';
import { RestartPolicy } from './restarts';
import { runSmoke, smokeRequest, smokeSummary, type SmokeRequest } from './smoke';
import { requireScriptedEngine, testDataFolder } from '../engine/test-build';
import { STARTUP_MS } from '../pty/terminals';
import { BAR_TV, type ChannelGuide } from '../shared/channels';
import { seededDice } from '../shared/dice';
import {
  APP_NAME,
  DATA_DIR_VARIABLE,
  DATA_FOLDER,
  LORTLE_SCHEME,
  PACKAGE_NAME,
  SMOKE_TURN_VARIABLE,
} from '../shared/brand';

/**
 * The main process: the window, the native folder picker and save dialog, notifications, the
 * browser (the bar TV's tabs), and the two utility processes, the engine and the terminals' pty
 * process. It wires each window to each of them with a MessagePort, and the engine to the
 * browser with one of its own, and otherwise stays out of the way.
 */

const MAX_EXPORT_BYTES = 50 * 1024 * 1024;
const EXPORT_FORMATS = {
  markdown: { extension: 'md', name: 'Markdown' },
  html: { extension: 'html', name: 'Web page' },
} as const;

const here = import.meta.dirname;
/** What serves the page while the app is developed; null in a built one. */
const devServer = (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) || null;
const smoke = readSmokeRequest();
// A smoke run gets a data folder of its own, so it never touches the user's projects or settings
// and runs beside an open MalÖrpenCode.
const realDataDir = join(app.getPath('appData'), DATA_FOLDER);
const dataDir = __TEST_BUILD__
  ? readTestDataFolder()
  : smoke !== null
    ? mkdtempSync(join(tmpdir(), `${PACKAGE_NAME}-smoke-`))
    : realDataDir;
app.setPath('userData', dataDir);
app.setName(APP_NAME);
guardInlineFrames(app.commandLine);
// The start page new browser tabs open on, served by the app under a scheme of its own.
protocol.registerSchemesAsPrivileged([
  { scheme: LORTLE_SCHEME, privileges: { standard: true, secure: true } },
]);

/** The utility processes have been asked to finish, so none is started again. */
let quitting = false;
/** They have finished, so nothing holds the app open any more. */
let finished = false;
let window: BrowserWindow | null = null;
let browser: BrowserHost | null = null;

function readSmokeRequest(): SmokeRequest | null {
  try {
    return smokeRequest(process.argv);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    app.exit(2);
    return null;
  }
}

/** A test build's data folder; without one, or without the scripted engine, it stops here. */
function readTestDataFolder(): string {
  try {
    requireScriptedEngine(process.env);
    return testDataFolder(process.env, realDataDir);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    // At once, before the app opens or writes anything.
    process.exit(2);
  }
}

/**
 * A utility process kept running until the app quits: when it exits, a new one starts, at once
 * or after the wait the restart policy sets, and is wired to the window again.
 */
class Supervised {
  current: UtilityProcess | null = null;
  private readonly restarts = new RestartPolicy();

  constructor(
    private readonly name: string,
    private readonly fork: () => UtilityProcess,
    private readonly connect: (win: BrowserWindow) => void,
    private readonly started: (child: UtilityProcess) => void = () => undefined,
    /** The window's line to the process that just exited is dead: tell it so. */
    private readonly gone: (win: BrowserWindow) => void = () => undefined,
  ) {}

  start(): void {
    const startedAt = Date.now();
    const child = this.fork();
    this.current = child;
    this.started(child);
    child.on('exit', (code) => {
      if (this.current === child) this.current = null;
      if (quitting) return;
      if (window && !window.isDestroyed()) this.gone(window);
      const delay = this.restarts.delayAfterExit(startedAt, Date.now());
      console.error(
        `The ${this.name} process exited (${String(code)}); restarting it${delay > 0 ? ` in ${String(delay / 1_000)} s` : ''}.`,
      );
      setTimeout(() => {
        if (quitting) return;
        this.start();
        if (window && !window.isDestroyed()) this.connect(window);
      }, delay);
    });
  }
}

const engine = new Supervised(
  'engine',
  () =>
    utilityProcess.fork(join(here, 'engine.js'), [], {
      serviceName: `${APP_NAME} engine`,
      env: {
        ...process.env,
        [DATA_DIR_VARIABLE]: dataDir,
        // A smoke run's turn runs no tool, whatever the user's own rules allow.
        ...(smoke?.session != null && { [SMOKE_TURN_VARIABLE]: '1' }),
      },
      stdio: 'inherit',
    }),
  (win) => connectEngine(win),
  (child) => connectEngineToBrowser(child),
  // Until the new engine's port comes, the window holds what it sends rather than lose it.
  (win) => win.webContents.send('engine-gone'),
);

/** The terminals' shells run apart from the engine: a pty that misbehaves takes down neither. */
const terminals = new Supervised(
  'terminal',
  () =>
    utilityProcess.fork(join(here, 'pty.js'), [], {
      serviceName: `${APP_NAME} terminals`,
      stdio: 'inherit',
    }),
  (win) => connectTerminals(win),
);

function connectEngine(win: BrowserWindow): void {
  const port = engineLine();
  if (port) win.webContents.postMessage('engine-port', null, [port]);
}

/** A new line to the engine, the kind each window gets. */
function engineLine(): MessagePortMain | null {
  const child = engine.current;
  if (!child) return null;
  const { port1, port2 } = new MessageChannelMain();
  child.postMessage({ type: 'connect' }, [port1]);
  return port2;
}

/** Claude's browser tools reach the browser over a port of their own, one per engine process. */
function connectEngineToBrowser(child: UtilityProcess): void {
  if (!browser) return;
  const { port1, port2 } = new MessageChannelMain();
  serveEngine(browser, port2);
  child.postMessage({ type: 'browser' }, [port1]);
}

function connectBrowserPane(win: BrowserWindow): void {
  if (!browser) return;
  const { port1, port2 } = new MessageChannelMain();
  serveRenderer(browser, port1);
  win.webContents.postMessage('browser-port', null, [port2]);
}

function connectTerminals(win: BrowserWindow): void {
  const child = terminals.current;
  if (!child) return;
  const { port1, port2 } = new MessageChannelMain();
  child.postMessage({ type: 'connect' }, [port1]);
  win.webContents.postMessage('terminal-port', null, [port2]);
}

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: APP_NAME,
    backgroundColor: '#33201A',
    show: false,
    // On the Mac the page fills the window: its own strip holds the window's three buttons.
    ...(process.platform === 'darwin' && {
      titleBarStyle: 'hiddenInset',
      trafficLightPosition: { x: 14, y: 13 },
    }),
    webPreferences: {
      preload: join(here, '../preload/index.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.on('did-finish-load', () => {
    connectEngine(win);
    connectTerminals(win);
    connectBrowserPane(win);
  });
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  if (devServer !== null) void win.loadURL(devServer);
  else void win.loadFile(join(here, '../renderer/index.html'));
  return win;
}

/** The app's window, when it is the one asking. */
function ownWindow(event: IpcMainEvent | IpcMainInvokeEvent): BrowserWindow | null {
  const owner = BrowserWindow.fromWebContents(event.sender);
  return owner && owner === window ? owner : null;
}

ipcMain.handle('pick-folder', async (event) => {
  const owner = ownWindow(event);
  if (!owner) return null;
  const result = await dialog.showOpenDialog(owner, {
    title: 'Choose a folder',
    properties: ['openDirectory', 'createDirectory'],
  });
  return result.canceled ? null : (result.filePaths[0] ?? null);
});

ipcMain.handle('save-file', async (event, raw: unknown) => {
  const owner = ownWindow(event);
  const request = raw as { suggestedName?: unknown; content?: unknown; format?: unknown } | null;
  if (!owner || typeof request?.content !== 'string' || typeof request.suggestedName !== 'string')
    return null;
  const format =
    request.format === 'html' ? 'html' : request.format === 'markdown' ? 'markdown' : null;
  if (format === null || Buffer.byteLength(request.content) > MAX_EXPORT_BYTES) return null;
  const { extension, name } = EXPORT_FORMATS[format];
  const base = [...request.suggestedName]
    .map((char) => (/[/\\:*?"<>|]/.test(char) || char < ' ' ? ' ' : char))
    .join('')
    .trim()
    .slice(0, 120);
  const result = await dialog.showSaveDialog(owner, {
    title: 'Export the conversation',
    defaultPath: join(app.getPath('documents'), `${base || 'conversation'}.${extension}`),
    filters: [{ name, extensions: [extension] }],
  });
  if (result.canceled || !result.filePath) return null;
  await writeFile(result.filePath, request.content, 'utf8');
  return result.filePath;
});

/** Shown notifications, kept so they aren't collected before they are clicked. */
const notifications = new Set<Notification>();

ipcMain.on('notify', (event, raw: unknown) => {
  const owner = ownWindow(event);
  const note = raw as { title?: unknown; body?: unknown; sessionId?: unknown } | null;
  if (!owner || !Notification.isSupported()) return;
  if (typeof note?.title !== 'string' || typeof note.body !== 'string') return;
  if (typeof note.sessionId !== 'string') return;
  const { sessionId } = note;
  const notification = new Notification({
    title: note.title.slice(0, 120),
    body: note.body.slice(0, 300),
  });
  notifications.add(notification);
  const forget = () => notifications.delete(notification);
  notification.on('click', () => {
    forget();
    if (owner.isDestroyed()) return;
    if (owner.isMinimized()) owner.restore();
    owner.show();
    owner.focus();
    owner.webContents.send('notification-click', sessionId);
  });
  notification.on('close', forget);
  notification.show();
});

/** The bar TV: its real channels, or in a test build, the fixture channels a test set up. */
async function createBrowserHost(): Promise<BrowserHost> {
  let channels: ChannelGuide = BAR_TV;
  let seed: number | undefined;
  const testBuild = __TEST_BUILD__ ? await import('./browser/test-channels') : null;
  const fixture = testBuild?.readFixtureChannels(dataDir);
  if (fixture) ({ channels, seed } = fixture);
  const host = new BrowserHost({
    channels,
    dice: () => (seed === undefined ? Math.random : seededDice(seed)),
    window: () => window,
  });
  testBuild?.exposeBrowserTools(host);
  return host;
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });

  void app.whenReady().then(async () => {
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) =>
      callback(false),
    );
    session.defaultSession.setPermissionCheckHandler(() => false);
    Menu.setApplicationMenu(Menu.buildFromTemplate(appMenu({ reload: devServer !== null })));
    browser = await createBrowserHost();
    engine.start();
    terminals.start();
    window = createWindow();
    window.on('closed', () => {
      window = null;
    });
    if (smoke !== null) void smokeAndExit(smoke, window);
  });

  app.on('window-all-closed', () => app.quit());

  app.on('before-quit', (event) => {
    if (finished) return;
    if (quitting) {
      // Asked again while they finish: leaving now would cut them short.
      event.preventDefault();
      return;
    }
    const stopped = stopChildren();
    if (stopped === null) return;
    event.preventDefault();
    // Gone at once for the user. A full-screen window would leave its black space behind instead.
    if (window && !window.isFullScreen()) window.hide();
    void stopped.then(() => {
      finished = true;
      app.quit();
    });
  });
}

/**
 * Asks the utility processes to finish: the engine within 3 s (it closes its Claude Code processes
 * first), the terminals within what a shell opened just now gets to start in, and a second. Null
 * when neither is running, so there's nothing to wait for.
 */
function stopChildren(): Promise<void> | null {
  quitting = true;
  const stopping = [
    ...(engine.current ? [finish(engine.current, 3_000)] : []),
    ...(terminals.current ? [finish(terminals.current, STARTUP_MS + 1_000)] : []),
  ];
  return stopping.length === 0 ? null : Promise.all(stopping).then(() => undefined);
}

/** Asks a utility process to finish, and kills it when it hasn't within the limit. */
function finish(child: UtilityProcess, limitMs: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      child.kill();
      resolve();
    }, limitMs);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
    child.postMessage({ type: 'shutdown' });
  });
}

async function smokeAndExit(request: SmokeRequest, win: BrowserWindow): Promise<void> {
  try {
    await smokeRun(request, win);
  } catch (error) {
    console.error(error);
    app.exit(1);
  }
}

async function smokeRun(request: SmokeRequest, win: BrowserWindow): Promise<void> {
  const report = await runSmoke({
    request,
    window: win,
    connectEngine: () => {
      const port = engineLine();
      if (!port) throw new Error("The engine isn't running.");
      return port;
    },
    connectTerminals: () => {
      const child = terminals.current;
      if (!child) throw new Error("The terminals' process isn't running.");
      const { port1, port2 } = new MessageChannelMain();
      child.postMessage({ type: 'connect' }, [port1]);
      return port2;
    },
    terminalFolder: dataDir,
    startedAt: performance.timeOrigin,
    launch: {
      parentPid: process.ppid,
      claudeVariables: Object.keys(process.env).filter((name) => /^(CLAUDE|ANTHROPIC)/.test(name))
        .length,
    },
  });
  if (request.report !== null) await writeFile(request.report, JSON.stringify(report, null, 2));
  console.log(smokeSummary(report));
  await stopChildren();
  app.exit(report.ok ? 0 : 1);
}

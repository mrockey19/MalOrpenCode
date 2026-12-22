import { homedir } from 'node:os';
import { join } from 'node:path';
import type { MessagePortMain } from 'electron';
import type { Engine } from './claude/engine';
import { SdkEngine } from './claude/sdk-engine';
import { smokeTurnHooks } from './claude/smoke-guard';
import { PortBrowserLink } from './mcp/browser-link';
import { Store } from './store/store';
import { isPaneCommand, Panes } from './workspace/panes';
import { SettingsFile } from './workspace/settings-file';
import { Workspace } from './workspace/workspace';
import { receive } from './receive';
import { requireScriptedEngine } from './test-build';
import {
  PROTOCOL_VERSION,
  type EngineMessage,
  type RendererCommand,
} from '../shared/ports/protocol';
import { DATABASE_FILE, DATA_DIR_VARIABLE } from '../shared/brand';

/**
 * The engine utility process: Claude Code sessions, the workspace and the store. Main hands it a
 * MessagePort per window; everything else reaches it only through those ports.
 */

const dataDir = process.env[DATA_DIR_VARIABLE];
if (!dataDir) throw new Error(`${DATA_DIR_VARIABLE} is not set`);
if (__TEST_BUILD__) requireScriptedEngine(process.env);

/** Claude's browser tools, carried to the browser in main once main hands over its port. */
const browser = new PortBrowserLink();

async function createEngine(): Promise<Engine> {
  if (__TEST_BUILD__) {
    const { createScriptedEngine } = await import('./claude/scripted/test-engine');
    return createScriptedEngine(join(dataDir as string, 'scripted-claude'), browser);
  }
  const hooks = smokeTurnHooks(process.env);
  const engine = await SdkEngine.create({
    onStderr: (sessionId, data) => console.error(`[claude ${sessionId.slice(0, 8)}] ${data}`),
    browser,
    ...(hooks !== undefined && { hooks }),
  });
  if (engine.environmentWarning) console.warn(engine.environmentWarning);
  return engine;
}

const store = Store.open(join(dataDir, DATABASE_FILE));
const settings = SettingsFile.open(join(dataDir, 'settings.json'));
if (settings.warning) console.warn(settings.warning);
const testOptions = __TEST_BUILD__ ? await import('./bar/test-bar') : undefined;
const barOptions = testOptions?.testBarOptions(process.env);
const prankOptions = testOptions?.testPrankOptions(process.env);
const workspace = new Workspace(await createEngine(), store, {
  settings,
  // A test build never makes a folder in the real home folder.
  home: __TEST_BUILD__ ? join(dataDir, 'home') : homedir(),
  onSessionGone: (sessionId) => browser.closeSession(sessionId),
  ...(barOptions !== undefined && { bar: barOptions }),
  ...(prankOptions !== undefined && { pranks: prankOptions }),
});
void workspace.start();

/** Connects a window: the workspace it shares with every window, and panes of its own. */
function attach(port: MessagePortMain): void {
  const send = (message: EngineMessage) => port.postMessage({ v: PROTOCOL_VERSION, ...message });
  const disconnect = workspace.connect(send);
  const panes = new Panes(store, send);
  const stopHearing = workspace.onFilesTouched((path) => panes.filesTouched(path));
  const commands = {
    handle: (command: RendererCommand) => {
      if (isPaneCommand(command)) return panes.handle(command);
      if (command.type === 'prank-trigger' || command.type === 'another-joke') {
        send({ type: 'prank', answer: workspace.prankAnswer(command) });
        return Promise.resolve();
      }
      if (command.type === 'preview-project') {
        send({ type: 'project-preview', preview: workspace.previewProject(command.name) });
        return Promise.resolve();
      }
      if (command.type === 'start-session') return workspace.startSession(command, send);
      return workspace.handle(command);
    },
  };
  port.on('message', ({ data }) => receive(data, commands, send));
  port.on('close', () => {
    disconnect();
    stopHearing();
    panes.dispose();
  });
  port.start();
}

process.parentPort.on('message', ({ data, ports }) => {
  const message = data as { type?: string };
  if (message.type === 'connect' && ports[0]) attach(ports[0]);
  if (message.type === 'browser' && ports[0]) browser.attach(ports[0]);
  if (message.type === 'shutdown') {
    void workspace.shutdown().finally(() => {
      store.close();
      process.exit(0);
    });
  }
});

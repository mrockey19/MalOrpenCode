/// <reference lib="dom" />
import { contextBridge, ipcRenderer } from 'electron';
import { PACKAGE_NAME } from '../shared/brand';
import { BROWSER_PORT, ENGINE_PORT, TERMINAL_PORT } from '../shared/ports/handover';

/**
 * The renderer's only doors out: the engine's, the terminals' and the browser's MessagePorts,
 * handed over by main and passed on to the page, the native folder picker, the save dialog for
 * exports, and macOS notifications. The page gets no Node and no other IPC.
 */
for (const [channel, type] of [
  ['engine-port', ENGINE_PORT],
  ['terminal-port', TERMINAL_PORT],
  ['browser-port', BROWSER_PORT],
] as const) {
  ipcRenderer.on(channel, (event) => {
    window.postMessage(
      { type },
      window.location.origin === 'null' ? '*' : window.location.origin,
      event.ports,
    );
  });
}

// The engine process exited: the page's port to it is dead until main hands over a new one.
ipcRenderer.on('engine-gone', () => {
  window.postMessage(
    { type: ENGINE_PORT, gone: true },
    window.location.origin === 'null' ? '*' : window.location.origin,
  );
});

contextBridge.exposeInMainWorld(PACKAGE_NAME, {
  pickFolder: (): Promise<string | null> =>
    ipcRenderer.invoke('pick-folder') as Promise<string | null>,
  saveFile: (request: {
    suggestedName: string;
    content: string;
    format: 'markdown' | 'html';
  }): Promise<string | null> => ipcRenderer.invoke('save-file', request) as Promise<string | null>,
  notify: (note: { title: string; body: string; sessionId: string }): void =>
    ipcRenderer.send('notify', note),
  onNotificationClick: (listener: (sessionId: string) => void): void => {
    ipcRenderer.on('notification-click', (_event, sessionId: unknown) => {
      if (typeof sessionId === 'string') listener(sessionId);
    });
  },
});

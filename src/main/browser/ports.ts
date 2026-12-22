import type { MessagePortMain } from 'electron';
import {
  engineToBrowser,
  rendererToBrowser,
  type BrowserCommand,
  type BrowserMessage,
  type BrowserToEngine,
} from '../../shared/ports/browser';
import { PROTOCOL_VERSION } from '../../shared/ports/protocol';
import { addressFrom } from './address';
import { ClosedWhileOpening, type BrowserHost } from './host';
import { callBrowserTool } from './tools';

/** Takes the engine's browser tool calls and answers each on the same port. */
export function serveEngine(host: BrowserHost, port: MessagePortMain): void {
  const reply = (message: BrowserToEngine) => port.postMessage({ v: PROTOCOL_VERSION, ...message });
  port.on('message', ({ data }) => {
    const parsed = engineToBrowser.safeParse(data);
    if (!parsed.success) {
      console.warn('Ignored a malformed message from the engine to the browser');
      return;
    }
    const message = parsed.data;
    if (message.type === 'close-session') {
      void host.closeSession(message.sessionId);
      return;
    }
    void callBrowserTool(host, message.sessionId, message.tool, message.input).then((result) =>
      reply({ type: 'result', id: message.id, result }),
    );
  });
  port.start();
}

/** Serves a window's Browser pane: its commands one way, every session's tabs the other. */
export function serveRenderer(host: BrowserHost, port: MessagePortMain): void {
  const send = (message: BrowserMessage) => port.postMessage({ v: PROTOCOL_VERSION, ...message });
  const stop = host.onChange(send);
  port.on('message', ({ data }) => {
    const parsed = rendererToBrowser.safeParse(data);
    if (!parsed.success) {
      console.warn('Ignored a malformed message from the browser pane');
      return;
    }
    const { v: _version, ...command } = parsed.data;
    handle(host, command, send).catch((error: unknown) => {
      console.warn(`The browser pane's ${command.type} failed: ${String(error)}`);
    });
  });
  port.on('close', () => {
    stop();
    host.show(null, null);
  });
  port.start();
}

async function handle(
  host: BrowserHost,
  command: BrowserCommand,
  send: (message: BrowserMessage) => void,
): Promise<void> {
  switch (command.type) {
    case 'hello':
      for (const state of host.states()) send(state);
      return;
    case 'show':
      host.show(command.sessionId, command.bounds);
      return;
    case 'new-tab': {
      const browser = host.browser(command.sessionId);
      await host.openTab(browser).catch((error: unknown) => {
        if (error instanceof ClosedWhileOpening) return;
        const text = String(error instanceof Error ? error.message : error);
        const current = host.tab(browser);
        if (current) host.setNotice(browser, current, { kind: 'blocked', text });
        else send({ type: 'notice', text });
      });
      return;
    }
    case 'take-over':
      host.takeOver(host.browser(command.sessionId), command.takenOver);
      return;
    default:
      break;
  }
  const browser = host.existing(command.sessionId);
  const tab = browser ? host.tab(browser, command.tabId) : null;
  if (!browser || !tab) return;
  switch (command.type) {
    case 'navigate': {
      const address = addressFrom(command.address, { search: true });
      if ('refused' in address) {
        host.setNotice(browser, tab, { kind: 'blocked', text: address.refused });
        return;
      }
      await host.load(tab, address.url);
      return;
    }
    case 'go':
      await host.go(tab, command.direction);
      return;
    case 'select-tab':
      host.selectTab(browser, command.tabId);
      return;
    case 'close-tab':
      host.closeTab(browser, command.tabId);
      return;
  }
}

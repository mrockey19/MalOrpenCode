import { create } from 'zustand';
import {
  browserToRenderer,
  type BrowserCommand,
  type BrowserMessage,
  type BrowserState,
} from '../../../shared/ports/browser';
import { portLink } from '../port-link';
import { useApp } from '../state';
import { BROWSER_PORT } from '../../../shared/ports/handover';

/**
 * The page's line to the browser in main, and what it has said about each session's tabs. Every
 * message from main is validated.
 */
export const browserLink = portLink<BrowserCommand, BrowserMessage>(BROWSER_PORT, (data) => {
  const parsed = browserToRenderer.safeParse(data);
  if (!parsed.success) return null;
  const { v: _version, ...message } = parsed.data;
  return message;
});

interface BrowserStore {
  states: Record<string, BrowserState>;
  /** Counts connections to main, so the pane places its view again on a new one. */
  epoch: number;
  apply(message: BrowserMessage): void;
}

export const useBrowser = create<BrowserStore>()((set) => ({
  states: {},
  epoch: 0,
  apply(message) {
    if (message.type === 'notice') {
      useApp.getState().showNotice(message.text);
      return;
    }
    if (message.type === 'closed') {
      set((s) => {
        const { [message.sessionId]: _gone, ...states } = s.states;
        return { states };
      });
      return;
    }
    set((s) => ({ states: { ...s.states, [message.sessionId]: message } }));
  },
}));

export function connectBrowser(): void {
  browserLink.connect(
    (message) => useBrowser.getState().apply(message),
    () => {
      useBrowser.setState((s) => ({ epoch: s.epoch + 1 }));
      browserLink.send({ type: 'hello' });
    },
  );
}

export function sendToBrowser(command: BrowserCommand): void {
  browserLink.send(command);
}

import { FitAddon } from '@xterm/addon-fit';
import { WebglAddon } from '@xterm/addon-webgl';
import { Terminal, type ITheme } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';
import { create } from 'zustand';
import { useApp } from '../state';
import { terminalLink } from '../terminal-link';
import type { TerminalMessage } from '../../../shared/ports/terminal';
import './xterm-styles';

/** A terminal tab: a login shell in a project's folder, drawn by xterm.js. */
export interface TerminalTab {
  id: string;
  projectId: string;
  /** The shell's name once it runs. */
  title: string;
  state: 'starting' | 'running' | 'exited';
}

interface TerminalsState {
  tabs: TerminalTab[];
  /** The tab on show, per project. */
  active: Record<string, string>;
}

export const useTerminals = create<TerminalsState>()(() => ({ tabs: [], active: {} }));

interface Live {
  term: Terminal;
  fit: FitAddon;
  /** xterm.js draws into this element, moved into whichever container shows the tab. */
  element: HTMLDivElement;
  cwd: string;
  started: boolean;
}

const live = new Map<string, Live>();
let nextId = 1;
let connections = 0;

/** Listens to the pty process; a restarted one has none of the shells the tabs had. */
export function connectTerminals(): void {
  terminalLink.connect(receive, () => {
    connections += 1;
    if (connections === 1) return;
    for (const tab of useTerminals.getState().tabs) {
      if (tab.state === 'exited') continue;
      live.get(tab.id)?.term.write(note('The terminal process restarted, so this shell ended.'));
      update(tab.id, { state: 'exited' });
    }
  });
  // The folder of a session without a project may go with it, so its terminals go too.
  useApp.subscribe(({ projects, sessions }, before) => {
    if (sessions === before.sessions) return;
    for (const { id, projectId } of useTerminals.getState().tabs) {
      const loose = projects.some((p) => p.id === projectId && p.kind === 'loose');
      if (loose && !sessions.some((s) => s.projectId === projectId)) closeTerminal(id);
    }
  });
}

/**
 * Opens a terminal tab for a project; its shell starts once the tab is first shown. A banner, if
 * given, is the tab's first line, written by the tab itself: the shell never sees it.
 */
export function openTerminal(projectId: string, cwd: string, banner?: string): string {
  const id = `term-${String(nextId++)}`;
  const css = getComputedStyle(document.documentElement);
  const term = new Terminal({
    fontFamily: css.getPropertyValue('--font-mono').trim() || 'monospace',
    fontSize: 12,
    lineHeight: 1.2,
    cursorBlink: true,
    scrollback: 5_000,
    macOptionIsMeta: true,
    theme: theme(css),
  });
  const fit = new FitAddon();
  term.loadAddon(fit);
  term.onData((data) => terminalLink.send({ type: 'input', tabId: id, data }));
  term.onResize(({ cols, rows }) => {
    if (live.get(id)?.started) terminalLink.send({ type: 'resize', tabId: id, cols, rows });
  });
  if (banner !== undefined && banner !== '') term.write(`\x1b[2m${banner}\x1b[0m\r\n`);
  const element = document.createElement('div');
  element.className = 'malorpencode-terminal';
  live.set(id, { term, fit, element, cwd, started: false });
  useTerminals.setState((state) => ({
    tabs: [...state.tabs, { id, projectId, title: 'Terminal', state: 'starting' }],
    active: { ...state.active, [projectId]: id },
  }));
  return id;
}

export function selectTerminal(projectId: string, tabId: string): void {
  useTerminals.setState((state) => ({ active: { ...state.active, [projectId]: tabId } }));
}

/** Closes a tab and ends its shell. */
export function closeTerminal(tabId: string): void {
  const entry = live.get(tabId);
  if (!entry) return;
  if (entry.started) terminalLink.send({ type: 'close', tabId });
  entry.term.dispose();
  entry.element.remove();
  live.delete(tabId);
  useTerminals.setState((state) => {
    const tab = state.tabs.find((t) => t.id === tabId);
    const tabs = state.tabs.filter((t) => t.id !== tabId);
    const active = { ...state.active };
    if (tab && active[tab.projectId] === tabId) {
      const next = tabs.findLast((t) => t.projectId === tab.projectId);
      if (next) active[tab.projectId] = next.id;
      else delete active[tab.projectId];
    }
    return { tabs, active };
  });
}

/**
 * Shows a tab in `container`, sized to fit it; the first time, it starts the tab's shell at that
 * size. The returned function takes it out again, leaving the shell running.
 */
export function showTerminal(tabId: string, container: HTMLElement): () => void {
  const entry = live.get(tabId);
  if (!entry) return () => undefined;
  container.appendChild(entry.element);
  if (!entry.term.element) {
    entry.term.open(entry.element);
    try {
      const webgl = new WebglAddon();
      webgl.onContextLoss(() => webgl.dispose());
      entry.term.loadAddon(webgl);
    } catch {
      // No WebGL here: xterm.js's own DOM renderer draws instead.
    }
  }
  const fit = () => {
    if (container.clientWidth > 0 && container.clientHeight > 0) entry.fit.fit();
  };
  fit();
  if (!entry.started) {
    entry.started = true;
    terminalLink.send({
      type: 'open',
      tabId,
      cwd: entry.cwd,
      cols: entry.term.cols,
      rows: entry.term.rows,
    });
  }
  const observer = new ResizeObserver(fit);
  observer.observe(container);
  entry.term.focus();
  return () => {
    observer.disconnect();
    entry.element.remove();
  };
}

function receive(message: TerminalMessage): void {
  if (message.tabId === null) {
    console.warn(message.type === 'error' ? message.message : 'A terminal message without a tab');
    return;
  }
  const entry = live.get(message.tabId);
  if (!entry) return;
  const { tabId } = message;
  switch (message.type) {
    case 'opened':
      update(tabId, { state: 'running', title: message.shell.split('/').pop() ?? 'shell' });
      return;
    case 'output':
      // Drawn output is acknowledged, so the shell is paused while the tab falls behind.
      entry.term.write(message.data, () =>
        terminalLink.send({ type: 'ack', tabId, chars: message.data.length }),
      );
      return;
    case 'exited':
      entry.term.write(note(`The shell exited with code ${String(message.exitCode)}.`));
      update(tabId, { state: 'exited' });
      return;
    case 'error':
      entry.term.write(note(message.message));
      if (useTerminals.getState().tabs.find((t) => t.id === tabId)?.state === 'starting') {
        update(tabId, { state: 'exited' });
      }
      return;
  }
}

function update(tabId: string, change: Partial<TerminalTab>): void {
  useTerminals.setState((state) => ({
    tabs: state.tabs.map((t) => (t.id === tabId ? { ...t, ...change } : t)),
  }));
}

/** Gives every open tab the colours of the theme now in force. */
export function retheme(): void {
  const colours = theme(getComputedStyle(document.documentElement));
  for (const entry of live.values()) entry.term.options.theme = colours;
}

/** A line from MalÖrpenCode itself in a terminal, dimmed so it reads apart from the shell's. */
function note(text: string): string {
  return `\r\n\x1b[2m[${text}]\x1b[0m\r\n`;
}

/** The terminal's colours, from the theme's variables. */
function theme(css: CSSStyleDeclaration): ITheme {
  const v = (name: string) => css.getPropertyValue(`--${name}`).trim();
  return {
    background: v('bg-deep'),
    foreground: v('text'),
    cursor: v('accent'),
    cursorAccent: v('bg-deep'),
    selectionBackground: v('terminal-selection'),
    black: v('ansi-black'),
    red: v('ansi-red'),
    green: v('ansi-green'),
    yellow: v('ansi-yellow'),
    blue: v('ansi-blue'),
    magenta: v('ansi-magenta'),
    cyan: v('ansi-cyan'),
    white: v('ansi-white'),
    brightBlack: v('ansi-bright-black'),
    brightRed: v('ansi-bright-red'),
    brightGreen: v('ansi-bright-green'),
    brightYellow: v('ansi-bright-yellow'),
    brightBlue: v('ansi-bright-blue'),
    brightMagenta: v('ansi-bright-magenta'),
    brightCyan: v('ansi-bright-cyan'),
    brightWhite: v('ansi-bright-white'),
  };
}

if (__TEST_BUILD__) {
  /** The text of a tab's screen and scrollback, for end-to-end tests: WebGL draws no DOM text. */
  (
    window as unknown as { malorpencodeTerminalText: (tabId: string) => string }
  ).malorpencodeTerminalText = (tabId) => {
    const buffer = live.get(tabId)?.term.buffer.active;
    if (!buffer) return '';
    // A line too long for the tab wraps onto the rows after it; it reads as one line here.
    const lines: string[] = [];
    for (let i = 0; i < buffer.length; i += 1) {
      const line = buffer.getLine(i);
      const text = line?.translateToString(true) ?? '';
      if (line?.isWrapped && lines.length > 0) lines[lines.length - 1] += text;
      else lines.push(text);
    }
    return lines.join('\n');
  };
}

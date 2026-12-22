import { statSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import type { TerminalCommand, TerminalMessage } from '../shared/ports/terminal';

/** A pseudo-terminal running a shell: node-pty's, or a stand-in in tests. */
export interface Pty {
  readonly pid: number;
  onData(listener: (data: string) => void): unknown;
  onExit(listener: (event: { exitCode: number; signal?: number }) => void): unknown;
  write(data: string): void;
  resize(cols: number, rows: number): void;
  pause(): void;
  resume(): void;
  kill(signal?: string): void;
}

export type SpawnPty = (
  shell: string,
  args: string[],
  options: { name: string; cwd: string; cols: number; rows: number; env: Record<string, string> },
) => Pty;

export interface TerminalHostOptions {
  /** The shell to run and the environment it starts from. */
  environment: () => { shell: string; env: Record<string, string> };
  /** Output not yet drawn, in characters, at which the shell is paused. */
  highWater?: number;
  /** Output not yet drawn at which a paused shell resumes. */
  lowWater?: number;
  /** How long a shell gets to run its startup files before closing its tab hangs it up. */
  startupMs?: number;
}

/** The most terminal tabs one window keeps open. */
const MAX_TABS = 12;
const HIGH_WATER = 100_000;
const LOW_WATER = 10_000;
/** Longer than a login shell takes to start; quitting waits this long at most. */
export const STARTUP_MS = 3_000;

interface Tab {
  pty: Pty;
  /** Output sent to the window that it hasn't said it has drawn. */
  unacked: number;
  paused: boolean;
  openedAt: number;
  /** What waits for the shell to exit, once its tab is closed. */
  exited?: () => void;
}

/**
 * One window's terminal tabs, each a login shell on a pseudo-terminal. Output goes to the
 * window as it comes; when the window falls behind drawing it, the shell is paused until the
 * window catches up, so a command that floods the tab can't flood the app.
 */
export class TerminalHost {
  private readonly tabs = new Map<string, Tab>();
  /** Shells of closed tabs that are still starting, each done when hung up or gone. */
  private readonly ending = new Set<Promise<void>>();

  constructor(
    private readonly spawn: SpawnPty,
    private readonly send: (message: TerminalMessage) => void,
    private readonly options: TerminalHostOptions,
  ) {}

  handle(command: TerminalCommand): void {
    if (command.type === 'open') {
      this.open(command.tabId, command.cwd, command.cols, command.rows);
      return;
    }
    const tab = this.tabs.get(command.tabId);
    if (!tab) return;
    switch (command.type) {
      case 'input':
        tab.pty.write(command.data);
        return;
      case 'resize':
        tab.pty.resize(command.cols, command.rows);
        return;
      case 'ack':
        tab.unacked = Math.max(0, tab.unacked - command.chars);
        if (tab.paused && tab.unacked < (this.options.lowWater ?? LOW_WATER)) {
          tab.paused = false;
          tab.pty.resume();
        }
        return;
      case 'close':
        this.tabs.delete(command.tabId);
        this.hangUp(tab);
        return;
    }
  }

  /** Ends every shell: the window is gone. Resolves once they have all been hung up. */
  async dispose(): Promise<void> {
    const tabs = [...this.tabs.values()];
    this.tabs.clear();
    for (const tab of tabs) this.hangUp(tab);
    await Promise.all(this.ending);
  }

  /**
   * Hangs a shell up, once it has had time to start. One cut short in its startup files can leave
   * a lock of the user's own tools behind (pyenv's makes every later shell wait a minute).
   */
  private hangUp(tab: Tab): void {
    if (tab.paused) tab.pty.resume();
    const left = tab.openedAt + (this.options.startupMs ?? STARTUP_MS) - Date.now();
    if (left <= 0) {
      tab.pty.kill('SIGHUP');
      return;
    }
    const ended = new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        tab.pty.kill('SIGHUP');
        resolve();
      }, left);
      tab.exited = () => {
        clearTimeout(timer);
        resolve();
      };
    });
    this.ending.add(ended);
    void ended.then(() => this.ending.delete(ended));
  }

  private open(tabId: string, requested: string, cols: number, rows: number): void {
    if (this.tabs.has(tabId)) {
      this.send({ type: 'error', tabId, message: 'That terminal is already open.' });
      return;
    }
    if (this.tabs.size >= MAX_TABS) {
      this.send({
        type: 'error',
        tabId,
        message: `A window keeps at most ${MAX_TABS} terminals open; close one first.`,
      });
      return;
    }
    const { shell, env } = this.options.environment();
    const home = env.HOME ?? '/';
    const cwd = isFolder(requested) ? requested : home;
    let pty: Pty;
    try {
      pty = this.spawn(shell, ['-l'], { name: 'xterm-256color', cwd, cols, rows, env });
    } catch (error) {
      this.send({
        type: 'error',
        tabId,
        message: `Couldn't start ${shell}: ${error instanceof Error ? error.message : String(error)}`,
      });
      return;
    }
    const tab: Tab = { pty, unacked: 0, paused: false, openedAt: Date.now() };
    this.tabs.set(tabId, tab);
    this.send({ type: 'opened', tabId, shell, cwd });
    if (cwd !== requested) {
      this.output(
        tabId,
        tab,
        `${requested} isn't there any more, so this terminal opened in ${home}.\r\n`,
      );
    }
    pty.onData((data) => {
      if (this.tabs.get(tabId) === tab) this.output(tabId, tab, data);
    });
    pty.onExit(({ exitCode, signal }) => {
      tab.exited?.();
      const current = this.tabs.get(tabId);
      // A closed tab's shell is still said to have exited, unless a new tab took its id.
      if (current !== undefined && current !== tab) return;
      this.tabs.delete(tabId);
      this.send({ type: 'exited', tabId, exitCode, signal: signal || null });
    });
  }

  private output(tabId: string, tab: Tab, data: string): void {
    this.send({ type: 'output', tabId, data });
    tab.unacked += data.length;
    if (!tab.paused && tab.unacked > (this.options.highWater ?? HIGH_WATER)) {
      tab.paused = true;
      tab.pty.pause();
    }
  }
}

function isFolder(path: string): boolean {
  if (!isAbsolute(path)) return false;
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

import { randomUUID } from 'node:crypto';
import type { BrowserWindow, MessagePortMain } from 'electron';
import {
  engineToRenderer,
  PROTOCOL_VERSION,
  type EngineMessage,
  type RendererCommand,
} from '../shared/ports/protocol';
import {
  ptyToRenderer,
  type TerminalCommand,
  type TerminalMessage,
} from '../shared/ports/terminal';
import type { SignIn } from '../shared/workspace';
import { APP_NAME, SMOKE_REFUSAL } from '../shared/brand';

/**
 * The smoke run (`--smoke`), which checks a build of the app from the outside: the window opens
 * and hears from the engine, the engine reads Claude Code's sign-in with the bundled binary, a
 * terminal's login shell runs a command through the pty process, and, when asked, one real turn
 * runs in a project folder with every tool call refused. It writes a report and exits on its own:
 * 0 when everything worked, 1 otherwise.
 */

const POLL_MS = 20;
const SMOKE_DEADLINE_MS = 60_000;
const SESSION_DEADLINE_MS = 300_000;
const TERMINAL_TAB = 'smoke-terminal';
/** What the terminal is given; its answer can't be the typed line's own echo. */
const TERMINAL_COMMAND = 'echo MALORPENCODE_$((40+2))\r';
const TERMINAL_ANSWER = 'MALORPENCODE_42';

export interface SmokeRequest {
  /** Where to write the report as JSON; a summary line goes to stdout either way. */
  report: string | null;
  /** A project folder to run one turn in, and the prompt to send. */
  session: { folder: string; prompt: string } | null;
}

export interface SmokeReport {
  ok: boolean;
  /** When main's Node started, in milliseconds since the epoch. */
  startedAt: number;
  /** When the window first had the engine's snapshot, or null if it never did. */
  usableAt: number | null;
  signIn: Pick<SignIn, 'state' | 'detail'> | null;
  /** Whether a terminal's login shell ran a command and exited when its tab closed. */
  terminal: SmokeTerminal | null;
  session: SmokeTurn | null;
  /** How the app was started: by launchd (parent 1) when Finder or `open` started it. */
  launch?: { parentPid: number; claudeVariables: number };
  error: string | null;
}

export interface SmokeTerminal {
  ok: boolean;
  error: string | null;
}

export interface SmokeTurn {
  /** Everything Claude said, its own messages only (no subagents'). */
  reply: string;
  outcome: 'success' | 'interrupted' | 'error' | null;
  /** The tools whose calls weren't refused; the turn may run none. */
  toolsRan: string[];
  model: string | null;
  apiKeySource: string | null;
  claudeCodeVersion: string | null;
  errors: string[];
}

/** What the command line asks of a smoke run; null when it isn't one. */
export function smokeRequest(argv: readonly string[]): SmokeRequest | null {
  if (!argv.includes('--smoke')) return null;
  const value = (name: string) => {
    const prefix = `--${name}=`;
    return argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length) ?? null;
  };
  const folder = value('smoke-session');
  const prompt = value('smoke-prompt');
  if ((folder === null) !== (prompt === null))
    throw new Error('--smoke-session and --smoke-prompt go together.');
  return {
    report: value('smoke-report'),
    session: folder !== null && prompt !== null ? { folder, prompt } : null,
  };
}

/**
 * A smoke run passes when the window was usable, the engine read the sign-in (signed out is an
 * answer; a check that failed isn't), a terminal worked, and the turn, if there was one, succeeded
 * without running a tool.
 */
export function smokePassed(result: {
  usable: boolean;
  signIn: Pick<SignIn, 'state' | 'detail'> | null;
  terminal: SmokeTerminal | null;
  session: Pick<SmokeTurn, 'outcome' | 'toolsRan'> | null;
}): boolean {
  const { usable, signIn, terminal, session } = result;
  const signInRead = signIn?.state === 'signed-in' || signIn?.state === 'signed-out';
  return (
    usable &&
    signInRead &&
    terminal?.ok === true &&
    (session === null || (session.outcome === 'success' && session.toolsRan.length === 0))
  );
}

export function smokeSummary(
  report: Pick<SmokeReport, 'ok' | 'error' | 'startedAt' | 'usableAt' | 'signIn' | 'session'>,
): string {
  if (!report.ok)
    return `${APP_NAME} smoke run: failed. ${report.error ?? 'See the report for what went wrong.'}`;
  const usable =
    report.usableAt === null
      ? ''
      : ` The window was usable ${String(Math.round(report.usableAt - report.startedAt))} ms after start;`;
  const signedIn =
    report.signIn?.state === 'signed-in'
      ? ' Claude Code is signed in.'
      : ' Claude Code is not signed in.';
  const turn = report.session === null ? '' : ' One turn ran, and no tool did.';
  return `${APP_NAME} smoke run: passed.${usable}${signedIn}${turn}`;
}

export interface SmokeContext {
  request: SmokeRequest;
  window: BrowserWindow;
  /** A new line to the engine, spoken the way a window speaks to it. */
  connectEngine: () => MessagePortMain;
  /** A new line to the pty process, the kind each window gets. */
  connectTerminals: () => MessagePortMain;
  /** Where the terminal's shell starts. */
  terminalFolder: string;
  startedAt: number;
  launch: NonNullable<SmokeReport['launch']>;
}

export async function runSmoke({
  request,
  window,
  connectEngine,
  connectTerminals,
  terminalFolder,
  startedAt,
  launch,
}: SmokeContext): Promise<SmokeReport> {
  const deadline =
    Date.now() + (request.session === null ? SMOKE_DEADLINE_MS : SESSION_DEADLINE_MS);
  const report: SmokeReport = {
    ok: false,
    startedAt,
    usableAt: null,
    signIn: null,
    terminal: null,
    session: null,
    launch,
    error: null,
  };
  let engine: EngineLine | null = null;
  let terminals: TerminalLink | null = null;
  try {
    engine = new EngineLine(connectEngine());
    report.usableAt = await whenUsable(window, deadline);
    const signIn = await readSignIn(engine, deadline);
    report.signIn = signIn;
    if (signIn.state === 'unknown')
      throw new Error(`Claude Code's sign-in couldn't be read: ${signIn.detail ?? 'no answer'}`);
    terminals = terminalLine(connectTerminals());
    report.terminal = await checkTerminal(terminals, terminalFolder, deadline);
    if (report.terminal.error !== null) throw new Error(report.terminal.error);
    if (request.session !== null) {
      report.session = await runTurn(engine, request.session, deadline);
      if (report.session.outcome !== 'success')
        throw new Error(
          `The turn ended ${report.session.outcome ?? 'without an outcome'}${report.session.errors.length > 0 ? `: ${report.session.errors.join(' ')}` : '.'}`,
        );
      if (report.session.toolsRan.length > 0)
        throw new Error(
          `The turn ran a tool (${report.session.toolsRan.join(', ')}), and a smoke run allows none.`,
        );
    }
  } catch (error) {
    report.error = error instanceof Error ? error.message : String(error);
  } finally {
    engine?.close();
    terminals?.close();
  }
  report.ok =
    report.error === null &&
    smokePassed({
      usable: report.usableAt !== null,
      signIn: report.signIn,
      terminal: report.terminal,
      session: report.session,
    });
  return report;
}

/** A line to the pty process: the commands a window sends, and the messages it gets. */
export interface TerminalLink {
  send(command: TerminalCommand): void;
  onMessage(listener: (message: TerminalMessage) => void): void;
  close(): void;
}

/** The smoke run's line to the pty process, each message validated as a window's are. */
function terminalLine(port: MessagePortMain): TerminalLink {
  return {
    send: (command) => port.postMessage({ v: PROTOCOL_VERSION, ...command }),
    onMessage: (listener) => {
      port.on('message', ({ data }) => {
        const parsed = ptyToRenderer.safeParse(data);
        if (!parsed.success) return;
        const { v: _version, ...message } = parsed.data;
        listener(message);
      });
      port.start();
    },
    close: () => port.close(),
  };
}

/**
 * Opens a terminal tab, types a command whose answer can't be the typed line's own echo, waits
 * for the answer, closes the tab and waits for the shell to exit.
 */
export async function checkTerminal(
  link: TerminalLink,
  cwd: string,
  deadline: number,
): Promise<SmokeTerminal> {
  let opened = false;
  let exited = false;
  let output = '';
  let failure: string | null = null;
  let wake: (() => void) | null = null;
  link.onMessage((message) => {
    if (message.tabId !== TERMINAL_TAB) return;
    if (message.type === 'opened') opened = true;
    else if (message.type === 'exited') exited = true;
    else if (message.type === 'error') failure = message.message;
    else {
      output += message.data;
      link.send({ type: 'ack', tabId: TERMINAL_TAB, chars: message.data.length });
    }
    wake?.();
  });
  const until = async (done: () => boolean, what: string) => {
    while (!done()) {
      if (failure !== null) throw new Error(`The terminal failed: ${failure}`);
      const left = deadline - Date.now();
      if (left <= 0) throw new Error(what);
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, left);
        wake = () => {
          clearTimeout(timer);
          resolve();
        };
      });
      wake = null;
    }
  };
  try {
    link.send({ type: 'open', tabId: TERMINAL_TAB, cwd, cols: 80, rows: 24 });
    await until(() => opened, "The terminal's shell never started.");
    link.send({ type: 'input', tabId: TERMINAL_TAB, data: TERMINAL_COMMAND });
    await until(
      () => output.includes(TERMINAL_ANSWER),
      `The terminal's shell never printed ${TERMINAL_ANSWER}.`,
    );
    link.send({ type: 'close', tabId: TERMINAL_TAB });
    await until(() => exited, "The terminal's shell didn't exit after its tab closed.");
    return { ok: true, error: null };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/** Waits until the window's page has the engine's snapshot, and says when that was. */
async function whenUsable(window: BrowserWindow, deadline: number): Promise<number> {
  while (Date.now() < deadline) {
    if (window.isDestroyed()) throw new Error('The window closed.');
    const ready: unknown = await window.webContents
      .executeJavaScript('document.querySelector(\'[data-ready="true"]\') !== null', false)
      .catch(() => false);
    if (ready === true) return Date.now();
    await sleep(POLL_MS);
  }
  throw new Error('The window never heard from the engine.');
}

async function readSignIn(
  engine: EngineLine,
  deadline: number,
): Promise<NonNullable<SmokeReport['signIn']>> {
  const from = engine.mark();
  engine.send({ type: 'check-sign-in' });
  const signIn = await engine.waitFor(
    from,
    (m) => (m.type === 'sign-in' && m.signIn.state !== 'checking' ? m.signIn : undefined),
    deadline,
    "Claude Code's sign-in",
  );
  return {
    state: signIn.state,
    ...(signIn.detail !== undefined && { detail: signIn.detail }),
  };
}

/** Runs one turn the way the main page starts one: its message makes the session. */
export async function runTurn(
  engine: EngineLine,
  { folder, prompt }: NonNullable<SmokeRequest['session']>,
  deadline: number,
): Promise<SmokeTurn> {
  const opened = engine.mark();
  engine.send({ type: 'open-project', path: folder });
  const project = await engine.waitFor(
    opened,
    (m) => (m.type === 'workspace' ? m.projects.find((p) => p.path === folder) : undefined),
    deadline,
    'the project to open',
  );
  // This run's data folder is its own, so the agreement is too.
  engine.send({ type: 'update-settings', settings: { warningAccepted: true } });
  const requestId = randomUUID();
  const sent = engine.mark();
  engine.send({ type: 'start-session', requestId, projectId: project.id, text: prompt });
  const sessionId = await engine.waitFor(
    sent,
    (m) => {
      if (m.type === 'session-refused' && m.requestId === requestId) throw new Error(m.reason);
      return m.type === 'session-created' && m.requestId === requestId ? m.sessionId : undefined;
    },
    deadline,
    'the session the message starts',
  );

  const turn: SmokeTurn = {
    reply: '',
    outcome: null,
    toolsRan: [],
    model: null,
    apiKeySource: null,
    claudeCodeVersion: null,
    errors: [],
  };
  const replies: string[] = [];
  const calls = new Map<string, string>();
  let at = sent;
  while (turn.outcome === null) {
    const [events, next] = await engine.waitFor(
      at,
      (m) => {
        // Claude Code never had the message, so no turn will finish.
        if (m.type === 'queue-returned' && m.sessionId === sessionId) {
          throw new Error(turn.errors.join(' ') || 'The message came back unsent.');
        }
        return m.type === 'session-events' && m.sessionId === sessionId ? m.events : undefined;
      },
      deadline,
      'the turn to finish',
      true,
    );
    at = next;
    for (const event of events) {
      if (event.kind === 'permission-request') {
        engine.send({
          type: 'decide-permission',
          sessionId,
          requestId: event.request.requestId,
          decision: { behavior: 'deny', note: SMOKE_REFUSAL },
        });
      } else if (event.kind === 'question-request') {
        engine.send({
          type: 'answer-question',
          sessionId,
          requestId: event.request.requestId,
          answers: null,
        });
      } else if (event.kind === 'session-started') {
        turn.model = event.model;
        turn.apiKeySource = event.apiKeySource;
        turn.claudeCodeVersion = event.claudeCodeVersion;
      } else if (event.kind === 'tool-call') {
        calls.set(event.toolUseId, event.name);
      } else if (event.kind === 'tool-result' && event.content.includes(SMOKE_REFUSAL)) {
        calls.delete(event.toolUseId);
      } else if (event.kind === 'text' && event.parentToolUseId === null) {
        replies.push(event.text);
      } else if (event.kind === 'error') {
        turn.errors.push(event.message);
      } else if (event.kind === 'turn-finished') {
        turn.outcome = event.outcome;
        if (event.message !== undefined) turn.errors.push(event.message);
      }
    }
  }
  turn.reply = replies.join('\n');
  turn.toolsRan = [...calls.values()];
  return turn;
}

/**
 * The smoke run's line to the engine: the same messages a window sends and gets, each one
 * validated. It keeps everything it hears, so a wait can start from any point.
 */
export class EngineLine {
  private readonly heard: EngineMessage[] = [];
  private wake: (() => void) | null = null;

  constructor(private readonly port: MessagePortMain) {
    port.on('message', ({ data }) => {
      const parsed = engineToRenderer.safeParse(data);
      if (!parsed.success) return;
      const { v: _version, ...message } = parsed.data;
      this.heard.push(message);
      this.wake?.();
    });
    port.start();
    this.send({ type: 'hello' });
  }

  send(command: RendererCommand): void {
    this.port.postMessage({ v: PROTOCOL_VERSION, ...command });
  }

  /** Where the next message heard will be. */
  mark(): number {
    return this.heard.length;
  }

  /** The first message heard from `from` on that `pick` finds something in. */
  waitFor<T>(
    from: number,
    pick: (message: EngineMessage) => T | undefined,
    deadline: number,
    what: string,
  ): Promise<T>;
  /** The same, and where to go on looking from. */
  waitFor<T>(
    from: number,
    pick: (message: EngineMessage) => T | undefined,
    deadline: number,
    what: string,
    withNext: true,
  ): Promise<[T, number]>;
  async waitFor<T>(
    from: number,
    pick: (message: EngineMessage) => T | undefined,
    deadline: number,
    what: string,
    withNext = false,
  ): Promise<T | [T, number]> {
    let at = from;
    for (;;) {
      for (; at < this.heard.length; at++) {
        const message = this.heard[at];
        const found = message === undefined ? undefined : pick(message);
        if (found !== undefined) return withNext ? [found, at + 1] : found;
      }
      const left = deadline - Date.now();
      if (left <= 0) throw new Error(`Timed out waiting for ${what}.`);
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, left);
        this.wake = () => {
          clearTimeout(timer);
          resolve();
        };
      });
      this.wake = null;
    }
  }

  close(): void {
    this.port.close();
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

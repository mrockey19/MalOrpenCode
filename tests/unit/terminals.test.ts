import { existsSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tempDir } from '../../scripts/temp-run';
import { spawnNodePty } from '../../src/pty/node-pty';
import { receiveTerminal } from '../../src/pty/receive';
import { shellEnvironment } from '../../src/pty/shell-environment';
import { TerminalHost, type Pty, type SpawnPty } from '../../src/pty/terminals';
import { PROTOCOL_VERSION } from '../../src/shared/ports/protocol';
import type { TerminalMessage } from '../../src/shared/ports/terminal';

describe("a terminal's environment", () => {
  it('starts the login shell from who the user is and a terminal type, and nothing else', () => {
    const { shell, env } = shellEnvironment({
      HOME: '/Users/bar',
      USER: 'bar',
      LOGNAME: 'bar',
      SHELL: '/bin/zsh',
      TMPDIR: '/tmp/bar',
      PATH: '/Users/bar/Development/OpenLort/node_modules/.bin:/usr/bin:/bin',
      CLAUDECODE: '1',
      CLAUDE_CODE_ENTRYPOINT: 'claude-desktop',
      ANTHROPIC_API_KEY: 'sk-nope',
      ELECTRON_RUN_AS_NODE: '1',
      NODE_OPTIONS: '--inspect',
    });
    expect(shell).toBe('/bin/zsh');
    expect(env).toEqual({
      HOME: '/Users/bar',
      USER: 'bar',
      LOGNAME: 'bar',
      SHELL: '/bin/zsh',
      TMPDIR: '/tmp/bar',
      LANG: 'en_US.UTF-8',
      PATH: '/usr/bin:/bin:/usr/sbin:/sbin',
      TERM: 'xterm-256color',
      COLORTERM: 'truecolor',
      TERM_PROGRAM: 'MalOrpenCode',
    });
  });
});

/** A pseudo-terminal that records what it was told and plays what the test says. */
class FakePty implements Pty {
  readonly pid = 4242;
  written: string[] = [];
  size: [number, number];
  paused = false;
  killed: string | null = null;
  private dataListener: (data: string) => void = () => undefined;
  private exitListener: (event: { exitCode: number; signal?: number }) => void = () => undefined;

  constructor(
    readonly shell: string,
    readonly args: string[],
    readonly options: Parameters<SpawnPty>[2],
  ) {
    this.size = [options.cols, options.rows];
  }

  onData(listener: (data: string) => void) {
    this.dataListener = listener;
  }
  onExit(listener: (event: { exitCode: number; signal?: number }) => void) {
    this.exitListener = listener;
  }
  write(data: string) {
    this.written.push(data);
  }
  resize(cols: number, rows: number) {
    this.size = [cols, rows];
  }
  pause() {
    this.paused = true;
  }
  resume() {
    this.paused = false;
  }
  kill(signal?: string) {
    this.killed = signal ?? 'SIGHUP';
  }
  print(data: string) {
    this.dataListener(data);
  }
  exit(exitCode: number, signal?: number) {
    this.exitListener({ exitCode, ...(signal !== undefined && { signal }) });
  }
}

function setup(startupMs = 0) {
  const ptys: FakePty[] = [];
  const spawn: SpawnPty = (shell, args, options) => {
    const pty = new FakePty(shell, args, options);
    ptys.push(pty);
    return pty;
  };
  const messages: TerminalMessage[] = [];
  const host = new TerminalHost(spawn, (m) => messages.push(m), {
    environment: () => ({ shell: '/bin/zsh', env: { HOME: '/Users/bar', TERM: 'xterm-256color' } }),
    highWater: 100,
    lowWater: 20,
    startupMs,
  });
  return { host, ptys, messages };
}

const project = () => realpathSync(tempDir('term'));

describe('terminal tabs', () => {
  it('opens a login shell in the project folder at the tab size', () => {
    const { host, ptys, messages } = setup();
    const cwd = project();
    host.handle({ type: 'open', tabId: 't1', cwd, cols: 80, rows: 24 });

    expect(ptys[0]?.shell).toBe('/bin/zsh');
    expect(ptys[0]?.args).toEqual(['-l']);
    expect(ptys[0]?.options).toMatchObject({ cwd, cols: 80, rows: 24, name: 'xterm-256color' });
    expect(ptys[0]?.options.env).toEqual({ HOME: '/Users/bar', TERM: 'xterm-256color' });
    expect(messages).toEqual([{ type: 'opened', tabId: 't1', shell: '/bin/zsh', cwd }]);
  });

  it('opens in the home folder when the project folder is gone, and says so', () => {
    const { host, ptys, messages } = setup();
    host.handle({ type: 'open', tabId: 't1', cwd: '/no/such/folder', cols: 80, rows: 24 });

    expect(ptys[0]?.options.cwd).toBe('/Users/bar');
    expect(messages).toEqual([
      { type: 'opened', tabId: 't1', shell: '/bin/zsh', cwd: '/Users/bar' },
      {
        type: 'output',
        tabId: 't1',
        data: expect.stringContaining('/no/such/folder') as string,
      },
    ]);
  });

  it('passes keystrokes and sizes to the shell, and its output and exit back', () => {
    const { host, ptys, messages } = setup();
    host.handle({ type: 'open', tabId: 't1', cwd: project(), cols: 80, rows: 24 });
    const pty = ptys[0] as FakePty;

    host.handle({ type: 'input', tabId: 't1', data: 'echo $SHELL\r' });
    host.handle({ type: 'resize', tabId: 't1', cols: 120, rows: 40 });
    pty.print('/bin/zsh\r\n');
    pty.exit(0);

    expect(pty.written).toEqual(['echo $SHELL\r']);
    expect(pty.size).toEqual([120, 40]);
    expect(messages.slice(1)).toEqual([
      { type: 'output', tabId: 't1', data: '/bin/zsh\r\n' },
      { type: 'exited', tabId: 't1', exitCode: 0, signal: null },
    ]);
  });

  it('pauses a shell whose output the tab has not drawn yet, and resumes it as it catches up', () => {
    const { host, ptys } = setup();
    host.handle({ type: 'open', tabId: 't1', cwd: project(), cols: 80, rows: 24 });
    const pty = ptys[0] as FakePty;

    pty.print('x'.repeat(60));
    expect(pty.paused).toBe(false);
    pty.print('x'.repeat(60));
    expect(pty.paused).toBe(true);

    host.handle({ type: 'ack', tabId: 't1', chars: 60 });
    expect(pty.paused).toBe(true);
    host.handle({ type: 'ack', tabId: 't1', chars: 50 });
    expect(pty.paused).toBe(false);
  });

  it('ends the shell when its tab closes, and every shell when the window goes', () => {
    const { host, ptys } = setup();
    host.handle({ type: 'open', tabId: 't1', cwd: project(), cols: 80, rows: 24 });
    host.handle({ type: 'open', tabId: 't2', cwd: project(), cols: 80, rows: 24 });
    host.handle({ type: 'open', tabId: 't3', cwd: project(), cols: 80, rows: 24 });

    host.handle({ type: 'close', tabId: 't1' });
    expect(ptys.map((p) => p.killed)).toEqual(['SIGHUP', null, null]);
    void host.dispose();
    expect(ptys.map((p) => p.killed)).toEqual(['SIGHUP', 'SIGHUP', 'SIGHUP']);
  });

  it("says when a closed tab's shell has exited, and drops its output", () => {
    const { host, ptys, messages } = setup();
    host.handle({ type: 'open', tabId: 't1', cwd: project(), cols: 80, rows: 24 });
    host.handle({ type: 'close', tabId: 't1' });
    ptys[0]?.print('logout');
    ptys[0]?.exit(0, 1);
    expect(messages.slice(1)).toEqual([{ type: 'exited', tabId: 't1', exitCode: 0, signal: 1 }]);
  });

  it("keeps a closed tab's exit away from a new tab under its id", () => {
    const { host, ptys, messages } = setup();
    const cwd = project();
    host.handle({ type: 'open', tabId: 't1', cwd, cols: 80, rows: 24 });
    host.handle({ type: 'close', tabId: 't1' });
    host.handle({ type: 'open', tabId: 't1', cwd, cols: 80, rows: 24 });
    ptys[0]?.exit(0, 1);
    expect(messages.filter((m) => m.type === 'exited')).toEqual([]);
    host.handle({ type: 'input', tabId: 't1', data: 'ls\r' });
    expect(ptys[1]?.written).toEqual(['ls\r']);
  });

  it('refuses a second shell under a tab id already open', () => {
    const { host, ptys, messages } = setup();
    const cwd = project();
    host.handle({ type: 'open', tabId: 't1', cwd, cols: 80, rows: 24 });
    host.handle({ type: 'open', tabId: 't1', cwd, cols: 80, rows: 24 });

    expect(ptys).toHaveLength(1);
    expect(messages.at(-1)).toEqual({
      type: 'error',
      tabId: 't1',
      message: 'That terminal is already open.',
    });
  });
});

describe('a shell closed while it is still starting', () => {
  afterEach(() => vi.useRealTimers());

  const open = (host: TerminalHost, tabId: string) =>
    host.handle({ type: 'open', tabId, cwd: project(), cols: 80, rows: 24 });

  it('is hung up only once it has had time to run its startup files', () => {
    vi.useFakeTimers();
    const { host, ptys } = setup(3_000);
    open(host, 't1');
    vi.advanceTimersByTime(1_000);
    host.handle({ type: 'close', tabId: 't1' });
    vi.advanceTimersByTime(1_999);
    expect(ptys[0]?.killed).toBeNull();
    vi.advanceTimersByTime(1);
    expect(ptys[0]?.killed).toBe('SIGHUP');

    open(host, 't2');
    vi.advanceTimersByTime(3_000);
    host.handle({ type: 'close', tabId: 't2' });
    expect(ptys[1]?.killed).toBe('SIGHUP');
  });

  it('is let run on when it was paused, and left alone once it has exited', () => {
    vi.useFakeTimers();
    const { host, ptys } = setup(3_000);
    open(host, 't1');
    ptys[0]?.print('x'.repeat(200));
    expect(ptys[0]?.paused).toBe(true);
    host.handle({ type: 'close', tabId: 't1' });
    expect(ptys[0]?.paused).toBe(false);
    ptys[0]?.exit(0);
    vi.advanceTimersByTime(10_000);
    expect(ptys[0]?.killed).toBeNull();
  });

  it('holds up the end of the window until it is hung up', async () => {
    vi.useFakeTimers();
    const { host, ptys } = setup(3_000);
    open(host, 't1');
    open(host, 't2');
    open(host, 't3');
    host.handle({ type: 'close', tabId: 't1' });
    ptys[1]?.exit(0);
    let done = false;
    void host.dispose().then(() => (done = true));
    await vi.advanceTimersByTimeAsync(2_999);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toBe(true);
    expect(ptys.map((p) => p.killed)).toEqual(['SIGHUP', null, 'SIGHUP']);
    await setup().host.dispose();
  });
});

describe('a real pseudo-terminal', () => {
  it('finishes its startup files when its tab closes at once', async () => {
    const home = project();
    const started = join(home, 'started');
    writeFileSync(join(home, '.profile'), ': > ~/started; sleep 0.3; : > ~/finished\n');
    const messages: TerminalMessage[] = [];
    const host = new TerminalHost(spawnNodePty, (m) => messages.push(m), {
      environment: () => ({
        shell: '/bin/sh',
        env: { HOME: home, PATH: '/usr/bin:/bin', TERM: 'xterm-256color', LANG: 'en_US.UTF-8' },
      }),
      startupMs: 1_500,
    });
    host.handle({ type: 'open', tabId: 't1', cwd: home, cols: 80, rows: 24 });
    await expect.poll(() => existsSync(started), { timeout: 10_000, interval: 10 }).toBe(true);
    host.handle({ type: 'close', tabId: 't1' });
    await expect
      .poll(() => messages.some((m) => m.type === 'exited'), { timeout: 10_000 })
      .toBe(true);
    expect(existsSync(join(home, 'finished'))).toBe(true);
  });

  it('runs a login shell that answers a command and exits', async () => {
    const home = project();
    const messages: TerminalMessage[] = [];
    const host = new TerminalHost(spawnNodePty, (m) => messages.push(m), {
      environment: () => ({
        shell: '/bin/sh',
        env: { HOME: home, PATH: '/usr/bin:/bin', TERM: 'xterm-256color', LANG: 'en_US.UTF-8' },
      }),
    });
    const output = () => messages.flatMap((m) => (m.type === 'output' ? [m.data] : [])).join('');

    host.handle({ type: 'open', tabId: 't1', cwd: home, cols: 80, rows: 24 });
    host.handle({ type: 'input', tabId: 't1', data: 'echo $((6 * 7)) && pwd\r' });
    await expect.poll(output, { timeout: 10_000 }).toMatch(new RegExp(`42\\r\\n${home}`));

    host.handle({ type: 'input', tabId: 't1', data: 'exit 3\r' });
    await expect
      .poll(() => messages.find((m) => m.type === 'exited'), { timeout: 10_000 })
      .toEqual({ type: 'exited', tabId: 't1', exitCode: 3, signal: null });
  });
});

describe("the pty process's door for window messages", () => {
  it('takes a well-formed command and answers anything else with an error', () => {
    const { host, ptys, messages } = setup();
    const cwd = project();
    receiveTerminal(
      { v: PROTOCOL_VERSION, type: 'open', tabId: 't1', cwd, cols: 80, rows: 24 },
      host,
      (m) => messages.push(m),
    );
    receiveTerminal(
      { v: PROTOCOL_VERSION, type: 'open', tabId: 't2', cwd, cols: 0, rows: 24 },
      host,
      (m) => messages.push(m),
    );
    receiveTerminal({ v: PROTOCOL_VERSION + 1, type: 'close', tabId: 't1' }, host, (m) =>
      messages.push(m),
    );

    expect(ptys).toHaveLength(1);
    expect(messages.slice(1)).toEqual([
      {
        type: 'error',
        tabId: null,
        message: expect.stringMatching(/^The terminal couldn't take/) as string,
      },
      {
        type: 'error',
        tabId: null,
        message: expect.stringMatching(/^The terminal couldn't take/) as string,
      },
    ]);
  });
});

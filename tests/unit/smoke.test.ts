import { realpathSync } from 'node:fs';
import type { MessagePortMain } from 'electron';
import { describe, expect, it } from 'vitest';
import { tempDir } from '../../scripts/temp-run';
import {
  checkTerminal,
  EngineLine,
  runTurn,
  smokePassed,
  smokeRequest,
  smokeSummary,
  type TerminalLink,
} from '../../src/main/smoke';
import { spawnNodePty } from '../../src/pty/node-pty';
import { TerminalHost } from '../../src/pty/terminals';
import {
  PROTOCOL_VERSION,
  type EngineMessage,
  type RendererCommand,
} from '../../src/shared/ports/protocol';
import type { TerminalCommand, TerminalMessage } from '../../src/shared/ports/terminal';
import type { Project } from '../../src/shared/workspace';

describe('the smoke run asked for on the command line', () => {
  it('is off unless --smoke is given', () => {
    expect(smokeRequest(['/Applications/MalOrpenCode.app/Contents/MacOS/MalOrpenCode'])).toBeNull();
  });

  it('writes its report where --smoke-report says, and runs no turn by default', () => {
    expect(smokeRequest(['app', '--smoke', '--smoke-report=/tmp/report.json'])).toEqual({
      report: '/tmp/report.json',
      session: null,
    });
  });

  it('runs one turn when given a project folder and a prompt, together', () => {
    expect(
      smokeRequest(['app', '--smoke', '--smoke-session=/tmp/bar', '--smoke-prompt=Say hi, pal']),
    ).toEqual({
      report: null,
      session: { folder: '/tmp/bar', prompt: 'Say hi, pal' },
    });
    expect(() => smokeRequest(['app', '--smoke', '--smoke-session=/tmp/bar'])).toThrow(/together/);
    expect(() => smokeRequest(['app', '--smoke', '--smoke-prompt=hi'])).toThrow(/together/);
  });

  it('says in one line whether it passed and why not', () => {
    expect(
      smokeSummary({
        ok: true,
        startedAt: 1_000,
        usableAt: 1_850,
        signIn: { state: 'signed-in' },
        session: null,
        error: null,
      }),
    ).toBe(
      'MalÖrpenCode smoke run: passed. The window was usable 850 ms after start; Claude Code is signed in.',
    );
    expect(
      smokeSummary({
        ok: false,
        startedAt: 1_000,
        usableAt: null,
        signIn: null,
        session: null,
        error: 'The window never heard from the engine.',
      }),
    ).toBe('MalÖrpenCode smoke run: failed. The window never heard from the engine.');
  });

  it('passes when the window was usable, the engine read the sign-in, a terminal worked, and any turn succeeded', () => {
    const base = {
      usable: true,
      signIn: { state: 'signed-in' as const },
      session: null,
      terminal: { ok: true, error: null },
    };
    expect(smokePassed({ ...base, terminal: null })).toBe(false);
    expect(smokePassed({ ...base, terminal: { ok: false, error: 'no shell' } })).toBe(false);
    expect(smokePassed(base)).toBe(true);
    expect(smokePassed({ ...base, signIn: { state: 'signed-out' as const } })).toBe(true);
    expect(smokePassed({ ...base, usable: false })).toBe(false);
    expect(smokePassed({ ...base, signIn: { state: 'unknown', detail: 'spawn ENOENT' } })).toBe(
      false,
    );
    expect(smokePassed({ ...base, signIn: null })).toBe(false);
    expect(smokePassed({ ...base, session: { outcome: 'success', toolsRan: [] } })).toBe(true);
    expect(smokePassed({ ...base, session: { outcome: 'error', toolsRan: [] } })).toBe(false);
    expect(smokePassed({ ...base, session: { outcome: null, toolsRan: [] } })).toBe(false);
    expect(smokePassed({ ...base, session: { outcome: 'success', toolsRan: ['Bash'] } })).toBe(
      false,
    );
  });
});

/** A line to a terminal host in this process, the way main's line reaches the pty process. */
function linkTo(host: (send: (message: TerminalMessage) => void) => TerminalHost): {
  link: TerminalLink;
  sent: TerminalCommand[];
} {
  const listeners: ((message: TerminalMessage) => void)[] = [];
  const sent: TerminalCommand[] = [];
  const terminals = host((message) => {
    for (const listener of listeners) listener(message);
  });
  return {
    sent,
    link: {
      send: (command) => {
        sent.push(command);
        terminals.handle(command);
      },
      onMessage: (listener) => listeners.push(listener),
      close: () => {
        void terminals.dispose();
      },
    },
  };
}

describe("the smoke run's terminal", () => {
  const folder = () => realpathSync(tempDir('smoke-term'));

  it('runs a command in a login shell, sees its answer, and sees the shell exit when the tab closes', async () => {
    const home = folder();
    const { link, sent } = linkTo(
      (send) =>
        new TerminalHost(spawnNodePty, send, {
          environment: () => ({
            shell: '/bin/sh',
            env: { HOME: home, PATH: '/usr/bin:/bin', TERM: 'xterm-256color', LANG: 'en_US.UTF-8' },
          }),
        }),
    );
    expect(await checkTerminal(link, home, Date.now() + 20_000)).toEqual({ ok: true, error: null });
    expect(sent.map((c) => c.type)).toContain('close');
    expect(sent.find((c) => c.type === 'input')).toMatchObject({
      data: 'echo MALORPENCODE_$((40+2))\r',
    });
  });

  it('fails when the shell only echoes what was typed', async () => {
    const listeners: ((message: TerminalMessage) => void)[] = [];
    const link: TerminalLink = {
      send: (command) => {
        const reply = (message: TerminalMessage) => {
          for (const listener of listeners) listener(message);
        };
        if (command.type === 'open')
          reply({ type: 'opened', tabId: command.tabId, shell: 'sh', cwd: '/' });
        if (command.type === 'input')
          reply({ type: 'output', tabId: command.tabId, data: command.data });
      },
      onMessage: (listener) => listeners.push(listener),
      close: () => undefined,
    };
    const result = await checkTerminal(link, '/', Date.now() + 300);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/MALORPENCODE_42/);
  });

  it("fails when the pty process can't start a shell", async () => {
    const listeners: ((message: TerminalMessage) => void)[] = [];
    const link: TerminalLink = {
      send: (command) => {
        if (command.type === 'open') {
          for (const listener of listeners) {
            listener({ type: 'error', tabId: command.tabId, message: "Couldn't start /bin/nope" });
          }
        }
      },
      onMessage: (listener) => listeners.push(listener),
      close: () => undefined,
    };
    expect(await checkTerminal(link, '/', Date.now() + 1_000)).toEqual({
      ok: false,
      error: "The terminal failed: Couldn't start /bin/nope",
    });
  });
});

type StartSession = Extract<RendererCommand, { type: 'start-session' }>;

/** An engine that opens the project and answers its first message with what `answer` says. */
function engineThat(answer: (first: StartSession) => EngineMessage[]) {
  const asked: RendererCommand[] = [];
  let hear: (event: { data: unknown }) => void = () => undefined;
  const say = (message: EngineMessage) => hear({ data: { v: PROTOCOL_VERSION, ...message } });
  const port = {
    on: (_event: 'message', listener: typeof hear) => (hear = listener),
    start: () => undefined,
    close: () => undefined,
    postMessage: (command: RendererCommand) => {
      asked.push(command);
      if (command.type === 'open-project') {
        say({ type: 'workspace', projects: [project(command.path)], sessions: [] });
      }
      if (command.type === 'start-session') answer(command).forEach(say);
    },
  };
  return { asked, line: new EngineLine(port as unknown as MessagePortMain) };
}

const project = (path: string): Project => ({
  id: 'the-bar',
  path,
  name: 'bar',
  kind: 'folder',
  openedAt: 0,
  removed: false,
  designatedDriver: false,
  pranksHeld: false,
  inSoberFolder: false,
  roastName: null,
  roastNamedAt: null,
});

const created = (requestId: string, sessionId: string): EngineMessage => ({
  type: 'session-created',
  requestId,
  sessionId,
  messageId: 'the-message',
});

const finished = (sessionId: string, reply: string): EngineMessage => ({
  type: 'session-events',
  sessionId,
  events: [
    { kind: 'text', itemId: 't', parentToolUseId: null, text: reply },
    { kind: 'turn-finished', outcome: 'success', durationMs: 1, costUsd: 0 },
  ],
});

describe("the smoke run's turn", () => {
  const turn = { folder: '/tmp/bar', prompt: 'Say hi, pal' };

  it('starts as the main page starts one, in the session its request is answered with', async () => {
    const { asked, line } = engineThat(({ requestId }) => [
      created('another-request', 'another-session'),
      created(requestId, 'its-session'),
      finished('another-session', 'Not this one'),
      finished('its-session', 'Hi, pal'),
    ]);
    expect(await runTurn(line, turn, Date.now() + 1_000)).toMatchObject({
      outcome: 'success',
      reply: 'Hi, pal',
    });
    expect(asked).toContainEqual(
      expect.objectContaining({ type: 'start-session', projectId: 'the-bar', text: 'Say hi, pal' }),
    );
    expect(asked.map(({ type }) => type)).not.toContain('new-session');
    expect(asked.map(({ type }) => type)).not.toContain('send');
  });

  it('fails when no session comes up under its request', async () => {
    const { line } = engineThat(() => [
      created('another-request', 'its-session'),
      finished('its-session', 'Hi, pal'),
    ]);
    await expect(runTurn(line, turn, Date.now() + 300)).rejects.toThrow(/session/);
  });

  it('fails with the reason, at once, when Claude Code dies before the turn', async () => {
    const { line } = engineThat(({ requestId }) => [
      created(requestId, 'its-session'),
      {
        type: 'session-events',
        sessionId: 'its-session',
        events: [{ kind: 'error', message: "Claude Code couldn't start." }],
      },
      {
        type: 'queue-returned',
        sessionId: 'its-session',
        messages: [{ id: 'the-message', text: turn.prompt, images: [] }],
      },
    ]);
    await expect(runTurn(line, turn, Date.now() + 1_000)).rejects.toThrow(
      "Claude Code couldn't start.",
    );
  });

  it('fails with the reason when the session is refused', async () => {
    const { line } = engineThat(({ requestId }) => [
      { type: 'session-refused', requestId, reason: 'No room at the bar.' },
    ]);
    await expect(runTurn(line, turn, Date.now() + 1_000)).rejects.toThrow('No room at the bar.');
  });
});

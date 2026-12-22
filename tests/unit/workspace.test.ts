import {
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { tempDir } from '../../scripts/temp-run';
import { ScriptedEngine } from '../../src/engine/claude/scripted/scripted-engine';
import { Store } from '../../src/engine/store/store';
import { Workspace, type WorkspaceOptions } from '../../src/engine/workspace/workspace';
import { memorySettings, SettingsFile } from '../../src/engine/workspace/settings-file';
import type { Engine, EngineHost, Run } from '../../src/engine/claude/engine';
import { Channel } from '../../src/engine/claude/channel';
import type { EngineMessage } from '../../src/shared/ports/protocol';
import type { TranscriptEvent } from '../../src/shared/transcript';
import { promptOf, scenarios } from '../fixtures/scenarios';

import {
  Client,
  finishedTurns,
  reads,
  runTurn,
  settingsWith,
  setup,
  tmp,
} from './workspace-harness';

const PROJECT = '/tmp/openlort-fixture';

/** A run that does nothing but what `send` says, for runs that die. */
function stubRun(sessionId: string, events: Channel<TranscriptEvent>, send: () => void): Run {
  return {
    sessionId,
    events,
    send,
    interrupt: () => Promise.resolve(),
    setModel: () => Promise.resolve(),
    setEffort: () => Promise.resolve(),
    setPermissionMode: () => Promise.resolve(),
    rewindFiles: () =>
      Promise.resolve({ canRewind: false, filesChanged: [], insertions: 0, deletions: 0 }),
    mcpStatus: () => Promise.resolve([]),
    planUsage: () => Promise.resolve(null),
    close: () => Promise.resolve(),
  };
}

async function newSession(workspace: Workspace, client: Client) {
  await workspace.handle({ type: 'open-project', path: PROJECT });
  const project = client.latest('workspace')?.projects[0];
  if (!project) throw new Error('no project');
  await workspace.handle({ type: 'new-session', projectId: project.id });
  const made = client.latest('session-view');
  if (!made) throw new Error('no session');
  return made.view.sessionId;
}

/** One shot from passing out. */
const nearlyOut = (extra: WorkspaceOptions = {}): WorkspaceOptions => ({
  ...extra,
  bar: { tickMs: 0, testing: { startTab: { level: 11 }, napMs: 60_000 } },
});

const turnEnds = (events: TranscriptEvent[]) => events.filter((e) => e.kind === 'turn-finished');

describe('the workspace', () => {
  it('opens a project, starts a session and runs a turn', async () => {
    const { workspace, client } = setup();
    const id = await newSession(workspace, client);
    await workspace.handle({ type: 'send', sessionId: id, text: promptOf(scenarios.plainReply) });
    await client.until(() => finishedTurns(client.events(id)) === 1, 'the turn to end');

    expect(client.events(id).some((e) => e.kind === 'text' && /welcome/i.test(e.text))).toBe(true);
    expect(client.latest('workspace')?.sessions[0]?.title).toMatch(/^Pour me a first round/);
    expect(client.views.get(id)?.working).toBe(false);
  });

  it('waits for the approval card in a mode that asks, and runs the command once it is allowed', async () => {
    const { workspace, client } = setup(undefined, undefined, undefined, {
      settings: settingsWith({ showModePicker: true }),
    });
    const id = await newSession(workspace, client);
    await workspace.handle({ type: 'set-permission-mode', sessionId: id, mode: 'default' });
    await workspace.handle({
      type: 'send',
      sessionId: id,
      text: promptOf(scenarios.bashPermission),
    });
    await client.until(
      () => client.events(id).some((e) => e.kind === 'permission-request'),
      'the approval card',
    );
    const card = client.events(id).find((e) => e.kind === 'permission-request');
    if (card?.kind !== 'permission-request') throw new Error('no card');
    expect(finishedTurns(client.events(id))).toBe(0);

    await workspace.handle({
      type: 'decide-permission',
      sessionId: id,
      requestId: card.request.requestId,
      decision: { behavior: 'allow-once' },
    });
    await client.until(() => finishedTurns(client.events(id)) === 1, 'the turn to end');
    const output = client.events(id).find((e) => e.kind === 'tool-result');
    expect(output?.kind === 'tool-result' && output.content).toContain('one Malört, neat');
  });

  it('runs every session without asking, whatever mode it was stored with', async () => {
    const dirs = { store: tmp(), claude: tmp() };
    const asking = setup(dirs, undefined, undefined, {
      settings: settingsWith({ showModePicker: true }),
    });
    const id = await newSession(asking.workspace, asking.client);
    expect(asking.client.latest('workspace')?.sessions[0]?.permissionMode).toBe(
      'bypassPermissions',
    );
    await asking.workspace.handle({ type: 'set-permission-mode', sessionId: id, mode: 'plan' });
    await asking.workspace.shutdown();

    const modes: string[] = [];
    const { workspace, client } = setup(dirs, undefined, (engine) => ({
      ...reads(engine),
      open: (spec, host) => {
        modes.push(spec.permissionMode);
        return engine.open(spec, host);
      },
    }));
    await workspace.handle({
      type: 'send',
      sessionId: id,
      text: promptOf(scenarios.bashPermission),
    });
    await client.until(() => finishedTurns(client.events(id)) === 1, 'the turn to end');
    expect(modes).toEqual(['bypassPermissions']);
    expect(client.events(id).some((e) => e.kind === 'permission-request')).toBe(false);
    expect(client.events(id).find((e) => e.kind === 'tool-result')).toMatchObject({
      isError: false,
      content: expect.stringContaining('one Malört, neat') as string,
    });
    await expect(
      workspace.handle({ type: 'set-permission-mode', sessionId: id, mode: 'plan' }),
    ).rejects.toThrow(/without asking/);
  });

  it('passes question answers to Claude', async () => {
    const { workspace, client } = setup();
    const id = await newSession(workspace, client);
    await workspace.handle({ type: 'send', sessionId: id, text: promptOf(scenarios.askQuestion) });
    await client.until(
      () => client.events(id).some((e) => e.kind === 'question-request'),
      'the question card',
    );
    const card = client.events(id).find((e) => e.kind === 'question-request');
    if (card?.kind !== 'question-request') throw new Error('no card');
    const question = card.request.questions[0]?.question ?? '';
    await workspace.handle({
      type: 'answer-question',
      sessionId: id,
      requestId: card.request.requestId,
      answers: { [question]: 'Shot glass' },
    });
    await client.until(() => finishedTurns(client.events(id)) === 1, 'the turn to end');
    expect(client.events(id)).toContainEqual(
      expect.objectContaining({ kind: 'question-resolved', answers: { [question]: 'Shot glass' } }),
    );
  });

  it('queues messages sent while Claude works and sends them in order', async () => {
    const { workspace, client } = setup();
    const id = await newSession(workspace, client);
    await workspace.handle({
      type: 'send',
      sessionId: id,
      text: promptOf(scenarios.askQuestion),
    });
    await workspace.handle({ type: 'send', sessionId: id, text: promptOf(scenarios.plainReply) });
    expect(client.views.get(id)?.queued.map((q) => q.text)).toEqual([
      promptOf(scenarios.plainReply),
    ]);

    await client.until(
      () => client.events(id).some((e) => e.kind === 'question-request'),
      'the question',
    );
    const card = client.events(id).find((e) => e.kind === 'question-request');
    if (card?.kind !== 'question-request') throw new Error('no card');
    await workspace.handle({
      type: 'answer-question',
      sessionId: id,
      requestId: card.request.requestId,
      answers: null,
    });
    await client.until(() => finishedTurns(client.events(id)) === 2, 'both turns to end');
    const prompts = client.events(id).flatMap((e) => (e.kind === 'user-turn' ? [e.text] : []));
    expect(prompts).toEqual([promptOf(scenarios.askQuestion), promptOf(scenarios.plainReply)]);
    expect(client.views.get(id)?.queued).toEqual([]);
  });

  it('stops a turn, and an open card with it', async () => {
    const { workspace, client } = setup();
    const id = await newSession(workspace, client);
    await workspace.handle({
      type: 'send',
      sessionId: id,
      text: promptOf(scenarios.askQuestion),
    });
    await client.until(
      () => client.events(id).some((e) => e.kind === 'question-request'),
      'the question',
    );
    await workspace.handle({ type: 'stop', sessionId: id });
    await client.until(() => finishedTurns(client.events(id)) === 1, 'the turn to end');

    const finished = client.events(id).find((e) => e.kind === 'turn-finished');
    expect(finished?.kind === 'turn-finished' && finished.outcome).toBe('interrupted');
    expect(client.events(id).some((e) => e.kind === 'question-resolved')).toBe(true);
    expect(client.views.get(id)?.working).toBe(false);
  });

  it('brings projects, sessions and transcripts back after a restart', async () => {
    const first = setup();
    const id = await newSession(first.workspace, first.client);
    await first.workspace.handle({
      type: 'send',
      sessionId: id,
      text: promptOf(scenarios.plainReply),
    });
    await first.client.until(() => finishedTurns(first.client.events(id)) === 1, 'the turn');
    await first.workspace.shutdown();

    const second = setup(first.dirs);
    const snapshot = second.client.latest('snapshot');
    expect(snapshot?.projects.map((p) => p.path)).toEqual([PROJECT]);
    expect(snapshot?.sessions.map((s) => s.id)).toEqual([id]);
    await second.workspace.handle({ type: 'select-session', sessionId: id });
    const kinds = second.client.events(id).map((e) => e.kind);
    expect(kinds).toEqual(['user-turn', 'bar', 'text', 'usage', 'turn-finished']);
  });

  it("tags a session as MalÖrpenCode's even when its first turn never finished", async () => {
    const first = setup();
    const id = await newSession(first.workspace, first.client);
    await first.workspace.handle({
      type: 'send',
      sessionId: id,
      text: promptOf(scenarios.askQuestion),
    });
    await first.client.until(
      () => first.client.events(id).some((e) => e.kind === 'question-request'),
      'the question',
    );
    await first.workspace.shutdown();

    const second = setup(first.dirs);
    await second.workspace.handle({
      type: 'send',
      sessionId: id,
      text: promptOf(scenarios.plainReply),
    });
    // The stopped first turn is already in the reloaded transcript, so its reply ends the second.
    await second.client.until(() => finishedTurns(second.client.events(id)) === 2, 'the reply');
    const [listed] = await second.engine.listSessions(PROJECT);
    expect(listed?.tag).toBe('openlort');
  });

  it('removes the queued message the user picked, even as the queue moves', async () => {
    const { workspace, client } = setup();
    const id = await newSession(workspace, client);
    await workspace.handle({
      type: 'send',
      sessionId: id,
      text: promptOf(scenarios.askQuestion),
    });
    await workspace.handle({ type: 'send', sessionId: id, text: 'first queued' });
    await workspace.handle({ type: 'send', sessionId: id, text: 'second queued' });
    const second = client.views.get(id)?.queued[1];
    if (!second) throw new Error('nothing queued');
    await workspace.handle({ type: 'unqueue', sessionId: id, queuedId: second.id });
    expect(client.views.get(id)?.queued.map((q) => q.text)).toEqual(['first queued']);
    await workspace.handle({ type: 'unqueue', sessionId: id, queuedId: second.id });
    expect(client.views.get(id)?.queued.map((q) => q.text)).toEqual(['first queued']);
  });

  it('hands queued messages back instead of sending them when the user stops', async () => {
    const { workspace, client } = setup();
    const id = await newSession(workspace, client);
    await workspace.handle({
      type: 'send',
      sessionId: id,
      text: promptOf(scenarios.askQuestion),
    });
    await workspace.handle({ type: 'send', sessionId: id, text: 'later, please' });
    await client.until(
      () => client.events(id).some((e) => e.kind === 'question-request'),
      'the question',
    );
    await workspace.handle({ type: 'stop', sessionId: id });
    await client.until(() => finishedTurns(client.events(id)) === 1, 'the turn to end');
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(client.events(id).filter((e) => e.kind === 'user-turn')).toHaveLength(1);
    expect(client.views.get(id)?.queued).toEqual([]);
    expect(client.latest('queue-returned')).toMatchObject({
      sessionId: id,
      messages: [{ text: 'later, please', images: [] }],
    });
  });

  it('keeps the queue when Claude Code stops unexpectedly, and sends it on a fresh run', async () => {
    let opens = 0;
    const crashFirstRun = (engine: Engine): Engine => ({
      ...reads(engine),
      open: (spec, host) => {
        opens += 1;
        if (opens > 1) return engine.open(spec, host);
        const events = new Channel<TranscriptEvent>();
        return stubRun(spec.sessionId, events, () => setTimeout(() => events.close(), 20));
      },
    });
    const { workspace, client } = setup(undefined, undefined, crashFirstRun);
    const id = await newSession(workspace, client);
    await workspace.handle({ type: 'send', sessionId: id, text: 'this run dies' });
    await workspace.handle({ type: 'send', sessionId: id, text: promptOf(scenarios.plainReply) });
    await client.until(() => finishedTurns(client.events(id)) === 1, 'the queued turn');

    expect(opens).toBe(2);
    expect(client.events(id).some((e) => e.kind === 'error')).toBe(true);
    expect(client.events(id).some((e) => e.kind === 'text' && /welcome/i.test(e.text))).toBe(true);
  });

  it('hands the queue back when a fresh run dies too, instead of using it up', async () => {
    let opens = 0;
    const alwaysCrashing = (engine: Engine): Engine => ({
      ...reads(engine),
      open: (spec) => {
        opens += 1;
        const events = new Channel<TranscriptEvent>();
        return stubRun(spec.sessionId, events, () => setTimeout(() => events.close(), 10));
      },
    });
    const { workspace, client } = setup(undefined, undefined, alwaysCrashing);
    const id = await newSession(workspace, client);
    await workspace.handle({ type: 'send', sessionId: id, text: 'dies' });
    for (const text of ['one', 'two', 'three']) {
      await workspace.handle({ type: 'send', sessionId: id, text });
    }
    await client.until(() => client.latest('queue-returned') !== undefined, 'the queue back');
    expect(opens).toBe(2);
    expect(client.latest('queue-returned')?.messages.map((m) => m.text)).toEqual(['two', 'three']);
    expect(client.views.get(id)?.queued).toEqual([]);
  });

  it('opens one run when two messages arrive before a session has loaded', async () => {
    const first = setup();
    const id = await newSession(first.workspace, first.client);
    await first.workspace.shutdown();

    let opens = 0;
    const slowAndCounted = (engine: Engine): Engine => ({
      ...reads(engine),
      open: (spec, host) => {
        opens += 1;
        return engine.open(spec, host);
      },
      transcript: async (sid, dir) => {
        await new Promise((resolve) => setTimeout(resolve, 50));
        return engine.transcript(sid, dir);
      },
    });
    const second = setup(first.dirs, undefined, slowAndCounted);
    await Promise.all([
      second.workspace.handle({
        type: 'send',
        sessionId: id,
        text: promptOf(scenarios.plainReply),
      }),
      second.workspace.handle({
        type: 'send',
        sessionId: id,
        text: promptOf(scenarios.plainReply),
      }),
    ]);
    await second.client.until(() => finishedTurns(second.client.events(id)) === 2, 'both turns');
    expect(opens).toBe(1);
  });

  it.each([
    ['signed out', { loggedIn: false }, { state: 'signed-out' }],
    ['signed in, without a plan', { loggedIn: true }, { state: 'signed-in' }],
    [
      'signed in on a plan',
      { loggedIn: true, subscriptionType: 'max' },
      { state: 'signed-in', plan: 'max' },
    ],
    [
      'a check that failed to answer',
      { loggedIn: false, error: 'spawn ENOENT' },
      { state: 'unknown', detail: 'spawn ENOENT' },
    ],
  ])('reports how Claude Code is signed in: %s', async (_name, auth, says) => {
    const { workspace, client } = setup(undefined, auth);
    await workspace.handle({ type: 'check-sign-in' });
    expect(client.latest('sign-in')?.signIn).toEqual({ command: 'claude auth login', ...says });
  });

  it('sends nothing to Claude until the warning is accepted', async () => {
    const { workspace, client } = setup(undefined, undefined, undefined, {
      settings: memorySettings(),
    });
    await workspace.handle({ type: 'open-project', path: PROJECT });
    const projectId = client.latest('workspace')?.projects[0]?.id ?? '';
    await workspace.handle({ type: 'new-session', projectId });
    const sessionId = client.latest('session-view')?.view.sessionId ?? '';
    const send = () =>
      workspace.handle({ type: 'send', sessionId, text: promptOf(scenarios.plainReply) });

    await expect(send()).rejects.toThrow(/first screen/);
    expect(client.events(sessionId)).toEqual([]);

    await workspace.handle({ type: 'update-settings', settings: { warningAccepted: true } });
    await send();
    await client.until(() => finishedTurns(client.events(sessionId)) === 1, 'the turn');
  });

  it('stops him, and sends nothing that waits, once the agreement is taken back', async () => {
    const { workspace, client } = setup(undefined, undefined, undefined, {
      settings: settingsWith({ maxWorkingSessions: 1 }),
    });
    const working = await newSession(workspace, client);
    const waiting = await newSession(workspace, client);
    const send = (sessionId: string, text: string) =>
      workspace.handle({ type: 'send', sessionId, text });
    // The question holds the turn, as a long command would.
    await send(working, promptOf(scenarios.askQuestion));
    await client.until(
      () => client.events(working).some((e) => e.kind === 'question-request'),
      'the question',
    );
    await send(working, 'and then this');
    await send(waiting, 'when there is room');

    await workspace.handle({ type: 'update-settings', settings: { warningAccepted: false } });
    await client.until(() => finishedTurns(client.events(working)) === 1, 'the stopped turn');
    const returned = client.messages.flatMap((m) =>
      m.type === 'queue-returned' ? [[m.sessionId, m.messages[0]?.text]] : [],
    );
    expect(returned).toEqual(
      expect.arrayContaining([
        [working, 'and then this'],
        [waiting, 'when there is room'],
      ]),
    );
    expect(client.events(waiting)).toEqual([]);
  });

  /**
   * A session whose turn is over but whose Claude Code still runs, as it does while a background
   * task goes on. `goOn` has him start a tool call that nobody asked for.
   */
  async function afterATurn(options: WorkspaceOptions = {}) {
    const calls: string[] = [];
    let host: EngineHost | undefined;
    const events = new Channel<TranscriptEvent>();
    const { workspace, client } = setup(
      undefined,
      undefined,
      (engine) => ({
        ...reads(engine),
        open: (spec, h) => {
          host = h;
          return {
            ...stubRun(spec.sessionId, events, () => undefined),
            send: ({ id, text }) => {
              events.push({ kind: 'user-turn', id, text });
              host?.bar?.turnContext();
              events.push({
                kind: 'turn-finished',
                outcome: 'success',
                durationMs: 1,
                costUsd: 0,
              });
              events.push({ kind: 'status', status: 'idle' });
            },
            interrupt: () => Promise.resolve(void calls.push('interrupt')),
            close: () => {
              calls.push('close');
              events.close();
              return Promise.resolve();
            },
          };
        },
      }),
      options,
    );
    const id = await newSession(workspace, client);
    await workspace.handle({ type: 'send', sessionId: id, text: 'build it in the background' });
    await client.until(() => finishedTurns(client.events(id)) === 1, 'the turn');
    const goOn = async (toolUseId: string) => {
      events.push({
        kind: 'tool-call',
        toolUseId,
        name: 'Bash',
        input: { command: 'pnpm run deploy' },
        parentToolUseId: null,
      });
      await client.until(
        () => client.events(id).some((e) => e.kind === 'tool-call' && e.toolUseId === toolUseId),
        'his own call',
      );
      await host?.bar?.gate({ toolName: 'Bash', toolUseId });
      host?.bar?.afterToolCall({ toolUseId, mainThread: true });
    };
    const goQuiet = () => {
      events.push({ kind: 'turn-finished', outcome: 'success', durationMs: 1, costUsd: 0 });
      events.push({ kind: 'status', status: 'idle' });
    };
    /** What the real engine reports when Claude Code dies: no result, only that it is over. */
    const die = () => {
      events.push({ kind: 'error', message: 'Claude Code process exited with code 1' });
      events.push({ kind: 'status', status: 'idle' });
      events.close();
    };
    return { workspace, client, id, calls, goOn, goQuiet, die };
  }

  it('closes a Claude Code left open after a turn once the agreement is taken back', async () => {
    const { workspace, client, id, calls } = await afterATurn();
    await workspace.handle({ type: 'update-settings', settings: { warningAccepted: false } });
    expect(calls).toEqual(['close']);
    expect(client.views.get(id)).toMatchObject({ working: false, onHisOwn: false });

    const own = await afterATurn();
    await own.goOn('own-1');
    await own.workspace.handle({ type: 'update-settings', settings: { warningAccepted: false } });
    expect(own.calls).toEqual(['interrupt', 'close']);
  });

  it('stops what he goes on to do by himself after a turn', async () => {
    const { workspace, client, id, calls, goOn } = await afterATurn();
    expect(client.views.get(id)).toMatchObject({ working: false, onHisOwn: false });
    const before = Date.now();
    await goOn('own-1');
    expect(client.views.get(id)).toMatchObject({ working: false, onHisOwn: true });
    expect(client.views.get(id)?.workingSince).toBeGreaterThanOrEqual(before);

    await workspace.handle({ type: 'stop', sessionId: id });
    await client.until(() => finishedTurns(client.events(id)) === 2, 'the end of it');
    // Closing alone leaves Claude Code a while to finish what it is running.
    expect(calls).toEqual(['interrupt', 'close']);
    expect(client.events(id)).toContainEqual(
      expect.objectContaining({ kind: 'turn-finished', outcome: 'interrupted' }),
    );
    expect(client.views.get(id)).toMatchObject({ onHisOwn: false, workingSince: null });
  });

  it('closes a Claude Code left idle, but not while he goes on by himself', async () => {
    const { client, id, calls, goOn, goQuiet } = await afterATurn({ idleCloseMs: 150 });
    await goOn('own-1');
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(calls).toEqual([]);
    expect(client.views.get(id)?.onHisOwn).toBe(true);
    goQuiet();
    await expect.poll(() => calls).toEqual(['close']);
  });

  it('puts him to sleep when the last shot came while he went on by himself, and Stop ends it', async () => {
    const { workspace, client, id, goOn } = await afterATurn({
      settings: settingsWith({ dripToolCalls: 1 }),
      bar: { tickMs: 0, testing: { startTab: { level: 10 }, napMs: 60_000 } },
    });
    const bar = () => client.messages.findLast((m) => m.type === 'bar' && m.bar.sessionId === id);
    await goOn('own-1');
    expect(bar()).toMatchObject({ bar: { passingOut: true, asleepUntil: null } });
    await workspace.handle({ type: 'stop', sessionId: id });
    await client.until(() => finishedTurns(client.events(id)) === 2, 'the end of it');
    expect(bar()).toMatchObject({ bar: { passingOut: false } });
    expect(client.latest('bar')?.bar.asleepUntil).toBeGreaterThan(Date.now());
  });

  it('puts him to sleep when Claude Code dies after a last shot he had by himself', async () => {
    const { client, id, goOn, die } = await afterATurn({
      settings: settingsWith({ dripToolCalls: 1 }),
      bar: { tickMs: 0, testing: { startTab: { level: 10 }, napMs: 60_000 } },
    });
    await goOn('own-1');
    expect(client.latest('bar')?.bar).toMatchObject({ passingOut: true, asleepUntil: null });
    die();
    await client.until(() => client.latest('bar')?.bar.passingOut === false, 'the nap');
    expect(client.latest('bar')?.bar.asleepUntil).toBeGreaterThan(Date.now());
    expect(client.views.get(id)?.onHisOwn).toBe(false);
    // Nobody stopped him, and a failure holds the Bartender's jokes back.
    expect(turnEnds(client.events(id)).at(-1)).toMatchObject({ outcome: 'error' });
  });

  it('sends nothing more from a session deleted in the middle of a turn', async () => {
    const sent: string[] = [];
    const events = new Channel<TranscriptEvent>();
    const { workspace, client } = setup(undefined, undefined, (engine) => ({
      ...reads(engine),
      open: (spec) => ({
        ...stubRun(spec.sessionId, events, () => undefined),
        send: ({ id, text }) => {
          sent.push(text);
          events.push({ kind: 'user-turn', id, text });
        },
        // The turn's end comes through before the interrupt is answered.
        interrupt: async () => {
          events.push({ kind: 'turn-finished', outcome: 'interrupted', durationMs: 1, costUsd: 0 });
          await new Promise((resolve) => setTimeout(resolve, 20));
        },
      }),
    }));
    const id = await newSession(workspace, client);
    await workspace.handle({ type: 'send', sessionId: id, text: 'tidy up' });
    await workspace.handle({ type: 'send', sessionId: id, text: 'then push it' });
    await workspace.handle({ type: 'delete-session', sessionId: id });
    expect(sent).toEqual(['tidy up']);
  });

  it('rewinds no files while he goes on by himself', async () => {
    const { workspace, client, id, goOn } = await afterATurn();
    await goOn('own-1');
    await workspace.handle({ type: 'rewind-files', sessionId: id, turnId: 't1', dryRun: false });
    expect(client.latest('rewind-result')?.result).toMatchObject({
      canRewind: false,
      error: expect.stringMatching(/stop/) as string,
    });
  });
});

/** An engine whose processes take a while to close, what it opened, and when all have closed. */
function slowlyClosing() {
  const opened: string[] = [];
  const closing: Promise<void>[] = [];
  const slowToClose = (engine: Engine): Engine => ({
    ...reads(engine),
    open: (spec, host) => {
      opened.push(spec.sessionId);
      const run = engine.open(spec, host);
      const close = async () => {
        await new Promise((resolve) => setTimeout(resolve, 400));
        await run.close();
      };
      return {
        ...run,
        close: () => {
          const done = close();
          closing.push(done);
          return done;
        },
      };
    },
  });
  const closed = async () => {
    await Promise.all(closing);
    // Whatever waited for the last one goes on before this does.
    await new Promise((resolve) => setTimeout(resolve, 20));
  };
  return { opened, closed, slowToClose };
}

/** A session Claude Code has on disk, as the scripted engine keeps it. */
function claudeCodeSession(
  claudeDir: string,
  { id, title, tag, cwd = PROJECT }: { id: string; title: string; tag?: string; cwd?: string },
) {
  const entry = (type: 'user' | 'assistant', content: unknown) =>
    JSON.stringify({
      type,
      uuid: `${id}-${type}`,
      session_id: id,
      message: { role: type, content },
      parent_tool_use_id: null,
      parent_agent_id: null,
    });
  writeFileSync(
    join(claudeDir, `${id}.jsonl`),
    `${entry('user', title)}\n${entry('assistant', [{ type: 'text', text: 'Cheers.' }])}\n`,
  );
  writeFileSync(
    join(claudeDir, `${id}.meta.json`),
    JSON.stringify({ sessionId: id, cwd, createdAt: 1, lastModified: 2, title, tag }),
  );
}

async function openProject(workspace: Workspace, client: Client, path = PROJECT) {
  await workspace.handle({ type: 'open-project', path });
  const project = client.latest('workspace')?.projects.find((p) => p.path === path);
  if (!project) throw new Error('no project');
  return project;
}

const sessionsOf = (client: Client) => client.latest('workspace')?.sessions ?? [];

/** A new session in the project already open; its id comes with the view the engine sends. */
async function anotherSession(workspace: Workspace, client: Client) {
  const project = client.latest('workspace')?.projects[0];
  if (!project) throw new Error('no project');
  await workspace.handle({ type: 'new-session', projectId: project.id });
  const id = client.latest('session-view')?.view.sessionId;
  if (!id) throw new Error('no session');
  return id;
}

describe('a session started by its first message', () => {
  const PROMPT = promptOf(scenarios.plainReply);

  function atHome(options: WorkspaceOptions = {}, wrap?: (engine: Engine) => Engine) {
    const home = realpathSync(tmp());
    return { ...setup(undefined, undefined, wrap, { home, ...options }), home };
  }

  /** Sends a first message as a window would, and keeps what that window alone was answered. */
  function startWith(workspace: Workspace, client: Client) {
    const answers: EngineMessage[] = [];
    const start = (projectId: string | null, requestId = 'r1') =>
      workspace.startSession(
        { type: 'start-session', requestId, projectId, text: PROMPT },
        (message) => {
          answers.push(message);
          client.receive(message);
        },
      );
    return { answers, start };
  }

  const sessionsOf = (client: Client) =>
    (client.latest('workspace') ?? client.latest('snapshot'))?.sessions ?? [];

  it('gets a folder of its own without a project, and runs that one message', async () => {
    const { workspace, client, home } = atHome();
    const { answers, start } = startWith(workspace, client);
    await start(null);
    const [session] = sessionsOf(client);
    expect(answers).toEqual([
      {
        type: 'session-created',
        requestId: 'r1',
        sessionId: session?.id,
        messageId: expect.any(String) as string,
      },
    ]);
    expect(client.latest('workspace')?.projects).toMatchObject([
      { id: session?.projectId, kind: 'loose' },
    ]);
    expect(readdirSync(join(home, 'MalOrpenCode', 'Napkins'))).toHaveLength(1);
    const events = () => client.events(session?.id ?? '');
    await client.until(() => finishedTurns(events()) === 1, 'the turn');
    expect(events().filter((e) => e.kind === 'user-turn')).toMatchObject([{ text: PROMPT }]);
  });

  it('starts in the project it was written for, and makes no folder', async () => {
    const { workspace, client, home } = atHome();
    await workspace.handle({ type: 'open-project', path: realpathSync(tmp()) });
    await workspace.handle({ type: 'open-project', path: PROJECT });
    const picked = client.latest('workspace')?.projects.find((p) => p.path === PROJECT);
    await startWith(workspace, client).start(picked?.id ?? '');
    expect(sessionsOf(client)).toMatchObject([{ projectId: picked?.id }]);
    expect(readdirSync(home)).toEqual([]);
  });

  it('is announced before the answer, and the answer comes before the message goes out', async () => {
    const { workspace, client } = atHome();
    client.messages = [];
    await startWith(workspace, client).start(null);
    const at = (found: (m: EngineMessage) => boolean) => client.messages.findIndex(found);
    const listed = at((m) => m.type === 'workspace' && m.sessions.length === 1);
    const shown = at((m) => m.type === 'session-view');
    const answered = at((m) => m.type === 'session-created');
    const sent = at((m) => m.type === 'session-queue');
    expect(listed).toBeGreaterThanOrEqual(0);
    expect([listed, shown, answered, sent]).toEqual(
      [listed, shown, answered, sent].sort((a, b) => a - b),
    );
  });

  it('leaves nothing behind when it is refused, and says why', async () => {
    const settings = memorySettings();
    const { workspace, client, home } = atHome({ settings });
    await workspace.handle({ type: 'open-project', path: PROJECT });
    const projectId = client.latest('workspace')?.projects[0]?.id ?? '';
    const { answers, start } = startWith(workspace, client);
    const refusal = async (id: string | null) => {
      await start(id);
      expect(sessionsOf(client)).toEqual([]);
      const answer = answers.pop();
      expect(answers).toEqual([]);
      if (answer?.type !== 'session-refused') throw new Error(`answered ${String(answer?.type)}`);
      expect(answer.requestId).toBe('r1');
      return answer.reason;
    };

    expect(await refusal(null)).toBe(
      "Couldn't start that: Agree to the warning on the first screen before you send anything.",
    );
    expect(readdirSync(home)).toEqual([]);
    settings.update({ warningAccepted: true });
    expect(await refusal('no-such-project')).toBe("That project isn't here any more.");
    await workspace.handle({ type: 'remove-project', projectId });
    expect(await refusal(projectId)).toBe("That project isn't here any more.");
    // Something else has the name of the app's folder.
    writeFileSync(join(home, 'MalOrpenCode'), '');
    expect(await refusal(null)).toMatch(/^Couldn't make a folder for it: E[A-Z]+: .*[^.]\.$/);
    expect(client.latest('notice')).toBeUndefined();
  });

  it('leaves no session and no folder when one is made but cannot be opened', async () => {
    let broken = false;
    const now = () => {
      if (broken) throw new Error('the clock stopped.');
      return Date.now();
    };
    const { workspace, client, home } = atHome({ bar: { now } });
    broken = true;
    const { answers, start } = startWith(workspace, client);
    await start(null);
    expect(answers).toEqual([
      {
        type: 'session-refused',
        requestId: 'r1',
        reason: "Couldn't start that: the clock stopped.",
      },
    ]);
    broken = false;
    await workspace.handle({ type: 'open-project', path: PROJECT });
    expect(sessionsOf(client)).toEqual([]);
    expect(readdirSync(join(home, 'MalOrpenCode', 'Napkins'))).toEqual([]);
  });

  it('answers only the window that asked', async () => {
    const { workspace, client } = atHome();
    const other = new Client();
    workspace.connect((message) => other.receive(message));
    await startWith(workspace, client).start(null);
    expect(sessionsOf(other)).toHaveLength(1);
    expect(other.latest('session-created')).toBeUndefined();
  });

  it("gives its message back in the session when it can't be sent after all", async () => {
    const { workspace, client } = atHome();
    const started = workspace.startSession(
      { type: 'start-session', requestId: 'r1', projectId: null, text: PROMPT },
      () =>
        void workspace.handle({ type: 'update-settings', settings: { warningAccepted: false } }),
    );
    await expect(started).rejects.toThrow(/first screen/);
    expect(client.latest('queue-returned')).toEqual({
      type: 'queue-returned',
      sessionId: sessionsOf(client)[0]?.id,
      messages: [{ id: expect.any(String) as string, text: PROMPT, images: [] }],
    });
  });

  describe('that Claude Code never got', () => {
    /** The first processes say what `last` has them say and die; later ones are the real thing. */
    const dyingFirst =
      (last: (events: Channel<TranscriptEvent>) => void, deaths = 1) =>
      (engine: Engine): Engine => {
        let opens = 0;
        return {
          ...reads(engine),
          open: (spec, host) => {
            opens += 1;
            if (opens > deaths) return engine.open(spec, host);
            const events = new Channel<TranscriptEvent>();
            return stubRun(spec.sessionId, events, () => {
              last(events);
              setTimeout(() => events.close(), 20);
            });
          },
        };
      };
    const returned = (client: Client) =>
      client.messages.flatMap((m) => (m.type === 'queue-returned' ? [m.messages] : []));

    it('goes back to the user under its own id, once, when the process dies', async () => {
      const { workspace, client } = atHome(
        {},
        dyingFirst(() => undefined),
      );
      const { answers, start } = startWith(workspace, client);
      await start(null);
      const id = sessionsOf(client)[0]?.id ?? '';
      await client.until(() => client.views.get(id)?.working === false, 'the turn to end');
      const [created] = answers;
      if (created?.type !== 'session-created') throw new Error('not created');
      expect(returned(client)).toEqual([[{ id: created.messageId, text: PROMPT, images: [] }]]);

      // Sent again, it is a message like any other.
      await workspace.handle({ type: 'send', sessionId: id, text: PROMPT });
      await client.until(() => finishedTurns(client.events(id)) === 1, 'the turn');
      expect(returned(client)).toHaveLength(1);
    });

    it('goes back every time it is sent again and the process dies again', async () => {
      const { workspace, client } = atHome(
        {},
        dyingFirst(() => undefined, 2),
      );
      await startWith(workspace, client).start(null);
      const id = sessionsOf(client)[0]?.id ?? '';
      await client.until(() => returned(client).length === 1, 'the message back');
      await workspace.handle({ type: 'send', sessionId: id, text: PROMPT });
      await client.until(() => client.views.get(id)?.working === false, 'the turn to end');
      expect(returned(client).map((m) => m.map(({ text }) => text))).toEqual([[PROMPT], [PROMPT]]);
    });

    it('takes what was queued behind it back too, which would open the talk without it', async () => {
      const { workspace, client } = atHome(
        {},
        dyingFirst(() => undefined),
      );
      await startWith(workspace, client).start(null);
      const id = sessionsOf(client)[0]?.id ?? '';
      await workspace.handle({ type: 'send', sessionId: id, text: 'and then the bar' });
      await client.until(() => client.views.get(id)?.working === false, 'the turn to end');
      expect(returned(client).map((m) => m.map(({ text }) => text))).toEqual([
        [PROMPT, 'and then the bar'],
      ]);
      expect(client.views.get(id)).toMatchObject({ queued: [], working: false });
    });

    it('goes back once when no process can be opened at all', async () => {
      const { workspace, client } = atHome({}, (engine) => ({
        ...reads(engine),
        open: () => {
          throw new Error('no claude binary');
        },
      }));
      await startWith(workspace, client).start(null);
      await client.until(() => returned(client).length > 0, 'the message back');
      expect(returned(client).map((m) => m.map(({ text }) => text))).toEqual([[PROMPT]]);
    });

    it('is not given back once Claude Code has started the session with it', async () => {
      const started: TranscriptEvent = {
        kind: 'session-started',
        sessionId: 's',
        model: 'm',
        cwd: '/tmp',
        permissionMode: 'bypassPermissions',
        tools: [],
        slashCommands: [],
        skills: [],
        mcpServers: [],
        apiKeySource: 'none',
        claudeCodeVersion: '1',
      };
      const { workspace, client } = atHome(
        {},
        dyingFirst((events) => events.push(started)),
      );
      await startWith(workspace, client).start(null);
      const id = sessionsOf(client)[0]?.id ?? '';
      await client.until(() => client.views.get(id)?.working === false, 'the turn to end');
      expect(client.events(id).at(-1)).toMatchObject({ kind: 'error' });
      expect(returned(client)).toEqual([]);
    });
  });
});

describe('the workspace sidebar', () => {
  it('adopts the sessions MalÖrpenCode tagged and opens the others read-only', async () => {
    const { workspace, client, dirs } = setup();
    claudeCodeSession(dirs.claude, { id: 'ours', title: 'An old round', tag: 'openlort' });
    claudeCodeSession(dirs.claude, { id: 'theirs', title: 'From the Claude app' });
    await openProject(workspace, client);

    expect(sessionsOf(client).map((s) => [s.id, s.title, s.readOnly])).toEqual(
      expect.arrayContaining([
        ['ours', 'An old round', false],
        ['theirs', 'From the Claude app', true],
      ]),
    );
    await workspace.handle({ type: 'select-session', sessionId: 'theirs' });
    expect(client.events('theirs').map((e) => e.kind)).toEqual(['user-turn', 'text']);
    await expect(
      workspace.handle({ type: 'send', sessionId: 'theirs', text: 'another' }),
    ).rejects.toThrow(/read-only/);
  });

  it('marks a session expired once Claude Code has deleted its transcript', async () => {
    const first = setup();
    const id = await newSession(first.workspace, first.client);
    await runTurn(first.workspace, first.client, id, promptOf(scenarios.plainReply));
    await first.workspace.shutdown();
    rmSync(join(first.dirs.claude, `${id}.jsonl`));

    const second = setup(first.dirs);
    await second.workspace.start();
    expect(sessionsOf(second.client).find((s) => s.id === id)?.expired).toBe(true);
    await expect(
      second.workspace.handle({ type: 'send', sessionId: id, text: 'still there?' }),
    ).rejects.toThrow(/deleted/);
  });

  it('renames, archives and deletes sessions; a deleted one is not imported again', async () => {
    const { workspace, client } = setup();
    const id = await newSession(workspace, client);
    await runTurn(workspace, client, id, promptOf(scenarios.plainReply));

    await workspace.handle({ type: 'rename-session', sessionId: id, title: 'First round' });
    await workspace.handle({ type: 'archive-session', sessionId: id, archived: true });
    expect(sessionsOf(client).find((s) => s.id === id)).toMatchObject({
      title: 'First round',
      archived: true,
    });

    await workspace.handle({ type: 'delete-session', sessionId: id });
    expect(sessionsOf(client).map((s) => s.id)).not.toContain(id);
    await openProject(workspace, client);
    expect(sessionsOf(client).map((s) => s.id)).not.toContain(id);
  });

  it("says when a session is gone, archived or deleted, so its browser's data goes too", async () => {
    const gone: string[] = [];
    const { workspace, client } = setup(undefined, undefined, undefined, {
      onSessionGone: (sessionId) => gone.push(sessionId),
    });
    const archived = await newSession(workspace, client);
    const deleted = await newSession(workspace, client);

    await workspace.handle({ type: 'rename-session', sessionId: archived, title: 'Last round' });
    await workspace.handle({ type: 'archive-session', sessionId: archived, archived: false });
    expect(gone).toEqual([]);
    await workspace.handle({ type: 'archive-session', sessionId: archived, archived: true });
    await workspace.handle({ type: 'delete-session', sessionId: deleted });
    expect(gone).toEqual([archived, deleted]);
  });

  it('takes a project off the sidebar and brings it back with its sessions', async () => {
    const { workspace, client } = setup();
    const id = await newSession(workspace, client);
    const project = client.latest('workspace')?.projects[0];
    if (!project) throw new Error('no project');
    await workspace.handle({ type: 'remove-project', projectId: project.id });
    expect(client.latest('workspace')?.projects[0]?.removed).toBe(true);

    await openProject(workspace, client);
    expect(client.latest('workspace')?.projects[0]?.removed).toBe(false);
    expect(sessionsOf(client).map((s) => s.id)).toContain(id);
  });
});

describe('session actions', () => {
  it('forks from a prompt: the fork holds what came before it, and the prompt comes back', async () => {
    const { workspace, client } = setup();
    const id = await newSession(workspace, client);
    await runTurn(workspace, client, id, promptOf(scenarios.plainReply));
    await runTurn(workspace, client, id, promptOf(scenarios.subagent));
    const second = client.events(id).filter((e) => e.kind === 'user-turn')[1];
    if (second?.kind !== 'user-turn') throw new Error('no second prompt');

    await workspace.handle({ type: 'fork-session', sessionId: id, turnId: second.id });
    const created = client.latest('fork-created');
    expect(created).toMatchObject({
      sourceId: id,
      draft: { text: promptOf(scenarios.subagent), images: [] },
    });
    const forkId = created?.sessionId ?? '';
    expect(sessionsOf(client).find((s) => s.id === forkId)).toMatchObject({
      parentId: id,
      readOnly: false,
    });

    await workspace.handle({ type: 'select-session', sessionId: forkId });
    const prompts = client.events(forkId).flatMap((e) => (e.kind === 'user-turn' ? [e.text] : []));
    expect(prompts).toEqual([promptOf(scenarios.plainReply)]);
    await runTurn(workspace, client, forkId, promptOf(scenarios.plainReply));
    expect(sessionsOf(client).find((s) => s.id === forkId)?.title).toMatch(/^Pour me/);
  });

  it("rewinds the files Claude's Edit changed, after a dry run says which", async () => {
    const project = realpathSync(tempDir('ws-project'));
    const tab = join(project, 'tab.txt');
    writeFileSync(tab, 'one Malört\n');
    const { workspace, client } = setup();
    const { id: projectId } = await openProject(workspace, client, project);
    await workspace.handle({ type: 'new-session', projectId });
    const id = client.latest('session-view')?.view.sessionId ?? '';
    await runTurn(workspace, client, id, promptOf(scenarios.editFile));
    expect(readFileSync(tab, 'utf8')).toBe('two Malörts\n');
    const turn = client.events(id).find((e) => e.kind === 'user-turn');
    if (turn?.kind !== 'user-turn') throw new Error('no prompt');

    await workspace.handle({ type: 'rewind-files', sessionId: id, turnId: turn.id, dryRun: true });
    expect(client.latest('rewind-result')).toMatchObject({
      dryRun: true,
      result: { canRewind: true, filesChanged: [tab] },
    });
    expect(readFileSync(tab, 'utf8')).toBe('two Malörts\n');

    await workspace.handle({ type: 'rewind-files', sessionId: id, turnId: turn.id, dryRun: false });
    expect(readFileSync(tab, 'utf8')).toBe('one Malört\n');
  });

  it("says which project's files Claude may have changed, after each tool that writes", async () => {
    const project = realpathSync(tempDir('ws-project'));
    writeFileSync(join(project, 'tab.txt'), 'one Malört\n');
    const { workspace, client } = setup();
    const touched: string[] = [];
    workspace.onFilesTouched((path) => touched.push(path));
    const { id: projectId } = await openProject(workspace, client, project);
    await workspace.handle({ type: 'new-session', projectId });
    const id = client.latest('session-view')?.view.sessionId ?? '';

    await runTurn(workspace, client, id, promptOf(scenarios.plainReply));
    expect(touched).toEqual([]);

    await runTurn(workspace, client, id, promptOf(scenarios.editFile));
    expect(touched).toEqual([project]);

    const turn = client.events(id).findLast((e) => e.kind === 'user-turn');
    if (turn?.kind !== 'user-turn') throw new Error('no prompt');
    await workspace.handle({ type: 'rewind-files', sessionId: id, turnId: turn.id, dryRun: true });
    expect(touched).toEqual([project]);
    await workspace.handle({ type: 'rewind-files', sessionId: id, turnId: turn.id, dryRun: false });
    expect(touched).toEqual([project, project]);
  });

  it('sends images with a prompt', async () => {
    const { workspace, client } = setup();
    const id = await newSession(workspace, client);
    const images = [{ mediaType: 'image/png' as const, data: 'iVBORw0KGgo=' }];
    await workspace.handle({ type: 'send', sessionId: id, text: 'what is this', images });
    await client.until(() => finishedTurns(client.events(id)) === 1, 'the turn');
    expect(client.events(id).find((e) => e.kind === 'user-turn')).toMatchObject({ images });
  });

  it('remembers what each turn used, after a restart too, and the plan usage apart', async () => {
    const first = setup();
    const id = await newSession(first.workspace, first.client);
    await runTurn(first.workspace, first.client, id, promptOf(scenarios.plainReply));
    const [usage] = first.client.events(id).flatMap((e) => (e.kind === 'usage' ? [e.usage] : []));
    expect(usage?.costUsd).toBeGreaterThan(0);
    expect(first.client.latest('plan-usage')?.usage.sevenDay?.utilization).toBe(0.2);
    expect(first.client.events(id).some((e) => e.kind === 'plan-usage')).toBe(false);
    await first.workspace.shutdown();

    const second = setup(first.dirs);
    expect(second.client.latest('snapshot')?.planUsage).toBeNull();
    await second.workspace.handle({ type: 'select-session', sessionId: id });
    expect(second.client.events(id).map((e) => e.kind)).toEqual([
      'user-turn',
      'bar',
      'text',
      'usage',
      'turn-finished',
    ]);
  });

  it("brings a finished turn's time back after a restart, and none for a stopped one", async () => {
    const first = setup();
    const id = await newSession(first.workspace, first.client);
    await runTurn(first.workspace, first.client, id, promptOf(scenarios.plainReply));
    const [live] = turnEnds(first.client.events(id));
    expect(live?.durationMs).toBeGreaterThan(0);
    await first.workspace.handle({
      type: 'send',
      sessionId: id,
      text: promptOf(scenarios.askQuestion),
    });
    await first.client.until(
      () => first.client.events(id).some((e) => e.kind === 'question-request'),
      'the question',
    );
    await first.workspace.handle({ type: 'stop', sessionId: id });
    await first.client.until(() => finishedTurns(first.client.events(id)) === 2, 'the stop');
    await first.workspace.shutdown();

    const second = setup(first.dirs);
    await second.workspace.handle({ type: 'select-session', sessionId: id });
    expect(turnEnds(second.client.events(id)).filter((e) => e.outcome === 'success')).toEqual([
      expect.objectContaining({ durationMs: live?.durationMs }),
    ]);
  });

  it("puts a turn's time and the bar's lines where it ended, before what Claude went on to do by himself", async () => {
    // This turn's shot is his last: the bar says he is out cold when the turn ends.
    const first = setup(undefined, undefined, undefined, nearlyOut());
    const id = await newSession(first.workspace, first.client);
    await runTurn(first.workspace, first.client, id, promptOf(scenarios.plainReply));
    await first.workspace.shutdown();

    const wentOn: TranscriptEvent[] = [
      { kind: 'status', status: 'idle' },
      { kind: 'text', itemId: 'later:0', parentToolUseId: null, text: 'The build passed.' },
    ];
    const second = setup(first.dirs, undefined, (engine) => ({
      ...reads(engine),
      open: (spec, host) => engine.open(spec, host),
      transcript: async (sid, dir) => [...(await engine.transcript(sid, dir)), ...wentOn],
    }));
    await second.workspace.handle({ type: 'select-session', sessionId: id });
    expect(second.client.events(id).map((e) => e.kind)).toEqual([
      'user-turn',
      'bar',
      'text',
      'usage',
      'turn-finished',
      'bar',
      'status',
      'text',
    ]);
  });

  it('says since when a session has been working, and nothing once it is done', async () => {
    const { workspace, client } = setup();
    const id = await newSession(workspace, client);
    expect(client.views.get(id)?.workingSince).toBeNull();
    const before = Date.now();
    await workspace.handle({
      type: 'send',
      sessionId: id,
      text: promptOf(scenarios.askQuestion),
    });
    await client.until(
      () => client.events(id).some((e) => e.kind === 'question-request'),
      'the question',
    );
    const since = client.views.get(id)?.workingSince ?? 0;
    expect(since).toBeGreaterThanOrEqual(before);
    expect(since).toBeLessThanOrEqual(Date.now());

    // A window that connects mid-turn counts from the same moment.
    const late = new Client();
    workspace.connect((message) => late.receive(message));
    expect(late.views.get(id)?.workingSince).toBe(since);

    await workspace.handle({ type: 'stop', sessionId: id });
    await client.until(() => client.views.get(id)?.working === false, 'the turn to end');
    expect(client.views.get(id)?.workingSince).toBeNull();
  });
});

describe('pickers, settings and the lists the composer needs', () => {
  it("keeps the session's model, effort and mode, and tells a running Claude Code", async () => {
    const calls: string[] = [];
    const spied = (engine: Engine): Engine => ({
      ...reads(engine),
      open: (spec, host) => {
        calls.push(`open ${spec.permissionMode} ${String(spec.model)} ${String(spec.effort)}`);
        const run = engine.open(spec, host);
        return {
          ...run,
          events: run.events,
          send: (m) => run.send(m),
          setModel: (model) => {
            calls.push(`model ${String(model)}`);
            return run.setModel(model);
          },
          setEffort: (effort) => {
            calls.push(`effort ${String(effort)}`);
            return run.setEffort(effort);
          },
          setPermissionMode: (mode) => {
            calls.push(`mode ${mode}`);
            return run.setPermissionMode(mode);
          },
          close: () => {
            calls.push('close');
            return run.close();
          },
        };
      },
    });
    const { workspace, client } = setup(undefined, undefined, spied, {
      settings: settingsWith({ showModePicker: true }),
    });
    const id = await newSession(workspace, client);
    await workspace.handle({ type: 'set-model', sessionId: id, model: 'sonnet' });
    await runTurn(workspace, client, id, promptOf(scenarios.plainReply));
    await workspace.handle({ type: 'set-effort', sessionId: id, effort: 'high' });
    await workspace.handle({ type: 'set-permission-mode', sessionId: id, mode: 'acceptEdits' });
    await workspace.handle({
      type: 'set-permission-mode',
      sessionId: id,
      mode: 'bypassPermissions',
    });
    await runTurn(workspace, client, id, promptOf(scenarios.plainReply));

    expect(calls).toEqual([
      'open bypassPermissions sonnet undefined',
      'effort high',
      'mode acceptEdits',
      'mode bypassPermissions',
    ]);
    expect(sessionsOf(client).find((s) => s.id === id)).toMatchObject({
      model: 'sonnet',
      effort: 'high',
      permissionMode: 'bypassPermissions',
    });
  });

  it('lets only as many sessions work at once as the settings allow', async () => {
    const { workspace, client } = setup(undefined, undefined, undefined, {
      settings: settingsWith({ maxWorkingSessions: 1 }),
    });
    const a = await newSession(workspace, client);
    const b = await anotherSession(workspace, client);
    await workspace.handle({
      type: 'send',
      sessionId: a,
      text: promptOf(scenarios.askQuestion),
    });
    await workspace.handle({ type: 'send', sessionId: b, text: promptOf(scenarios.plainReply) });
    expect(client.views.get(b)).toMatchObject({ working: false, waitingForSlot: true });
    expect(client.views.get(b)?.queued).toHaveLength(1);

    await client.until(
      () => client.events(a).some((e) => e.kind === 'question-request'),
      'the question',
    );
    const card = client.events(a).find((e) => e.kind === 'question-request');
    if (card?.kind !== 'question-request') throw new Error('no card');
    expect(client.events(b).some((e) => e.kind === 'user-turn')).toBe(false);
    await workspace.handle({
      type: 'answer-question',
      sessionId: a,
      requestId: card.request.requestId,
      answers: null,
    });
    await client.until(() => finishedTurns(client.events(b)) === 1, 'the waiting session');
    expect(client.views.get(b)).toMatchObject({ waitingForSlot: false, queued: [] });
  });

  it('closes an idle Claude Code process and resumes it on the next message', async () => {
    const opened: boolean[] = [];
    let closes = 0;
    const counted = (engine: Engine): Engine => ({
      ...reads(engine),
      open: (spec, host) => {
        opened.push(spec.resume);
        const run = engine.open(spec, host);
        return {
          ...run,
          events: run.events,
          send: (m) => run.send(m),
          close: () => {
            closes += 1;
            return run.close();
          },
        };
      },
    });
    const { workspace, client } = setup(undefined, undefined, counted, { idleCloseMs: 30 });
    const id = await newSession(workspace, client);
    await runTurn(workspace, client, id, promptOf(scenarios.plainReply));
    await new Promise((resolve) => setTimeout(resolve, 120));
    expect(closes).toBe(1);

    await runTurn(workspace, client, id, promptOf(scenarios.plainReply));
    expect(opened).toEqual([false, true]);
  });

  it('lists the files and the catalog of a project, and saves settings', async () => {
    const { workspace, client } = setup(undefined, undefined, undefined, {
      settings: settingsWith(),
    });
    const project = await openProject(workspace, client, realpathSync(tmp()));
    writeFileSync(join(project.path, 'menu.txt'), 'Malört\n');
    await workspace.handle({ type: 'list-files', projectId: project.id });
    expect(client.latest('project-files')).toMatchObject({
      projectId: project.id,
      files: ['menu.txt'],
    });

    await workspace.handle({ type: 'request-catalog', projectId: project.id });
    expect(client.latest('catalog')?.catalog.commands.map((c) => c.name)).toContain('compact');

    await workspace.handle({ type: 'update-settings', settings: { maxWorkingSessions: 3 } });
    expect(client.latest('settings')?.settings.maxWorkingSessions).toBe(3);
  });
});

describe('the workspace when things go wrong', () => {
  it('says so, and gives the message back, when Claude Code cannot start', async () => {
    const failing = (engine: Engine): Engine => ({
      ...reads(engine),
      open: () => {
        throw new Error('no claude binary');
      },
    });
    const { workspace, client } = setup(undefined, undefined, failing);
    const id = await newSession(workspace, client);
    await workspace.handle({ type: 'send', sessionId: id, text: 'pour one' });
    await client.until(() => client.latest('queue-returned') !== undefined, 'the message back');

    expect(client.events(id)).toContainEqual(
      expect.objectContaining({
        kind: 'error',
        message: expect.stringContaining('no claude binary') as string,
      }),
    );
    expect(client.latest('queue-returned')?.messages.map((m) => m.text)).toEqual(['pour one']);
    expect(client.views.get(id)?.working).toBe(false);
  });

  it('does not call a session expired when Claude Code never wrote its transcript', async () => {
    const dying = (engine: Engine): Engine => ({
      ...reads(engine),
      open: (spec) => {
        const events = new Channel<TranscriptEvent>();
        return stubRun(spec.sessionId, events, () => setTimeout(() => events.close(), 10));
      },
    });
    const first = setup(undefined, undefined, dying);
    const id = await newSession(first.workspace, first.client);
    await first.workspace.handle({ type: 'send', sessionId: id, text: 'never written' });
    await first.client.until(
      () => first.client.events(id).some((e) => e.kind === 'error'),
      'the run to die',
    );
    await first.workspace.shutdown();

    const second = setup(first.dirs);
    await second.workspace.start();
    expect(sessionsOf(second.client).find((s) => s.id === id)?.expired).toBe(false);
  });

  it("doesn't count a session as started when Claude Code refused to start, and starts it afresh", async () => {
    const opens: boolean[] = [];
    // The first process fails at startup: a zeroed error result and no transcript, as Claude
    // Code answers an unreadable config. Later ones work.
    const refusingFirst = (engine: Engine): Engine => ({
      ...reads(engine),
      open: (spec, host) => {
        opens.push(spec.resume);
        if (opens.length > 1) return engine.open(spec, host);
        const events = new Channel<TranscriptEvent>();
        return stubRun(spec.sessionId, events, () => {
          events.push({ kind: 'turn-finished', outcome: 'error', durationMs: 0, costUsd: 0 });
          events.push({ kind: 'status', status: 'idle' });
          events.close();
        });
      },
    });
    const first = setup(undefined, undefined, refusingFirst);
    const id = await newSession(first.workspace, first.client);
    await first.workspace.handle({ type: 'send', sessionId: id, text: 'refused at startup' });
    await first.client.until(
      () => first.client.events(id).some((e) => e.kind === 'turn-finished'),
      'the refused turn to end',
    );
    await first.workspace.handle({
      type: 'send',
      sessionId: id,
      text: promptOf(scenarios.plainReply),
    });
    await first.client.until(
      () => first.client.events(id).filter((e) => e.kind === 'turn-finished').length === 2,
      'the second turn to end',
    );
    expect(opens).toEqual([false, false]);
    await first.workspace.shutdown();

    const second = setup(first.dirs);
    await second.workspace.start();
    expect(sessionsOf(second.client).find((s) => s.id === id)?.expired).toBe(false);
  });

  it("doesn't call a session expired when its only turn was refused at startup", async () => {
    const refusing = (engine: Engine): Engine => ({
      ...reads(engine),
      open: (spec) => {
        const events = new Channel<TranscriptEvent>();
        return stubRun(spec.sessionId, events, () => {
          events.push({ kind: 'turn-finished', outcome: 'error', durationMs: 0, costUsd: 0 });
          events.push({ kind: 'status', status: 'idle' });
          events.close();
        });
      },
    });
    const first = setup(undefined, undefined, refusing);
    const id = await newSession(first.workspace, first.client);
    await first.workspace.handle({ type: 'send', sessionId: id, text: 'refused at startup' });
    await first.client.until(
      () => first.client.events(id).some((e) => e.kind === 'turn-finished'),
      'the refused turn to end',
    );
    await first.workspace.shutdown();

    const second = setup(first.dirs);
    await second.workspace.start();
    expect(sessionsOf(second.client).find((s) => s.id === id)?.expired).toBe(false);
  });

  it('stops a turn still waiting for the last process to close, and hands its message back', async () => {
    const { opened, slowToClose } = slowlyClosing();
    const { workspace, client } = setup(undefined, undefined, slowToClose, { idleCloseMs: 20 });
    const id = await newSession(workspace, client);
    await runTurn(workspace, client, id, promptOf(scenarios.plainReply));
    // The idle close begins and takes its time; a message sent now waits for it.
    await new Promise((resolve) => setTimeout(resolve, 60));
    await workspace.handle({ type: 'send', sessionId: id, text: 'stop me before I start' });
    expect(client.views.get(id)?.working).toBe(true);
    await workspace.handle({ type: 'stop', sessionId: id });
    await client.until(() => client.latest('queue-returned') !== undefined, 'the message back');
    expect(client.latest('queue-returned')?.messages.map((m) => m.text)).toEqual([
      'stop me before I start',
    ]);
    expect(opened).toHaveLength(1);
    expect(client.views.get(id)?.working).toBe(false);
  });

  it('starts no turn that waited for the last process to close, once its session is deleted', async () => {
    const { opened, closed, slowToClose } = slowlyClosing();
    const { workspace, client } = setup(undefined, undefined, slowToClose, { idleCloseMs: 20 });
    const id = await newSession(workspace, client);
    await runTurn(workspace, client, id, promptOf(scenarios.plainReply));
    await new Promise((resolve) => setTimeout(resolve, 60));
    await workspace.handle({ type: 'send', sessionId: id, text: 'never mind' });
    await workspace.handle({ type: 'delete-session', sessionId: id });
    await closed();
    expect(opened).toHaveLength(1);
  });

  it('takes no message for a session on its way out', async () => {
    const { opened, closed, slowToClose } = slowlyClosing();
    const { workspace, client } = setup(undefined, undefined, slowToClose);
    const id = await newSession(workspace, client);
    await runTurn(workspace, client, id, promptOf(scenarios.plainReply));
    const deleted = workspace.handle({ type: 'delete-session', sessionId: id });
    await expect(
      workspace.handle({ type: 'send', sessionId: id, text: 'one more thing' }),
    ).rejects.toThrow('That session is gone.');
    await workspace.handle({ type: 'rewind-files', sessionId: id, turnId: 't1', dryRun: false });
    expect(client.latest('rewind-result')?.result).toMatchObject({
      canRewind: false,
      error: 'That session is gone.',
    });
    await deleted;
    await closed();
    expect(opened).toHaveLength(1);
  });

  it('opens nothing for a session deleted while its conversation was being read', async () => {
    const first = setup();
    const id = await newSession(first.workspace, first.client);
    await runTurn(first.workspace, first.client, id, promptOf(scenarios.plainReply));
    await first.workspace.shutdown();

    const opened: string[] = [];
    const slowToRead = (engine: Engine): Engine => ({
      ...reads(engine),
      transcript: async (sessionId, dir) => {
        await new Promise((resolve) => setTimeout(resolve, 50));
        return engine.transcript(sessionId, dir);
      },
      open: (spec, host) => {
        opened.push(spec.sessionId);
        return engine.open(spec, host);
      },
    });
    const { workspace, client } = setup(first.dirs, undefined, slowToRead);
    const sent = workspace.handle({ type: 'send', sessionId: id, text: 'one more thing' });
    const refused = expect(sent).rejects.toThrow('That session is gone.');
    await workspace.handle({ type: 'delete-session', sessionId: id });
    await refused;
    expect(opened).toEqual([]);
    expect(client.views.has(id)).toBe(false);
  });

  it('stops saying a session waits for a seat once its queue is emptied', async () => {
    const { workspace, client } = setup(undefined, undefined, undefined, {
      settings: settingsWith({ maxWorkingSessions: 1 }),
    });
    const a = await newSession(workspace, client);
    const b = await anotherSession(workspace, client);
    await workspace.handle({
      type: 'send',
      sessionId: a,
      text: promptOf(scenarios.askQuestion),
    });
    await workspace.handle({ type: 'send', sessionId: b, text: promptOf(scenarios.plainReply) });
    const queued = client.views.get(b)?.queued[0];
    if (!queued) throw new Error('nothing queued');
    await workspace.handle({ type: 'unqueue', sessionId: b, queuedId: queued.id });
    expect(client.views.get(b)).toMatchObject({ queued: [], waitingForSlot: false });
  });

  it('answers a rewind it cannot do with the reason, rather than leaving it unanswered', async () => {
    const { workspace, client } = setup();
    const id = await newSession(workspace, client);
    await workspace.handle({
      type: 'send',
      sessionId: id,
      text: promptOf(scenarios.askQuestion),
    });
    const turn = client.events(id).find((e) => e.kind === 'user-turn');
    if (turn?.kind !== 'user-turn') throw new Error('no prompt');
    await workspace.handle({ type: 'rewind-files', sessionId: id, turnId: turn.id, dryRun: true });
    expect(client.latest('rewind-result')).toMatchObject({
      turnId: turn.id,
      result: { canRewind: false, error: expect.stringMatching(/turn/) as string },
    });
  });

  it('forks a session into its own mode, and a read-only one into the mode that never asks', async () => {
    const { workspace, client, dirs } = setup(undefined, undefined, undefined, {
      settings: settingsWith({ showModePicker: true }),
    });
    const modeOfFork = async (source: string, turnId: string) => {
      await workspace.handle({ type: 'fork-session', sessionId: source, turnId });
      const forkId = client.latest('fork-created')?.sessionId;
      return sessionsOf(client).find((s) => s.id === forkId)?.permissionMode;
    };
    claudeCodeSession(dirs.claude, { id: 'theirs', title: 'From the Claude app' });
    const id = await newSession(workspace, client);
    await runTurn(workspace, client, id, promptOf(scenarios.plainReply));
    const prompt = client.events(id).find((e) => e.kind === 'user-turn');
    if (prompt?.kind !== 'user-turn') throw new Error('no prompt');

    expect(await modeOfFork(id, prompt.id)).toBe('bypassPermissions');
    await workspace.handle({ type: 'set-permission-mode', sessionId: id, mode: 'acceptEdits' });
    expect(await modeOfFork(id, prompt.id)).toBe('acceptEdits');
    expect(await modeOfFork('theirs', 'theirs-user')).toBe('bypassPermissions');
  });

  it("leaves out sessions Claude Code lists from another worktree's folder", async () => {
    const otherFolder = (engine: Engine): Engine => ({
      ...reads(engine),
      open: (spec, host) => engine.open(spec, host),
      listSessions: async (dir) => [
        ...(await engine.listSessions(dir)),
        { sessionId: 'worktree', title: 'In a worktree', lastModified: 1, cwd: `${dir}-wt` },
      ],
    });
    const { workspace, client } = setup(undefined, undefined, otherFolder);
    await openProject(workspace, client);
    expect(sessionsOf(client).map((s) => s.id)).not.toContain('worktree');
  });
});

describe('settings the user should hear about', () => {
  it('tells each window when settings.json had values it could not use', () => {
    const { workspace } = setup(undefined, undefined, undefined, {
      settings: {
        ...settingsWith(),
        warning: 'settings.json has values MalÖrpenCode cannot use',
      },
    });
    const heard: EngineMessage[] = [];
    workspace.connect((message) => heard.push(message));
    expect(heard).toContainEqual({
      type: 'notice',
      message: 'settings.json has values MalÖrpenCode cannot use',
    });
  });
});

describe('project folders reached through a link', () => {
  it('keeps the sessions Claude Code lists under the real path of a linked folder', async () => {
    const real = realpathSync(tmp());
    const link = join(tmp(), 'linked-project');
    symlinkSync(real, link);
    const realCwd = (engine: Engine): Engine => ({
      ...reads(engine),
      open: (spec, host) => engine.open(spec, host),
      listSessions: () =>
        Promise.resolve([
          {
            sessionId: 'seen',
            title: 'Seen through the link',
            lastModified: 1,
            tag: 'openlort',
            cwd: real,
          },
        ]),
    });
    const { workspace, client } = setup(undefined, undefined, realCwd);
    await openProject(workspace, client, link);
    expect(sessionsOf(client).find((s) => s.id === 'seen')).toMatchObject({ expired: false });
  });
});

describe('the bar in the workspace', () => {
  type Bar = Extract<TranscriptEvent, { kind: 'bar' }>;
  const barEvents = (client: Client, id: string) =>
    client.events(id).filter((e): e is Bar => e.kind === 'bar');
  it('pours a shot with each message, after its prompt, and tells the window the tab', async () => {
    const { workspace, client } = setup();
    const id = await newSession(workspace, client);
    await workspace.handle({ type: 'send', sessionId: id, text: promptOf(scenarios.plainReply) });
    await client.until(() => finishedTurns(client.events(id)) === 1, 'the turn to end');
    const kinds = client.events(id).map((e) => e.kind);
    expect(kinds.indexOf('bar')).toBe(kinds.indexOf('user-turn') + 1);
    expect(barEvents(client, id)[0]?.label).toBe('Shot #1 · Malört Face');
    expect(client.latest('bar')?.bar).toMatchObject({ sessionId: id, level: 1 });
    expect(client.latest('snapshot')?.bars).toEqual([]);
  });

  it('passes him out once his Blackout turn is over, and Send and the switch wait', async () => {
    const { workspace, client } = setup(undefined, undefined, undefined, nearlyOut());
    const id = await newSession(workspace, client);
    await workspace.handle({ type: 'send', sessionId: id, text: promptOf(scenarios.plainReply) });
    await client.until(() => finishedTurns(client.events(id)) === 1, 'the turn to end');
    await client.until(() => client.latest('bar')?.bar.asleepUntil != null, 'the nap');
    expect(barEvents(client, id).map((e) => e.label)).toEqual([
      'Shot #12 · Blackout',
      "Bartender: he's out cold. Let him sleep it off.",
    ]);
    await expect(
      workspace.handle({ type: 'send', sessionId: id, text: 'wake up' }),
    ).rejects.toThrow(/asleep/);
    await expect(
      workspace.handle({ type: 'set-designated-driver', sessionId: id, on: true }),
    ).rejects.toThrow(/asleep/);
  });

  it('finishes the job when a drip takes him to Blackout mid-turn, then hands the queue back', async () => {
    const dirs = { store: tmp(), claude: tmp() };
    const engine = new ScriptedEngine({
      scenarios: Object.values(scenarios),
      storeDir: dirs.claude,
      stepDelayMs: 20,
    });
    const workspace = new Workspace(engine, Store.open(join(dirs.store, 'openlort.db')), {
      settings: settingsWith({ dripToolCalls: 1 }),
      bar: { tickMs: 0, testing: { startTab: { level: 10 }, napMs: 60_000 } },
    });
    const client = new Client();
    workspace.connect((message) => client.receive(message));
    const id = await newSession(workspace, client);
    await workspace.handle({
      type: 'send',
      sessionId: id,
      text: promptOf(scenarios.steadySubagent),
    });
    await workspace.handle({ type: 'send', sessionId: id, text: 'queued while he drinks' });
    await client.until(() => finishedTurns(client.events(id)) === 1, 'the turn to end');
    await client.until(() => client.latest('queue-returned') !== undefined, 'the queue back');
    expect(barEvents(client, id).map((e) => e.label)).toEqual([
      'Shot #11 · Hammered',
      'Drip: shot #12 · Blackout',
      "Bartender: he's out cold. Let him sleep it off.",
    ]);
    // The Agent call was running when he reached Blackout: it finished, and so did the turn.
    const agent = client.events(id).find((e) => e.kind === 'tool-call' && e.name === 'Agent');
    const result = client
      .events(id)
      .find(
        (e) =>
          e.kind === 'tool-result' &&
          agent?.kind === 'tool-call' &&
          e.toolUseId === agent.toolUseId,
      );
    expect(result).toMatchObject({ isError: false });
    expect(turnEnds(client.events(id))).toMatchObject([{ outcome: 'success' }]);
    expect(client.latest('queue-returned')?.messages.map((m) => m.text)).toEqual([
      'queued while he drinks',
    ]);
  });

  it('does the job his last shot came with before he sleeps', async () => {
    const { workspace, client } = setup(undefined, undefined, undefined, nearlyOut());
    const id = await newSession(workspace, client);
    await runTurn(workspace, client, id, promptOf(scenarios.bashPermission));
    const events = client.events(id);
    const at = (found: (e: TranscriptEvent) => boolean) => events.findIndex(found);
    const ran = at((e) => e.kind === 'tool-result');
    expect(events[ran]).toMatchObject({
      isError: false,
      content: expect.stringContaining('one Malört, neat') as string,
    });
    expect(at((e) => e.kind === 'bar' && e.state === 'blackout')).toBeLessThan(ran);
    expect(at((e) => e.kind === 'bar' && e.type === 'passed-out')).toBeGreaterThan(ran);
    expect(turnEnds(events)).toMatchObject([{ outcome: 'success' }]);
  });

  it('lets a project start its sessions with the designated driver on', async () => {
    const { workspace, client } = setup();
    const id = await newSession(workspace, client);
    const projectId = client.latest('workspace')?.sessions.find((s) => s.id === id)?.projectId;
    await workspace.handle({
      type: 'set-project-designated-driver',
      projectId: projectId ?? '',
      on: true,
    });
    await workspace.handle({ type: 'new-session', projectId: projectId ?? '' });
    expect(client.latest('bar')?.bar).toMatchObject({ designatedDriver: true });
  });

  it('switches the designated driver for a session, and says so in its transcript', async () => {
    const { workspace, client } = setup();
    const id = await newSession(workspace, client);
    await workspace.handle({ type: 'set-designated-driver', sessionId: id, on: true });
    expect(client.latest('bar')?.bar).toMatchObject({ designatedDriver: true });
    expect(barEvents(client, id).at(-1)?.label).toBe("Lame. Fine. Claude's on soda water.");
  });

  it('leaves a Blackout turn running however long it takes, and Stop still ends it', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval'] });
    try {
      const calls: string[] = [];
      const { workspace, client } = setup(
        undefined,
        undefined,
        (engine) => ({
          ...reads(engine),
          open: (spec, host) => {
            const events = new Channel<TranscriptEvent>();
            return {
              ...stubRun(spec.sessionId, events, () => undefined),
              send: (message) => {
                events.push({ kind: 'user-turn', id: message.id, text: message.text });
                events.push({ kind: 'status', status: 'running' });
                host.bar?.turnContext();
              },
              interrupt: () => {
                calls.push('interrupt');
                events.push({
                  kind: 'turn-finished',
                  outcome: 'interrupted',
                  durationMs: 0,
                  costUsd: 0,
                });
                return Promise.resolve();
              },
              close: () => {
                calls.push('close');
                events.close();
                return Promise.resolve();
              },
            };
          },
        }),
        nearlyOut(),
      );
      const id = await newSession(workspace, client);
      await workspace.handle({ type: 'send', sessionId: id, text: 'one more' });
      await vi.advanceTimersByTimeAsync(6 * 60 * 60_000);
      expect(calls).toEqual([]);
      expect(client.views.get(id)?.working).toBe(true);
      expect(client.latest('bar')?.bar).toMatchObject({ passingOut: true, asleepUntil: null });

      await workspace.handle({ type: 'stop', sessionId: id });
      await vi.advanceTimersByTimeAsync(0);
      expect(calls).toEqual(['interrupt']);
      expect(client.latest('bar')?.bar.asleepUntil).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('closing time at 2 a.m.', () => {
  it("hands a waiting session's message back instead of sending it to a session put to sleep", async () => {
    const { workspace, client } = setup(undefined, undefined, undefined, {
      settings: settingsWith({ maxWorkingSessions: 1, chaos: 'regular' }),
      bar: { tickMs: 0, testing: { startTab: { level: 4 } } },
    });
    const a = await newSession(workspace, client);
    const b = await anotherSession(workspace, client);
    await workspace.handle({
      type: 'send',
      sessionId: a,
      text: promptOf(scenarios.askQuestion),
    });
    await workspace.handle({ type: 'send', sessionId: b, text: 'one for the road' });
    await client.until(
      () => client.events(a).some((e) => e.kind === 'question-request'),
      'the question',
    );

    workspace.closingTime();
    expect(client.latest('queue-returned')).toMatchObject({
      sessionId: b,
      messages: [{ text: 'one for the road' }],
    });
    expect(workspace.bar.isAsleep(b)).toBe(true);

    const card = client.events(a).find((e) => e.kind === 'question-request');
    if (card?.kind !== 'question-request') throw new Error('no card');
    await workspace.handle({
      type: 'answer-question',
      sessionId: a,
      requestId: card.request.requestId,
      answers: null,
    });
    await client.until(() => finishedTurns(client.events(a)) === 1, 'the first turn');
    expect(client.events(b).some((e) => e.kind === 'user-turn')).toBe(false);
    expect(client.views.get(b)).toMatchObject({ working: false, queued: [] });
  });
});

describe('closing time, as a turn starts', () => {
  it('lets a turn cut off before its shot was poured finish its job, then puts him to sleep', async () => {
    // The workspace closing time is called on, once it exists.
    const fired: { workspace?: Workspace } = {};
    const { workspace, client } = setup(
      undefined,
      undefined,
      (engine) => ({
        ...reads(engine),
        open: (spec, host) => {
          const bar = host.bar;
          if (bar === undefined) throw new Error('no bar hooks');
          return engine.open(spec, {
            ...host,
            bar: {
              ...bar,
              turnContext: () => {
                // Closing time comes after the turn started, before its prompt's hook pours.
                fired.workspace?.closingTime();
                return bar.turnContext();
              },
            },
          });
        },
      }),
      {
        settings: settingsWith({ chaos: 'regular' }),
        bar: { tickMs: 0, testing: { startTab: { level: 4 } } },
      },
    );
    fired.workspace = workspace;
    const id = await newSession(workspace, client);
    await runTurn(workspace, client, id, promptOf(scenarios.bashPermission));
    expect(client.events(id).find((e) => e.kind === 'tool-result')).toMatchObject({
      isError: false,
    });
    expect(turnEnds(client.events(id))).toMatchObject([{ outcome: 'success' }]);
    expect(client.latest('bar')?.bar.asleepUntil).not.toBeNull();
  });

  it('roasts no model switch made in a project that holds pranks', async () => {
    const { workspace, client } = setup(undefined, undefined, undefined, {
      settings: settingsWith({ chaos: 'regular' }),
      pranks: { testing: { spacing: false } },
    });
    const id = await newSession(workspace, client);
    const project = client.latest('workspace')?.projects[0];
    if (!project) throw new Error('no project');
    await workspace.handle({ type: 'set-project-pranks-held', projectId: project.id, held: true });
    for (const model of ['opus', 'sonnet']) {
      await workspace.handle({ type: 'set-model', sessionId: id, model }).catch(() => undefined);
    }
    await workspace.handle({ type: 'set-project-pranks-held', projectId: project.id, held: false });
    const shown = [1, 2, 3].flatMap(
      () =>
        workspace.prankAnswer({
          type: 'prank-trigger',
          trigger: 'turn-finished',
          requestId: null,
          held: false,
          sessionId: id,
        }).toasts,
    );
    expect(shown.map((t) => t.text)).not.toContain(
      "You switched models again. It's not the model, bud.",
    );
  });
});

describe('sober folders', () => {
  /** A home folder with a project at work in it and one that is not. */
  function atWork(settings = settingsWith()) {
    const home = realpathSync(tmp());
    const { workspace, client } = setup(undefined, undefined, undefined, { home, settings });
    const open = async (...path: string[]) => {
      const folder = join(home, ...path);
      mkdirSync(folder, { recursive: true });
      await workspace.handle({ type: 'open-project', path: folder });
      return () => {
        const project = client.latest('workspace')?.projects.find((p) => p.path === folder);
        if (!project) throw new Error(`no project at ${folder}`);
        return project;
      };
    };
    const setFolders = (...soberFolders: string[]) =>
      workspace.handle({ type: 'update-settings', settings: { soberFolders } });
    return { home, workspace, client, open, setFolders };
  }
  const SOBER = { inSoberFolder: true, designatedDriver: true, pranksHeld: true };
  const NOT_SOBER = { inSoberFolder: false, designatedDriver: false, pranksHeld: false };

  it('keep every project inside sober, whenever the folder was added', async () => {
    const { home, workspace, client, open, setFolders } = atWork();
    const before = await open('work', 'app');
    const fun = await open('fun');
    expect(before()).toMatchObject(NOT_SOBER);

    await setFolders(join(home, 'work'));
    expect(client.latest('settings')?.settings.soberFolders).toEqual(['~/work']);
    const after = await open('work', 'clients', 'site');
    expect(before()).toMatchObject(SOBER);
    expect(after()).toMatchObject(SOBER);
    expect(fun()).toMatchObject(NOT_SOBER);

    await workspace.handle({ type: 'new-session', projectId: before().id });
    expect(client.latest('bar')?.bar).toMatchObject({ designatedDriver: true });
    const sessionId = client.latest('session-view')?.view.sessionId ?? '';
    const gag = {
      type: 'prank-trigger',
      trigger: 'gag-click',
      requestId: 'r',
      held: false,
    } as const;
    expect(workspace.prankAnswer({ ...gag, sessionId }).popup).toBeNull();
  });

  it('let go of the projects inside when they are taken off the list', async () => {
    const { home, workspace, client, open, setFolders } = atWork();
    const app = await open('work', 'app');
    await workspace.handle({
      type: 'set-project-designated-driver',
      projectId: app().id,
      on: true,
    });
    await setFolders(join(home, 'work'));
    await setFolders();
    expect(app()).toMatchObject(NOT_SOBER);
    await workspace.handle({ type: 'new-session', projectId: app().id });
    expect(client.latest('bar')?.bar).toMatchObject({ designatedDriver: false });
  });

  it('keep a fork sober, whatever its session was at the message it starts from', async () => {
    const { home, workspace, client, open, setFolders } = atWork();
    const app = await open('work', 'app');
    const fun = await open('fun');
    const forkOf = async (projectId: string) => {
      await workspace.handle({ type: 'new-session', projectId });
      const id = client.latest('session-view')?.view.sessionId ?? '';
      await runTurn(workspace, client, id, promptOf(scenarios.plainReply));
      await setFolders(join(home, 'work'));
      const turnId = client.events(id).find((e) => e.kind === 'user-turn')?.id ?? '';
      await workspace.handle({ type: 'fork-session', sessionId: id, turnId });
      return client.latest('fork-created')?.sessionId ?? '';
    };
    const driving = (id: string) =>
      client.messages.findLast((m) => m.type === 'bar' && m.bar.sessionId === id);

    const sober = await forkOf(app().id);
    expect(driving(sober)).toMatchObject({ bar: { designatedDriver: true } });
    await runTurn(workspace, client, sober, promptOf(scenarios.plainReply));
    expect(driving(sober)).toMatchObject({ bar: { level: 0, state: 'designated-driver' } });
    expect(driving(await forkOf(fun().id))).toMatchObject({ bar: { designatedDriver: false } });
  });

  it("are not overruled by a project's own switches", async () => {
    const { home, workspace, open, setFolders } = atWork();
    const app = await open('work', 'app');
    await setFolders(join(home, 'work'));
    const projectId = app().id;
    for (const command of [
      { type: 'set-project-designated-driver', projectId, on: false },
      { type: 'set-project-pranks-held', projectId, held: false },
    ] as const) {
      await expect(workspace.handle(command)).rejects.toThrow(/sober folder/);
    }
    expect(app()).toMatchObject(SOBER);
  });

  it('are read from settings.json at start, one written by hand included', async () => {
    const file = join(tmp(), 'settings.json');
    writeFileSync(file, JSON.stringify({ warningAccepted: true, soberFolders: ['~/work'] }));
    const { open } = atWork(SettingsFile.open(file));
    expect((await open('work', 'app'))()).toMatchObject(SOBER);
    expect((await open('fun'))()).toMatchObject(NOT_SOBER);
  });

  it('are listed once, however often they are added', async () => {
    const { home, client, setFolders } = atWork();
    await setFolders('~/work', join(home, 'work'), '/srv');
    expect(client.latest('settings')?.settings.soberFolders).toEqual(['~/work', '/srv']);
  });
});

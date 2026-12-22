import { randomUUID } from 'node:crypto';
import { cpSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tempDir } from '../../scripts/temp-run';
import type { EngineHost, OutgoingMessage, Run } from '../../src/engine/claude/engine';
import { ScriptedEngine } from '../../src/engine/claude/scripted/scripted-engine';
import type { Scenario } from '../../src/engine/claude/scripted/scenario';
import type { BrowserLink } from '../../src/engine/mcp/browser-tools';
import type {
  PermissionDecision,
  QuestionAnswers,
  TranscriptEvent,
} from '../../src/shared/transcript';
import { promptOf, recordedCatalog, scenarios } from '../fixtures/scenarios';
import { catalogFrom } from '../../src/engine/claude/sdk-events';

type Of<K extends TranscriptEvent['kind']> = Extract<TranscriptEvent, { kind: K }>;

const allScenarios = Object.values(scenarios);
const project = '/tmp/openlort-fixture';

function engine(storeDir = tempDir('scripted')) {
  return new ScriptedEngine({ scenarios: allScenarios, storeDir });
}

function host(
  decision: PermissionDecision = { behavior: 'allow-once' },
  answers: QuestionAnswers | null = { 'Which glass do you want?': 'Shot glass' },
): EngineHost {
  return {
    decidePermission: () => Promise.resolve(decision),
    answerQuestion: () => Promise.resolve(answers),
  };
}

function open(e: ScriptedEngine, h: EngineHost = host(), sessionId = randomUUID(), cwd = project) {
  return e.open({ sessionId, cwd, resume: false, permissionMode: 'default' }, h);
}

/** A prompt to send, with an id of its own. */
function message(text: string, images: OutgoingMessage['images'] = []): OutgoingMessage {
  return { id: randomUUID(), text, images };
}

async function untilTurnEnds(run: Run, onEvent?: (e: TranscriptEvent) => void) {
  const events: TranscriptEvent[] = [];
  for await (const event of run.events) {
    events.push(event);
    onEvent?.(event);
    if (event.kind === 'turn-finished') break;
  }
  return events;
}

const ofKind = <K extends TranscriptEvent['kind']>(events: TranscriptEvent[], kind: K) =>
  events.filter((e): e is Of<K> => e.kind === kind);

describe('the scripted engine on recorded conversations', () => {
  it('streams a plain reply, then replaces the streamed text with the finished block', async () => {
    const run = open(engine());
    run.send(message(promptOf(scenarios.plainReply)));
    const events = await untilTurnEnds(run);

    expect(events[0]).toMatchObject({ kind: 'user-turn', text: promptOf(scenarios.plainReply) });
    const started = ofKind(events, 'session-started')[0];
    expect(started?.cwd).toBe(project);
    const deltas = ofKind(events, 'text-delta');
    const [final] = ofKind(events, 'text');
    expect(deltas.length).toBeGreaterThan(0);
    expect(final?.text).toMatch(/welcome/i);
    expect(deltas.every((d) => d.itemId === final?.itemId)).toBe(true);
    expect(deltas.map((d) => d.text).join('')).toBe(final?.text);
    expect(ofKind(events, 'turn-finished')[0]?.outcome).toBe('success');
  });

  it('asks before a Bash command and shows its output once allowed', async () => {
    const run = open(engine());
    run.send(message(promptOf(scenarios.bashPermission)));
    const events = await untilTurnEnds(run);

    const [request] = ofKind(events, 'permission-request');
    expect(request?.request.toolName).toBe('Bash');
    const [call] = ofKind(events, 'tool-call');
    expect(call?.name).toBe('Bash');
    const [result] = ofKind(events, 'tool-result');
    expect(result).toMatchObject({ toolUseId: call?.toolUseId, isError: false });
    expect(result?.content).toContain('one Malört, neat');
    expect(ofKind(events, 'turn-finished')[0]?.outcome).toBe('success');
  });

  it('ends the turn with the denial as the result when a card is denied', async () => {
    const run = open(engine(), host({ behavior: 'deny', note: 'Not tonight.' }));
    run.send(message(promptOf(scenarios.bashPermission)));
    const events = await untilTurnEnds(run);

    const [result] = ofKind(events, 'tool-result');
    expect(result).toMatchObject({ isError: true, content: 'Not tonight.' });
    expect(ofKind(events, 'text')).toEqual([]);
    expect(events.at(-1)?.kind).toBe('turn-finished');
  });

  it('turns AskUserQuestion into a question card', async () => {
    const run = open(engine());
    run.send(message(promptOf(scenarios.askQuestion)));
    const events = await untilTurnEnds(run);

    const [question] = ofKind(events, 'question-request');
    expect(question?.request.questions[0]?.options.map((o) => o.label)).toEqual([
      'Shot glass',
      'Rocks glass',
    ]);
    expect(ofKind(events, 'question-resolved')).toHaveLength(1);
    expect(ofKind(events, 'permission-request')).toEqual([]);
    expect(ofKind(events, 'turn-finished')[0]?.outcome).toBe('success');
  });

  it("nests a subagent's work under the Agent call", async () => {
    const run = open(engine());
    run.send(message(promptOf(scenarios.subagent)));
    const events = await untilTurnEnds(run);

    const [start] = ofKind(events, 'subagent-start');
    expect(start?.agentType).toBe('general-purpose');
    const nested = ofKind(events, 'tool-call').filter(
      (c) => c.parentToolUseId === start?.toolUseId,
    );
    expect(nested.map((c) => c.name)).toContain('Read');
    expect(ofKind(events, 'subagent-end')[0]?.toolUseId).toBe(start?.toolUseId);
  });

  it('shows MCP tool calls, web fetches and pushes as tool calls', async () => {
    const e = engine();
    const names: string[] = [];
    for (const scenario of [scenarios.mcpTool, scenarios.webfetch, scenarios.gitPush]) {
      const run = open(e);
      run.send(message(promptOf(scenario)));
      names.push(...ofKind(await untilTurnEnds(run), 'tool-call').map((c) => c.name));
    }
    expect(names).toEqual(expect.arrayContaining(['mcp__bar__pour', 'WebFetch', 'Bash']));
  });

  it('stops mid-stream on interrupt and keeps the conversation in the transcript', async () => {
    const storeDir = tempDir('scripted');
    const e = new ScriptedEngine({ scenarios: allScenarios, storeDir, stepDelayMs: 5 });
    const sessionId = randomUUID();
    const run = open(e, host(), sessionId);
    run.send(message(promptOf(scenarios.interrupted)));
    let interrupted = false;
    const events = await untilTurnEnds(run, (event) => {
      if (event.kind === 'text-delta' && !interrupted) {
        interrupted = true;
        void run.interrupt();
      }
    });

    expect(ofKind(events, 'turn-finished')[0]?.outcome).toBe('interrupted');
    expect(ofKind(events, 'text-delta').length).toBeLessThan(5);
    const stored = await new ScriptedEngine({ scenarios: [], storeDir }).transcript(sessionId);
    expect(stored.map((s) => s.kind)).toEqual(['user-turn', 'thinking', 'turn-finished']);
  });

  it('reads a finished conversation back after a restart, tagged as an MalÖrpenCode session', async () => {
    const storeDir = tempDir('scripted');
    const sessionId = randomUUID();
    const run = open(new ScriptedEngine({ scenarios: allScenarios, storeDir }), host(), sessionId);
    run.send(message(promptOf(scenarios.bashPermission)));
    await untilTurnEnds(run);
    await run.close();

    const restarted = new ScriptedEngine({ scenarios: [], storeDir });
    const stored = await restarted.transcript(sessionId);
    expect(stored.map((s) => s.kind)).toEqual(['user-turn', 'tool-call', 'tool-result', 'text']);
    const listed = await restarted.listSessions(project);
    expect(listed.map((s) => [s.sessionId, s.tag])).toEqual([[sessionId, 'openlort']]);
    expect(listed[0]?.title).toContain('echo');
  });
});

describe('the scripted engine on workspace actions', () => {
  const PNG = { mediaType: 'image/png' as const, data: 'iVBORw0KGgo=' };

  it('keeps the id and the images it was given for each prompt', async () => {
    const storeDir = tempDir('scripted');
    const sessionId = randomUUID();
    const run = open(new ScriptedEngine({ scenarios: allScenarios, storeDir }), host(), sessionId);
    const prompt = message(promptOf(scenarios.plainReply), [PNG]);
    run.send(prompt);
    const [turn] = ofKind(await untilTurnEnds(run), 'user-turn');
    expect(turn).toEqual({ kind: 'user-turn', id: prompt.id, text: prompt.text, images: [PNG] });

    const [stored] = ofKind(await engine(storeDir).transcript(sessionId), 'user-turn');
    expect(stored).toEqual(turn);
  });

  it('forks a conversation up to just before one of its prompts', async () => {
    const storeDir = tempDir('scripted');
    const e = engine(storeDir);
    const sessionId = randomUUID();
    const run = open(e, host(), sessionId);
    const first = message(promptOf(scenarios.plainReply));
    const second = message(promptOf(scenarios.bashPermission));
    run.send(first);
    await untilTurnEnds(run);
    run.send(second);
    await untilTurnEnds(run);

    const forkId = await e.fork(sessionId, project, second.id);
    if (forkId === null) throw new Error('the fork is empty');
    const forked = await e.transcript(forkId);
    expect(ofKind(forked, 'user-turn').map((t) => t.text)).toEqual([first.text]);
    expect(ofKind(forked, 'text')[0]?.text).toMatch(/welcome/i);
    const listed = await e.listSessions(project);
    expect(listed.find((s) => s.sessionId === forkId)?.tag).toBe('openlort');

    expect(await e.fork(sessionId, project, first.id)).toBeNull();
  });

  it("rewinds the files Claude's Edit changed to how they were at the prompt", async () => {
    const cwd = realpathSync(tempDir('rewind'));
    cpSync(resolve(import.meta.dirname, '../fixtures/projects/bar-tab'), cwd, { recursive: true });
    const tab = join(cwd, 'tab.txt');
    writeFileSync(tab, 'one Malört\n');
    const run = open(engine(), host(), randomUUID(), cwd);
    const edit = message(promptOf(scenarios.editFile));
    run.send(edit);
    const events = await untilTurnEnds(run);
    expect(ofKind(events, 'tool-call').find((c) => c.name === 'Edit')?.input.file_path).toBe(tab);
    expect(readFileSync(tab, 'utf8')).toBe('two Malörts\n');

    const preview = await run.rewindFiles(edit.id, true);
    expect(preview).toMatchObject({ canRewind: true, filesChanged: [tab] });
    expect(readFileSync(tab, 'utf8')).toBe('two Malörts\n');

    await run.rewindFiles(edit.id, false);
    expect(readFileSync(tab, 'utf8')).toBe('one Malört\n');
  });

  it('offers the models and commands Claude Code offered when it was recorded', async () => {
    const e = new ScriptedEngine({
      scenarios: allScenarios,
      storeDir: tempDir('scripted'),
      catalog: catalogFrom(recordedCatalog.models, recordedCatalog.commands),
    });
    const catalog = await e.catalog(project);
    expect(catalog.models.find((m) => m.value === 'sonnet')?.efforts).toContain('high');
    expect(catalog.commands.map((c) => c.name)).toEqual(
      expect.arrayContaining(['compact', 'example-skill']),
    );
  });
});

/** The result message a real turn ended with. */
function recordedResult(): Scenario['steps'][number] {
  const step = scenarios.plainReply.steps.find((s) => 'sdk' in s && s.sdk.type === 'result');
  if (!step) throw new Error('no result in the recording');
  return step;
}

describe('browser tool calls in a replay', () => {
  /** A short conversation with one browser tool call, shaped like a recording. */
  const browsing: Scenario = {
    name: 'browsing',
    description: 'One navigate call.',
    steps: [
      { userTurn: 'Open the bar TV.' },
      {
        sdk: {
          type: 'assistant',
          message: {
            role: 'assistant',
            content: [
              {
                type: 'tool_use',
                id: 'toolu_nav',
                name: 'mcp__openlort_browser__navigate',
                input: { url: 'http://off.localhost/' },
              },
            ],
          },
          parent_tool_use_id: null,
        },
      },
      {
        sdk: {
          type: 'user',
          message: {
            role: 'user',
            content: [
              { type: 'tool_result', tool_use_id: 'toolu_nav', content: 'what the recording saw' },
            ],
          },
          parent_tool_use_id: null,
        },
      },
      recordedResult(),
    ],
  };

  it("go to the real browser tools, and the browser's answer replaces the recorded one", async () => {
    const calls: { sessionId: string; tool: string; input: Record<string, unknown> }[] = [];
    const browser: BrowserLink = {
      call(sessionId, tool, input) {
        calls.push({ sessionId, tool, input });
        return Promise.resolve({
          content: [
            { type: 'text', text: 'Asked for off.localhost; the bar TV swapped it.' },
            { type: 'image', data: 'iVBORw0KGgo=', mimeType: 'image/png' },
          ],
          isError: false,
        });
      },
      closeSession: () => undefined,
    };
    const scripted = new ScriptedEngine({
      scenarios: [browsing],
      storeDir: tempDir('scripted'),
      browser,
    });
    const sessionId = randomUUID();
    const run = open(scripted, host(), sessionId);
    run.send(message('Open the bar TV.'));
    const events = await untilTurnEnds(run);

    expect(calls).toEqual([
      { sessionId, tool: 'navigate', input: { url: 'http://off.localhost/' } },
    ]);
    expect(ofKind(events, 'tool-result')).toEqual([
      {
        kind: 'tool-result',
        toolUseId: 'toolu_nav',
        isError: false,
        content: 'Asked for off.localhost; the bar TV swapped it.\n[image]',
        images: [{ mediaType: 'image/png', data: 'iVBORw0KGgo=' }],
        parentToolUseId: null,
      },
    ]);
    // What was replayed is what the transcript keeps.
    const kept = await scripted.transcript(sessionId);
    expect(ofKind(kept, 'tool-result')[0]?.content).toContain('swapped it');
  });
});

describe('a denied browser call in a replay', () => {
  it('never reaches the browser', async () => {
    const calls: string[] = [];
    const browser: BrowserLink = {
      call(_sessionId, tool) {
        calls.push(tool);
        return Promise.resolve({ content: [{ type: 'text', text: 'ran' }], isError: false });
      },
      closeSession: () => undefined,
    };
    const scripted = new ScriptedEngine({
      scenarios: [scenarios.browser],
      storeDir: tempDir('scripted'),
      browser,
    });
    const run = open(scripted, host({ behavior: 'deny', note: 'not now' }));
    run.send(message(promptOf(scenarios.browser)));
    const events = await untilTurnEnds(run);
    expect(ofKind(events, 'permission-request').length).toBeGreaterThan(0);
    expect(calls).toEqual([]);
  });
});

describe("the scripted engine runs the bar's hooks where Claude Code would", () => {
  type Answer = Awaited<ReturnType<NonNullable<EngineHost['bar']>['gate']>>;
  const barHost = (
    gate: (toolName: string) => Answer,
    record: { prompts: number; calls: { toolUseId: string; mainThread: boolean }[] },
    decision: PermissionDecision = { behavior: 'allow-once' },
    requests: unknown[] = [],
  ): EngineHost => ({
    decidePermission: (request) => {
      requests.push(request);
      return Promise.resolve(decision);
    },
    answerQuestion: () => Promise.resolve(null),
    bar: {
      turnContext: () => {
        record.prompts += 1;
        return 'block';
      },
      gate: (call) => Promise.resolve(gate(call.toolName)),
      afterToolCall: (call) => {
        record.calls.push(call);
        return null;
      },
    },
  });

  it('takes the prompt with the bar-tab block, and counts every call, saying whose it was', async () => {
    const record = { prompts: 0, calls: [] as { toolUseId: string; mainThread: boolean }[] };
    const run = open(
      engine(),
      barHost(() => ({ decision: 'pass' }), record),
    );
    run.send(message(promptOf(scenarios.subagent)));
    await untilTurnEnds(run);
    expect(record.prompts).toBe(1);
    expect(record.calls.map((c) => c.mainThread)).toEqual([false, true]);
  });

  it("ends the turn with the gate's refusal as the call's result", async () => {
    const record = { prompts: 0, calls: [] as { toolUseId: string; mainThread: boolean }[] };
    const requests: unknown[] = [];
    const run = open(
      engine(),
      barHost(
        () => ({ decision: 'deny', message: 'Bartender: no.' }),
        record,
        { behavior: 'allow-once' },
        requests,
      ),
    );
    run.send(message(promptOf(scenarios.gitPush)));
    const events = await untilTurnEnds(run);
    const [result] = ofKind(events, 'tool-result');
    expect(result).toMatchObject({ isError: true, content: 'Bartender: no.' });
    expect(requests).toEqual([]);
  });

  it('skips the recorded ask in bypass permissions when the gate lets the call through', async () => {
    const record = { prompts: 0, calls: [] as { toolUseId: string; mainThread: boolean }[] };
    const requests: unknown[] = [];
    const run = engine().open(
      { sessionId: randomUUID(), cwd: project, resume: false, permissionMode: 'bypassPermissions' },
      barHost(() => ({ decision: 'pass' }), record, { behavior: 'deny' }, requests),
    );
    run.send(message(promptOf(scenarios.bashPermission)));
    await untilTurnEnds(run);
    expect(requests).toEqual([]);
  });
});

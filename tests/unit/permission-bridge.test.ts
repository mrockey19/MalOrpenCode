import type { PermissionUpdate } from '@anthropic-ai/claude-agent-sdk';
import { describe, expect, it } from 'vitest';
import { createCanUseTool } from '../../src/engine/claude/permission-bridge';
import type { EngineHost } from '../../src/engine/claude/engine';
import type {
  PermissionDecision,
  PermissionRequest,
  QuestionAnswers,
  QuestionRequest,
  TranscriptEvent,
} from '../../src/shared/transcript';

function hostAnswering(
  decision: PermissionDecision,
  answers: QuestionAnswers | null = null,
): EngineHost & { requests: PermissionRequest[]; questions: QuestionRequest[] } {
  const requests: PermissionRequest[] = [];
  const questions: QuestionRequest[] = [];
  return {
    requests,
    questions,
    decidePermission: (request) => {
      requests.push(request);
      return Promise.resolve(decision);
    },
    answerQuestion: (request) => {
      questions.push(request);
      return Promise.resolve(answers);
    },
  };
}

const call = (overrides: Record<string, unknown> = {}) => ({
  signal: new AbortController().signal,
  toolUseID: 'toolu_1',
  requestId: 'req_1',
  ...overrides,
});

const sessionRule: PermissionUpdate = {
  type: 'addRules',
  rules: [{ toolName: 'Bash', ruleContent: 'npm test:*' }],
  behavior: 'allow',
  destination: 'session',
};
const userRule: PermissionUpdate = {
  type: 'addRules',
  rules: [{ toolName: 'Bash', ruleContent: 'npm test:*' }],
  behavior: 'allow',
  destination: 'userSettings',
};
const localRule: PermissionUpdate = { ...sessionRule, destination: 'localSettings' };
const modeChange: PermissionUpdate = {
  type: 'setMode',
  mode: 'bypassPermissions',
  destination: 'session',
};

describe('the approval card bridge', () => {
  it('asks the host and lets the call run on Allow once', async () => {
    const events: TranscriptEvent[] = [];
    const host = hostAnswering({ behavior: 'allow-once' });
    const canUseTool = createCanUseTool(host, (e) => events.push(e));

    const result = await canUseTool('Bash', { command: 'echo hi' }, call());

    expect(result).toEqual({ behavior: 'allow' });
    expect(host.requests[0]).toMatchObject({
      toolName: 'Bash',
      input: { command: 'echo hi' },
      toolUseId: 'toolu_1',
    });
    expect(events.map((e) => e.kind)).toEqual(['permission-request', 'permission-resolved']);
  });

  it('shows the path Claude Code says is outside the allowed folders', async () => {
    const host = hostAnswering({ behavior: 'deny' });
    await createCanUseTool(host, () => {})(
      'Read',
      { file_path: '/etc/hosts' },
      call({ blockedPath: '/etc/hosts' }),
    );
    expect(host.requests[0]?.blockedPath).toBe('/etc/hosts');
  });

  it('passes a deny and its note back to Claude', async () => {
    const host = hostAnswering({ behavior: 'deny', note: 'not that one' });
    const result = await createCanUseTool(host, () => {})('Bash', { command: 'ls' }, call());
    expect(result).toEqual({ behavior: 'deny', message: 'not that one' });
  });

  it('never lets Always allow change the mode or write user settings', async () => {
    const host = hostAnswering({ behavior: 'always-allow' });
    const result = await createCanUseTool(host, () => {})(
      'Bash',
      { command: 'npm test' },
      call({ suggestions: [modeChange, userRule, sessionRule] }),
    );
    expect(host.requests[0]?.alwaysAllow).toEqual({
      rules: [{ rule: 'Bash(npm test:*)', savedTo: 'session' }],
    });
    expect(result).toEqual({ behavior: 'allow', updatedPermissions: [sessionRule] });
  });

  it('says where each rule Always allow adds is saved', async () => {
    const host = hostAnswering({ behavior: 'always-allow' });
    const folder: PermissionUpdate = {
      type: 'addDirectories',
      directories: ['/tmp/bar'],
      destination: 'session',
    };
    await createCanUseTool(host, () => {})('Bash', {}, call({ suggestions: [localRule, folder] }));
    expect(host.requests[0]?.alwaysAllow).toEqual({
      rules: [
        { rule: 'Bash(npm test:*)', savedTo: 'project-local' },
        { rule: 'folder /tmp/bar', savedTo: 'session' },
      ],
    });
  });

  it('offers no Always allow when the only suggestions are ones it may not use', async () => {
    const host = hostAnswering({ behavior: 'always-allow' });
    const result = await createCanUseTool(host, () => {})(
      'Bash',
      {},
      call({ suggestions: [modeChange, userRule] }),
    );
    expect(host.requests[0]?.alwaysAllow).toBeNull();
    expect(result).toEqual({ behavior: 'allow' });
  });

  it('offers no Always allow when Claude Code suppresses it, and opens on Deny when asked to', async () => {
    const host = hostAnswering({ behavior: 'deny' });
    await createCanUseTool(host, () => {})(
      'Bash',
      {},
      call({ suggestions: [sessionRule], suppressAlwaysAllowRule: true, defaultToNo: true }),
    );
    expect(host.requests[0]).toMatchObject({ alwaysAllow: null, defaultToNo: true });
  });

  it('turns AskUserQuestion into a question card and returns the answers', async () => {
    const host = hostAnswering({ behavior: 'deny' }, { 'Which color?': 'Red' });
    const input = {
      questions: [
        {
          question: 'Which color?',
          header: 'Color',
          multiSelect: false,
          options: [
            { label: 'Red', description: 'warm' },
            { label: 'Blue', description: 'cool' },
          ],
        },
      ],
    };
    const result = await createCanUseTool(host, () => {})('AskUserQuestion', input, call());
    expect(host.questions[0]?.questions[0]?.options.map((o) => o.label)).toEqual(['Red', 'Blue']);
    expect(host.requests).toEqual([]);
    expect(result).toEqual({
      behavior: 'allow',
      updatedInput: { ...input, answers: { 'Which color?': 'Red' } },
    });
  });

  it('denies AskUserQuestion when the card is dismissed', async () => {
    const host = hostAnswering({ behavior: 'deny' }, null);
    const result = await createCanUseTool(host, () => {})(
      'AskUserQuestion',
      { questions: [] },
      call(),
    );
    expect(result).toMatchObject({ behavior: 'deny' });
  });
});

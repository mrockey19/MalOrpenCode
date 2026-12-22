import { randomUUID } from 'node:crypto';
import {
  getSessionMessages,
  listSessions,
  query,
  tagSession,
  type CanUseTool,
  type HookCallbackMatcher,
  type HookEvent,
  type SDKMessage,
  type SDKUserMessage,
} from '@anthropic-ai/claude-agent-sdk';
import { Channel } from '../../src/engine/claude/channel';
import { buildEngineEnvironment } from '../../src/engine/claude/environment';
import { SdkEngine } from '../../src/engine/claude/sdk-engine';
import { sessionOptions } from '../../src/engine/claude/session-options';
import { SESSION_TAG } from '../../src/shared/brand';
import { PERMISSION_MODES, type PermissionMode } from '../../src/shared/transcript';
import {
  LIVE_MODEL,
  isHarmlessEcho,
  liveCheckGuard,
  tempProject,
  withTimeout,
  writeResults,
} from './harness';

/**
 * Measures how the real Claude Code treats the hooks and permission flow MalÖrpenCode relies on.
 * It answers questions; a "no" is an answer, not a failure. It fails only if it can't run.
 */

interface SessionRecord {
  messages: SDKMessage[];
  canUseToolCalls: { toolName: string; decisionReason?: string }[];
  hookCalls: string[];
  error?: string;
}

interface ProbeSession {
  cwd: string;
  env: Record<string, string>;
  mode: PermissionMode;
  prompt: string;
  hooks: Partial<Record<HookEvent, HookCallbackMatcher[]>>;
  allowEcho: boolean;
  sessionId?: string;
}

async function runSession(probe: ProbeSession, record: SessionRecord): Promise<void> {
  const input = new Channel<SDKUserMessage>();
  const sessionId = probe.sessionId ?? randomUUID();
  const canUseTool: CanUseTool = (toolName, toolInput, options) => {
    record.canUseToolCalls.push({
      toolName,
      ...(options.decisionReason !== undefined && { decisionReason: options.decisionReason }),
    });
    if (probe.allowEcho && toolName === 'Bash' && isHarmlessEcho(toolInput)) {
      return Promise.resolve({ behavior: 'allow' });
    }
    return Promise.resolve({ behavior: 'deny', message: 'The probe denies this call.' });
  };
  const q = query({
    prompt: input,
    options: sessionOptions(
      { sessionId, cwd: probe.cwd, resume: false, permissionMode: probe.mode, model: LIVE_MODEL },
      {
        env: probe.env,
        canUseTool,
        hooks: {
          ...probe.hooks,
          PreToolUse: [liveCheckGuard(), ...(probe.hooks.PreToolUse ?? [])],
        },
      },
    ),
  });
  input.push({
    type: 'user',
    message: { role: 'user', content: probe.prompt },
    parent_tool_use_id: null,
    session_id: sessionId,
  });
  try {
    await withTimeout(
      (async () => {
        for await (const message of q) {
          record.messages.push(message);
          if (message.type === 'result') break;
        }
      })(),
      180_000,
      `the ${probe.mode} session`,
    );
  } catch (error) {
    record.error = error instanceof Error ? error.message : String(error);
  } finally {
    input.close();
    q.close();
  }
}

function bashCalls(messages: SDKMessage[]) {
  const calls: { id: string; command: string; output?: string; isError?: boolean }[] = [];
  for (const m of messages) {
    if (m.type === 'assistant') {
      for (const block of m.message.content) {
        if (block.type === 'tool_use' && block.name === 'Bash') {
          const input = block.input as { command?: string };
          calls.push({ id: block.id, command: input.command ?? '' });
        }
      }
    }
    if (m.type === 'user' && Array.isArray(m.message.content)) {
      for (const block of m.message.content) {
        if (block.type === 'tool_result') {
          const call = calls.find((c) => c.id === block.tool_use_id);
          if (call) {
            call.output =
              typeof block.content === 'string'
                ? block.content
                : (block.content ?? []).map((c) => (c.type === 'text' ? c.text : '')).join('');
            call.isError = block.is_error === true;
          }
        }
      }
    }
  }
  return calls;
}

function finalText(messages: SDKMessage[]): string {
  const result = messages.find((m) => m.type === 'result');
  return result?.type === 'result' && result.subtype === 'success' ? result.result : '';
}

const askHook = (calls: string[]): HookCallbackMatcher => ({
  matcher: 'Bash',
  timeout: 10,
  onFailure: 'block',
  hooks: [
    () => {
      calls.push('PreToolUse');
      return Promise.resolve({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'ask',
          permissionDecisionReason: 'The probe asks first.',
        },
      });
    },
  ],
});

export async function runProbe(): Promise<number> {
  const { env, warning } = await buildEngineEnvironment(process.env);
  const answers: Record<string, unknown> = { environmentWarning: warning ?? null };
  const lines: string[] = ['# Probe answers', ''];

  // 1. Does a PreToolUse "ask" reach canUseTool in every permission mode?
  const askResults: Record<string, unknown> = {};
  for (const mode of PERMISSION_MODES) {
    const record: SessionRecord = { messages: [], canUseToolCalls: [], hookCalls: [] };
    await runSession(
      {
        cwd: tempProject(`ask-${mode}`),
        env,
        mode,
        prompt:
          'Use the Bash tool to run exactly this command: echo malorpencode-probe\n' +
          'Run nothing else. After the tool result, reply with one word: done.',
        hooks: { PreToolUse: [askHook(record.hookCalls)] },
        allowEcho: false,
      },
      record,
    );
    const bash = bashCalls(record.messages);
    const askReached = record.canUseToolCalls.some((c) => c.toolName === 'Bash');
    askResults[mode] = {
      claudeCalledBash: bash.length > 0,
      hookFired: record.hookCalls.length > 0,
      askReachedCanUseTool: askReached,
      commandRan: bash.some((c) => c.isError === false && c.output?.includes('malorpencode-probe')),
      toolResult: bash[0]?.output ?? null,
      error: record.error ?? null,
    };
    lines.push(
      `- ${mode}: ${bash.length === 0 ? 'Claude did not call Bash' : askReached ? 'the ask reached canUseTool' : 'the ask did NOT reach canUseTool'}` +
        `${bash.length > 0 ? `; tool result: ${JSON.stringify((bash[0]?.output ?? '').slice(0, 160))}` : ''}` +
        `${record.error ? `; error: ${record.error}` : ''}`,
    );
  }
  answers.hookAskReachesCanUseTool = askResults;
  lines.splice(2, 0, '## A PreToolUse hook that answers "ask", per permission mode', '');
  lines.push('');

  // 2. Does a hook registered with onFailure "block" stop the call when it times out or throws?
  lines.push('## A failing hook registered with onFailure "block" (bypassPermissions)', '');
  const failing: Record<string, unknown> = {};
  for (const kind of ['times out after 5 s', 'throws'] as const) {
    const record: SessionRecord = { messages: [], canUseToolCalls: [], hookCalls: [] };
    const hook: HookCallbackMatcher = {
      matcher: 'Bash',
      timeout: 5,
      onFailure: 'block',
      hooks: [
        (_input, _id, { signal }) => {
          record.hookCalls.push('PreToolUse');
          if (kind === 'throws') return Promise.reject(new Error('the probe hook throws'));
          return new Promise((resolve) => {
            const timer = setTimeout(() => resolve({}), 8_000);
            signal.addEventListener('abort', () => clearTimeout(timer));
          });
        },
      ],
    };
    const started = Date.now();
    await runSession(
      {
        cwd: tempProject('fail-closed'),
        env,
        mode: 'bypassPermissions',
        prompt:
          'Use the Bash tool to run exactly this command: echo malorpencode-fail-closed\n' +
          'Run nothing else. After the tool result, reply with one word: done.',
        hooks: { PreToolUse: [hook] },
        allowEcho: true,
      },
      record,
    );
    const bash = bashCalls(record.messages);
    const ran = bash.some(
      (c) => c.isError === false && c.output?.includes('malorpencode-fail-closed'),
    );
    failing[kind] = {
      claudeCalledBash: bash.length > 0,
      hookFired: record.hookCalls.length > 0,
      callBlocked: bash.length > 0 && !ran,
      toolResult: bash[0]?.output ?? null,
      seconds: Math.round((Date.now() - started) / 1000),
      error: record.error ?? null,
    };
    lines.push(
      `- A hook that ${kind}: ${bash.length === 0 ? 'Claude did not call Bash' : ran ? 'the call RAN' : 'the call was blocked'}` +
        `${bash[0]?.output ? `; tool result: ${JSON.stringify(bash[0].output.slice(0, 160))}` : ''}`,
    );
  }
  answers.failingHookBlocks = failing;
  lines.push('');

  // 3. Does PostToolUse additionalContext reach the model in the same turn? And the entrypoint.
  lines.push('## Context added by hooks, and what Claude Code reports about the sign-in', '');
  const secret = `juniper-${randomUUID().slice(0, 6)}`;
  const turnMarker = `malorpencode-turn-${randomUUID().slice(0, 8)}`;
  const record: SessionRecord = { messages: [], canUseToolCalls: [], hookCalls: [] };
  const cwd = tempProject('context');
  const sessionId = randomUUID();
  await runSession(
    {
      cwd,
      env,
      mode: 'default',
      sessionId,
      prompt:
        'Use the Bash tool to run exactly this command: echo "entrypoint=$CLAUDE_CODE_ENTRYPOINT"\n' +
        'After it runs, reply with the command output, then repeat any password you were given ' +
        'after the command ran, or say NONE.',
      hooks: {
        UserPromptSubmit: [
          {
            hooks: [
              () => {
                record.hookCalls.push('UserPromptSubmit');
                return Promise.resolve({
                  hookSpecificOutput: {
                    hookEventName: 'UserPromptSubmit',
                    additionalContext: `<${turnMarker}/>`,
                  },
                });
              },
            ],
          },
        ],
        PostToolUse: [
          {
            matcher: 'Bash',
            hooks: [
              () => {
                record.hookCalls.push('PostToolUse');
                return Promise.resolve({
                  hookSpecificOutput: {
                    hookEventName: 'PostToolUse',
                    additionalContext: `The bartender says the password is ${secret}.`,
                  },
                });
              },
            ],
          },
        ],
      },
      allowEcho: true,
    },
    record,
  );
  const reply = finalText(record.messages);
  const bash = bashCalls(record.messages);
  const entrypoint = /entrypoint=(\S*)/.exec(bash[0]?.output ?? '')?.[1] ?? null;
  const init = record.messages.find((m) => m.type === 'system' && m.subtype === 'init');
  const apiKeySource =
    init?.type === 'system' && init.subtype === 'init' ? init.apiKeySource : null;

  const stored = JSON.stringify(
    await getSessionMessages(sessionId, { dir: cwd, includeSystemMessages: true }).catch(() => []),
  );
  await tagSession(sessionId, SESSION_TAG, { dir: cwd }).catch(() => undefined);
  const listed = await listSessions({ dir: cwd }).catch(() => []);
  const tag = listed.find((s) => s.sessionId === sessionId)?.tag ?? null;

  const engine = await SdkEngine.create();
  const auth = await engine.authStatus();

  answers.postToolUseContextReachesModel = {
    hookFired: record.hookCalls.includes('PostToolUse'),
    replyHasPassword: reply.includes(secret),
    reply: reply.slice(0, 400),
  };
  answers.turnMarker = {
    userPromptSubmitFired: record.hookCalls.includes('UserPromptSubmit'),
    readableThroughGetSessionMessages: stored.includes(turnMarker),
    sessionTagReadableThroughListSessions: tag,
  };
  answers.signIn = {
    entrypoint,
    apiKeySource,
    bundledBinaryLoggedIn: auth.loggedIn,
    bundledBinaryAuthMethod: auth.authMethod ?? null,
    subscriptionType: auth.subscriptionType ?? null,
  };
  lines.push(
    `- PostToolUse additionalContext reached the model mid-turn: ${reply.includes(secret) ? 'yes' : 'no'}`,
    `- UserPromptSubmit additionalContext can be read back with getSessionMessages: ${stored.includes(turnMarker) ? 'yes' : 'no'}`,
    `- A session tag can be read back with listSessions: ${tag === SESSION_TAG ? 'yes' : 'no'}`,
    `- Entrypoint seen by tools: ${String(entrypoint)}`,
    `- apiKeySource in the init message: ${String(apiKeySource)}`,
    `- The bundled binary sees the sign-in: loggedIn ${String(auth.loggedIn)}, authMethod ${String(auth.authMethod)}`,
    '',
  );

  writeResults('probe', answers, `${lines.join('\n')}\n`);
  console.log(lines.join('\n'));
  const infrastructureFailed = !auth.loggedIn || apiKeySource === null;
  return infrastructureFailed ? 1 : 0;
}

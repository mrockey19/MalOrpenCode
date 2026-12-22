/**
 * Records one conversation with the real Claude Code for a fixture: every SDK message as it
 * came, and each call the permission callback got with the answer the recipe gave. Shared by
 * scripts/record-fixture.ts and the recordings that need the app's browser, which run in
 * Electron.
 */
import { randomUUID } from 'node:crypto';
import {
  query,
  type CanUseTool,
  type HookCallbackMatcher,
  type HookEvent,
  type SDKMessage,
  type SDKUserMessage,
} from '@anthropic-ai/claude-agent-sdk';
import { browserMcpServer, type BrowserLink } from '../../src/engine/mcp/browser-tools';
import { BROWSER_SERVER } from '../../src/shared/brand';
import { Channel } from '../../src/engine/claude/channel';
import { sessionOptions } from '../../src/engine/claude/session-options';
import type { Recorded, ScenarioStep } from '../../src/engine/claude/scripted/scenario';
import { LIVE_MODEL, tempProject, withTimeout } from './harness';

/** System messages Claude Code sends that the SDK's type declarations don't list yet. */
const UNDECLARED_SYSTEM_SUBTYPES = new Set(['vcs_state_changed']);

export interface Recipe {
  description: string;
  prompts: string[];
  project?: (dir: string) => void;
  files?: Record<string, string>;
  allow?: (toolName: string, input: Record<string, unknown>) => boolean;
  interruptAfterDeltas?: number;
}

export interface RecordingSetup {
  /** The app's browser, for recipes that drive it: the session gets its browser tools. */
  browser?: BrowserLink;
  /** Hooks the session registers, such as a guard that allows only the recipe's tools. */
  hooks?: Partial<Record<HookEvent, HookCallbackMatcher[]>>;
}

export async function record(
  name: string,
  recipe: Recipe,
  env: Record<string, string>,
  setup: RecordingSetup = {},
) {
  const cwd = tempProject(`fixture-${name}`, recipe.files ?? {});
  recipe.project?.(cwd);
  const steps: ScenarioStep[] = [];
  const input = new Channel<SDKUserMessage>();
  const sessionId = randomUUID();

  const canUseTool: CanUseTool = (toolName, toolInput, options) => {
    const { signal: _signal, ...rest } = options;
    if (toolName === 'AskUserQuestion') {
      const questions = Array.isArray(toolInput.questions) ? toolInput.questions : [];
      const answers = Object.fromEntries(
        (questions as { question: string; options: { label: string }[] }[]).map((q) => [
          q.question,
          q.options[0]?.label ?? '',
        ]),
      );
      steps.push({
        question: {
          input: toolInput,
          toolUseID: rest.toolUseID,
          requestId: rest.requestId,
          recordedAnswers: answers,
        },
      });
      return Promise.resolve({ behavior: 'allow', updatedInput: { ...toolInput, answers } });
    }
    const allowed = recipe.allow?.(toolName, toolInput) ?? false;
    steps.push({
      permission: {
        toolName,
        input: toolInput,
        toolUseID: rest.toolUseID,
        requestId: rest.requestId,
        ...(rest.suggestions !== undefined && { suggestions: rest.suggestions }),
        ...(rest.title !== undefined && { title: rest.title }),
        ...(rest.description !== undefined && { description: rest.description }),
        ...(rest.decisionReason !== undefined && { decisionReason: rest.decisionReason }),
        ...(rest.blockedPath !== undefined && { blockedPath: rest.blockedPath }),
        ...(rest.defaultToNo !== undefined && { defaultToNo: rest.defaultToNo }),
        ...(rest.suppressAlwaysAllowRule !== undefined && {
          suppressAlwaysAllowRule: rest.suppressAlwaysAllowRule,
        }),
        recordedDecision: allowed ? 'allow' : 'deny',
      },
    });
    return Promise.resolve(
      allowed
        ? { behavior: 'allow' }
        : { behavior: 'deny', message: 'The recording only allows the calls its recipe names.' },
    );
  };

  const q = query({
    prompt: input,
    options: sessionOptions(
      { sessionId, cwd, resume: false, permissionMode: 'default', model: LIVE_MODEL },
      {
        env,
        canUseTool,
        ...(setup.hooks !== undefined && { hooks: setup.hooks }),
        ...(setup.browser !== undefined && {
          mcpServers: { [BROWSER_SERVER]: browserMcpServer(setup.browser, sessionId) },
        }),
      },
    ),
  });

  const send = (text: string) => {
    steps.push({ userTurn: text });
    input.push({
      type: 'user',
      message: { role: 'user', content: text },
      parent_tool_use_id: null,
      session_id: sessionId,
    });
  };

  const prompts = [...recipe.prompts];
  send(prompts.shift() ?? '');
  let deltas = 0;
  let interrupted = false;
  try {
    await withTimeout(
      (async () => {
        for await (const message of q) {
          const subtype = 'subtype' in message ? String(message.subtype) : '';
          if (message.type === 'system' && UNDECLARED_SYSTEM_SUBTYPES.has(subtype)) {
            steps.push({ undeclared: message as unknown as Record<string, unknown> });
          } else {
            // A live message has every declared field, so it is a valid recording of itself.
            steps.push({ sdk: message as unknown as Recorded<SDKMessage> });
          }
          if (
            recipe.interruptAfterDeltas !== undefined &&
            !interrupted &&
            message.type === 'stream_event' &&
            message.event.type === 'content_block_delta' &&
            ++deltas >= recipe.interruptAfterDeltas
          ) {
            interrupted = true;
            steps.push({ interrupt: true });
            await q.interrupt();
          }
          if (message.type === 'result') {
            const next = prompts.shift();
            if (next === undefined) break;
            send(next);
          }
        }
      })(),
      240_000,
      `recording ${name}`,
    );
  } finally {
    input.close();
    q.close();
  }
  return { steps, cwd, claudeCodeVersion: versionOf(steps) };
}

function versionOf(steps: ScenarioStep[]): string {
  for (const step of steps) {
    if ('sdk' in step && step.sdk.type === 'system' && step.sdk.subtype === 'init') {
      return step.sdk.claude_code_version ?? 'unknown';
    }
  }
  return 'unknown';
}

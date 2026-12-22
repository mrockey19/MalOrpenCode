import type {
  HookCallback,
  HookCallbackMatcher,
  HookEvent,
  HookJSONOutput,
  PostToolUseFailureHookInput,
  PostToolUseHookInput,
  PreSkillShellCommandHookInput,
  PreToolUseHookInput,
  UserPromptSubmitHookInput,
} from '@anthropic-ai/claude-agent-sdk';
import type { BarHooks, GateAnswer, GateCall } from './engine';
import { APP_NAME } from '../../shared/brand';

/**
 * The bar's hooks as Claude Code hooks, for both engines. Each is registered with an explicit
 * timeout and onFailure "block", so a hook that throws or hangs blocks what it guards; the gate
 * also catches its own errors and refuses the call.
 */

/** What a call is refused with when the gate itself fails. */
export const GATE_FAILED = `${APP_NAME}'s gate failed on this call, so it's refused.`;

/** Prompts from these sources are the user's own; others (a wakeup, a channel) get no block. */
const USER_SOURCES = new Set(['user', 'sdk', undefined]);

const HOOK_TIMEOUT_S = 10;

export interface BarHookSet {
  hooks: Partial<Record<HookEvent, HookCallbackMatcher[]>>;
  /** The callbacks themselves, which the scripted engine calls as its recordings go. */
  callbacks: {
    userPromptSubmit: HookCallback;
    preToolUse: HookCallback;
    preSkillShellCommand: HookCallback;
    postToolUse: HookCallback;
  };
}

export function barHooks(bar: BarHooks): BarHookSet {
  const userPromptSubmit: HookCallback = (input) => {
    const prompt = input as UserPromptSubmitHookInput;
    if (!USER_SOURCES.has(prompt.source)) return Promise.resolve({});
    const context = bar.turnContext();
    return Promise.resolve(
      context === null
        ? {}
        : { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: context } },
    );
  };

  const preToolUse: HookCallback = async (input) => {
    const call = input as PreToolUseHookInput;
    const answer = await safeGate(bar, {
      toolName: call.tool_name,
      toolUseId: call.tool_use_id,
    });
    if (answer.decision === 'pass') return {};
    return {
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: answer.message,
      },
    } satisfies HookJSONOutput;
  };

  const preSkillShellCommand: HookCallback = async (input) => {
    const command = input as PreSkillShellCommandHookInput;
    const answer = await safeGate(bar, {
      toolName: command.tool_name,
      toolUseId: command.tool_use_id,
      skillShell: true,
    });
    if (answer.decision === 'pass') return {};
    return {
      hookSpecificOutput: {
        hookEventName: 'PreSkillShellCommand',
        permissionDecision: 'deny',
        permissionDecisionReason: answer.message,
      },
    } satisfies HookJSONOutput;
  };

  const postToolUse: HookCallback = (input) => {
    const ran = input as PostToolUseHookInput | PostToolUseFailureHookInput;
    let context: string | null = null;
    try {
      context = bar.afterToolCall({
        toolUseId: ran.tool_use_id,
        mainThread: ran.agent_id === undefined,
      });
    } catch {
      // A drip that fails to pour is a shot missed, not a reason to block the call's result.
    }
    if (context === null) return Promise.resolve({});
    return Promise.resolve({
      hookSpecificOutput: { hookEventName: ran.hook_event_name, additionalContext: context },
    } satisfies HookJSONOutput);
  };

  const matcher = (hook: HookCallback): HookCallbackMatcher[] => [
    { hooks: [hook], timeout: HOOK_TIMEOUT_S, onFailure: 'block' },
  ];
  return {
    callbacks: { userPromptSubmit, preToolUse, preSkillShellCommand, postToolUse },
    hooks: {
      UserPromptSubmit: matcher(userPromptSubmit),
      PreToolUse: matcher(preToolUse),
      PreSkillShellCommand: matcher(preSkillShellCommand),
      PostToolUse: matcher(postToolUse),
      PostToolUseFailure: matcher(postToolUse),
    },
  };
}

/** Puts two sets of hooks together, `first`'s ahead of `second`'s for each event. */
export function mergeHooks(
  first: Partial<Record<HookEvent, HookCallbackMatcher[]>> | undefined,
  second: Partial<Record<HookEvent, HookCallbackMatcher[]>> | undefined,
): Partial<Record<HookEvent, HookCallbackMatcher[]>> | undefined {
  if (first === undefined) return second;
  if (second === undefined) return first;
  const merged: Partial<Record<HookEvent, HookCallbackMatcher[]>> = { ...first };
  for (const [event, matchers] of Object.entries(second) as [HookEvent, HookCallbackMatcher[]][]) {
    merged[event] = [...(merged[event] ?? []), ...matchers];
  }
  return merged;
}

async function safeGate(bar: BarHooks, call: GateCall): Promise<GateAnswer> {
  try {
    return await bar.gate(call);
  } catch {
    return { decision: 'deny', message: GATE_FAILED };
  }
}

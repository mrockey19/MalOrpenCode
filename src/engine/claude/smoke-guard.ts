import type { HookCallbackMatcher, HookEvent } from '@anthropic-ai/claude-agent-sdk';
import { SMOKE_REFUSAL, SMOKE_TURN_VARIABLE } from '../../shared/brand';

/**
 * The smoke run's one real turn (`--smoke-session`) runs no tool at all. Sessions run without
 * asking, so no card would stop a call: this PreToolUse hook refuses every one itself, and blocks
 * the call if it ever fails.
 */
export function smokeTurnHooks(
  env: Record<string, string | undefined>,
): Partial<Record<HookEvent, HookCallbackMatcher[]>> | undefined {
  if (env[SMOKE_TURN_VARIABLE] !== '1') return undefined;
  return {
    PreToolUse: [
      {
        timeout: 10,
        onFailure: 'block',
        hooks: [
          () =>
            Promise.resolve({
              hookSpecificOutput: {
                hookEventName: 'PreToolUse',
                permissionDecision: 'deny',
                permissionDecisionReason: SMOKE_REFUSAL,
              },
            }),
        ],
      },
    ],
  };
}

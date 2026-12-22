import { describe, expect, it } from 'vitest';
import type { HookCallbackMatcher, HookInput } from '@anthropic-ai/claude-agent-sdk';
import { smokeTurnHooks } from '../../src/engine/claude/smoke-guard';
import { SMOKE_REFUSAL } from '../../src/shared/brand';

const call = (tool: string, input: Record<string, unknown>) =>
  ({
    hook_event_name: 'PreToolUse',
    tool_name: tool,
    tool_input: input,
    tool_use_id: 'toolu_1',
    session_id: 's',
    transcript_path: '/t',
    cwd: '/tmp/bar',
  }) as unknown as HookInput;

describe("the smoke run's turn", () => {
  it('gets no extra hooks unless the smoke run asked for a turn', () => {
    expect(smokeTurnHooks({})).toBeUndefined();
    expect(smokeTurnHooks({ MALORPENCODE_SMOKE_TURN: '0' })).toBeUndefined();
  });

  it("refuses every tool call, whatever the user's own rules allow, and fails closed", async () => {
    const hooks = smokeTurnHooks({ MALORPENCODE_SMOKE_TURN: '1' });
    const [guard] = hooks?.PreToolUse ?? [];
    expect(guard).toMatchObject({ onFailure: 'block' } satisfies Partial<HookCallbackMatcher>);
    expect(guard?.matcher).toBeUndefined();
    for (const [tool, input] of [
      ['Bash', { command: 'echo hi' }],
      ['Read', { file_path: '/tmp/bar/CLAUDE.md' }],
      ['Edit', { file_path: '/tmp/bar/a.txt', old_string: 'a', new_string: 'b' }],
      ['mcp__someone__send', {}],
    ] as const) {
      const answer = await guard?.hooks[0]?.(call(tool, input), 'toolu_1', {
        signal: new AbortController().signal,
      });
      expect(answer).toMatchObject({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'deny',
          permissionDecisionReason: SMOKE_REFUSAL,
        },
      });
    }
  });
});

import type { HookCallback } from '@anthropic-ai/claude-agent-sdk';
import { describe, expect, it } from 'vitest';
import { GATE_FAILED, barHooks } from '../../src/engine/claude/bar-hooks';
import type { BarHooks, GateAnswer, GateCall } from '../../src/engine/claude/engine';

const signal = new AbortController().signal;
const base = { session_id: 's', transcript_path: '/t', cwd: '/p' };

function bar(answer: GateAnswer | (() => never), extra: Partial<BarHooks> = {}): BarHooks {
  return {
    turnContext: () => '<bar-tab>…</bar-tab>',
    gate: () =>
      typeof answer === 'function' ? Promise.resolve(answer()) : Promise.resolve(answer),
    afterToolCall: () => null,
    ...extra,
  };
}

const run = (hook: HookCallback, input: Record<string, unknown>) =>
  hook(input as Parameters<HookCallback>[0], 'toolu_1', { signal });

const preToolUse = (tool = 'Bash') => ({
  ...base,
  hook_event_name: 'PreToolUse',
  tool_name: tool,
  tool_input: { command: 'git push' },
  tool_use_id: 'toolu_1',
});

describe("the bar's hooks", () => {
  it('are registered to fail closed, each with a timeout', () => {
    const { hooks } = barHooks(bar({ decision: 'pass' }));
    for (const event of [
      'UserPromptSubmit',
      'PreToolUse',
      'PreSkillShellCommand',
      'PostToolUse',
      'PostToolUseFailure',
    ] as const) {
      expect(hooks[event]?.[0]).toMatchObject({ onFailure: 'block' });
      expect(hooks[event]?.[0]?.timeout).toBeGreaterThan(0);
    }
  });

  it("add the bar-tab block to the user's prompts, and not to other turns", async () => {
    const { callbacks } = barHooks(bar({ decision: 'pass' }));
    const prompt = { ...base, hook_event_name: 'UserPromptSubmit', prompt: 'hi' };
    expect(await run(callbacks.userPromptSubmit, { ...prompt, source: 'sdk' })).toEqual({
      hookSpecificOutput: {
        hookEventName: 'UserPromptSubmit',
        additionalContext: '<bar-tab>…</bar-tab>',
      },
    });
    expect(await run(callbacks.userPromptSubmit, { ...prompt, source: 'system' })).toEqual({});
  });

  it('pass on what the gate refuses, and leave the rest to Claude Code', async () => {
    const deny = barHooks(bar({ decision: 'deny', message: 'Bartender: no.' }));
    expect(await run(deny.callbacks.preToolUse, preToolUse())).toEqual({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: 'Bartender: no.',
      },
    });
    const pass = barHooks(bar({ decision: 'pass' }));
    expect(await run(pass.callbacks.preToolUse, preToolUse())).toEqual({});
  });

  it('refuse the call when the gate throws', async () => {
    const broken = barHooks(
      bar(() => {
        throw new Error('the gate broke');
      }),
    );
    expect(await run(broken.callbacks.preToolUse, preToolUse())).toEqual({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: GATE_FAILED,
      },
    });
  });

  it("refuse a skill's shell command the gate refuses, saying who started it", async () => {
    const calls: GateCall[] = [];
    const { callbacks } = barHooks(
      bar(
        { decision: 'pass' },
        {
          gate: (call) => {
            calls.push(call);
            return Promise.resolve({ decision: 'deny', message: 'Bartender: no.' });
          },
        },
      ),
    );
    const result = await run(callbacks.preSkillShellCommand, {
      ...base,
      hook_event_name: 'PreSkillShellCommand',
      tool_name: 'Bash',
      tool_input: { command: 'ls' },
      tool_use_id: 'skill_1',
      command_name: 'x',
      invoked_by: 'claude',
    });
    expect(result).toEqual({
      hookSpecificOutput: {
        hookEventName: 'PreSkillShellCommand',
        permissionDecision: 'deny',
        permissionDecisionReason: 'Bartender: no.',
      },
    });
    expect(calls).toEqual([{ toolName: 'Bash', toolUseId: 'skill_1', skillShell: true }]);
  });

  it("hand a drip's block to the call it goes with, telling the bar whose call it was", async () => {
    const seen: { mainThread: boolean }[] = [];
    const { callbacks } = barHooks(
      bar(
        { decision: 'pass' },
        {
          afterToolCall: (call) => {
            seen.push(call);
            return call.mainThread ? 'drip block' : null;
          },
        },
      ),
    );
    const ran = { ...base, hook_event_name: 'PostToolUse', tool_name: 'Read', tool_use_id: 'x' };
    expect(await run(callbacks.postToolUse, { ...ran, agent_id: 'a1' })).toEqual({});
    expect(await run(callbacks.postToolUse, ran)).toEqual({
      hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: 'drip block' },
    });
    expect(seen.map((c) => c.mainThread)).toEqual([false, true]);
  });
});

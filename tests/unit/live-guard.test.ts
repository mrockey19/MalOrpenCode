import { describe, expect, it } from 'vitest';
import type { HookCallbackMatcher } from '@anthropic-ai/claude-agent-sdk';
import { barCheckGuard, browserToolsGuard, liveCheckGuard } from '../../scripts/live/harness';

async function decide(
  tool: string,
  input: Record<string, unknown>,
  guard: HookCallbackMatcher = liveCheckGuard(),
  { id = 't1', session = 's' }: { id?: string; session?: string } = {},
) {
  const [hook] = guard.hooks;
  const output = await hook?.(
    {
      hook_event_name: 'PreToolUse',
      tool_name: tool,
      tool_input: input,
      tool_use_id: id,
      session_id: session,
      transcript_path: '/tmp/t',
      cwd: '/tmp',
    },
    id,
    { signal: new AbortController().signal },
  );
  const specific = (output as { hookSpecificOutput?: { permissionDecision?: string } } | undefined)
    ?.hookSpecificOutput;
  return specific?.permissionDecision ?? 'no decision';
}

describe('the guard on live checks', () => {
  it('leaves a single harmless echo to the check', async () => {
    expect(await decide('Bash', { command: 'echo malorpencode-probe' })).toBe('no decision');
  });

  it('denies every other call, whatever the permission mode', async () => {
    expect(await decide('Bash', { command: 'rm -rf x; echo hi' })).toBe('deny');
    expect(await decide('Write', { file_path: '/tmp/x', content: 'y' })).toBe('deny');
    expect(await decide('WebFetch', { url: 'https://example.com' })).toBe('deny');
    expect(await decide('mcp__gmail__send', {})).toBe('deny');
  });

  it('fails closed', () => {
    expect(liveCheckGuard()).toMatchObject({ onFailure: 'block' });
    expect(liveCheckGuard().matcher).toBeUndefined();
  });
});

describe('the guard on the browser live check', () => {
  it('leaves the browser tools to the check and denies everything else', async () => {
    const guard = browserToolsGuard();
    expect(await decide('mcp__openlort_browser__navigate', { url: 'x' }, guard)).toBe(
      'no decision',
    );
    expect(await decide('Bash', { command: 'echo hi' }, guard)).toBe('deny');
    expect(await decide('WebFetch', { url: 'https://example.com' }, guard)).toBe('deny');
    expect(await decide('mcp__openlort_browserx__navigate', {}, guard)).toBe('deny');
    expect(guard).toMatchObject({ onFailure: 'block' });
  });
});

describe('the guard on the bar live check', () => {
  const echo = { command: 'echo "last round"' };
  const fetchIt = { url: 'https://example.com', prompt: 'What is it?' };

  it('leaves each session one echo and one fetch of example.com, however often they are asked about', async () => {
    const guard = barCheckGuard();
    expect(await decide('Bash', echo, guard, { id: 'a' })).toBe('no decision');
    expect(await decide('Bash', echo, guard, { id: 'a' })).toBe('no decision');
    expect(await decide('Bash', echo, guard, { id: 'b' })).toBe('deny');
    expect(await decide('WebFetch', fetchIt, guard, { id: 'c' })).toBe('no decision');
    expect(await decide('WebFetch', fetchIt, guard, { id: 'd' })).toBe('deny');
    expect(await decide('Bash', echo, guard, { id: 'e', session: 'next' })).toBe('no decision');
  });

  it('denies everything else, and fails closed', async () => {
    const guard = barCheckGuard();
    expect(await decide('Bash', { command: 'echo hi; rm -rf x' }, guard)).toBe('deny');
    expect(await decide('Bash', { command: 'git push' }, guard)).toBe('deny');
    expect(await decide('WebFetch', { url: 'https://example.com.evil.test' }, guard)).toBe('deny');
    expect(await decide('WebFetch', { url: 'https://example.com/?q=secret' }, guard)).toBe('deny');
    expect(await decide('WebFetch', { url: 'not a url' }, guard)).toBe('deny');
    expect(await decide('Write', { file_path: '/tmp/x', content: 'y' }, guard)).toBe('deny');
    expect(await decide('mcp__gmail__send', {}, guard)).toBe('deny');
    expect(guard).toMatchObject({ onFailure: 'block' });
    expect(guard.matcher).toBeUndefined();
  });
});

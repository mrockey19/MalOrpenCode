import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import type { HookCallbackMatcher } from '@anthropic-ai/claude-agent-sdk';
import { tempDir } from '../temp-run';
import { BROWSER_TOOL_PREFIX } from '../../src/shared/ports/browser';

/**
 * Shared pieces of the live checks: they run the real Claude Code on the user's own sign-in,
 * so they only ever work in throwaway projects under the temp folder and only allow harmless
 * commands.
 */

export const LIVE_MODEL = 'sonnet';
export const RESULTS_DIR = join(process.cwd(), 'test-results', 'live');

export function tempProject(name: string, files: Record<string, string> = {}): string {
  const dir = realpathSync(tempDir(`live-${name}`));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  return dir;
}

/** True for a Bash command a live check may allow: a single echo, nothing chained. */
export function isHarmlessEcho(input: Record<string, unknown>): boolean {
  const command = input.command;
  return (
    typeof command === 'string' &&
    /^echo [^;&|`$()<>\n\r\\]*(\$CLAUDE_CODE_ENTRYPOINT)?"?$/.test(command)
  );
}

interface ToolCall {
  tool_name?: string;
  tool_input?: Record<string, unknown>;
  tool_use_id?: string;
  session_id?: string;
}

/**
 * A PreToolUse hook that every live session registers first. Sessions run in bypassPermissions,
 * where Claude Code never asks the host, so this is what keeps a check to the calls it needs: it
 * denies every other one, and fails closed.
 */
function guard(allows: (call: ToolCall) => boolean, reason: string): HookCallbackMatcher {
  return {
    timeout: 10,
    onFailure: 'block',
    hooks: [
      (input) =>
        Promise.resolve(
          allows(input as ToolCall)
            ? {}
            : {
                hookSpecificOutput: {
                  hookEventName: 'PreToolUse',
                  permissionDecision: 'deny',
                  permissionDecisionReason: reason,
                },
              },
        ),
    ],
  };
}

/** Allows a single harmless echo. */
export function liveCheckGuard(): HookCallbackMatcher {
  return guard(
    (call) => call.tool_name === 'Bash' && isHarmlessEcho(call.tool_input ?? {}),
    'Live checks allow only a single echo.',
  );
}

/** Allows Read, Write and Edit of files inside the check's own temp project. */
export function projectFilesGuard(projectDir: string): HookCallbackMatcher {
  const inside = (path: unknown) => {
    if (typeof path !== 'string') return false;
    const rel = relative(projectDir, resolve(projectDir, path));
    return rel.length > 0 && !rel.startsWith('..') && !isAbsolute(rel);
  };
  return guard(
    (call) =>
      ['Read', 'Write', 'Edit'].includes(call.tool_name ?? '') &&
      inside(call.tool_input?.file_path),
    "This check allows only reading and changing its project's files.",
  );
}

/** Allows the app's browser tools. */
export function browserToolsGuard(): HookCallbackMatcher {
  return guard(
    (call) => (call.tool_name ?? '').startsWith(BROWSER_TOOL_PREFIX),
    'This check allows only the browser tools.',
  );
}

/**
 * Allows each session of the bar check one harmless echo and one fetch of example.com's front
 * page. Agent passes too, for a setup that offers WebFetch only inside a subagent, whose calls
 * this guard sees as well.
 */
export function barCheckGuard(): HookCallbackMatcher {
  const spent = new Map<string, string>();
  const first = (allowance: string, call: string) => {
    if (!spent.has(allowance)) spent.set(allowance, call);
    return spent.get(allowance) === call;
  };
  return guard(
    (call) =>
      call.tool_name === 'Agent' ||
      (((call.tool_name === 'Bash' && isHarmlessEcho(call.tool_input ?? {})) ||
        (call.tool_name === 'WebFetch' && isExampleCom(call.tool_input?.url))) &&
        first(`${call.session_id ?? ''} ${call.tool_name}`, call.tool_use_id ?? '')),
    'The bar check allows one echo and one fetch of https://example.com.',
  );
}

function isExampleCom(url: unknown): boolean {
  return typeof url === 'string' && /^https?:\/\/example\.com\/?$/.test(url);
}

export function writeResults(name: string, results: unknown, markdown: string): void {
  mkdirSync(RESULTS_DIR, { recursive: true });
  writeFileSync(join(RESULTS_DIR, `${name}.json`), `${JSON.stringify(results, null, 2)}\n`);
  writeFileSync(join(RESULTS_DIR, `${name}.md`), markdown);
}

export function withTimeout<T>(promise: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} took longer than ${String(ms)} ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

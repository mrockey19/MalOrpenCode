import { spawn } from 'node:child_process';
import { userInfo } from 'node:os';

/**
 * The environment Claude Code runs in: the user's login-shell environment, the way a Terminal
 * window would have it, so a Finder launch still finds Homebrew, direnv and friends.
 *
 * The shell starts from an empty environment holding only the identity variables below, so
 * nothing from the process that launched MalÖrpenCode leaks in. Every CLAUDE* and ANTHROPIC*
 * variable is then removed: those would relabel requests, switch billing to an API key, or
 * make Claude Code think it runs inside another Claude session.
 */

const PASSED_TO_SHELL = ['HOME', 'USER', 'LOGNAME', 'SHELL', 'TMPDIR', 'LANG'] as const;
const DROPPED = /^(CLAUDE|ANTHROPIC)/;
const SENTINEL = '__MALORPENCODE_ENV__';
const DEFAULT_TIMEOUT_MS = 10_000;
/** What a shell that is given up on gets to clean up in, before it is killed outright. */
const CLEAN_UP_MS = 1_000;

export interface EngineEnvironment {
  env: Record<string, string>;
  /** Set when the login shell couldn't be read and a minimal environment was used instead. */
  warning?: string;
}

export async function buildEngineEnvironment(
  host: Record<string, string | undefined>,
  options: { timeoutMs?: number } = {},
): Promise<EngineEnvironment> {
  const base = identityEnvironment(host);
  const shell = base.SHELL ?? '/bin/zsh';
  try {
    const dump = await runLoginShell(shell, base, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    return { env: withoutClaudeVariables(parseEnvDump(dump)) };
  } catch (error) {
    return {
      env: withoutClaudeVariables(fallbackEnvironment(base)),
      warning: `Couldn't read the login shell's environment (${errorText(error)}); using a minimal one.`,
    };
  }
}

/**
 * The only variables a login shell starts from: who the user is, their shell, temp folder and
 * language, taken from the launching environment. Claude Code finds its Keychain sign-in by
 * user name, so who the user is comes from the system when the launching environment left it
 * out.
 */
export function identityEnvironment(
  host: Record<string, string | undefined>,
): Record<string, string> {
  const base: Record<string, string> = {};
  for (const key of PASSED_TO_SHELL) {
    const value = host[key];
    if (value !== undefined) base[key] = value;
  }
  const me = userInfo();
  base.USER ??= me.username;
  base.LOGNAME ??= me.username;
  base.HOME ??= me.homedir;
  if (me.shell) base.SHELL ??= me.shell;
  return base;
}

function runLoginShell(
  shell: string,
  env: Record<string, string>,
  timeoutMs: number,
): Promise<string> {
  const command = `printf '\\n${SENTINEL}\\0'; /usr/bin/env -0`;
  return new Promise((resolve, reject) => {
    const child = spawn(shell, ['-ilc', command], {
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
    });
    const chunks: Buffer[] = [];
    const timer = setTimeout(() => {
      endGroup(child.pid);
      reject(new Error(`timed out after ${timeoutMs} ms`));
    }, timeoutMs);
    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.stderr.resume();
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const output = Buffer.concat(chunks).toString('utf8');
      if (code === 0 && output.includes(`${SENTINEL}\0`)) resolve(output);
      else reject(new Error(`exited with code ${String(code)}`));
    });
  });
}

/**
 * Ends a shell and all it started. They are asked first: a tool of the user's killed outright can
 * leave its lock behind, for every later shell to wait on.
 */
function endGroup(pid: number | undefined): void {
  if (pid === undefined) return;
  signalGroup(pid, 'SIGTERM');
  setTimeout(() => signalGroup(pid, 'SIGKILL'), CLEAN_UP_MS).unref();
}

function signalGroup(pid: number, signal: NodeJS.Signals): void {
  try {
    process.kill(-pid, signal);
  } catch {
    // Already gone.
  }
}

function parseEnvDump(output: string): Record<string, string> {
  const start = output.lastIndexOf(`${SENTINEL}\0`) + SENTINEL.length + 1;
  const env: Record<string, string> = {};
  for (const entry of output.slice(start).split('\0')) {
    const eq = entry.indexOf('=');
    if (eq <= 0) continue;
    env[entry.slice(0, eq)] = entry.slice(eq + 1);
  }
  return env;
}

function fallbackEnvironment(base: Record<string, string>): Record<string, string> {
  const home = base.HOME ?? '';
  const path = [
    home ? `${home}/.local/bin` : undefined,
    '/opt/homebrew/bin',
    '/opt/homebrew/sbin',
    '/usr/local/bin',
    '/usr/bin',
    '/bin',
    '/usr/sbin',
    '/sbin',
  ].filter((p): p is string => p !== undefined);
  return { ...base, PATH: path.join(':') };
}

function withoutClaudeVariables(env: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(env).filter(([key]) => !DROPPED.test(key)));
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

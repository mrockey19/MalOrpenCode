import { spawn } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { DATA_DIR_VARIABLE, ENGINE_VARIABLE } from '../../src/shared/brand';
import { newDataDir, shellHome, tempProject } from './app';
import { promptOf, scenarios } from '../fixtures/scenarios';

/**
 * The smoke run the packaged app is checked with, here on the test build and the scripted
 * engine: it opens the window, waits until the window has heard from the engine, has the engine
 * check the sign-in, optionally runs one turn, writes a report and exits on its own.
 */

const MAIN = resolve(import.meta.dirname, '../../out-test/main/index.js');
const ELECTRON = createRequire(import.meta.url)('electron') as string;

interface Report {
  ok: boolean;
  startedAt: number;
  usableAt: number | null;
  signIn: { state: string; detail?: string } | null;
  terminal: { ok: boolean; error: string | null } | null;
  session: {
    reply: string;
    outcome: string | null;
    toolsRan: string[];
    apiKeySource: string | null;
  } | null;
  error: string | null;
}

async function smoke(
  args: string[],
  env: Record<string, string> = {},
): Promise<{ code: number | null; stdout: string; report: Report }> {
  const dataDir = newDataDir();
  const report = join(dataDir, 'smoke-report.json');
  const hostEnv = Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] =>
        entry[1] !== undefined && !/^(CLAUDE|ANTHROPIC|ELECTRON_RUN_AS_NODE)/.test(entry[0]),
    ),
  );
  const child = spawn(ELECTRON, [MAIN, '--smoke', `--smoke-report=${report}`, ...args], {
    env: {
      ...hostEnv,
      HOME: shellHome(dataDir),
      [ENGINE_VARIABLE]: 'scripted',
      [DATA_DIR_VARIABLE]: dataDir,
      MALORPENCODE_SCRIPTED_DELAY_MS: '5',
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stdout = '';
  child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()));
  const code = await new Promise<number | null>((done) => child.on('exit', done));
  return { code, stdout, report: JSON.parse(readFileSync(report, 'utf8')) as Report };
}

test('the smoke run opens a usable window, hears the sign-in from the engine, runs a terminal and exits 0', async () => {
  const { code, stdout, report } = await smoke([]);
  expect(report).toMatchObject({ ok: true, signIn: { state: 'signed-in' }, error: null });
  expect(report.terminal).toEqual({ ok: true, error: null });
  expect(report.usableAt).toBeGreaterThan(report.startedAt);
  expect(stdout).toContain('MalÖrpenCode smoke run: passed.');
  expect(code).toBe(0);
});

test('a smoke run on a signed-out Claude Code still passes, and says so', async () => {
  const { code, report } = await smoke([], { MALORPENCODE_SCRIPTED_SIGNED_OUT: '1' });
  expect(report).toMatchObject({ ok: true, signIn: { state: 'signed-out' } });
  expect(code).toBe(0);
});

test("a sign-in check that doesn't answer fails the smoke run", async () => {
  const { code, report } = await smoke([], { MALORPENCODE_SCRIPTED_SIGN_IN_ERROR: 'no answer' });
  expect(report).toMatchObject({ ok: false, signIn: { state: 'unknown', detail: 'no answer' } });
  expect(code).toBe(1);
});

test('with a session, the smoke run sends one prompt and reports the reply', async () => {
  const folder = tempProject();
  const { code, report } = await smoke([
    `--smoke-session=${folder}`,
    `--smoke-prompt=${promptOf(scenarios.plainReply)}`,
  ]);
  expect(report.session).toMatchObject({ outcome: 'success', toolsRan: [] });
  expect(report.session?.reply).toContain('Welcome to the bar');
  expect(code).toBe(0);
});

test('a smoke run whose turn ran a tool fails, and names it', async () => {
  const folder = tempProject();
  const { code, stdout, report } = await smoke([
    `--smoke-session=${folder}`,
    `--smoke-prompt=${promptOf(scenarios.bashPermission)}`,
  ]);
  expect(report).toMatchObject({ ok: false, session: { outcome: 'success', toolsRan: ['Bash'] } });
  expect(stdout).toContain('The turn ran a tool (Bash), and a smoke run allows none.');
  expect(code).toBe(1);
});

test('the test build refuses to start without its own data folder and the scripted engine', async () => {
  // A home of its own, so even a build that did start would find no real projects or sign-in.
  const home = newDataDir();
  const own = newDataDir();
  const base = Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !/^(CLAUDE|ANTHROPIC|MALORPENCODE|ELECTRON_RUN_AS_NODE)/.test(name),
    ),
  );
  const cases = [
    { env: { [ENGINE_VARIABLE]: 'scripted' }, says: DATA_DIR_VARIABLE },
    { env: { [DATA_DIR_VARIABLE]: own }, says: ENGINE_VARIABLE },
  ];
  for (const { env, says } of cases) {
    const child = spawn(ELECTRON, [MAIN], {
      env: { ...base, HOME: home, ...env },
      stdio: ['ignore', 'ignore', 'pipe'],
      timeout: 10_000,
    });
    let stderr = '';
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()));
    const code = await new Promise<number | null>((done) => child.on('close', done));
    expect(stderr).toContain(says);
    expect(code).toBe(2);
  }
  expect(readdirSync(own)).toEqual([]);
});

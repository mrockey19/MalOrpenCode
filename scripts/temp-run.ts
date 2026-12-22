import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import type { Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';

/**
 * The one place the tests and scripts get temp folders from. Each run has a folder of its own in
 * the system's temp folder, and TMPDIR points there while it lasts, so what the app, Electron,
 * Playwright and git put in the temp folder lands in it too. The run's end removes it with all
 * that is in it, whether the run passed, failed or was stopped; if it was killed,
 * `end-temp-run.ts` does. A run inside a run shares its folder.
 *
 * Vitest and Playwright call this module's default export before a run and what it returns
 * after it (`globalSetup`); a script calls it first thing, or runs under `with-temp-run.ts`.
 */

/**
 * Short, because Electron keeps a socket in there and macOS allows a socket's path 103
 * characters, of which the system's temp folder takes 49.
 */
const RUN_FOLDER = /^malorpencode-\w{6}$/;
const RUN_PREFIX = 'malorpencode-';
/** Where a process finds the temp folder. On the Mac, Chromium looks at one of its own. */
const VARIABLES = ['TMPDIR', 'MAC_CHROMIUM_TMPDIR'] as const;
/** How long the apps a run started get to finish by themselves once it is over. */
const FINISH_MS = 5_000;
/** The options that give an app under test a place in the run's folder. */
const APP_OPTIONS = ['--user-data-dir', '--smoke-report'];
const SIGNALS = { SIGHUP: 1, SIGINT: 2, SIGTERM: 15 } as const;

export default function startTempRun(): () => void {
  if (inRun()) return () => undefined;
  const folder = mkdtempSync(join(tmpdir(), RUN_PREFIX));
  const outside = VARIABLES.map((name) => [name, process.env[name]] as const);
  for (const name of VARIABLES) process.env[name] = folder;
  const end = () => {
    process.off('exit', end);
    for (const [name, value] of outside) {
      if (value === undefined) Reflect.deleteProperty(process.env, name);
      else process.env[name] = value;
    }
    removeRun(folder);
  };
  process.on('exit', end);
  watchOver(folder);
  for (const [signal, number] of Object.entries(SIGNALS)) {
    process.on(signal, () => {
      // Whoever else listens decides when to exit.
      if (process.listenerCount(signal) === 1) process.exit(128 + number);
    });
  }
  return end;
}

/** Starts end-temp-run.ts, apart from this process, so that what kills this one spares it. */
function watchOver(folder: string): void {
  const child = spawn(process.execPath, ['--import', 'tsx', 'scripts/end-temp-run.ts'], {
    cwd: resolve(import.meta.dirname, '..'),
    detached: true,
    stdio: ['pipe', 'ignore', 'ignore'],
  });
  child.stdin.write(folder);
  // Neither keeps the run going.
  child.unref();
  (child.stdin as Socket).unref();
}

export function removeRun(folder: string): void {
  finishApps(folder);
  rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}

/**
 * Waits for the apps started on the run's folder, then ends those still there. When a run is
 * stopped, the app it was testing can outlive it, and would make its data folder again.
 */
function finishApps(folder: string): void {
  const deadline = Date.now() + FINISH_MS;
  for (;;) {
    const left = appsOn(folder);
    if (left.length === 0) return;
    const late = Date.now() > deadline;
    for (const pid of late ? left : []) {
      try {
        process.kill(pid, 'SIGKILL');
      } catch {
        // It is gone already.
      }
    }
    if (late) return;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  }
}

/**
 * The processes told to keep their data in the run's folder, or to report there: only the tests
 * and scripts start an app that way. Any other that names the folder may be someone reading a log.
 */
function appsOn(folder: string): number[] {
  return execFileSync('ps', ['-axww', '-o', 'pid=,args='], { encoding: 'utf8' })
    .split('\n')
    .filter((line) => APP_OPTIONS.some((option) => line.includes(`${option}=${folder}/`)))
    .map((line) => Number.parseInt(line, 10));
}

/** A new folder in the run's own. Throws outside a run, where nothing would remove it. */
export function tempDir(name: string): string {
  if (!inRun()) throw new Error('No temp folder outside a run: see scripts/temp-run.ts.');
  return mkdtempSync(join(tmpdir(), `${name}-`));
}

function inRun(): boolean {
  return RUN_FOLDER.test(basename(tmpdir()));
}

import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, resolve } from 'node:path';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import startTempRun, { tempDir } from '../../scripts/temp-run';

const ROOT = resolve(import.meta.dirname, '../..');

/** Runs a shell script under with-temp-run.ts; `folder` is the temp folder it was given. */
async function inTempRun(script: string, whenReady?: (pid: number, folder: string) => void) {
  const child = spawn(
    process.execPath,
    ['--import', 'tsx', 'scripts/with-temp-run.ts', 'bash', '-c', `echo "$TMPDIR"; ${script}`],
    {
      cwd: ROOT,
      // Outside this test's own run, or it would share that one's folder.
      env: { ...process.env, TMPDIR: dirname(tmpdir()) },
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  );
  let folder = '';
  child.stdout.on('data', (chunk: Buffer) => {
    folder += chunk.toString();
    if (folder.endsWith('\n') && child.pid !== undefined) whenReady?.(child.pid, folder.trim());
  });
  const code = await new Promise<number | null>((done) => child.on('close', done));
  return { code, folder: folder.trim() };
}

describe('a temp folder', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("is made in the run's own, and nowhere else", () => {
    expect(dirname(tempDir('here'))).toBe(tmpdir());
    vi.stubEnv('TMPDIR', dirname(tmpdir()));
    expect(() => tempDir('here')).toThrow(/outside a run/);
  });

  it('is shared by a run inside a run', () => {
    const before = tmpdir();
    startTempRun()();
    expect(tmpdir()).toBe(before);
    expect(existsSync(before)).toBe(true);
  });

  it.each([
    ['passes', 'mkdir -p "$TMPDIR/a/b"; echo x > "$TMPDIR/a/b/c"', 0],
    ['fails', 'mkdir -p "$TMPDIR/a/b"; exit 3', 3],
  ])('goes with a run that %s, whose exit code is kept', async (_how, script, expected) => {
    const { code, folder } = await inTempRun(script);
    expect(basename(folder)).toMatch(/^malorpencode-\w{6}$/);
    expect(code).toBe(expected);
    expect(existsSync(folder)).toBe(false);
  });

  it('goes only once an app started on it is done, so the app does not make it again', async () => {
    const late = 'trap "" HUP TERM; sleep 1; mkdir -p "${1#*=}"; echo late > "${1#*=}/file"';
    const { folder } = await inTempRun(
      `bash -c '${late}' late "--user-data-dir=$TMPDIR/late" & sleep 0.2`,
    );
    expect(basename(folder)).toMatch(/^malorpencode-\w{6}$/);
    expect(existsSync(folder)).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    expect(existsSync(folder)).toBe(false);
  });

  it("goes without stopping what isn't the run's own, whatever it has open there", async () => {
    let reader: ChildProcess | undefined;
    onTestFinished(() => void reader?.kill());
    const { folder } = await inTempRun(
      'echo x > "$TMPDIR/log"; sleep 1',
      (_pid, run) => (reader = spawn('tail', ['-F', `${run}/log`], { stdio: 'ignore' })),
    );
    expect(existsSync(folder)).toBe(false);
    expect(reader?.pid).toBeDefined();
    expect(reader).toMatchObject({ exitCode: null, signalCode: null });
  });

  it('goes with a run that is stopped', async () => {
    const { code, folder } = await inTempRun('exec sleep 30', (pid) =>
      process.kill(pid, 'SIGTERM'),
    );
    expect(basename(folder)).toMatch(/^malorpencode-\w{6}$/);
    expect(code).not.toBe(0);
    expect(existsSync(folder)).toBe(false);
  });

  it('goes with a run that is killed', async () => {
    const { folder } = await inTempRun('echo x > "$TMPDIR/file"; exec sleep 1', (pid) =>
      process.kill(pid, 'SIGKILL'),
    );
    expect(basename(folder)).toMatch(/^malorpencode-\w{6}$/);
    await vi.waitFor(() => expect(existsSync(folder)).toBe(false), 10_000);
  });
});

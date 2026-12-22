import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '../..');

/** The app's own source: everything under src/, comments removed. */
function sourceFiles(dir = join(ROOT, 'src')): { path: string; code: string }[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    if (!/\.(ts|tsx)$/.test(name)) return [];
    const code = readFileSync(path, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:])\/\/.*$/gm, '$1');
    return [{ path, code }];
  });
}

const offenders = (pattern: RegExp) =>
  sourceFiles()
    .filter((f) => pattern.test(f.code))
    .map((f) => f.path);

describe('rules the source keeps', () => {
  it('never touches Claude credentials: no Keychain or credentials-file access', () => {
    expect(
      offenders(
        /find-generic-password|SecKeychain|keytar|safeStorage|\.credentials\.json|CLAUDE_CODE_OAUTH_TOKEN/,
      ),
    ).toEqual([]);
  });

  it("never deletes files, so nothing of Claude Code's or the user's goes missing", () => {
    expect(offenders(/\b(rmSync|unlinkSync|rm|rmdir|unlink)\s*\(|deleteSession\s*\(/)).toEqual([]);
  });

  it('removes a folder in one place only, and only an empty one', () => {
    // With just a path, rmdirSync refuses a folder that has anything in it.
    const removals = sourceFiles().flatMap(({ path, code }) =>
      [...code.matchAll(/\brmdirSync\s*\([^)]*\)/g)].map(([call]) => `${basename(path)}: ${call}`),
    );
    expect(removals).toEqual(['folders.ts: rmdirSync(path)']);
  });

  it('never opens a remote-debugging port: the browser is driven in-process', () => {
    expect(offenders(/remote-debugging-port|remoteDebuggingPort|inspect-brk|--inspect\b/)).toEqual(
      [],
    );
  });
});

describe('rules the tests and scripts keep', () => {
  it("start Electron on a data folder of the run's, so the run's end finds it", () => {
    for (const file of ['scripts/live-check.sh', 'scripts/record-fixture.ts']) {
      expect(readFileSync(join(ROOT, file), 'utf8'), file).toMatch(
        /out-test\/main\/live-browser\.js[^;]*--user-data-dir=/,
      );
    }
  });

  it('make temp folders in one place only, which removes them when the run ends', () => {
    const files = ['tests', 'scripts'].flatMap((dir) =>
      readdirSync(join(ROOT, dir), { recursive: true, encoding: 'utf8' }).map((f) => join(dir, f)),
    );
    const makers = files
      .filter((f) => /\.(ts|tsx|mjs|js|sh)$/.test(f) && join(ROOT, f) !== import.meta.filename)
      .filter((f) =>
        /mkdtemp|mktemp|join\(\s*(os\.)?tmpdir\(/.test(readFileSync(join(ROOT, f), 'utf8')),
      );
    expect(makers).toEqual(['scripts/temp-run.ts']);
  });
});

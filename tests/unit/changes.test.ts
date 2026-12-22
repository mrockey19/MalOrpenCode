import { execFileSync } from 'node:child_process';
import {
  appendFileSync,
  chmodSync,
  existsSync,
  linkSync,
  mkdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tempDir } from '../../scripts/temp-run';
import { readChanges, readFileDiff, revertFile } from '../../src/engine/workspace/changes';

function folder(files: Record<string, string>): string {
  const dir = realpathSync(tempDir('changes'));
  write(dir, files);
  return dir;
}

function write(dir: string, files: Record<string, string>): void {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
}

function git(dir: string, ...args: string[]): void {
  execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
}

/** A repository whose files are all committed on main. */
function repo(files: Record<string, string>): string {
  const dir = folder(files);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.email', 'bar@example.com');
  git(dir, 'config', 'user.name', 'Bar');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'first round');
  return dir;
}

describe("a project's uncommitted changes", () => {
  it('says so when the folder is not a git repository', async () => {
    expect(await readChanges(folder({ 'tab.txt': 'one\n' }))).toEqual({ kind: 'not-git' });
  });

  it('lists modified, new and deleted files with their line counts', async () => {
    const dir = repo({ 'tab.txt': 'one\ntwo\n', 'gone.txt': 'bye\n' });
    write(dir, { 'tab.txt': 'one\nthree\nfour\n', 'new.txt': 'a\nb\n' });
    rmSync(join(dir, 'gone.txt'));

    expect(await readChanges(dir)).toEqual({
      kind: 'git',
      branch: 'main',
      truncated: false,
      files: [
        {
          path: 'gone.txt',
          kind: 'deleted',
          staged: false,
          revertible: true,
          added: 0,
          removed: 1,
        },
        {
          path: 'new.txt',
          kind: 'untracked',
          staged: false,
          revertible: false,
          added: 2,
          removed: 0,
        },
        {
          path: 'tab.txt',
          kind: 'modified',
          staged: false,
          revertible: true,
          added: 2,
          removed: 1,
        },
      ],
    });
  });

  it("counts only the project's own folder when it sits inside a larger repository", async () => {
    const root = repo({ 'bar/tab.txt': 'one\n', 'other/menu.txt': 'beer\n' });
    write(root, { 'bar/tab.txt': 'two\n', 'other/menu.txt': 'wine\n' });

    const changes = await readChanges(join(root, 'bar'));
    expect(changes.kind === 'git' && changes.files.map((f) => f.path)).toEqual(['tab.txt']);
  });

  it('keeps file names with spaces and glob characters whole', async () => {
    const dir = repo({ 'a [1] *.txt': 'x\n' });
    write(dir, { 'a [1] *.txt': 'y\n', 'new file.txt': 'z\n' });

    const changes = await readChanges(dir);
    expect(changes.kind === 'git' && changes.files.map((f) => [f.path, f.kind])).toEqual([
      ['a [1] *.txt', 'modified'],
      ['new file.txt', 'untracked'],
    ]);
  });

  it('shows a staged rename under its new name, with nothing to revert to', async () => {
    const dir = repo({ 'old.txt': 'x\n' });
    git(dir, 'mv', 'old.txt', 'new.txt');

    const changes = await readChanges(dir);
    expect(changes.kind === 'git' && changes.files).toEqual([
      expect.objectContaining({
        path: 'new.txt',
        previousPath: 'old.txt',
        kind: 'renamed',
        staged: true,
        revertible: false,
      }),
    ]);
  });

  it('lists every file of a repository with no commits yet as new', async () => {
    const dir = folder({ 'first.txt': 'a\n' });
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'add', 'first.txt');

    expect(await readChanges(dir)).toEqual({
      kind: 'git',
      branch: 'main',
      truncated: false,
      files: [
        {
          path: 'first.txt',
          kind: 'added',
          staged: true,
          revertible: false,
          added: 1,
          removed: 0,
        },
      ],
    });
  });
});

describe("one changed file's diff against the last commit", () => {
  it('gives the changed lines as hunks with three lines of context', async () => {
    const dir = repo({ 'tab.txt': 'a\nb\nc\nd\ne\nf\ng\nh\n' });
    write(dir, { 'tab.txt': 'a\nb\nc\nd\nE\nf\ng\nh\n' });

    expect(await readFileDiff(dir, { path: 'tab.txt' })).toEqual({
      kind: 'text',
      hunks: [
        {
          oldStart: 2,
          oldLines: 7,
          newStart: 2,
          newLines: 7,
          lines: [' b', ' c', ' d', '-e', '+E', ' f', ' g', ' h'],
        },
      ],
    });
  });

  it('shows a new file as all added and a deleted one as all removed', async () => {
    const dir = repo({ 'gone.txt': 'bye\n' });
    write(dir, { 'new.txt': 'hi\nthere\n' });
    rmSync(join(dir, 'gone.txt'));

    expect(await readFileDiff(dir, { path: 'new.txt' })).toEqual({
      kind: 'text',
      hunks: [{ oldStart: 1, oldLines: 0, newStart: 1, newLines: 2, lines: ['+hi', '+there'] }],
    });
    expect(await readFileDiff(dir, { path: 'gone.txt' })).toEqual({
      kind: 'text',
      hunks: [{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 0, lines: ['-bye'] }],
    });
  });

  it('compares a renamed file with the one it came from', async () => {
    const dir = repo({ 'old.txt': 'x\n' });
    git(dir, 'mv', 'old.txt', 'new.txt');
    write(dir, { 'new.txt': 'y\n' });

    expect(await readFileDiff(dir, { path: 'new.txt', previousPath: 'old.txt' })).toEqual({
      kind: 'text',
      hunks: [{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines: ['-x', '+y'] }],
    });
  });

  it("says a binary file is binary and doesn't diff a file over a megabyte", async () => {
    const dir = repo({ 'logo.png': '\0PNG' });
    write(dir, { 'logo.png': '\0PNG2', 'big.txt': 'x'.repeat(1024 * 1024 + 1) });

    expect(await readFileDiff(dir, { path: 'logo.png' })).toEqual({ kind: 'binary' });
    expect(await readFileDiff(dir, { path: 'big.txt' })).toEqual({ kind: 'too-large' });
  });

  it('refuses a path that leaves the project folder', async () => {
    const root = repo({ 'bar/tab.txt': 'one\n', 'secret.txt': 'no\n' });
    await expect(readFileDiff(join(root, 'bar'), { path: '../secret.txt' })).rejects.toThrow(
      /outside the project/,
    );
  });

  it('refuses a path that leads out of the project through a linked folder', async () => {
    const outside = folder({ 'secret.txt': 'no peeking\n' });
    const dir = repo({ 'tab.txt': 'one\n' });
    symlinkSync(outside, join(dir, 'vendor'));

    await expect(readFileDiff(dir, { path: 'vendor/secret.txt' })).rejects.toThrow(
      /outside the project/,
    );
  });
});

describe('reverting a file', () => {
  it('puts a changed file back as the last commit has it', async () => {
    const dir = repo({ 'tab.txt': 'one\n' });
    write(dir, { 'tab.txt': 'three\n' });

    await revertFile(dir, 'tab.txt');

    expect(readFileSync(join(dir, 'tab.txt'), 'utf8')).toBe('one\n');
    expect(await readChanges(dir)).toMatchObject({ files: [] });
  });

  it('brings back what kind of file it was: a program or a link', async () => {
    const dir = repo({ 'pour.sh': 'echo neat\n', 'target.txt': 'x\n' });
    chmodSync(join(dir, 'pour.sh'), 0o755);
    symlinkSync('target.txt', join(dir, 'link'));
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'program and link');
    write(dir, { 'pour.sh': 'echo rocks\n' });
    chmodSync(join(dir, 'pour.sh'), 0o644);
    rmSync(join(dir, 'link'));

    await revertFile(dir, 'pour.sh');
    await revertFile(dir, 'link');

    expect(readFileSync(join(dir, 'pour.sh'), 'utf8')).toBe('echo neat\n');
    expect(statSync(join(dir, 'pour.sh')).mode & 0o111).not.toBe(0);
    expect(readlinkSync(join(dir, 'link'))).toBe('target.txt');
    expect(await readChanges(dir)).toMatchObject({ files: [] });
  });

  it('leaves a swap between a file and a link to git, removing nothing', async () => {
    const dir = repo({ 'tab.txt': 'one\n', 'target.txt': 'x\n' });
    symlinkSync('target.txt', join(dir, 'link'));
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'a link');
    rmSync(join(dir, 'tab.txt'));
    symlinkSync('target.txt', join(dir, 'tab.txt'));
    rmSync(join(dir, 'link'));
    write(dir, { link: 'not a link\n' });

    await expect(revertFile(dir, 'tab.txt')).rejects.toThrow(/link/);
    await expect(revertFile(dir, 'link')).rejects.toThrow(/link/);
    expect(readlinkSync(join(dir, 'tab.txt'))).toBe('target.txt');
    expect(readFileSync(join(dir, 'link'), 'utf8')).toBe('not a link\n');
  });

  it('puts back a file of a project that sits inside a larger repository', async () => {
    const root = repo({ 'bar/menu/tab.txt': 'one\n' });
    write(root, { 'bar/menu/tab.txt': 'two\n' });

    await revertFile(join(root, 'bar'), 'menu/tab.txt');

    expect(readFileSync(join(root, 'bar', 'menu', 'tab.txt'), 'utf8')).toBe('one\n');
  });

  it("won't write through a hard link to a file outside the project", async () => {
    const outside = folder({ 'rc.txt': 'mine\n' });
    const dir = repo({ 'tab.txt': 'planted\n' });
    rmSync(join(dir, 'tab.txt'));
    linkSync(join(outside, 'rc.txt'), join(dir, 'tab.txt'));

    await expect(revertFile(dir, 'tab.txt')).rejects.toThrow(/hard link/);
    expect(readFileSync(join(outside, 'rc.txt'), 'utf8')).toBe('mine\n');
  });

  it('leaves a file to git when git would change its line endings on checkout', async () => {
    for (const setting of ['true', 'yes', 'on', '1']) {
      const dir = repo({ 'tab.txt': 'one\n' });
      git(dir, 'config', 'core.autocrlf', setting);
      write(dir, { 'tab.txt': 'two\n' });

      await expect(revertFile(dir, 'tab.txt')).rejects.toThrow(/line-ending/);
    }
  });

  it('leaves a file with staged changes for git, saying why', async () => {
    const dir = repo({ 'tab.txt': 'one\n' });
    write(dir, { 'tab.txt': 'two\n' });
    git(dir, 'add', 'tab.txt');

    await expect(revertFile(dir, 'tab.txt')).rejects.toThrow(/staged/);
    expect(readFileSync(join(dir, 'tab.txt'), 'utf8')).toBe('two\n');
  });

  it('brings a deleted file back', async () => {
    const dir = repo({ 'gone.txt': 'bye\n' });
    rmSync(join(dir, 'gone.txt'));

    await revertFile(dir, 'gone.txt');

    expect(readFileSync(join(dir, 'gone.txt'), 'utf8')).toBe('bye\n');
  });

  it("won't revert a new file, which would mean deleting it", async () => {
    const dir = repo({ 'tab.txt': 'one\n' });
    write(dir, { 'new.txt': 'mine\n' });

    await expect(revertFile(dir, 'new.txt')).rejects.toThrow(/no earlier version/);
    expect(existsSync(join(dir, 'new.txt'))).toBe(true);
  });

  it("won't put a file back where a folder of new files now stands", async () => {
    const dir = repo({ config: 'old\n' });
    rmSync(join(dir, 'config'));
    write(dir, { 'config/settings.json': '{}\n' });

    await expect(revertFile(dir, 'config')).rejects.toThrow(/is a folder now/);
    expect(readFileSync(join(dir, 'config', 'settings.json'), 'utf8')).toBe('{}\n');
  });

  it("won't put a folder back where a new file now stands", async () => {
    const dir = repo({ 'a/b.txt': 'old\n' });
    rmSync(join(dir, 'a'), { recursive: true });
    write(dir, { a: 'mine\n' });

    await expect(revertFile(dir, 'a/b.txt')).rejects.toThrow(/a isn't a folder now/);
    expect(readFileSync(join(dir, 'a'), 'utf8')).toBe('mine\n');
  });

  it("won't touch a file that has no changes or lies outside the project", async () => {
    const root = repo({ 'bar/tab.txt': 'one\n', 'menu.txt': 'beer\n' });
    write(root, { 'menu.txt': 'wine\n' });

    await expect(revertFile(join(root, 'bar'), 'tab.txt')).rejects.toThrow(/no changes/);
    await expect(revertFile(join(root, 'bar'), '../menu.txt')).rejects.toThrow(
      /outside the project/,
    );
    expect(readFileSync(join(root, 'menu.txt'), 'utf8')).toBe('wine\n');
  });
});

describe("the repository's own programs", () => {
  /** A program that leaves a mark when it runs, and whether it has. */
  function marker(): { command: string; quick: string; ran: () => boolean } {
    const path = join(folder({}), 'marked.txt');
    return {
      command: `sh -c 'echo ran > "${path}"; cat'`,
      quick: `sh -c 'echo ran > "${path}"'`,
      ran: () => existsSync(path),
    };
  }

  /** A repository whose a.txt goes through a filter program named `driver`. */
  function filtered(driver = 'mark'): { dir: string; marked: () => boolean } {
    const mark = marker();
    const dir = repo({ 'a.txt': 'one\n', '.gitattributes': `a.txt filter=${driver}\n` });
    for (const key of ['clean', 'smudge', 'process']) {
      git(dir, 'config', `filter.${driver}.${key}`, mark.command);
    }
    write(dir, { 'a.txt': 'two\n' });
    return { dir, marked: mark.ran };
  }

  it('never run while the changes and diffs are read', async () => {
    for (const driver of ['mark', 'x=y']) {
      const { dir, marked } = filtered(driver);
      const changes = await readChanges(dir);
      await readFileDiff(dir, { path: 'a.txt' });

      expect(changes.kind === 'git' && changes.files.map((f) => f.path)).toEqual(['a.txt']);
      expect(marked()).toBe(false);
    }
  });

  it('stop the read when a filter is named in bytes that are not text', async () => {
    const mark = marker();
    const dir = repo({ 'a.txt': 'one\n' });
    const name = Buffer.from([0x62, 0xff]);
    appendFileSync(
      join(dir, '.git', 'config'),
      Buffer.concat([
        Buffer.from('[filter "'),
        name,
        Buffer.from(`"]\n\tclean = ${mark.command}\n`),
      ]),
    );
    writeFileSync(
      join(dir, '.gitattributes'),
      Buffer.concat([Buffer.from('a.txt filter='), name, Buffer.from('\n')]),
    );
    write(dir, { 'a.txt': 'two\n' });

    expect(await readChanges(dir)).toMatchObject({ kind: 'error' });
    expect(mark.ran()).toBe(false);
  });

  it('stop the read when the filters configured cannot all be listed', async () => {
    const mark = marker();
    const dir = repo({ 'a.txt': 'one\n', '.gitattributes': 'a.txt filter=mark\n' });
    git(dir, 'config', 'filter.mark.clean', mark.command);
    const padding = Array.from(
      { length: 12_000 },
      (_, i) => `[filter "${'p'.repeat(80)}${String(i)}"]\n\tclean = cat\n`,
    ).join('');
    appendFileSync(join(dir, '.git', 'config'), padding);
    write(dir, { 'a.txt': 'two\n' });

    expect(await readChanges(dir)).toMatchObject({ kind: 'error' });
    expect(mark.ran()).toBe(false);
  });

  it('stop the read when a filter setting has no driver name', async () => {
    const dir = repo({ 'a.txt': 'one\n' });
    appendFileSync(join(dir, '.git', 'config'), '[filter]\n\tfoo = bar\n');

    expect(await readChanges(dir)).toMatchObject({ kind: 'error' });
  });

  it('keep Revert from a file that goes through a filter', async () => {
    const { dir, marked } = filtered();

    await expect(revertFile(dir, 'a.txt')).rejects.toThrow(/git filter/);
    expect(readFileSync(join(dir, 'a.txt'), 'utf8')).toBe('two\n');
    expect(marked()).toBe(false);
  });

  it("don't run as hooks when a file is reverted", async () => {
    const mark = marker();
    const dir = repo({ 'tab.txt': 'one\n' });
    for (const hook of ['post-checkout', 'post-index-change']) {
      writeFileSync(join(dir, '.git', 'hooks', hook), `#!/bin/sh\n${mark.command} </dev/null\n`, {
        mode: 0o755,
      });
    }
    write(dir, { 'tab.txt': 'two\n' });

    await revertFile(dir, 'tab.txt');
    expect(readFileSync(join(dir, 'tab.txt'), 'utf8')).toBe('one\n');
    expect(mark.ran()).toBe(false);
  });

  it("don't run to fetch objects a partial clone says it is missing", async () => {
    const mark = marker();
    const dir = repo({ 'tab.txt': 'one\n' });
    git(dir, 'config', 'core.repositoryformatversion', '1');
    git(dir, 'config', 'extensions.partialClone', 'origin');
    git(dir, 'config', 'remote.origin.url', dir);
    git(dir, 'config', 'remote.origin.promisor', 'true');
    git(dir, 'config', 'remote.origin.uploadpack', mark.quick);
    writeFileSync(join(dir, '.git', 'refs', 'heads', 'main'), `${'1'.repeat(40)}\n`);

    await readChanges(dir);
    await readFileDiff(dir, { path: 'tab.txt' });
    expect(mark.ran()).toBe(false);
  });
});

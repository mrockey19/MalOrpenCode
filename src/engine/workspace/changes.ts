import { constants } from 'node:fs';
import { lstat, mkdir, open, readlink, realpath, symlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { structuredPatch } from 'diff';
import { GitError, runGit, UnsafeRepositoryError } from './git';
import { isBinary, projectPath, realProjectPath } from './project-files';
import {
  MAX_VIEWED_BYTES,
  type ChangeKind,
  type ChangedFile,
  type ChangesState,
  type FileDiff,
} from '../../shared/panes';
import { APP_NAME } from '../../shared/brand';

/** The most changed files the pane lists. */
export const MAX_CHANGED_FILES = 2_000;
/** Files larger than this aren't read to count their lines. */
const MAX_COUNTED_BYTES = 1024 * 1024;

/** Attributes that make git change a file's content between the commit and the disk. */
const CONVERTING_ATTRIBUTES = ['filter', 'ident', 'working-tree-encoding', 'eol'];

/**
 * Puts one changed file back as the last commit has it, throwing away its uncommitted changes.
 *
 * MalÖrpenCode writes the file itself from the committed content, so no git command that writes runs:
 * git would run the repository's hooks and checkout filters, which anyone able to write the
 * project's files can set. So only a plain file is put back: one git lists as changed with
 * nothing staged, that the last commit has (reverting a new file would mean deleting it), whose
 * checkout git wouldn't convert, and with nothing standing in its way on disk.
 */
export async function revertFile(projectDir: string, path: string): Promise<void> {
  const target = projectPath(projectDir, path);
  const refuse = (why: string) => new GitError(`${target} ${why}`);
  const changes = await readChanges(projectDir);
  if (changes.kind !== 'git') {
    throw new GitError(
      changes.kind === 'error' ? changes.message : "This project isn't a git repository.",
    );
  }
  const file = changes.files.find((f) => f.path === target);
  if (file === undefined) throw refuse('has no changes to revert.');
  if (!file.revertible) throw refuse('has no earlier version in the last commit to go back to.');
  if (file.staged) {
    throw refuse('has staged changes: unstage them with git first, and Revert puts back the rest.');
  }
  if (await convertsOnCheckout(projectDir, target)) {
    throw refuse(
      `goes through a git filter or line-ending conversion (such as Git LFS), so ${APP_NAME} won't revert it: use git in a terminal.`,
    );
  }
  // What the last commit has, read first: what follows touches the disk right after its checks.
  const entry = (await runGit(projectDir, ['ls-tree', '-z', 'HEAD', '--', target]))
    .toString('utf8')
    .split('\0')[0];
  const [mode, type, object] = entry?.split('\t')[0]?.split(' ') ?? [];
  if (
    type !== 'blob' ||
    object === undefined ||
    !['100644', '100755', '120000'].includes(mode ?? '')
  ) {
    throw refuse(`isn't a plain file or link in the last commit, so ${APP_NAME} won't revert it.`);
  }
  const content = await runGit(projectDir, ['cat-file', 'blob', object]);

  // Nothing that stands in its way on disk may be replaced: a file or link where one of its
  // folders was, or a folder where the file was, holds work git never had.
  const parts = target.split('/');
  for (let i = 1; i < parts.length; i += 1) {
    const folder = parts.slice(0, i).join('/');
    const there = await lstat(join(projectDir, folder)).catch(() => null);
    if (there === null) break;
    if (!there.isDirectory()) {
      throw new GitError(
        `${folder} isn't a folder now; putting ${target} back would delete it to make one.`,
      );
    }
  }
  const full = join(projectDir, target);
  const now = await lstat(full).catch(() => null);
  if (now?.isDirectory()) {
    throw refuse('is a folder now; putting the old file back would delete everything in it.');
  }
  // A link is never written through (its target may lie outside the project), and replacing
  // one with a file or a file with one would mean removing it first: git can do that.
  if (now?.isSymbolicLink() || (now !== null && mode === '120000')) {
    throw refuse(
      `is a link now or was one, so ${APP_NAME} won't revert it: use git in a terminal.`,
    );
  }
  await mkdir(dirname(full), { recursive: true });
  // The folder must still be where the checks found it, not a link swapped in since.
  const expected = join(await realpath(projectDir), dirname(target));
  if ((await realpath(dirname(full))) !== expected) {
    throw refuse(`moved while it was being put back, so ${APP_NAME} stopped: try again.`);
  }
  if (mode === '120000') {
    await symlink(content, full);
    return;
  }
  // Opened without following a link, and created only if nothing is there; a file with other
  // names (a hard link) would carry the write to wherever its other names are.
  const flags =
    now === null
      ? constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW
      : constants.O_WRONLY | constants.O_NOFOLLOW;
  const handle = await open(full, flags, 0o644);
  try {
    const opened = await handle.stat();
    if (!opened.isFile() || opened.nlink !== 1) {
      throw refuse(
        `is a hard link to another file, so ${APP_NAME} won't write it: use git in a terminal.`,
      );
    }
    await handle.truncate(0);
    await handle.writeFile(content);
    await handle.chmod(mode === '100755' ? 0o755 : 0o644);
  } finally {
    await handle.close();
  }
}

/** Whether git would change the file's content between the commit and the disk. */
async function convertsOnCheckout(projectDir: string, target: string): Promise<boolean> {
  const fields = (
    await runGit(projectDir, ['check-attr', '-z', ...CONVERTING_ATTRIBUTES, '--', target])
  )
    .toString('utf8')
    .split('\0');
  for (let i = 2; i < fields.length; i += 3) {
    const value = fields[i];
    if (value !== undefined && value !== 'unspecified' && value !== 'unset' && value !== 'lf') {
      return true;
    }
  }
  // Read as git reads them: core.autocrlf may be any of git's spellings of true, or bare.
  const setting = async (args: string[]) =>
    (await runGit(projectDir, ['config', ...args]).catch(() => Buffer.from('')))
      .toString('utf8')
      .trim()
      .toLowerCase();
  return (
    (await setting(['--type=bool', '--get', 'core.autocrlf'])) === 'true' ||
    (await setting(['--get', 'core.eol'])) === 'crlf'
  );
}

/** Lines of context around each change in a diff, as git shows them. */
const DIFF_CONTEXT = 3;

/**
 * One changed file against the last commit, as a structured patch. A renamed or copied file is
 * compared with the file it came from.
 */
export async function readFileDiff(
  projectDir: string,
  file: { path: string; previousPath?: string },
): Promise<FileDiff> {
  const path = await realProjectPath(projectDir, file.path);
  const before =
    file.previousPath === undefined ? path : projectPath(projectDir, file.previousPath);
  const repository = await repositoryOf(projectDir);
  if (repository === null) throw new GitError("This project isn't a git repository.");
  const [oldText, newText] = await Promise.all([
    repository.hasHead ? committedText(projectDir, before) : Promise.resolve(''),
    workingText(join(projectDir, path)),
  ]);
  if (oldText === TOO_LARGE || newText === TOO_LARGE) return { kind: 'too-large' };
  if (oldText === BINARY || newText === BINARY) return { kind: 'binary' };
  const patch = structuredPatch(path, path, oldText, newText, '', '', { context: DIFF_CONTEXT });
  return {
    kind: 'text',
    hunks: patch.hunks.map(({ oldStart, oldLines, newStart, newLines, lines }) => ({
      oldStart,
      oldLines,
      newStart,
      newLines,
      lines,
    })),
  };
}

const TOO_LARGE = Symbol('too large');
const BINARY = Symbol('binary');
type Text = string | typeof TOO_LARGE | typeof BINARY;

/** A file as the last commit has it; empty when the commit doesn't have it. */
async function committedText(projectDir: string, path: string): Promise<Text> {
  const object = `HEAD:./${path}`;
  let size: number;
  try {
    size = Number((await runGit(projectDir, ['cat-file', '-s', object])).toString('utf8').trim());
  } catch {
    return '';
  }
  if (size > MAX_VIEWED_BYTES) return TOO_LARGE;
  const bytes = await runGit(projectDir, ['cat-file', 'blob', object]);
  return isBinary(bytes) ? BINARY : bytes.toString('utf8');
}

/** A file as it is on disk; empty when it is gone. A link is its target, as git keeps it. */
async function workingText(path: string): Promise<Text> {
  let info;
  try {
    info = await lstat(path);
  } catch {
    return '';
  }
  if (info.isSymbolicLink()) return readlink(path);
  if (!info.isFile()) return '';
  if (info.size > MAX_VIEWED_BYTES) return TOO_LARGE;
  return (await readSmallText(path, MAX_VIEWED_BYTES)) ?? BINARY;
}

/** The folder's place in its repository, or null when it isn't in one. */
export async function repositoryOf(
  projectDir: string,
): Promise<{ prefix: string; hasHead: boolean } | null> {
  let prefix: string;
  try {
    prefix = (await runGit(projectDir, ['rev-parse', '--show-prefix'])).toString('utf8').trim();
  } catch (error) {
    if (error instanceof UnsafeRepositoryError) throw error;
    return null;
  }
  const hasHead = await runGit(projectDir, ['rev-parse', '--verify', '--quiet', 'HEAD']).then(
    () => true,
    (error: unknown) => {
      if (error instanceof UnsafeRepositoryError) throw error;
      return false;
    },
  );
  return { prefix, hasHead };
}

/**
 * The project's uncommitted changes against the last commit, staged and unstaged together, from
 * `git status --porcelain=v2`. Only the project's own folder counts when it sits inside a larger
 * repository, and paths are relative to the project folder.
 */
export async function readChanges(projectDir: string): Promise<ChangesState> {
  try {
    const repository = await repositoryOf(projectDir);
    if (repository === null) return { kind: 'not-git' };
    const status = await runGit(projectDir, [
      'status',
      '--porcelain=v2',
      '-z',
      '--branch',
      '--untracked-files=all',
      '--ignore-submodules=dirty',
      '--',
      '.',
    ]);
    const parsed = parseStatus(status.toString('utf8'), repository.prefix);
    const truncated = parsed.files.length > MAX_CHANGED_FILES;
    const files = parsed.files.slice(0, MAX_CHANGED_FILES);
    const counts = repository.hasHead
      ? await lineCounts(projectDir, repository.prefix)
      : new Map<string, LineCount>();
    const counted = await Promise.all(
      files.map(async (file): Promise<ChangedFile> => {
        const known = counts.get(file.path);
        if (known) return { ...file, ...known };
        // Not in the last commit: every line of it is new.
        const lines = file.kind === 'deleted' ? 0 : await countLines(join(projectDir, file.path));
        return { ...file, added: lines, removed: lines === null ? null : 0 };
      }),
    );
    return {
      kind: 'git',
      branch: parsed.branch,
      truncated,
      files: counted.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)),
    };
  } catch (error) {
    return { kind: 'error', message: error instanceof Error ? error.message : String(error) };
  }
}

type ListedFile = Omit<ChangedFile, 'added' | 'removed'>;

/** Reads `git status --porcelain=v2 -z --branch` output. */
function parseStatus(
  output: string,
  prefix: string,
): { branch: string | null; files: ListedFile[] } {
  const fields = output.split('\0');
  const local = (path: string) => (path.startsWith(prefix) ? path.slice(prefix.length) : path);
  let branch: string | null = null;
  const files: ListedFile[] = [];
  for (let i = 0; i < fields.length; i += 1) {
    const entry = fields[i] ?? '';
    if (entry.startsWith('# branch.head ')) {
      const head = entry.slice('# branch.head '.length);
      branch = head === '(detached)' ? null : head;
      continue;
    }
    const type = entry[0];
    if (type === '1') {
      const [, xy = '..', , modeHead = '000000'] = entry.split(' ');
      files.push({
        path: local(after(entry, 8)),
        kind: kindOf(xy),
        staged: xy[0] !== '.',
        revertible: modeHead !== '000000',
      });
    } else if (type === '2') {
      const [, xy = '..'] = entry.split(' ');
      const previous = fields[i + 1] ?? '';
      i += 1;
      files.push({
        path: local(after(entry, 9)),
        previousPath: local(previous),
        kind: kindOf(xy),
        staged: xy[0] !== '.',
        revertible: false,
      });
    } else if (type === 'u') {
      files.push({
        path: local(after(entry, 10)),
        kind: 'conflicted',
        staged: true,
        revertible: false,
      });
    } else if (type === '?') {
      files.push({
        path: local(entry.slice(2)),
        kind: 'untracked',
        staged: false,
        revertible: false,
      });
    }
  }
  return { branch, files };
}

/** The text after the first `count` space-separated fields: a path may hold spaces. */
function after(entry: string, count: number): string {
  let at = 0;
  for (let n = 0; n < count; n += 1) at = entry.indexOf(' ', at) + 1;
  return entry.slice(at);
}

function kindOf(xy: string): ChangeKind {
  const [index = '.', worktree = '.'] = xy;
  if (index === 'D' || worktree === 'D') return 'deleted';
  if (index === 'A') return 'added';
  if (index === 'R') return 'renamed';
  if (index === 'C') return 'copied';
  if (index === 'T' || worktree === 'T') return 'type-changed';
  return 'modified';
}

type LineCount = Pick<ChangedFile, 'added' | 'removed'>;

/** Lines added and removed per file against HEAD, from `git diff --numstat`. */
async function lineCounts(projectDir: string, prefix: string): Promise<Map<string, LineCount>> {
  const output = await runGit(projectDir, [
    'diff',
    'HEAD',
    '--numstat',
    '-z',
    '--no-renames',
    '--no-ext-diff',
    '--no-textconv',
    '--ignore-submodules=dirty',
    '--',
    '.',
  ]);
  const counts = new Map<string, LineCount>();
  for (const entry of output.toString('utf8').split('\0')) {
    const [added, removed, ...rest] = entry.split('\t');
    const path = rest.join('\t');
    if (!path) continue;
    const number = (n: string | undefined) => (n === undefined || n === '-' ? null : Number(n));
    counts.set(path.startsWith(prefix) ? path.slice(prefix.length) : path, {
      added: number(added),
      removed: number(removed),
    });
  }
  return counts;
}

/** The lines in a file, or null when it is binary, too large to read, or gone. */
async function countLines(path: string): Promise<number | null> {
  const text = await readSmallText(path, MAX_COUNTED_BYTES);
  if (text === null) return null;
  if (text === '') return 0;
  return text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
}

/**
 * A file's text when it is no larger than `limit` and not binary; a link's target, as git keeps
 * it; null otherwise.
 */
export async function readSmallText(path: string, limit: number): Promise<string | null> {
  let info;
  try {
    info = await lstat(path);
  } catch {
    return null;
  }
  if (info.isSymbolicLink()) return readlink(path);
  if (!info.isFile() || info.size > limit) return null;
  const handle = await open(path, 'r');
  try {
    const bytes = await handle.readFile();
    return isBinary(bytes) ? null : bytes.toString('utf8');
  } finally {
    await handle.close();
  }
}

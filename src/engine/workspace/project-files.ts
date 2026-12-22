import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { MAX_VIEWED_BYTES, type FileContent } from '../../shared/panes';
import { runGit } from './git';

/** The most files a project offers for @-mentions. */
const MAX_FILES = 20_000;
const SKIPPED_FOLDERS = new Set(['node_modules', 'dist', 'build', 'out', 'target', 'vendor']);

/**
 * The files of a project, relative to its folder, for @-mentions: git's tracked and untracked
 * files minus ignored ones, or, outside a git repository, a walk of the folder that skips hidden
 * folders and dependencies.
 */
export async function listProjectFiles(projectDir: string): Promise<string[]> {
  const fromGit = await gitFiles(projectDir);
  return (fromGit ?? (await walk(projectDir))).slice(0, MAX_FILES);
}

async function gitFiles(projectDir: string): Promise<string[] | null> {
  try {
    const output = await runGit(projectDir, [
      'ls-files',
      '--cached',
      '--others',
      '--exclude-standard',
      '-z',
    ]);
    return [
      ...new Set(
        output
          .toString('utf8')
          .split('\0')
          .filter((f) => f.length > 0),
      ),
    ];
  } catch {
    return null;
  }
}

async function walk(root: string): Promise<string[]> {
  const files: string[] = [];
  const queue = [root];
  while (queue.length > 0 && files.length < MAX_FILES) {
    const dir = queue.shift() as string;
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.') && entry.isDirectory()) continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIPPED_FOLDERS.has(entry.name)) queue.push(path);
      } else if (entry.isFile()) {
        files.push(relative(root, path));
      }
    }
  }
  return files;
}

/**
 * A project file for the read-only viewer. A link is followed only when it leads to a file
 * inside the project.
 */
export async function readProjectFile(projectDir: string, path: string): Promise<FileContent> {
  const target = join(projectDir, projectPath(projectDir, path));
  let real: string;
  try {
    real = await realpath(target);
  } catch {
    return { kind: 'missing' };
  }
  if (!isWithin(await realpath(projectDir), real)) throw outside(path);
  const info = await stat(real);
  if (!info.isFile()) return { kind: 'missing' };
  if (info.size > MAX_VIEWED_BYTES) return { kind: 'too-large', bytes: info.size };
  const bytes = await readFile(real);
  return isBinary(bytes) ? { kind: 'binary' } : { kind: 'text', text: bytes.toString('utf8') };
}

/**
 * A path the renderer named, checked to stay inside the project folder and given back relative
 * to it.
 */
export function projectPath(projectDir: string, path: string): string {
  const inside = relative(projectDir, resolve(projectDir, path));
  if (
    path === '' ||
    isAbsolute(path) ||
    inside === '' ||
    !isWithin(projectDir, resolve(projectDir, path))
  ) {
    throw outside(path);
  }
  return inside;
}

/**
 * A path the renderer named, checked like `projectPath`, whose folder must also really be inside
 * the project: a linked folder partway along the path that leads out of it is refused.
 */
export async function realProjectPath(projectDir: string, path: string): Promise<string> {
  const inside = projectPath(projectDir, path);
  const root = await realpath(projectDir);
  let folder: string;
  try {
    folder = await realpath(dirname(join(projectDir, inside)));
  } catch {
    // The folder is gone, so there is nothing in it to read.
    return inside;
  }
  if (folder !== root && !isWithin(root, folder)) throw outside(path);
  return inside;
}

function isWithin(dir: string, path: string): boolean {
  const inside = relative(dir, path);
  return inside !== '' && !inside.startsWith('..') && !isAbsolute(inside);
}

function outside(path: string): Error {
  return new Error(`${path} is outside the project.`);
}

/** A file with a NUL byte in its first 8,000 bytes is binary, as git decides it. */
export function isBinary(bytes: Buffer): boolean {
  return bytes.subarray(0, 8_000).includes(0);
}

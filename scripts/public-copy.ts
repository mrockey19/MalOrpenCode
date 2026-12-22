/**
 * Makes the copies the public repository takes: the files of this repository's main, in one commit
 * by the public account, and nothing of its history (docs/adr/0009).
 *
 *   pnpm exec tsx scripts/public-copy.ts <folder> --message <message> [--picture-seen]
 *   pnpm exec tsx scripts/public-copy.ts --check <commit>
 *
 * The folder is empty, for the first copy, or a fresh clone of the public repository. Nothing is
 * committed if a file, a file's name or the message holds a private detail, or if the README's
 * picture is new and nobody has said, with --picture-seen, that they looked at it. --check does all
 * of it with a commit of this repository in a temp folder, and leaves nothing.
 *
 * It never pushes. Whoever ran it does, from the folder, once they have looked at it.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { BUNDLE_ID } from '../src/shared/brand';
import { privateDetails, type Private } from './private-details';
import startTempRun, { tempDir } from './temp-run';
import { thisMac, type Mac } from './this-mac';

export type { Mac };

/** The one file that may be something other than text. */
const PICTURE = 'docs/app.png';
/** In the private repository's git folder, where git never tracks it: one name a line. */
const PRIVATE_WORDS = 'info/private-words';

export interface Source {
  /** The private repository's folder. */
  repo: string;
  mac: Mac;
  /** It holds the owner's name, and may. */
  bundleId: string;
}

/** Why no copy was made: one line for each reason. */
export class Refused extends Error {
  constructor(readonly reasons: string[]) {
    super(reasons.join('\n'));
  }
}

interface Account {
  name: string;
  email: string;
}

interface TreeFile {
  path: string;
  id: string;
  content: Buffer;
}

export function makeCopy(
  source: Source,
  folder: string,
  { message, pictureSeen }: { message: string; pictureSeen: boolean },
): void {
  const { repo } = source;
  git(repo, 'fetch', '--quiet', 'origin');
  const commit = git(repo, 'rev-parse', '--verify', 'origin/main^{commit}');
  const into = resolve(folder);
  const previous = previousCopy(repo, commit, into);
  const files = filesOf(repo, commit);
  const reasons = whyNot(source, files, message);
  const picture = files.find(({ path }) => path === PICTURE);
  if (picture !== undefined && picture.id !== previous?.picture && !pictureSeen) {
    reasons.push(`${PICTURE}: new or changed. Look at it, then say so with --picture-seen.`);
  }
  if (reasons.length > 0) throw new Refused(reasons);
  commitFiles(repo, commit, into, previous !== null, message, accountOf(files));
}

/** Everything a copy of a commit goes through, in a temp folder. Returns the picture to look at. */
export function checkCommit(source: Source, commitish: string): { picture: string | null } {
  const { repo } = source;
  const commit = git(repo, 'rev-parse', '--verify', `${commitish}^{commit}`);
  const files = filesOf(repo, commit);
  const message = 'A copy to check';
  const reasons = whyNot(source, files, message);
  if (reasons.length > 0) throw new Refused(reasons);
  const folder = tempDir('public-copy');
  try {
    commitFiles(repo, commit, folder, false, message, accountOf(files));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  return { picture: files.some(({ path }) => path === PICTURE) ? PICTURE : null };
}

/**
 * The copy the folder holds, or null for a folder with nothing in it. Refuses any other: what is
 * in the folder is replaced, so it has to be on GitHub already, and to have come from here.
 */
function previousCopy(repo: string, commit: string, folder: string): { picture: string } | null {
  if (isInside(folder, repo)) throw new Refused([`${folder} is in the private repository.`]);
  if (!existsSync(folder) || readdirSync(folder).length === 0) return null;
  const refuse = (why: string) => new Refused([`${folder} ${why}`]);
  if (!existsSync(join(folder, '.git'))) throw refuse("isn't empty, and isn't a clone either.");
  git(folder, 'fetch', '--quiet', 'origin');
  if (git(folder, 'status', '--porcelain', '--ignored') !== '') {
    throw refuse('has files of its own in it. Start from a fresh clone.');
  }
  const head = git(folder, 'rev-parse', 'HEAD');
  if (
    git(folder, 'branch', '--show-current') !== 'main' ||
    head !== git(folder, 'rev-parse', 'origin/main')
  ) {
    throw refuse("isn't at the newest main of the public repository. Start from a fresh clone.");
  }
  if (privateCommitsIn(repo, folder).length > 0) {
    throw refuse("holds the private repository's history.");
  }
  const tree = git(folder, 'rev-parse', 'HEAD^{tree}');
  if (!git(repo, 'log', '--format=%T', commit).split('\n').includes(tree)) {
    throw refuse(
      'holds files main here never had: someone changed the public repository. ' +
        'Bring that change in here first.',
    );
  }
  if (tree === git(repo, 'rev-parse', `${commit}^{tree}`)) {
    throw refuse('has the files of main already.');
  }
  return { picture: git(folder, 'ls-tree', '--format=%(objectname)', 'HEAD', PICTURE) };
}

/** The files of a commit, as git has them. */
function filesOf(repo: string, commit: string): TreeFile[] {
  const entries = git(repo, 'ls-tree', '-r', '-z', commit)
    .split('\0')
    .filter((entry) => entry !== '')
    .map((entry) => {
      const [, type, id, path] = /^\d+ (\w+) (\w+)\t(.+)$/s.exec(entry) ?? [];
      if (type !== 'blob' || id === undefined || path === undefined) {
        throw new Refused([`${path ?? entry}: isn't a file.`]);
      }
      return { path, id };
    });
  // Each comes back as a line that ends with its size, its bytes, and a line's end.
  const all = run(repo, ['cat-file', '--batch'], {}, entries.map(({ id }) => id).join('\n'));
  let at = 0;
  return entries.map((entry) => {
    const start = all.indexOf('\n', at) + 1;
    const end = start + Number(all.toString('utf8', at, start).split(' ')[2]);
    at = end + 1;
    return { ...entry, content: all.subarray(start, end) };
  });
}

/** Every reason these files and this message can't go out. */
function whyNot(source: Source, files: TreeFile[], message: string): string[] {
  const { secrets, missing } = privateOf(source, accountOf(files));
  const inFiles = files.flatMap(({ path, content }) => {
    const inName = privateDetails(`the name of ${path}`, path, secrets);
    if (path === PICTURE) return inName;
    const text = textOf(content);
    if (text === null) return [...inName, `${path}: isn't text.`];
    return [...inName, ...privateDetails(path, text, secrets)];
  });
  const inMessage =
    message.trim() === ''
      ? ['The message is empty.']
      : privateDetails('the message', message, secrets);
  return [...missing, ...inFiles, ...inMessage];
}

function privateOf(
  { repo, mac, bundleId }: Source,
  account: Account,
): { secrets: Private; missing: string[] } {
  const list = resolve(repo, git(repo, 'rev-parse', '--git-common-dir'), PRIVATE_WORDS);
  const words = (existsSync(list) ? readFileSync(list, 'utf8') : '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'));
  const history = (format: string, ours: string[]) =>
    [...new Set(git(repo, 'log', '--all', `--format=${format}`).split('\n'))].filter(
      (entry) => entry !== '' && !ours.includes(entry),
    );
  return {
    secrets: {
      mac,
      authors: history('%an%n%cn', ['GitHub', account.name]),
      addresses: history('%ae%n%ce', ['noreply@github.com', account.email]),
      words,
      allowed: [account.name, bundleId],
    },
    missing: words.length > 0 ? [] : [`${list}: names no project, so none would be found.`],
  };
}

/** The account the copies are by: the one in package.json's address, under GitHub's own email. */
function accountOf(files: TreeFile[]): Account {
  const file = files.find(({ path }) => path === 'package.json');
  const pkg = JSON.parse(file?.content.toString() ?? '{}') as {
    repository?: string;
    author?: string;
  };
  const name = /^https:\/\/github\.com\/([\w-]+)\//.exec(pkg.repository ?? '')?.[1];
  const email = /<(\d+\+([\w-]+)@users\.noreply\.github\.com)>/.exec(pkg.author ?? '');
  if (name === undefined || email?.[1] === undefined || email[2] !== name) {
    throw new Refused([
      "package.json: needs the public repository's address, and an author with that account's " +
        'noreply address.',
    ]);
  }
  return { name, email: email[1] };
}

/** Puts a commit's files in the folder, in place of what is there, and commits them once. */
function commitFiles(
  repo: string,
  commit: string,
  folder: string,
  isClone: boolean,
  message: string,
  account: Account,
): void {
  const tree = git(repo, 'rev-parse', `${commit}^{tree}`);
  if (isClone) git(folder, 'rm', '-r', '--force', '--quiet', '.');
  else {
    mkdirSync(folder, { recursive: true });
    git(folder, 'init', '--quiet', '--initial-branch=main');
  }
  execFileSync('tar', ['-xf', '-', '-C', folder], {
    input: run(repo, ['archive', '--format=tar', commit]),
  });
  git(folder, 'add', '--all', '--force', '.');
  if (git(folder, 'write-tree') !== tree) {
    throw new Error("The copy's files aren't the ones main has. Nothing was committed.");
  }
  run(folder, ['commit', '--quiet', '--message', message], {
    GIT_AUTHOR_NAME: account.name,
    GIT_AUTHOR_EMAIL: account.email,
    GIT_COMMITTER_NAME: account.name,
    GIT_COMMITTER_EMAIL: account.email,
    // The time zone says where someone lives.
    TZ: 'UTC',
  });
  const by = `${account.name} ${account.email} +0000`;
  const signed = git(folder, 'log', '-1', '--format=%an %ae %ad%n%cn %ce %cd', '--date=format:%z');
  if (
    git(folder, 'rev-parse', 'HEAD^{tree}') !== tree ||
    signed !== `${by}\n${by}` ||
    privateCommitsIn(repo, folder).length > 0
  ) {
    throw new Error(`The commit in ${folder} isn't what it should be. Delete the folder.`);
  }
}

/** The private repository's commits that the folder has too: always none. */
function privateCommitsIn(repo: string, folder: string): string[] {
  const commits = git(repo, 'rev-list', '--all');
  return run(folder, ['cat-file', '--batch-check=%(objectname)'], {}, commits)
    .toString()
    .split('\n')
    .filter((line) => line !== '' && !line.endsWith(' missing'));
}

function textOf(content: Buffer): string | null {
  if (content.includes(0)) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(content);
  } catch {
    return null;
  }
}

function isInside(path: string, folder: string): boolean {
  let real = path;
  while (!existsSync(real)) real = dirname(real);
  const from = relative(realpathSync(folder), realpathSync(real));
  return from === '' || (!from.startsWith('..') && !isAbsolute(from));
}

/** Runs git and returns what it says. */
function git(cwd: string, ...args: string[]): string {
  return run(cwd, args).toString().replace(/\n$/, '');
}

function run(cwd: string, args: string[], env: Record<string, string> = {}, input = ''): Buffer {
  // Fetching needs the user's own git settings, for their sign-in. Nothing else may follow them:
  // they can sign a commit, run a hook on it, or leave files out of it.
  const settings =
    args[0] === 'fetch' ? {} : { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
  const inherited = Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'));
  return execFileSync('git', ['-C', cwd, ...args], {
    env: { ...Object.fromEntries(inherited), ...settings, ...env },
    input,
    maxBuffer: 1024 * 1024 * 1024,
    stdio: ['pipe', 'pipe', 'inherit'],
  });
}

function main(): void {
  const usage =
    'Usage: public-copy.ts <folder> --message <message> [--picture-seen]\n       public-copy.ts --check <commit>';
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      check: { type: 'string' },
      message: { type: 'string' },
      'picture-seen': { type: 'boolean', default: false },
    },
  });
  const [folder] = positionals;
  const source = { repo: resolve(import.meta.dirname, '..'), mac: thisMac(), bundleId: BUNDLE_ID };
  if (values.check !== undefined && positionals.length === 0) {
    const { picture } = checkCommit(source, values.check);
    console.log(`Nothing private in ${values.check}, and a copy of it holds its files alone.`);
    if (picture !== null) console.log(`Look at ${picture} before a copy goes out.`);
  } else if (folder !== undefined && positionals.length === 1 && values.message !== undefined) {
    makeCopy(source, folder, { message: values.message, pictureSeen: values['picture-seen'] });
    console.log(`Made the copy in ${resolve(folder)}. Nothing was pushed.`);
  } else {
    console.error(usage);
    process.exitCode = 2;
  }
}

if (process.argv[1] === import.meta.filename) {
  startTempRun();
  try {
    main();
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    console.error(`No copy was made:\n${error.reasons.map((reason) => `  ${reason}`).join('\n')}`);
    process.exitCode = 1;
  }
}

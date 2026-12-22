import { execFile } from 'node:child_process';
import { APP_NAME } from '../../shared/brand';

/**
 * Git, run the way a pane should run it: no optional locks, so a refresh never holds the index
 * lock while Claude or the user runs git; pathspecs taken literally, so a file named `a[1].ts`
 * means that file.
 */
const GIT_ARGS = ['--no-optional-locks', '--literal-pathspecs'];

/**
 * Settings every pane command runs with: paths unquoted, and none of the programs a
 * repository's config can name: no fsmonitor, no hooks, no checking of signatures. The
 * signature programs are blanked as well, so a read that checks a signature anyway (a format
 * asking for it) has nothing to start.
 */
const SETTINGS: [string, string][] = [
  ['core.quotepath', 'off'],
  ['core.fsmonitor', 'false'],
  ['core.hooksPath', '/dev/null'],
  ['log.showSignature', 'false'],
  ['gpg.program', ''],
  ['gpg.openpgp.program', ''],
  ['gpg.ssh.program', ''],
  ['gpg.x509.program', ''],
];

export class GitError extends Error {
  /** Git's exit code, when git ran and failed. */
  exitCode?: number;
}

/** Git wasn't run: the repository's config couldn't be made safe for it. */
export class UnsafeRepositoryError extends GitError {}

/**
 * Runs git for a pane. A pane reads on its own whenever files change, so it must never start a
 * program the repository's config names: anyone who can write the project's files, Claude
 * included, could put one there for the app to run. On top of the settings above, every filter
 * driver configured is switched off for the command, a partial clone never fetches what it is
 * missing, and the callers leave out external diff, textconv and submodules.
 */
export async function runGit(
  cwd: string,
  args: string[],
  { maxBuffer = 64 * 1024 * 1024 }: { maxBuffer?: number } = {},
): Promise<Buffer> {
  return git(cwd, args, [...SETTINGS, ...(await filtersOff(cwd))], maxBuffer);
}

/**
 * Settings that switch off every filter driver git's config names here. A list that can't be
 * read whole and exactly stops the command: running git with a filter left on is the danger.
 */
async function filtersOff(cwd: string): Promise<[string, string][]> {
  let output: Buffer;
  try {
    output = await git(
      cwd,
      ['config', '-z', '--name-only', '--get-regexp', '^filter\\.'],
      SETTINGS,
      1 << 20,
    );
  } catch (error) {
    // Exit code 1 with nothing printed: no filter is configured.
    if (error instanceof GitError && error.exitCode === 1 && error.message === '') return [];
    throw new UnsafeRepositoryError(
      `Couldn't list this repository's git filters, so ${APP_NAME} won't run git on it: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  let names: string;
  try {
    names = new TextDecoder('utf-8', { fatal: true }).decode(output);
  } catch {
    throw new UnsafeRepositoryError(
      `This repository's git config names a filter in bytes ${APP_NAME} can't pass back to git, so it won't run git on it.`,
    );
  }
  const drivers = new Set<string>();
  for (const name of names.split('\0')) {
    if (name === '') continue;
    const driver = /^filter\.(.+)\.[^.]+$/s.exec(name)?.[1];
    if (driver === undefined) {
      throw new UnsafeRepositoryError(
        `${APP_NAME} can't read the git filter setting ${name}, so it won't run git here.`,
      );
    }
    drivers.add(driver);
  }
  return [...drivers].flatMap((driver): [string, string][] => [
    [`filter.${driver}.clean`, ''],
    [`filter.${driver}.smudge`, ''],
    [`filter.${driver}.process`, ''],
    [`filter.${driver}.required`, 'false'],
  ]);
}

/**
 * Runs git with `settings` passed as GIT_CONFIG_KEY_n and GIT_CONFIG_VALUE_n, which take a key
 * whole where `-c key=value` would split one holding "=". Git variables from MalÖrpenCode's own
 * environment are left out, so none can point git elsewhere.
 */
function git(
  cwd: string,
  args: string[],
  settings: [string, string][],
  maxBuffer: number,
): Promise<Buffer> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && !key.startsWith('GIT_')) env[key] = value;
  }
  env.GIT_NO_LAZY_FETCH = '1';
  env.GIT_TERMINAL_PROMPT = '0';
  env.GIT_CONFIG_COUNT = String(settings.length);
  settings.forEach(([key, value], i) => {
    env[`GIT_CONFIG_KEY_${String(i)}`] = key;
    env[`GIT_CONFIG_VALUE_${String(i)}`] = value;
  });
  return new Promise((resolve, reject) => {
    execFile(
      'git',
      [...GIT_ARGS, ...args],
      { cwd, env, maxBuffer, timeout: 20_000, encoding: 'buffer' },
      (error, stdout, stderr) => {
        if (error) {
          const failure = new GitError(stderr.toString('utf8').trim());
          if (typeof error.code === 'number') failure.exitCode = error.code;
          else failure.message = error.message;
          reject(failure);
          return;
        }
        resolve(stdout);
      },
    );
  });
}

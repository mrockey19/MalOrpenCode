import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { fixtureFile } from '../../scripts/fixture-file';
import { checkCommit, makeCopy, type Mac, type Refused } from '../../scripts/public-copy';
import { CREDENTIAL_EXPIRES_AT } from '../../scripts/scrub';
import { tempDir } from '../../scripts/temp-run';

/**
 * The person, the Mac and the projects here are made up, and what must never be in a copy is put
 * together as the tests run: this file goes public too, and the script reads it like any other.
 */
const NAME = ['Casey', 'Quill'];
const USER = NAME.join('').toLowerCase();
const ACCOUNT = `c${NAME[1]!.toLowerCase()}77`;
const NOREPLY = `1234567+${ACCOUNT}@users.noreply.github.com`;
const PRIVATE_EMAIL = [ACCOUNT, 'mail.dev'].join('@');
const BUNDLE_ID = `dev.${NAME[1]!.toLowerCase()}.app`;
const TEMP_ID = ['8zq1', 'kd_w05x2', 'v7n3m9p4r6t', '0000gn'].join('');
const MAC: Mac = {
  person: { user: USER, home: `/Users/${USER}`, nameParts: NAME },
  names: [`${NAME[0]!}’s Mac mini`, 'taproom-07'],
  tempFolderId: TEMP_ID,
};

const PICTURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 1]);
const FILES: Record<string, string | Buffer> = {
  'package.json': JSON.stringify({
    repository: `https://github.com/${ACCOUNT}/Taproom`,
    author: `${ACCOUNT} <${NOREPLY}> (https://github.com/${ACCOUNT}/Taproom)`,
    packageManager: 'pnpm@11.0.9',
  }),
  'electron-builder.yml': `appId: ${BUNDLE_ID}\n`,
  LICENSE: `Copyright (c) 2026 ${ACCOUNT} (https://github.com/${ACCOUNT}/Taproom)\n`,
  '.gitignore': 'dist/\n',
  'README.md': '![The app](docs/app.png)\n',
  'docs/app.png': PICTURE,
  'docs/old.md': 'Closed.\n',
};

let repo: string;
let origin: string;

function git(cwd: string, ...args: string[]): string {
  const identity = {
    GIT_AUTHOR_NAME: NAME.join(' '),
    GIT_AUTHOR_EMAIL: PRIVATE_EMAIL,
    GIT_COMMITTER_NAME: NAME.join(' '),
    GIT_COMMITTER_EMAIL: PRIVATE_EMAIL,
    GIT_CONFIG_GLOBAL: '/dev/null',
    TZ: 'America/Denver',
  };
  return execFileSync('git', ['-C', cwd, ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...identity },
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

/** Writes files into the private repository and commits them; null takes a file away. */
function commit(files: Record<string, string | Buffer | null>, message = 'Work'): string {
  for (const [path, content] of Object.entries(files)) {
    if (content === null) rmSync(join(repo, path));
    else {
      mkdirSync(dirname(join(repo, path)), { recursive: true });
      writeFileSync(join(repo, path), content);
    }
  }
  git(repo, 'add', '--all', '--force');
  git(repo, 'commit', '--quiet', '--message', message);
  return git(repo, 'rev-parse', 'HEAD');
}

/** Commits and merges: what a copy is made of is on the private repository's own main. */
function merge(files: Record<string, string | Buffer | null>): void {
  commit(files);
  git(repo, 'push', '--quiet', 'origin', 'main');
}

const source = () => ({ repo, mac: MAC, bundleId: BUNDLE_ID });
const newFolder = () => join(tempDir('copy'), 'public');
const copy = (folder: string, message = 'Taproom 1.0', pictureSeen = true) =>
  makeCopy(source(), folder, { message, pictureSeen });

/** A repository on GitHub's side holding the first copy, and a fresh clone of it. */
function published(): { remote: string; clone: () => string } {
  const first = newFolder();
  copy(first);
  const remote = join(tempDir('github'), 'public.git');
  execFileSync('git', ['clone', '--quiet', '--bare', first, remote]);
  const clone = () => {
    const folder = newFolder();
    execFileSync('git', ['clone', '--quiet', remote, folder]);
    return folder;
  };
  return { remote, clone };
}

/** The private repository and its origin side by side, made once and copied for each test. */
let template: string;

beforeAll(() => {
  template = tempDir('template');
  repo = join(template, 'repo');
  execFileSync('git', ['init', '--quiet', '--initial-branch=main', repo]);
  execFileSync('git', ['init', '--quiet', '--bare', '--initial-branch=main', `${repo}.git`]);
  git(repo, 'remote', 'add', 'origin', '../repo.git');
  writeFileSync(
    join(repo, '.git/info/private-words'),
    '# Projects\nPickleBarrel\nDJbooth\nsodafountain\n',
  );
  commit({ 'notes.md': 'Before any of it.\n' });
  merge({ ...FILES, 'notes.md': null });
});

beforeEach(() => {
  const place = tempDir('private');
  cpSync(template, place, { recursive: true });
  repo = join(place, 'repo');
  origin = `${repo}.git`;
});

describe('a copy for the public repository', () => {
  it("holds exactly main's files in one commit by the public account, in UTC", () => {
    const folder = newFolder();
    copy(folder, 'Taproom 1.0');
    expect(git(folder, 'log', '--format=%an|%ae|%cn|%ce|%s|%ad|%cd', '--date=format:%z')).toBe(
      `${ACCOUNT}|${NOREPLY}|${ACCOUNT}|${NOREPLY}|Taproom 1.0|+0000|+0000`,
    );
    expect(git(folder, 'rev-parse', 'HEAD^{tree}')).toBe(
      git(repo, 'rev-parse', 'origin/main^{tree}'),
    );
    expect(git(folder, 'status', '--porcelain')).toBe('');
    expect(git(folder, 'branch', '--show-current')).toBe('main');
    expect(readFileSync(join(folder, 'docs/app.png'))).toEqual(PICTURE);
  });

  it('is made of what is merged, not of what is only here', () => {
    const other = join(tempDir('other'), 'repo');
    execFileSync('git', ['clone', '--quiet', origin, other]);
    writeFileSync(join(other, 'merged.md'), 'Merged on GitHub.\n');
    git(other, 'add', '--all');
    git(other, 'commit', '--quiet', '--message', 'Merge');
    git(other, 'push', '--quiet', 'origin', 'main');
    commit({ 'unmerged.md': 'Not yet.\n' });
    const folder = newFolder();
    copy(folder);
    expect(readdirSync(folder)).toContain('merged.md');
    expect(readdirSync(folder)).not.toContain('unmerged.md');
  });

  it('brings files that git was told to ignore, once main has them', () => {
    merge({ 'dist/kept.txt': 'Kept on purpose.\n' });
    const folder = newFolder();
    copy(folder);
    expect(readFileSync(join(folder, 'dist/kept.txt'), 'utf8')).toBe('Kept on purpose.\n');
  });

  it('holds no commit of the private repository, and knows no address to push to', () => {
    const folder = newFolder();
    copy(folder);
    for (const id of git(repo, 'rev-list', '--all').split('\n')) {
      expect(() => git(folder, 'cat-file', '-e', id)).toThrow();
    }
    expect(git(folder, 'remote')).toBe('');
    expect(git(folder, 'for-each-ref', '--format=%(refname)')).toBe('refs/heads/main');
  });

  it('comes on top of the last one in a clone, and takes away what main has dropped', () => {
    const { remote, clone } = published();
    merge({ 'docs/old.md': null, 'docs/new.md': 'Open.\n' });
    const folder = clone();
    copy(folder, 'Taproom 1.1', false);
    expect(git(folder, 'log', '--format=%s')).toBe('Taproom 1.1\nTaproom 1.0');
    expect(git(folder, 'rev-parse', 'HEAD^{tree}')).toBe(
      git(repo, 'rev-parse', 'origin/main^{tree}'),
    );
    expect(existsSync(join(folder, 'docs/old.md'))).toBe(false);
    // It goes up as it is: no force needed.
    git(folder, 'push', '--quiet', 'origin', 'main');
    expect(git(remote, 'rev-parse', 'main')).toBe(git(folder, 'rev-parse', 'HEAD'));
  });
});

describe('the folder for a copy', () => {
  /** Asks for a copy, which is refused, and leaves the folder as it was. */
  function refused(folder: string, why: RegExp): void {
    const before = existsSync(join(folder, '.git')) ? git(folder, 'rev-parse', 'HEAD') : null;
    expect(() => copy(folder)).toThrow(why);
    if (before !== null) expect(git(folder, 'rev-parse', 'HEAD')).toBe(before);
  }

  it("may not hold someone's files", () => {
    const folder = tempDir('busy');
    writeFileSync(join(folder, 'thesis.txt'), 'All of it.\n');
    refused(folder, /isn't empty/);
    expect(readdirSync(folder)).toEqual(['thesis.txt']);
  });

  it('may not be a clone with something in it that is nowhere else', () => {
    const { clone } = published();
    merge({ 'docs/new.md': 'Open.\n' });
    const changed = clone();
    writeFileSync(join(changed, 'README.md'), 'Mine now.\n');
    refused(changed, /files of its own/);
    const built = clone();
    mkdirSync(join(built, 'dist'));
    writeFileSync(join(built, 'dist/app'), 'Built here.\n');
    refused(built, /files of its own/);
    expect(existsSync(join(built, 'dist/app'))).toBe(true);
    const ahead = clone();
    git(ahead, 'commit', '--quiet', '--allow-empty', '--message', 'Mine');
    refused(ahead, /newest main/);
  });

  it('may not be the private repository, a folder in it, or a clone of it', () => {
    refused(repo, /in the private repository/);
    refused(join(repo, 'public'), /in the private repository/);
    expect(existsSync(join(repo, 'public'))).toBe(false);
    const clone = join(tempDir('clone'), 'repo');
    execFileSync('git', ['clone', '--quiet', origin, clone]);
    refused(clone, /private repository's history/);
  });

  it('may not be one that someone changed on GitHub', () => {
    const { clone } = published();
    const theirs = clone();
    writeFileSync(join(theirs, 'README.md'), 'A pull request, merged there.\n');
    git(theirs, 'commit', '--quiet', '--all', '--message', 'Fix a typo');
    git(theirs, 'push', '--quiet', 'origin', 'main');
    merge({ 'docs/new.md': 'Open.\n' });
    refused(clone(), /changed the public repository/);
  });

  it('may not have the newest files already', () => {
    refused(published().clone(), /files of main already/);
  });
});

describe("the README's picture", () => {
  it('goes out only once someone has looked at it', () => {
    const folder = newFolder();
    expect(() => copy(folder, 'Taproom 1.0', false)).toThrow(/docs\/app\.png.*--picture-seen/);
    expect(existsSync(folder)).toBe(false);
  });

  it('is looked at again when it changes', () => {
    const { clone } = published();
    merge({ 'docs/app.png': Buffer.concat([PICTURE, Buffer.from([2])]) });
    const folder = clone();
    expect(() => copy(folder, 'Taproom 1.1', false)).toThrow(/docs\/app\.png.*--picture-seen/);
    copy(folder, 'Taproom 1.1', true);
    expect(git(folder, 'rev-list', '--count', 'HEAD')).toBe('2');
  });

  it('is named, and stops nothing, when a commit is only checked', () => {
    expect(checkCommit(source(), 'HEAD')).toEqual({ picture: 'docs/app.png' });
    commit({ 'docs/app.png': null });
    expect(checkCommit(source(), 'HEAD')).toEqual({ picture: null });
  });
});

describe('a private detail', () => {
  const recording = (...pieces: string[]) =>
    fixtureFile(
      {
        name: 'pour',
        description: 'A pour.',
        steps: pieces.map((partial_json) => ({
          sdk: {
            type: 'stream_event' as const,
            parent_tool_use_id: null,
            event: {
              type: 'content_block_delta' as const,
              index: 0,
              delta: { type: 'input_json_delta' as const, partial_json },
            },
          },
        })),
      },
      '9.9.9',
    );
  const [casey, quill] = [NAME[0]!, NAME[1]!];

  it.each<[string, Record<string, string | Buffer>, RegExp]>([
    [
      "the Mac's user name",
      { 'a.md': `See /Users/${USER}/bar` },
      /^a\.md:1: this Mac's user name/m,
    ],
    ["the Mac's name", { 'a.md': `On ${casey}'s mac Mini` }, /^a\.md:1: one of this Mac's names/m],
    ['its name on the network', { 'a.md': 'ssh TAPROOM-07' }, /^a\.md:1: one of this Mac's names/m],
    ["part of the owner's name", { 'a.md': `\n\nAsk ${casey}.` }, /^a\.md:3: part of its owner's/m],
    [
      'the same inside a longer word',
      { 'a.md': `old${quill.toUpperCase()}s` },
      /part of its owner's/,
    ],
    [
      'the same beside the account, on one line',
      { LICENSE: `Copyright (c) 2026 ${ACCOUNT}, that is ${quill}\n` },
      /^LICENSE:1: part of its owner's name/m,
    ],
    ['the same in a longer account name', { 'a.md': `${ACCOUNT}b` }, /part of its owner's name/],
    ["the same in a file's name", { [`docs/${casey}.md`]: 'Hi.' }, /^the name of docs\/.*owner's/m],
    ["the temp folder's id", { 'a.md': `/x/${TEMP_ID}/T` }, /this Mac's temp folder/],
    [
      "the same in the name of a project's folder",
      { 'a.md': `-x-${TEMP_ID.replaceAll('_', '-')}-T` },
      /this Mac's temp folder/,
    ],
    [
      "the same across a recording's pieces",
      { 'a.ts': recording('{"path": "/x/8zq1kd_', 'w05x2v7n3m9p', '4r6t0000gn/T"}') },
      /^a\.ts, across streamed pieces: this Mac's temp folder/m,
    ],
    [
      "another Mac's temp folder",
      { 'a.md': ['/var/folders', 'zz', 'a'.repeat(30), 'T'].join('/') },
      /a Mac's temp folder/,
    ],
    [
      'the date a sign-in runs out',
      { 'a.ts': `"credential_expires_at": "${['2031-05-06', '07:08:09.123Z'].join('T')}"` },
      /the date a sign-in runs out/,
    ],
    [
      "another project's name",
      { 'a.md': 'Like picklebarrels' },
      /a private word \("picklebarrel"\)/,
    ],
    ['the same in several words', { 'a.md': 'In pickle-barrel' }, /a private word/],
    [
      'one that starts with capitals, in several words',
      { 'a.md': 'On the DJ booth' },
      /a private word \("dj booth"\)/,
    ],
    [
      'one listed without its words apart',
      { 'a.md': 'soda_fountain.py' },
      /a private word \("soda_fountain"\)/,
    ],
    ['an email address', { 'a.md': ['pat', 'mail.dev'].join('@') }, /an email address/],
    ['an API key', { 'a.md': `sk-ant-${'x1'.repeat(12)}` }, /a key \("sk-ant-x…"\)/],
    ['a GitHub token', { 'a.md': `ghp_${'x1'.repeat(18)}` }, /a key/],
    ['a GitLab token', { 'a.md': `glpat-${'x1'.repeat(10)}` }, /a key \("glpat-x1…"\)/],
    ['a Stripe key', { 'a.md': ['sk', 'live', 'x1'.repeat(12)].join('_') }, /a key/],
    ['a Stripe webhook secret', { 'a.md': ['whsec', 'x1'.repeat(16)].join('_') }, /a key/],
    ["a Google sign-in's token", { 'a.md': `ya29.${'x1'.repeat(20)}` }, /a key/],
    ["a Google app's secret", { 'a.md': `GOCSPX-${'x1'.repeat(14)}` }, /a key/],
    ['a Hugging Face token', { 'a.md': `hf_${'x1'.repeat(17)}` }, /a key/],
    ['a private key', { 'a.md': ['-----BEGIN', 'RSA PRIVATE KEY-----'].join(' ') }, /a key/],
    ["a file that isn't text", { 'a.bin': Buffer.from([1, 0, 2]) }, /^a\.bin: isn't text/m],
    ['text in another encoding', { 'a.txt': Buffer.from([0x4f, 0xd6]) }, /^a\.txt: isn't text/m],
    ['a picture under another name', { 'docs/b.png': PICTURE }, /^docs\/b\.png: isn't text/m],
  ])('stops the copy: %s', (_what, files, why) => {
    merge(files);
    const folder = newFolder();
    expect(() => copy(folder)).toThrow(why);
    expect(existsSync(folder)).toBe(false);
    expect(() => checkCommit(source(), 'HEAD')).toThrow(why);
  });

  it('stops the copy from the message too', () => {
    const folder = newFolder();
    expect(() => copy(folder, `Thanks, ${casey}`)).toThrow(/^the message:1: part of its owner's/m);
    expect(() => copy(folder, ' ')).toThrow(/message is empty/);
    expect(existsSync(folder)).toBe(false);
  });

  it("stops the copy when it is another author's name or address, from any branch", () => {
    const [name, email] = ['Robin Marsh', ['robin', 'users.example.com'].join('@')];
    git(repo, 'switch', '--quiet', '--create', 'theirs');
    git(
      repo,
      'commit',
      '--quiet',
      '--allow-empty',
      '--message',
      'x',
      `--author=${name} <${email}>`,
    );
    git(repo, 'switch', '--quiet', 'main');
    merge({ 'a.md': `By ${name.toUpperCase()}`, 'b.md': `Write to ${email}` });
    expect(() => copy(newFolder())).toThrow(/^a\.md:1: a name from the private .* history/m);
    expect(() => copy(newFolder())).toThrow(/^b\.md:1: an address from the private .* history/m);
  });

  it('stops every copy while no private word is listed', () => {
    const list = join(repo, '.git/info/private-words');
    writeFileSync(list, '# Projects\n\n');
    expect(() => copy(newFolder())).toThrow(/private-words: names no project/);
    rmSync(list);
    expect(() => copy(newFolder())).toThrow(/private-words: names no project/);
    expect(() => checkCommit(source(), 'HEAD')).toThrow(/private-words: names no project/);
  });

  it('is named with every other one, so that one look is enough', () => {
    merge({ 'a.md': `${casey}\n`, 'b.md': 'Hello.\nPickleBarrel\n' });
    let reasons: string[] = [];
    try {
      copy(newFolder());
    } catch (error) {
      reasons = (error as Refused).reasons;
    }
    expect(reasons).toEqual([
      `a.md:1: part of its owner's name ("${casey.toLowerCase()}")`,
      'b.md:2: a private word ("picklebarrel")',
    ]);
  });
});

it('lets through what only looks private', () => {
  merge({
    'a.md': [
      `https://github.com/${ACCOUNT}/Taproom, by ${ACCOUNT}; ${BUNDLE_ID} is its id.`,
      'bar@example.com, noreply@github.com, someone@users.noreply.github.com',
      'pnpm@11.0.9, sk-from-profile, task-notification, DJ and a booth, half_life',
    ].join('\n'),
    'pnpm-lock.yaml': `${['left-pad', 'npm.registry'].join('@')}: 1.0.0\n`,
    'a.ts': `"credential_expires_at": "${CREDENTIAL_EXPIRES_AT}"`,
  });
  expect(() => copy(newFolder())).not.toThrow();
});

it('leaves nothing behind after a check, passed or not', () => {
  const temp = tempDir('watched');
  const before = process.env.TMPDIR;
  process.env.TMPDIR = join(temp, 'malorpencode-abc123');
  mkdirSync(process.env.TMPDIR);
  try {
    checkCommit(source(), 'HEAD');
    commit({ 'a.md': NAME[0]! });
    expect(() => checkCommit(source(), 'HEAD')).toThrow();
    expect(readdirSync(process.env.TMPDIR)).toEqual([]);
  } finally {
    if (before === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = before;
  }
});

it('says when package.json names no public account', () => {
  const pkg = JSON.parse(String(FILES['package.json'])) as Record<string, unknown>;
  for (const wrong of [{}, { ...pkg, author: undefined }, { ...pkg, repository: 'Taproom' }]) {
    merge({ 'package.json': JSON.stringify(wrong) });
    expect(() => copy(newFolder())).toThrow(/^package\.json: needs the public repository's/);
  }
});

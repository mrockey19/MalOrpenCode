import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { folderName } from '../../src/engine/workspace/folders';
import type { Workspace, WorkspaceOptions } from '../../src/engine/workspace/workspace';
import type { Engine } from '../../src/engine/claude/engine';
import type { Settings } from '../../src/shared/settings';
import { promptOf, scenarios } from '../fixtures/scenarios';
import { reads, runTurn, settingsWith, setup, tmp, type Client } from './workspace-harness';

/** A workspace whose user has a home folder of their own, with nothing in it yet. */
function atHome(
  settings: Partial<Settings> = {},
  { wrap, ...options }: WorkspaceOptions & { wrap?: (engine: Engine) => Engine } = {},
) {
  const home = realpathSync(tmp());
  const made = setup(undefined, undefined, wrap, {
    home,
    settings: settingsWith(settings),
    ...options,
  });
  return {
    ...made,
    home,
    projects: join(home, 'MalOrpenCode', 'Projects'),
    napkins: join(home, 'MalOrpenCode', 'Napkins'),
  };
}

const projectsOf = (client: Client) => client.latest('workspace')?.projects ?? [];
const sessionsOf = (client: Client) => client.latest('workspace')?.sessions ?? [];
const openSession = (client: Client) => client.latest('session-view')?.view.sessionId ?? '';

/** Starts a session without a project, and gives its id and its folder. */
async function looseSession(workspace: Workspace, client: Client) {
  await workspace.handle({ type: 'new-session', projectId: null });
  const id = openSession(client);
  const { projectId } = sessionsOf(client).find((s) => s.id === id) ?? { projectId: '' };
  const project = projectsOf(client).find((p) => p.id === projectId);
  if (!project) throw new Error('no project behind the session');
  return { id, project };
}

const isRepository = (folder: string) => existsSync(join(folder, '.git', 'HEAD'));

describe('the folder a name gets', () => {
  it.each([
    ['trail-log', 'trail-log'],
    ['Neighborhood newsletter', 'Neighborhood-newsletter'],
    ['  two   words ', 'two-words'],
    ['Q1/Q2: the plan', 'Q1Q2-the-plan'],
    ['.hidden', 'hidden'],
    ['../../etc/passwd', 'etcpasswd'],
    ['. . dots', 'dots'],
    ['Malört 🥃', 'Malört-🥃'],
    ['v1.2', 'v1.2'],
    ['two\nlines\0', 'two-lines'],
  ])('%j goes in %j', (name, folder) => {
    expect(folderName(name)).toBe(folder);
  });

  it.each(['', '   ', '...', '/', '🥃', '-'])('%j has no letter or number to go by', (name) => {
    expect(folderName(name)).toBeNull();
  });

  it('is short enough for the disk, however long the name', () => {
    const folder = folderName('ö'.repeat(200)) ?? '';
    expect(Buffer.byteLength(folder)).toBeLessThanOrEqual(240);
    expect(folder).toMatch(/^ö+$/);
  });
});

describe('a new project', () => {
  it('says which folder it would get before anything is made', () => {
    const { workspace, home, projects } = atHome();
    expect(workspace.previewProject('Neighborhood newsletter')).toEqual({
      folder: '~/MalOrpenCode/Projects/Neighborhood-newsletter',
      taken: false,
    });
    expect(workspace.previewProject('...')).toEqual({ folder: null, taken: false });
    expect(readdirSync(home)).toEqual([]);

    mkdirSync(join(projects, 'Neighborhood-newsletter'), { recursive: true });
    expect(workspace.previewProject('Neighborhood newsletter')).toMatchObject({
      folder: '~/MalOrpenCode/Projects/Neighborhood-newsletter-2',
      taken: true,
    });
  });

  it('gets a folder, a git repository and a first session', async () => {
    const { workspace, client, projects } = atHome();
    await workspace.handle({ type: 'create-project', name: ' Neighborhood newsletter ' });
    const folder = join(projects, 'Neighborhood-newsletter');
    expect(projectsOf(client)).toMatchObject([
      { name: 'Neighborhood newsletter', path: folder, kind: 'folder', removed: false },
    ]);
    expect(isRepository(folder)).toBe(true);
    expect(sessionsOf(client)).toMatchObject([
      { id: openSession(client), projectId: projectsOf(client)[0]?.id },
    ]);
  });

  it('shows only once its repository is there', async () => {
    const { workspace, client } = atHome();
    const repositories: boolean[] = [];
    workspace.connect((message) => {
      if (message.type !== 'workspace') return;
      for (const project of message.projects) {
        if (project.kind === 'folder') repositories.push(isRepository(project.path));
      }
    });
    await Promise.all([
      workspace.handle({ type: 'create-project', name: 'Trail log' }),
      workspace.handle({ type: 'new-session', projectId: null }),
    ]);
    expect(
      projectsOf(client)
        .map((p) => p.kind)
        .sort(),
    ).toEqual(['folder', 'loose']);
    expect(repositories).toContain(true);
    expect(repositories).not.toContain(false);
  });

  it('never takes a folder that is there, nor one a project had before', async () => {
    const { workspace, client, projects } = atHome();
    mkdirSync(join(projects, 'bar'), { recursive: true });
    writeFileSync(join(projects, 'bar', 'tab.txt'), 'theirs');
    await workspace.handle({ type: 'create-project', name: 'bar' });
    rmSync(join(projects, 'bar-2'), { recursive: true });
    await workspace.handle({ type: 'create-project', name: 'bar' });
    expect(projectsOf(client).map((p) => p.path)).toEqual([
      join(projects, 'bar-3'),
      join(projects, 'bar-2'),
    ]);
    expect(readdirSync(join(projects, 'bar'))).toEqual(['tab.txt']);
  });

  it('goes where the settings say', async () => {
    const elsewhere = realpathSync(tmp());
    const { workspace, client, home } = atHome({ projectsFolder: elsewhere });
    expect(workspace.previewProject('bar').folder).toBe(join(elsewhere, 'bar'));
    await workspace.handle({ type: 'create-project', name: 'bar' });
    expect(projectsOf(client)[0]?.path).toBe(join(elsewhere, 'bar'));

    // A folder inside home is kept and shown the short way.
    await workspace.handle({
      type: 'update-settings',
      settings: { projectsFolder: join(home, 'code') },
    });
    expect(client.latest('settings')?.settings.projectsFolder).toBe('~/code');
    expect(workspace.previewProject('bar').folder).toBe('~/code/bar');
  });

  it('is refused without a letter or number in its name', async () => {
    const { workspace, home } = atHome();
    await expect(workspace.handle({ type: 'create-project', name: '...' })).rejects.toThrow(
      'Give it at least one letter or number.',
    );
    expect(readdirSync(home)).toEqual([]);
  });
});

describe('a session without a project', () => {
  it('gets a dated folder of its own, outside git', async () => {
    const { workspace, client, napkins } = atHome();
    const first = await looseSession(workspace, client);
    const second = await looseSession(workspace, client);
    const today = new Date().toLocaleDateString('sv-SE');
    expect(first.project).toMatchObject({ kind: 'loose', path: join(napkins, today) });
    expect(second.project).toMatchObject({ kind: 'loose', path: join(napkins, `${today}-2`) });
    expect(readdirSync(napkins).sort()).toEqual([today, `${today}-2`]);
    expect(isRepository(first.project.path)).toBe(false);
  });

  it('runs Claude Code in its folder, made again when it has gone missing', async () => {
    const cwds: string[] = [];
    const { workspace, client } = atHome(
      {},
      {
        wrap: (engine) => ({
          ...reads(engine),
          open: (spec, host) => {
            if (existsSync(spec.cwd)) cwds.push(spec.cwd);
            return engine.open(spec, host);
          },
        }),
      },
    );
    const { id, project } = await looseSession(workspace, client);
    rmSync(project.path, { recursive: true });
    await runTurn(workspace, client, id, promptOf(scenarios.plainReply));
    expect(cwds).toEqual([project.path]);
  });

  it('is checked against Claude Code only once it is opened', async () => {
    const dirs = { store: tmp(), claude: tmp() };
    const home = realpathSync(tmp());
    const before = setup(dirs, undefined, undefined, { home });
    const { id, project } = await looseSession(before.workspace, before.client);
    await runTurn(before.workspace, before.client, id, promptOf(scenarios.plainReply));
    await before.workspace.shutdown();
    rmSync(dirs.claude, { recursive: true });

    const listed: string[] = [];
    const after = setup(
      dirs,
      undefined,
      (engine) => ({
        ...reads(engine),
        listSessions: (dir) => {
          listed.push(dir);
          return engine.listSessions(dir);
        },
        open: (spec, host) => engine.open(spec, host),
      }),
      { home },
    );
    await after.workspace.start();
    expect(listed).toEqual([]);
    await after.workspace.handle({ type: 'select-session', sessionId: id });
    expect(listed).toEqual([project.path]);
    expect(sessionsOf(after.client)).toMatchObject([{ id, expired: true }]);
  });
});

describe('the folder of a session without a project', () => {
  it('goes with its last session, a fork counting as one', async () => {
    const { workspace, client, napkins } = atHome();
    const { id, project } = await looseSession(workspace, client);
    await runTurn(workspace, client, id, promptOf(scenarios.plainReply));
    const prompt = client.events(id).find((e) => e.kind === 'user-turn');
    await workspace.handle({ type: 'fork-session', sessionId: id, turnId: prompt?.id ?? '' });
    const fork = client.latest('fork-created')?.sessionId ?? '';

    await workspace.handle({ type: 'delete-session', sessionId: id });
    expect(sessionsOf(client).map((s) => s.id)).toEqual([fork]);
    expect(existsSync(project.path)).toBe(true);
    await workspace.handle({ type: 'delete-session', sessionId: fork });
    expect(readdirSync(napkins)).toEqual([]);
  });

  it('stays for an archived session', async () => {
    const { workspace, client } = atHome();
    const { id, project } = await looseSession(workspace, client);
    await workspace.handle({ type: 'archive-session', sessionId: id, archived: true });
    expect(existsSync(project.path)).toBe(true);
  });

  it('stays with anything at all in it', async () => {
    const { workspace, client } = atHome();
    for (const [name, make] of [
      ['a file', (dir: string) => writeFileSync(join(dir, '.hidden'), '')],
      ['an empty folder', (dir: string) => mkdirSync(join(dir, 'empty'))],
    ] as const) {
      const { id, project } = await looseSession(workspace, client);
      make(project.path);
      await workspace.handle({ type: 'delete-session', sessionId: id });
      expect(sessionsOf(client), name).toEqual([]);
      expect(readdirSync(project.path), name).toHaveLength(1);
    }
  });
});

describe('making a project of a session without one', () => {
  it('names it, starts a repository, and keeps its folder and sessions', async () => {
    const { workspace, client } = atHome();
    const { id, project } = await looseSession(workspace, client);
    writeFileSync(join(project.path, 'notes.txt'), 'kept');
    await workspace.handle({ type: 'make-project', projectId: project.id, name: 'Trail log' });
    expect(projectsOf(client)).toMatchObject([
      { id: project.id, kind: 'folder', name: 'Trail log', path: project.path },
    ]);
    expect(sessionsOf(client)).toMatchObject([{ id, projectId: project.id }]);
    expect(isRepository(project.path)).toBe(true);
    expect(readdirSync(project.path).sort()).toEqual(['.git', 'notes.txt']);
  });

  it('keeps its folder and its repository when its last session goes meanwhile', async () => {
    const { workspace, client } = atHome();
    const { id, project } = await looseSession(workspace, client);
    await Promise.all([
      workspace.handle({ type: 'make-project', projectId: project.id, name: 'Trail log' }),
      workspace.handle({ type: 'delete-session', sessionId: id }),
    ]);
    expect(projectsOf(client)).toMatchObject([{ kind: 'folder', name: 'Trail log' }]);
    expect(isRepository(project.path)).toBe(true);
  });

  it('shows it as a project only once its repository is there', async () => {
    const { workspace, client } = atHome();
    const { project } = await looseSession(workspace, client);
    const seen: { kind: string | undefined; repository: boolean }[] = [];
    workspace.connect((message) => {
      if (message.type !== 'workspace') return;
      const kind = message.projects.find((p) => p.id === project.id)?.kind;
      seen.push({ kind, repository: isRepository(project.path) });
    });
    await workspace.handle({ type: 'make-project', projectId: project.id, name: 'Trail log' });
    expect(seen.at(-1)).toEqual({ kind: 'folder', repository: true });
    expect(seen).not.toContainEqual({ kind: 'folder', repository: false });
  });

  it('keeps the folder from then on, with no sessions and nothing in it', async () => {
    const { workspace, client } = atHome();
    const { id, project } = await looseSession(workspace, client);
    await workspace.handle({ type: 'make-project', projectId: project.id, name: 'Trail log' });
    rmSync(join(project.path, '.git'), { recursive: true });
    await workspace.handle({ type: 'delete-session', sessionId: id });
    expect(readdirSync(project.path)).toEqual([]);
  });

  it('leaves a repository he already started alone', async () => {
    const { workspace, client } = atHome();
    const { project } = await looseSession(workspace, client);
    execFileSync('git', ['init', '-q', '-b', 'his-branch'], { cwd: project.path });
    await workspace.handle({ type: 'make-project', projectId: project.id, name: 'Trail log' });
    const branch = execFileSync('git', ['symbolic-ref', '--short', 'HEAD'], { cwd: project.path });
    expect(branch.toString().trim()).toBe('his-branch');
  });

  it('needs a name with a letter or number in it', async () => {
    const { workspace, client } = atHome();
    const { project } = await looseSession(workspace, client);
    await expect(
      workspace.handle({ type: 'make-project', projectId: project.id, name: ' ? ' }),
    ).rejects.toThrow('Give it at least one letter or number.');
    expect(projectsOf(client)).toMatchObject([{ kind: 'loose' }]);
  });

  it('happens too when its folder is opened as a project', async () => {
    const { workspace, client } = atHome();
    const { project } = await looseSession(workspace, client);
    await workspace.handle({ type: 'open-project', path: project.path });
    expect(projectsOf(client)).toMatchObject([{ id: project.id, kind: 'folder' }]);
  });
});

import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { tempDir } from '../../scripts/temp-run';
import { MIGRATIONS } from '../../src/engine/store/migrations';
import { Store } from '../../src/engine/store/store';

const dbPath = () => join(tempDir('store'), 'openlort.db');

describe('the store', () => {
  it('opens a folder once as a project, named after the folder', () => {
    const store = Store.open(dbPath());
    const first = store.openProject('/Users/someone/Development/GoodTimes');
    const again = store.openProject('/Users/someone/Development/GoodTimes');
    expect(again.id).toBe(first.id);
    expect(first.name).toBe('GoodTimes');
    expect(store.listProjects()).toHaveLength(1);
  });

  it('keeps sessions per project, newest first, titled by their first prompt', () => {
    let now = 1_000;
    const store = Store.open(dbPath(), () => now);
    const project = store.openProject('/tmp/bar');
    store.createSession({ id: 's1', projectId: project.id, permissionMode: 'default' });
    now = 2_000;
    store.createSession({ id: 's2', projectId: project.id, permissionMode: 'default' });
    now = 3_000;
    store.recordPrompt('s1', 'fix the double submit\nand more');
    store.recordPrompt('s1', 'a later prompt does not retitle');

    const sessions = store.listSessions(project.id);
    expect(sessions.map((s) => s.id)).toEqual(['s1', 's2']);
    expect(sessions[0]).toMatchObject({ title: 'fix the double submit', updatedAt: 3_000 });
    expect(sessions[1]?.title).toBe('New session');
  });

  it('keeps everything across a reopen, and migrates a database only once', () => {
    const path = dbPath();
    const store = Store.open(path);
    const project = store.openProject('/tmp/bar');
    store.createSession({ id: 's1', projectId: project.id, permissionMode: 'plan' });
    store.close();

    const reopened = Store.open(path);
    expect(reopened.listProjects().map((p) => p.path)).toEqual(['/tmp/bar']);
    expect(reopened.getSession('s1')).toMatchObject({
      projectId: project.id,
      permissionMode: 'plan',
    });
    expect(reopened.schemaVersion()).toBe(Store.open(dbPath()).schemaVersion());
  });
});

describe('projects in a sober folder', () => {
  it('read as sober whatever their switches say, and leave it with both off', () => {
    const store = Store.open(dbPath());
    const inside = store.openProject('/tmp/work/app');
    const outside = store.openProject('/tmp/fun');
    store.setProjectDesignatedDriver(inside.id, true);
    store.setPranksHeld(outside.id, true);

    store.keepSober((path) => path.startsWith('/tmp/work/'));
    const sober = { inSoberFolder: true, designatedDriver: true, pranksHeld: true };
    expect(store.getProject(inside.id)).toMatchObject(sober);
    expect(store.openProject('/tmp/work/later')).toMatchObject(sober);
    expect(store.getProject(outside.id)).toMatchObject({
      inSoberFolder: false,
      designatedDriver: false,
      pranksHeld: true,
    });

    store.keepSober(() => false);
    expect(store.getProject(inside.id)).toMatchObject({
      inSoberFolder: false,
      designatedDriver: false,
      pranksHeld: false,
    });
  });
});

describe('the session index', () => {
  const open = () => {
    let now = 1_000;
    const store = Store.open(dbPath(), () => (now += 1));
    const project = store.openProject('/tmp/bar');
    return { store, project };
  };

  it('removes a project from the list without forgetting it, and reopening brings it back', () => {
    const { store, project } = open();
    store.createSession({ id: 's1', projectId: project.id, permissionMode: 'default' });
    store.removeProject(project.id);
    expect(store.listProjects()).toEqual([
      expect.objectContaining({ id: project.id, removed: true }),
    ]);

    const again = store.openProject('/tmp/bar');
    expect(again).toMatchObject({ id: project.id, removed: false });
    expect(store.listSessions(project.id).map((s) => s.id)).toEqual(['s1']);
  });

  it('renames, archives and deletes sessions in the index only', () => {
    const { store, project } = open();
    store.createSession({ id: 's1', projectId: project.id, permissionMode: 'default' });
    store.createSession({ id: 's2', projectId: project.id, permissionMode: 'default' });

    store.renameSession('s1', 'Fix double submit (again)');
    store.recordPrompt('s1', 'a prompt after a rename keeps the name');
    store.setArchived('s2', true);
    expect(store.getSession('s1')?.title).toBe('Fix double submit (again)');
    expect(store.getSession('s2')?.archived).toBe(true);

    store.removeSession('s2');
    expect(store.listAllSessions().map((s) => s.id)).toEqual(['s1']);
    expect(store.knowsSession('s2')).toBe(true);
  });

  it('keeps a fork under its source, retitled by its first prompt', () => {
    const { store, project } = open();
    store.createSession({ id: 'src', projectId: project.id, permissionMode: 'plan' });
    store.recordPrompt('src', 'fix the form');
    const fork = store.createSession({
      id: 'fork',
      projectId: project.id,
      permissionMode: 'plan',
      parentId: 'src',
      title: 'Fork of fix the form',
      started: true,
    });
    expect(fork).toMatchObject({ parentId: 'src', title: 'Fork of fix the form', started: true });

    store.recordPrompt('fork', 'try useForm instead');
    expect(store.getSession('fork')?.title).toBe('try useForm instead');
  });

  it('imports sessions Claude Code has, as MalÖrpenCode sessions or read-only ones', () => {
    const { store, project } = open();
    store.importSession({
      id: 'tagged',
      projectId: project.id,
      title: 'An old session',
      createdAt: 10,
      updatedAt: 20,
      readOnly: false,
    });
    store.importSession({
      id: 'outside',
      projectId: project.id,
      title: 'Started in the Claude app',
      createdAt: 10,
      updatedAt: 30,
      readOnly: true,
    });
    expect(store.getSession('tagged')).toMatchObject({
      title: 'An old session',
      started: true,
      readOnly: false,
      updatedAt: 20,
    });
    expect(store.getSession('outside')).toMatchObject({ readOnly: true, started: true });
  });

  it('opens a database from before the app was renamed with everything still in it', () => {
    const path = dbPath();
    const old = new DatabaseSync(path);
    old.exec(readFileSync(resolve(import.meta.dirname, '../fixtures/store/0.1.0.sql'), 'utf8'));
    old.close();

    const store = Store.open(path);
    expect(store.schemaVersion()).toBe(MIGRATIONS.length);
    const [project] = store.listProjects();
    expect(project).toMatchObject({
      path: '/Users/someone/Development/GoodTimes',
      name: 'GoodTimes',
      roastName: 'BadTimes',
      designatedDriver: true,
      pranksHeld: true,
      kind: 'folder',
      inSoberFolder: false,
    });
    expect(store.listAllSessions()).toMatchObject([
      { id: 'a2', title: 'Last call', archived: true, permissionMode: 'default' },
      {
        id: 'a1',
        title: 'fix the double submit',
        archived: false,
        permissionMode: 'acceptEdits',
        model: 'sonnet',
        effort: 'high',
        costTotalUsd: 0.05,
      },
    ]);
    expect(store.turnUsage('a1').get('t1')).toMatchObject({ outputTokens: 40, costUsd: 0.02 });
    expect(store.turnTimes('a1').size).toBe(0);
    expect(store.barTab('a1')).toEqual({ level: 41, drinks: 3 });
    expect(store.barEvents('a1')).toMatchObject([{ id: 'e1', type: 'shot', label: 'Shot 3' }]);
    expect(store.tabBeforeMessage('a1', 't1')).toEqual({ level: 20, drinks: 2 });
    expect(store.badges()).toEqual([{ id: 'first-pour', earnedAt: 1_770_000_008_000 }]);
    expect(store.deckState('jokes')).toEqual({
      seen: new Set(['j1']),
      neverAgain: new Set(['j2']),
    });
    expect(store.counter('denies', '2026-12-20')).toBe(1);
    expect(store.prankLog(0)).toHaveLength(1);
  });

  it('marks a session whose transcript Claude Code deleted as expired', () => {
    const { store, project } = open();
    store.createSession({ id: 's1', projectId: project.id, permissionMode: 'default' });
    store.setExpired('s1', true);
    expect(store.getSession('s1')?.expired).toBe(true);
    store.setExpired('s1', false);
    expect(store.getSession('s1')?.expired).toBe(false);
  });

  it("keeps each session's model, effort and permission mode", () => {
    const { store, project } = open();
    store.createSession({ id: 's1', projectId: project.id, permissionMode: 'default' });
    expect(store.getSession('s1')).toMatchObject({ model: null, effort: null });
    store.updateSession('s1', { model: 'sonnet', effort: 'high', permissionMode: 'acceptEdits' });
    expect(store.getSession('s1')).toMatchObject({
      model: 'sonnet',
      effort: 'high',
      permissionMode: 'acceptEdits',
    });
    store.updateSession('s1', { model: null });
    expect(store.getSession('s1')).toMatchObject({ model: null, effort: 'high' });
  });

  it('remembers what each turn used and the running cost total', () => {
    const { store, project } = open();
    store.createSession({ id: 's1', projectId: project.id, permissionMode: 'default' });
    const usage = {
      inputTokens: 3,
      outputTokens: 40,
      cacheReadTokens: 1_000,
      cacheWriteTokens: 200,
      costUsd: 0.02,
      totalCostUsd: 0.05,
    };
    store.recordTurnUsage('s1', 'turn-1', usage);
    expect(store.turnUsage('s1')).toEqual(new Map([['turn-1', usage]]));
    expect(store.getSession('s1')?.costTotalUsd).toBe(0.05);
  });

  it('remembers how long a turn took, and has no time for one that never said', () => {
    const { store, project } = open();
    store.createSession({ id: 's1', projectId: project.id, permissionMode: 'default' });
    const usage = {
      inputTokens: 3,
      outputTokens: 40,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      costUsd: 0.02,
      totalCostUsd: 0.02,
    };
    store.recordTurnUsage('s1', 'turn-1', usage);
    store.recordTurnUsage('s1', 'turn-2', usage);
    store.recordTurnTime('s1', 'turn-2', 66_000);
    expect(store.turnTimes('s1')).toEqual(new Map([['turn-2', 66_000]]));
  });

  it('keeps the running cost total when a failed start reports a zeroed one', () => {
    const { store, project } = open();
    store.createSession({ id: 's1', projectId: project.id, permissionMode: 'default' });
    const zero = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
    store.recordTurnUsage('s1', 'turn-1', { ...zero, costUsd: 0.05, totalCostUsd: 0.05 });
    store.recordTurnUsage('s1', 'turn-2', { ...zero, costUsd: 0, totalCostUsd: 0 });
    expect(store.getSession('s1')?.costTotalUsd).toBe(0.05);
    store.recordTurnUsage('s1', 'turn-3', { ...zero, costUsd: 0.01, totalCostUsd: 0.06 });
    expect(store.getSession('s1')?.costTotalUsd).toBe(0.06);
  });

  it("takes a lower running total when Claude Code's own total drops", () => {
    const { store, project } = open();
    store.createSession({ id: 's1', projectId: project.id, permissionMode: 'default' });
    const tokens = { inputTokens: 3, outputTokens: 40, cacheReadTokens: 0, cacheWriteTokens: 0 };
    store.recordTurnUsage('s1', 'turn-1', { ...tokens, costUsd: 0.5, totalCostUsd: 0.5 });
    store.recordTurnUsage('s1', 'turn-2', { ...tokens, costUsd: 0.1, totalCostUsd: 0.1 });
    expect(store.getSession('s1')?.costTotalUsd).toBe(0.1);
  });
});

describe("the bar's data", () => {
  const open = () => {
    let now = 1_000;
    const store = Store.open(dbPath(), () => (now += 1));
    const project = store.openProject('/tmp/bar');
    store.createSession({ id: 's1', projectId: project.id, permissionMode: 'default' });
    return { store, project };
  };

  it("keeps whether a project's new sessions start as the designated driver", () => {
    const store = Store.open(dbPath());
    const work = store.openProject('/tmp/work');
    expect(work.designatedDriver).toBe(false);
    store.setProjectDesignatedDriver(work.id, true);
    // Opening it again keeps the choice.
    expect(store.openProject('/tmp/work').designatedDriver).toBe(true);
    expect(store.openProject('/tmp/fun').designatedDriver).toBe(false);
  });

  it("keeps each session's tab", () => {
    const { store } = open();
    expect(store.barTab('s1')).toBeUndefined();
    store.saveBarTab('s1', { level: 3 });
    store.saveBarTab('s1', { level: 4 });
    expect(store.barTab('s1')).toEqual({ level: 4 });
    expect(store.listBarTabs()).toEqual([{ sessionId: 's1', tab: { level: 4 } }]);
  });

  it("keeps a session's bar events in order, with the tab before each message", () => {
    const { store } = open();
    store.recordBarEvent({
      id: 'e1',
      sessionId: 's1',
      turnId: 't1',
      type: 'shot',
      label: 'Shot #1 · Malört Face',
      detail: 'block',
      tabBefore: { level: 0 },
    });
    store.recordBarEvent({
      id: 'e2',
      sessionId: 's1',
      turnId: 't1',
      type: 'drip',
      label: 'Drip: shot #2',
      detail: null,
      tabBefore: null,
    });
    expect(store.barEvents('s1').map((e) => [e.id, e.turnId, e.type, e.detail])).toEqual([
      ['e1', 't1', 'shot', 'block'],
      ['e2', 't1', 'drip', null],
    ]);
    expect(store.tabBeforeMessage('s1', 't1')).toEqual({ level: 0 });
    expect(store.tabBeforeMessage('s1', 'nope')).toBeUndefined();
  });

  it('remembers which deck lines were seen, until the deck is reshuffled, and which never to show', () => {
    const { store } = open();
    store.markSeen('order-cards', 'card-01');
    store.markSeen('order-cards', 'card-02');
    store.markNeverAgain('jokes', 'joke-01');
    expect([...store.deckState('order-cards').seen].sort()).toEqual(['card-01', 'card-02']);
    store.reshuffle('order-cards');
    expect(store.deckState('order-cards').seen.size).toBe(0);
    store.reshuffle('jokes');
    expect([...store.deckState('jokes').neverAgain]).toEqual(['joke-01']);
  });
});

describe("the store's prank records", () => {
  it('keeps a roast name for display beside the real name, and restores the real one', () => {
    let now = 1_000;
    const store = Store.open(dbPath(), () => now);
    const project = store.openProject('/tmp/GoodTimes');
    store.setRoastName(project.id, 'GoodTimes (a cry for help)');
    expect(store.getProject(project.id)).toMatchObject({
      name: 'GoodTimes',
      roastName: 'GoodTimes (a cry for help)',
      roastNamedAt: 1_000,
    });
    now = 2_000;
    store.restoreName(project.id);
    expect(store.getProject(project.id)).toMatchObject({
      name: 'GoodTimes',
      roastName: null,
      roastNamedAt: 1_000,
    });
  });

  it('holds pranks in a project when told', () => {
    const store = Store.open(dbPath());
    const { id } = store.openProject('/tmp/home');
    expect(store.getProject(id)?.pranksHeld).toBe(false);
    store.setPranksHeld(id, true);
    expect(store.getProject(id)?.pranksHeld).toBe(true);
  });

  it("keeps a session title's suffix apart from the title", () => {
    const store = Store.open(dbPath());
    const project = store.openProject('/tmp/bar');
    store.createSession({ id: 's1', projectId: project.id, permissionMode: 'default' });
    store.recordPrompt('s1', 'fix the login form');
    store.setTitleSuffix('s1', '(again)');
    expect(store.getSession('s1')).toMatchObject({
      title: 'fix the login form',
      titleSuffix: '(again)',
    });
  });

  it('counts by day and for all time, and keeps each badge once with when it was earned', () => {
    let now = 5_000;
    const store = Store.open(dbPath(), () => now);
    expect(store.bump('stops', '2026-12-21')).toBe(1);
    expect(store.bump('stops', '2026-12-21')).toBe(2);
    expect(store.bump('stops', '2026-12-22')).toBe(1);
    expect(store.counter('stops', '2026-12-21')).toBe(2);
    expect(store.counter('shots', '')).toBe(0);
    expect(store.earnBadge('badge-06')).toBe(true);
    now = 9_000;
    expect(store.earnBadge('badge-06')).toBe(false);
    expect(store.badges()).toEqual([{ id: 'badge-06', earnedAt: 5_000 }]);
  });

  it('logs each prank shown, for the chaos dial to count', () => {
    let now = 100;
    const store = Store.open(dbPath(), () => now);
    store.logPrank('popup', 'gags', 'gag-01');
    now = 200;
    store.logPrank('toast', 'roasts', null);
    expect(store.prankLog(150)).toEqual([{ at: 200, channel: 'toast', kind: 'roasts' }]);
  });

  it('keeps the state a bar event was poured at', () => {
    const store = Store.open(dbPath());
    const project = store.openProject('/tmp/bar');
    store.createSession({ id: 's1', projectId: project.id, permissionMode: 'default' });
    store.recordBarEvent({
      id: 'e1',
      sessionId: 's1',
      turnId: 't1',
      type: 'shot',
      label: 'Shot #7 · Lit',
      detail: null,
      tabBefore: null,
      state: 'lit',
    });
    expect(store.barEvents('s1')[0]?.state).toBe('lit');
  });
});

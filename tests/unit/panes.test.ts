import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tempDir } from '../../scripts/temp-run';
import { Store } from '../../src/engine/store/store';
import { Panes, type Watch } from '../../src/engine/workspace/panes';
import type { EngineMessage } from '../../src/shared/ports/protocol';

function tmp(name: string): string {
  return realpathSync(tempDir(name));
}

function repo(files: Record<string, string>): string {
  const dir = tmp('panes-repo');
  for (const [path, content] of Object.entries(files)) writeFileSync(join(dir, path), content);
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'bar@example.com');
  git('config', 'user.name', 'Bar');
  git('add', '-A');
  git('commit', '-q', '-m', 'first round');
  return dir;
}

/** A folder watcher that only reports changes when the test says so. */
function manualWatch() {
  const open = new Map<string, () => void>();
  const watch: Watch = (dir, onChange) => {
    open.set(dir, onChange);
    return { close: () => open.delete(dir) };
  };
  return { watch, open, change: (dir: string) => open.get(dir)?.() };
}

function setup(watch?: Watch) {
  const store = Store.open(join(tmp('panes-db'), 'openlort.db'));
  const messages: EngineMessage[] = [];
  const panes = new Panes(store, (m) => messages.push(m), {
    debounceMs: 10,
    ...(watch && { watch }),
  });
  const changes = () =>
    messages.filter((m): m is Extract<EngineMessage, { type: 'changes' }> => m.type === 'changes');
  const changedPaths = () => {
    const latest = changes().at(-1)?.changes;
    return latest?.kind === 'git' ? latest.files.map((f) => f.path) : null;
  };
  return { store, panes, messages, changes, changedPaths };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 80));

describe("a window's Changes and Files panes", () => {
  it('sends the watched project its changes, and again when a file in it changes', async () => {
    const dir = repo({ 'tab.txt': 'one\n' });
    const { store, panes, changedPaths } = setup();
    const project = store.openProject(dir);

    await panes.handle({ type: 'watch-changes', projectId: project.id });
    expect(changedPaths()).toEqual([]);

    writeFileSync(join(dir, 'tab.txt'), 'two\n');
    await expect.poll(changedPaths, { timeout: 5_000 }).toEqual(['tab.txt']);
    panes.dispose();
  });

  it('refreshes when Claude touched the watched project, and only for that project', async () => {
    const dir = repo({ 'tab.txt': 'one\n' });
    const watcher = manualWatch();
    const { store, panes, changes, changedPaths } = setup(watcher.watch);
    const project = store.openProject(dir);
    await panes.handle({ type: 'watch-changes', projectId: project.id });
    writeFileSync(join(dir, 'tab.txt'), 'two\n');

    panes.filesTouched('/somewhere/else');
    await settle();
    expect(changes()).toHaveLength(1);

    panes.filesTouched(dir);
    await expect.poll(changedPaths).toEqual(['tab.txt']);
  });

  it('stops watching when the window watches another project, none, or goes away', async () => {
    const first = repo({ 'a.txt': 'a\n' });
    const second = repo({ 'b.txt': 'b\n' });
    const watcher = manualWatch();
    const { store, panes } = setup(watcher.watch);
    const one = store.openProject(first);
    const two = store.openProject(second);

    await panes.handle({ type: 'watch-changes', projectId: one.id });
    expect([...watcher.open.keys()]).toEqual([first]);
    await panes.handle({ type: 'watch-changes', projectId: two.id });
    expect([...watcher.open.keys()]).toEqual([second]);
    await panes.handle({ type: 'watch-changes', projectId: null });
    expect([...watcher.open.keys()]).toEqual([]);
    await panes.handle({ type: 'watch-changes', projectId: one.id });
    panes.dispose();
    expect([...watcher.open.keys()]).toEqual([]);
  });

  it('answers a diff request, and after a revert sends the changes without the file', async () => {
    const dir = repo({ 'tab.txt': 'one\n' });
    const watcher = manualWatch();
    const { store, panes, messages, changedPaths } = setup(watcher.watch);
    const project = store.openProject(dir);
    writeFileSync(join(dir, 'tab.txt'), 'two\n');
    await panes.handle({ type: 'watch-changes', projectId: project.id });

    await panes.handle({ type: 'request-diff', projectId: project.id, path: 'tab.txt' });
    expect(messages.at(-1)).toEqual({
      type: 'file-diff',
      projectId: project.id,
      path: 'tab.txt',
      diff: {
        kind: 'text',
        hunks: [{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines: ['-one', '+two'] }],
      },
    });

    await panes.handle({ type: 'revert-file', projectId: project.id, path: 'tab.txt' });
    expect(readFileSync(join(dir, 'tab.txt'), 'utf8')).toBe('one\n');
    expect(changedPaths()).toEqual([]);
  });

  it('reads a project file for the viewer', async () => {
    const dir = repo({ 'tab.txt': 'one\n' });
    const { store, panes, messages } = setup(manualWatch().watch);
    const project = store.openProject(dir);

    await panes.handle({ type: 'read-file', projectId: project.id, path: 'tab.txt' });
    expect(messages.at(-1)).toEqual({
      type: 'file-content',
      projectId: project.id,
      path: 'tab.txt',
      content: { kind: 'text', text: 'one\n' },
    });
  });

  it('tells the window each time files change, even when the list of changes reads the same', async () => {
    const dir = repo({ 'tab.txt': 'one\ntwo\n' });
    const plain = tmp('panes-plain');
    const watcher = manualWatch();
    const { store, panes, changes } = setup(watcher.watch);
    const project = store.openProject(dir);
    await panes.handle({ type: 'watch-changes', projectId: project.id });

    writeFileSync(join(dir, 'tab.txt'), 'one\nBAR\n');
    watcher.change(dir);
    await expect.poll(() => changes().length).toBe(2);
    writeFileSync(join(dir, 'tab.txt'), 'one\nBAZ\n');
    watcher.change(dir);
    await expect.poll(() => changes().length).toBe(3);

    const folder = store.openProject(plain);
    await panes.handle({ type: 'watch-changes', projectId: folder.id });
    writeFileSync(join(plain, 'new.txt'), 'hi\n');
    panes.filesTouched(plain);
    await expect.poll(() => changes().filter((m) => m.projectId === folder.id).length).toBe(2);
  });
});

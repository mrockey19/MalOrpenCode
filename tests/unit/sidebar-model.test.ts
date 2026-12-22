import { describe, expect, it } from 'vitest';
import { sidebarGroups } from '../../src/renderer/src/workspace/session-tree';
import { fuzzyFilter } from '../../src/renderer/src/workspace/fuzzy';
import type { SessionInfo } from '../../src/shared/workspace';

const base: SessionInfo = {
  id: '',
  projectId: 'p1',
  title: '',
  createdAt: 0,
  updatedAt: 0,
  permissionMode: 'default',
  model: null,
  effort: null,
  parentId: null,
  archived: false,
  readOnly: false,
  expired: false,
  started: true,
  costTotalUsd: 0,
  titleSuffix: null,
};
const session = (id: string, title: string, extra: Partial<SessionInfo> = {}): SessionInfo => ({
  ...base,
  id,
  title,
  ...extra,
});

describe('a group of sessions in the sidebar', () => {
  const sessions = [
    session('a', 'Fix double submit'),
    session('a1', 'try useForm instead', { parentId: 'a' }),
    session('a2', 'just delete the form', { parentId: 'a1' }),
    session('b', 'Make the README less sad'),
    session('old', 'Last week', { archived: true }),
    session('app', 'From the Claude app', { readOnly: true }),
  ];

  it('nests forks under their source, and keeps archived and read-only sessions apart', () => {
    const groups = sidebarGroups(sessions, '');
    expect(groups.tree.map((n) => [n.session.id, n.children.map((c) => c.session.id)])).toEqual([
      ['a', ['a1']],
      ['b', []],
    ]);
    expect(groups.tree[0]?.children[0]?.children.map((c) => c.session.id)).toEqual(['a2']);
    expect(groups.archived.map((s) => s.id)).toEqual(['old']);
    expect(groups.readOnly.map((s) => s.id)).toEqual(['app']);
  });

  it('shows a fork whose source is archived at the top level', () => {
    const groups = sidebarGroups(
      [session('a', 'Source', { archived: true }), session('f', 'Fork', { parentId: 'a' })],
      '',
    );
    expect(groups.tree.map((n) => n.session.id)).toEqual(['f']);
  });

  it('finds sessions by title, forks and archived ones included, as a flat list', () => {
    const groups = sidebarGroups(sessions, 'FORM');
    expect(groups.tree.map((n) => n.session.id)).toEqual(['a1', 'a2']);
    expect(groups.archived).toEqual([]);
    expect(sidebarGroups(sessions, 'week').tree.map((n) => n.session.id)).toEqual(['old']);
  });
});

describe('fuzzy matching', () => {
  const files = ['src/app.ts', 'README.md', 'src/renderer/App.tsx', 'docs/adr/0001-engine.md'];

  it('keeps items whose letters appear in order, best matches first', () => {
    expect(fuzzyFilter(files, 'app', (f) => f)).toEqual(['src/app.ts', 'src/renderer/App.tsx']);
    expect(fuzzyFilter(files, 'rdm', (f) => f)).toEqual(['README.md']);
  });

  it('keeps everything, in order, for an empty query, up to the limit', () => {
    expect(fuzzyFilter(files, '', (f) => f, 2)).toEqual(['src/app.ts', 'README.md']);
  });
});

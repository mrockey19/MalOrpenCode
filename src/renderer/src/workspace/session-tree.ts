import type { SessionInfo } from '../../../shared/workspace';

export interface SessionNode {
  session: SessionInfo;
  children: SessionNode[];
}

export interface SidebarGroups {
  /** Sessions in play, forks nested under their source; a flat list of matches when searching. */
  tree: SessionNode[];
  archived: SessionInfo[];
  /** Sessions started outside MalÖrpenCode. */
  readOnly: SessionInfo[];
}

/**
 * How one group's sessions sit in the sidebar. The sessions come newest first and keep that
 * order. A fork whose source is archived, read-only or gone sits at the top level.
 */
export function sidebarGroups(own: readonly SessionInfo[], search: string): SidebarGroups {
  const query = search.trim().toLowerCase();
  if (query.length > 0) {
    const matches = own.filter((s) => s.title.toLowerCase().includes(query));
    return {
      tree: matches.map((session) => ({ session, children: [] })),
      archived: [],
      readOnly: [],
    };
  }
  const inPlay = own.filter((s) => !s.archived && !s.readOnly);
  const nodes = new Map<string, SessionNode>(
    inPlay.map((session) => [session.id, { session, children: [] }]),
  );
  const tree: SessionNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.session.parentId === null ? undefined : nodes.get(node.session.parentId);
    (parent ? parent.children : tree).push(node);
  }
  return {
    tree,
    archived: own.filter((s) => s.archived && !s.readOnly),
    readOnly: own.filter((s) => s.readOnly),
  };
}

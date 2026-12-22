/** A project's files as the Files pane shows them: folders holding files and folders. */
export type TreeNode =
  | { kind: 'folder'; name: string; path: string; children: TreeNode[] }
  | { kind: 'file'; name: string; path: string };

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** The tree of a list of file paths: folders first, then files, each in natural order. */
export function buildFileTree(paths: string[]): TreeNode[] {
  const root: TreeNode[] = [];
  const folders = new Map<string, TreeNode[]>([['', root]]);
  const folder = (path: string): TreeNode[] => {
    const known = folders.get(path);
    if (known) return known;
    const slash = path.lastIndexOf('/');
    const children: TreeNode[] = [];
    folder(slash === -1 ? '' : path.slice(0, slash)).push({
      kind: 'folder',
      name: path.slice(slash + 1),
      path,
      children,
    });
    folders.set(path, children);
    return children;
  };
  for (const path of paths) {
    const slash = path.lastIndexOf('/');
    folder(slash === -1 ? '' : path.slice(0, slash)).push({
      kind: 'file',
      name: path.slice(slash + 1),
      path,
    });
  }
  const sort = (nodes: TreeNode[]) => {
    nodes.sort((a, b) =>
      a.kind === b.kind ? collator.compare(a.name, b.name) : a.kind === 'folder' ? -1 : 1,
    );
    for (const node of nodes) if (node.kind === 'folder') sort(node.children);
  };
  sort(root);
  return root;
}

import { describe, expect, it } from 'vitest';
import { appendMention } from '../../src/renderer/src/conversation/triggers';
import { buildFileTree, type TreeNode } from '../../src/renderer/src/panes/file-tree';

/** The tree as indented names, folders marked with a slash. */
function outline(nodes: TreeNode[], depth = 0): string[] {
  return nodes.flatMap((node) => [
    `${'  '.repeat(depth)}${node.name}${node.kind === 'folder' ? '/' : ''}`,
    ...(node.kind === 'folder' ? outline(node.children, depth + 1) : []),
  ]);
}

describe("the Files pane's tree", () => {
  it('nests files under their folders, folders first, in natural order', () => {
    const tree = buildFileTree([
      'README.md',
      'src/b.ts',
      'src/a10.ts',
      'src/a2.ts',
      'src/lib/z.ts',
      '.gitignore',
    ]);
    expect(outline(tree)).toEqual([
      'src/',
      '  lib/',
      '    z.ts',
      '  a2.ts',
      '  a10.ts',
      '  b.ts',
      '.gitignore',
      'README.md',
    ]);
    const src = tree[0];
    expect(src?.kind === 'folder' && src.children.at(-1)?.path).toBe('src/b.ts');
  });
});

describe('mentioning a file in the message box', () => {
  it('adds the file after what is typed, spaced, ready for more', () => {
    expect(appendMention('', 'src/app.ts')).toBe('@src/app.ts ');
    expect(appendMention('look at', 'src/app.ts')).toBe('look at @src/app.ts ');
    expect(appendMention('look at ', 'a.ts')).toBe('look at @a.ts ');
  });
});

import type { BarState } from '../../../shared/bar';
import { slurPieces } from '../../../shared/slur';

/**
 * A rehype step that slurs the words of a rendered reply. Code, preformatted text and links are
 * left alone. Each slurred word becomes a span carrying its real word in `data-real`, so a copy
 * of the reply puts the real words on the clipboard (see `realSelectionText`).
 */

interface TextNode {
  type: 'text';
  value: string;
}

interface ElementNode {
  type: 'element';
  tagName: string;
  properties: Record<string, unknown>;
  children: TreeNode[];
}

type TreeNode = TextNode | ElementNode | { type: string; children?: TreeNode[] };

/** Never slurred: code, preformatted blocks and links, which may hold a URL or a path. */
const CLEAR = new Set(['code', 'pre', 'a', 'kbd', 'samp']);

export function rehypeSlur({ state, seed }: { state: BarState; seed: number }) {
  return (tree: TreeNode) => {
    // One stream of dice for the whole reply, walked in order, so it slurs the same each time.
    let next = seed;
    const visit = (node: TreeNode) => {
      if (!('children' in node) || node.children === undefined) return;
      if (node.type === 'element' && CLEAR.has((node as ElementNode).tagName)) return;
      node.children = node.children.flatMap((child): TreeNode[] => {
        if (child.type !== 'text') {
          visit(child);
          return [child];
        }
        next = (next + 0x9e3779b9) >>> 0;
        return slurPieces((child as TextNode).value, state, next).map((piece) =>
          piece.text === piece.real
            ? { type: 'text', value: piece.text }
            : {
                type: 'element',
                tagName: 'span',
                properties: { dataReal: piece.real },
                children: [{ type: 'text', value: piece.text }],
              },
        );
      });
    };
    visit(tree);
  };
}

/**
 * The text of a selection with every slurred word put back: what a copy of slurred text must
 * hold. Null when the selection has nothing slurred in it, so the copy can go ahead as usual.
 */
export function realSelectionText(selection: Selection | null): string | null {
  if (selection === null || selection.rangeCount === 0 || selection.isCollapsed) return null;
  const holder = document.createElement('div');
  for (let i = 0; i < selection.rangeCount; i++) {
    holder.append(selection.getRangeAt(i).cloneContents());
  }
  const slurred = holder.querySelectorAll('[data-real]');
  if (slurred.length === 0) return null;
  for (const element of slurred) element.replaceWith(element.getAttribute('data-real') ?? '');
  // innerText keeps the line breaks between paragraphs, but only for an element laid out.
  holder.style.cssText = 'position:fixed;left:-10000px;top:0;white-space:pre-wrap';
  document.body.append(holder);
  const text = holder.innerText;
  holder.remove();
  return text;
}

/** Puts text on the clipboard from a click: a copy event the page fills itself. */
export function copyToClipboard(text: string): boolean {
  const fill = (event: ClipboardEvent) => {
    event.clipboardData?.setData('text/plain', text);
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  document.addEventListener('copy', fill, true);
  try {
    return document.execCommand('copy');
  } finally {
    document.removeEventListener('copy', fill, true);
  }
}

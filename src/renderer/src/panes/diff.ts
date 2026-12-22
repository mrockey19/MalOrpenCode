import { structuredPatch } from 'diff';
import type { DiffHunk } from '../../../shared/panes';

/** One row of a diff as the diff view draws it. */
export type DiffRow =
  | { kind: 'hunk'; text: string }
  | {
      kind: 'context' | 'removed' | 'added' | 'note';
      /** The line's number before and after the change; null on the side it isn't on. */
      oldLine: number | null;
      newLine: number | null;
      text: string;
    };

const KINDS = { ' ': 'context', '-': 'removed', '+': 'added', '\\': 'note' } as const;

/** The rows of a structured patch: a header per hunk, then its lines with their numbers. */
export function diffRows(hunks: DiffHunk[]): DiffRow[] {
  const rows: DiffRow[] = [];
  for (const hunk of hunks) {
    rows.push({
      kind: 'hunk',
      text: `@@ -${hunk.oldStart},${hunk.oldLines} +${hunk.newStart},${hunk.newLines} @@`,
    });
    let oldLine = hunk.oldStart;
    let newLine = hunk.newStart;
    for (const line of hunk.lines) {
      const kind = KINDS[line[0] as keyof typeof KINDS] ?? 'context';
      const text = kind === 'note' ? line.slice(1).trim() : line.slice(1);
      const onOld = kind === 'context' || kind === 'removed';
      const onNew = kind === 'context' || kind === 'added';
      rows.push({
        kind,
        oldLine: onOld ? oldLine : null,
        newLine: onNew ? newLine : null,
        text,
      });
      if (onOld) oldLine += 1;
      if (onNew) newLine += 1;
    }
  }
  return rows;
}

/** Lines of context around each change, as git shows them. */
const CONTEXT = 3;

/**
 * The change an Edit makes, as hunks: the text it replaces against the text it puts in. Edit
 * snippets are parts of a file, so whether they end in a newline says nothing.
 */
export function editHunks(oldText: string, newText: string): DiffHunk[] {
  const whole = (text: string) => (text === '' || text.endsWith('\n') ? text : `${text}\n`);
  return structuredPatch('', '', whole(oldText), whole(newText), '', '', { context: CONTEXT })
    .hunks;
}

/** The change an Edit or MultiEdit call makes, from its input as Claude sent it. */
export function toolEditHunks(input: Record<string, unknown>): DiffHunk[] {
  const text = (value: unknown) => (typeof value === 'string' ? value : '');
  const edits = Array.isArray(input.edits) ? (input.edits as unknown[]) : [input];
  return edits.flatMap((edit) => {
    if (typeof edit !== 'object' || edit === null) return [];
    const { old_string: oldText, new_string: newText } = edit as Record<string, unknown>;
    if (typeof oldText !== 'string' && typeof newText !== 'string') return [];
    return editHunks(text(oldText), text(newText));
  });
}

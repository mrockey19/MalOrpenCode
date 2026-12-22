import { useMemo } from 'react';
import { diffRows, type DiffRow } from '../panes/diff';
import { highlight, type Token } from '../panes/highlight';
import type { DiffHunk } from '../../../shared/panes';
import { Tokens, useColours } from './CodeView';
import styles from './panes.module.css';

const SIGNS = { context: ' ', removed: '−', added: '+', note: ' ' } as const;
const ROW_CLASSES = {
  context: '',
  removed: styles.rowRemoved,
  added: styles.rowAdded,
  note: styles.rowNote,
} as const;

/**
 * The one diff view: Changes and Edit cards both draw their hunks with it. Lines are coloured
 * by their file's language once the grammar has loaded, and plain until then.
 */
export function DiffView({
  hunks,
  path,
  numbered = true,
  label,
}: {
  hunks: DiffHunk[];
  path: string;
  /** Edit snippets are parts of a file, so their line numbers would mislead. */
  numbered?: boolean;
  label?: string;
}) {
  const rows = useMemo(() => diffRows(hunks), [hunks]);
  const tokens = useColours(rows, path, colourRows) ?? [];
  return (
    <div className={styles.diff} data-testid="diff-view" role="group" aria-label={label ?? path}>
      {rows.map((row, i) =>
        row.kind === 'hunk' ? (
          <div key={i} className={styles.hunk}>
            {row.text}
          </div>
        ) : (
          <div
            key={i}
            className={`${styles.diffRow} ${ROW_CLASSES[row.kind]}`}
            data-kind={row.kind}
          >
            {numbered && (
              <>
                <span className={styles.lineNo}>{row.oldLine ?? ''}</span>
                <span className={styles.lineNo}>{row.newLine ?? ''}</span>
              </>
            )}
            <span className={styles.sign} aria-hidden="true">
              {SIGNS[row.kind]}
            </span>
            <span className={styles.code}>
              {row.kind === 'note' ? row.text : <Tokens text={row.text} tokens={tokens[i]} />}
            </span>
          </div>
        ),
      )}
    </div>
  );
}

/**
 * Colours for each row: the old side (context and removed lines) and the new side (context
 * and added lines) are coloured as two texts, so a line keeps the context of those before it.
 */
async function colourRows(rows: DiffRow[], path: string): Promise<(Token[] | undefined)[]> {
  const oldSide: number[] = [];
  const newSide: number[] = [];
  rows.forEach((row, i) => {
    if (row.kind === 'removed') oldSide.push(i);
    if (row.kind === 'added' || row.kind === 'context') newSide.push(i);
  });
  const text = (indexes: number[]) => indexes.map((i) => rows[i]?.text ?? '').join('\n');
  const [oldLines, newLines] = await Promise.all([
    highlight(text(oldSide), path),
    highlight(text(newSide), path),
  ]);
  const colours: (Token[] | undefined)[] = [];
  oldSide.forEach((row, n) => (colours[row] = oldLines?.[n]));
  newSide.forEach((row, n) => (colours[row] = newLines?.[n]));
  return colours;
}

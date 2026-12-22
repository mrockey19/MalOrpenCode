import { useEffect, useState } from 'react';
import { sendToEngine } from '../engine-link';
import { fileKey, useApp } from '../state';
import { MAX_VIEWED_SIZE, type ChangeKind, type ChangedFile } from '../../../shared/panes';
import { useFlavor, useSmallCopy } from '../pranks/display';
import { ConfirmDialog } from './Dialog';
import { DiffView } from './DiffView';
import app from './app.module.css';
import styles from './panes.module.css';

const MARKS: Record<ChangeKind, { mark: string; label: string }> = {
  modified: { mark: 'M', label: 'Modified' },
  added: { mark: 'A', label: 'Added' },
  deleted: { mark: 'D', label: 'Deleted' },
  renamed: { mark: 'R', label: 'Renamed' },
  copied: { mark: 'C', label: 'Copied' },
  'type-changed': { mark: 'T', label: 'Type changed' },
  untracked: { mark: '?', label: 'New, not in git yet' },
  conflicted: { mark: '!', label: 'Merge conflict' },
};

/** The project's uncommitted changes as git sees them, one file's diff, and Revert file. */
export function ChangesPane({ projectId }: { projectId: string }) {
  const changes = useApp((s) => s.changes[projectId]);
  const sessionId = useApp((s) => s.selectedSessionId ?? undefined);
  const flavor = useFlavor('revert-file', projectId, sessionId);
  const noChanges = useSmallCopy('no-changes', projectId);
  const [selected, setSelected] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<ChangedFile | null>(null);
  const files = changes?.kind === 'git' ? changes.files : [];
  const file = files.find((f) => f.path === selected) ?? files[0];
  const diff = useApp((s) => (file ? s.diffs[fileKey(projectId, file.path)] : undefined));

  // The diff is asked for again whenever the changes move: the file may have changed since.
  useEffect(() => {
    if (!file) return;
    sendToEngine({
      type: 'request-diff',
      projectId,
      path: file.path,
      ...(file.previousPath !== undefined && { previousPath: file.previousPath }),
    });
  }, [projectId, file, changes]);

  if (changes === undefined) return <div className={styles.note}>Reading the changes…</div>;
  if (changes.kind === 'not-git') {
    return (
      <div className={styles.note}>
        This folder isn&apos;t a git repository, so there are no changes to show.
      </div>
    );
  }
  if (changes.kind === 'error') {
    return (
      <div className={styles.note} role="alert">
        Couldn&apos;t read the changes: {changes.message}
      </div>
    );
  }

  return (
    <div className={styles.paneColumn}>
      <div className={styles.paneBar}>
        <span className={styles.branch} data-tip="Branch">
          {changes.branch ?? 'detached HEAD'}
        </span>
        <span className={styles.dim}>
          {files.length === 0
            ? (noChanges ?? 'Nothing changed since the last commit')
            : `${files.length}${changes.truncated ? '+' : ''} changed`}
        </span>
      </div>
      {files.length > 0 && (
        <ul className={styles.fileList} aria-label="Changed files">
          {files.map((f) => (
            <li key={f.path}>
              <button
                type="button"
                className={`${styles.fileRow} ${f.path === file?.path ? styles.fileRowOn : ''}`}
                aria-current={f.path === file?.path}
                data-tip={f.previousPath ? `${f.previousPath} → ${f.path}` : f.path}
                onClick={() => setSelected(f.path)}
              >
                <span className={`${styles.mark} ${styles[f.kind]}`} data-tip={MARKS[f.kind].label}>
                  {MARKS[f.kind].mark}
                </span>
                <span className={styles.filePath}>{f.path}</span>
                <span className={styles.counts}>
                  {f.removed ? <span className={styles.minus}>−{f.removed}</span> : null}
                  {f.added ? <span className={styles.plus}>+{f.added}</span> : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {file && (
        <section className={styles.fileDetail} aria-label={`Changes in ${file.path}`}>
          <div className={styles.fileHead}>
            <span className={styles.filePath}>{file.path}</span>
            {file.revertible && !file.staged && file.kind !== 'type-changed' && (
              <button
                type="button"
                className={`${app.button} ${styles.small}`}
                onClick={() => setConfirming(file)}
              >
                Revert file
              </button>
            )}
          </div>
          {(!file.revertible || file.staged || file.kind === 'type-changed') && (
            <div className={styles.hint}>
              {file.kind === 'conflicted'
                ? 'This file has a merge conflict: settle it with git in a terminal.'
                : !file.revertible
                  ? "New since the last commit, so there's no earlier version to put back."
                  : file.kind === 'type-changed'
                    ? 'It changed between a file and a link: put it back with git in a terminal.'
                    : 'Some of this change is staged: unstage it with git, and Revert puts back the rest.'}
            </div>
          )}
          {diff === undefined ? (
            <div className={styles.note}>Reading the diff…</div>
          ) : diff.kind === 'binary' ? (
            <div className={styles.note}>A binary file: no lines to compare.</div>
          ) : diff.kind === 'too-large' ? (
            <div className={styles.note}>Too large to show (over {MAX_VIEWED_SIZE}).</div>
          ) : diff.hunks.length === 0 ? (
            <div className={styles.note}>No line changes (only its mode or type changed).</div>
          ) : (
            <DiffView hunks={diff.hunks} path={file.path} />
          )}
        </section>
      )}
      {confirming && (
        <ConfirmDialog
          title={`Revert ${confirming.path}?`}
          flavor={flavor}
          confirmLabel="Revert file"
          danger
          onCancel={() => setConfirming(null)}
          onConfirm={() => {
            sendToEngine({ type: 'revert-file', projectId, path: confirming.path });
            setConfirming(null);
          }}
        >
          <p>
            Puts {confirming.path} back as the last commit has it. Its uncommitted changes,
            Claude&apos;s and yours, are thrown away.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}

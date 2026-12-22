import { sendToEngine } from '../engine-link';
import { useFlavor } from '../pranks/display';
import { useApp } from '../state';
import { Dialog } from './Dialog';
import app from './app.module.css';
import ui from './workspace.module.css';

/**
 * Rewinding files to a message: a dry run says which files would change, then the user confirms.
 * Only Claude's own Write and Edit changes in this session come back.
 */
export function RewindDialog() {
  const rewind = useApp((s) => s.rewind);
  const close = useApp((s) => s.closeRewind);
  const root = useApp((s) => {
    const session = s.sessions.find((x) => x.id === s.rewind?.sessionId);
    return s.projects.find((p) => p.id === session?.projectId)?.path ?? '';
  });
  const projectId = useApp((s) => s.sessions.find((x) => x.id === s.rewind?.sessionId)?.projectId);
  const flavor = useFlavor('rewind-files', projectId, rewind?.sessionId);
  if (rewind === null) return null;
  const { preview, done } = rewind;
  const shortPath = (path: string) =>
    root && path.startsWith(`${root}/`) ? path.slice(root.length + 1) : path;

  let body;
  let actions;
  if (done !== null) {
    body = done.canRewind ? (
      <p>
        Rewound {done.filesChanged.length} {done.filesChanged.length === 1 ? 'file' : 'files'}.
      </p>
    ) : (
      <p className={ui.dialogError}>
        Couldn't rewind the files: {done.error ?? 'no reason given.'}
      </p>
    );
    actions = (
      <button type="button" className={`${app.button} ${app.primary}`} onClick={close}>
        Close
      </button>
    );
  } else if (preview === null) {
    body = <p>Checking which files would change…</p>;
    actions = (
      <button type="button" className={app.button} onClick={close}>
        Cancel
      </button>
    );
  } else if (!preview.canRewind || preview.filesChanged.length === 0) {
    body = (
      <p>
        {preview.canRewind
          ? 'No file Claude changed would change back.'
          : `Files can't be rewound to this message: ${preview.error ?? 'no reason given.'}`}
      </p>
    );
    actions = (
      <button type="button" className={`${app.button} ${app.primary}`} onClick={close}>
        Close
      </button>
    );
  } else {
    body = (
      <>
        <ul className={ui.fileList} aria-label="Files that would change">
          {preview.filesChanged.map((file) => (
            <li key={file}>{shortPath(file)}</li>
          ))}
        </ul>
        <p className={ui.dialogNote}>
          +{preview.insertions} −{preview.deletions} lines
        </p>
      </>
    );
    actions = (
      <>
        <button type="button" className={app.button} onClick={close}>
          Cancel
        </button>
        <button
          type="button"
          className={`${app.button} ${app.danger}`}
          onClick={() =>
            sendToEngine({
              type: 'rewind-files',
              sessionId: rewind.sessionId,
              turnId: rewind.turnId,
              dryRun: false,
            })
          }
        >
          Rewind files
        </button>
      </>
    );
  }

  return (
    <Dialog label="Rewind files" onCancel={close}>
      <h2 className={ui.dialogTitle}>Rewind files to this message?</h2>
      <div className={ui.dialogBody}>
        <p>
          This puts back only the files Claude changed with Write and Edit in this session, as they
          were when you sent this message. Shell commands and subagents' changes are not undone, and
          the conversation stays as it is.
        </p>
        {body}
      </div>
      {flavor !== null && done === null && (
        <p className={ui.flavor} data-testid="flavor">
          {flavor}
        </p>
      )}
      <div className={ui.dialogActions}>{actions}</div>
    </Dialog>
  );
}

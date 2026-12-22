import { useEffect, useMemo, useState } from 'react';
import { appendMention } from '../conversation/triggers';
import { sendToEngine } from '../engine-link';
import { buildFileTree, type TreeNode } from '../panes/file-tree';
import { fileKey, useApp } from '../state';
import { MAX_VIEWED_SIZE } from '../../../shared/panes';
import type { SessionInfo } from '../../../shared/workspace';
import { CodeView } from './CodeView';
import app from './app.module.css';
import styles from './panes.module.css';

/** The project's files as a tree, a read-only viewer, and Mention in chat. */
export function FilesPane({ session }: { session: SessionInfo }) {
  const { projectId } = session;
  const files = useApp((s) => s.projectFiles[projectId]);
  const changes = useApp((s) => s.changes[projectId]);
  const epoch = useApp((s) => s.engineEpoch);
  const [open, setOpen] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const content = useApp((s) =>
    open === null ? undefined : s.fileContents[fileKey(projectId, open)],
  );
  const tree = useMemo(() => buildFileTree(files ?? []), [files]);

  // The list and the open file are read again when the project's changes move.
  useEffect(() => {
    sendToEngine({ type: 'list-files', projectId });
  }, [projectId, epoch, changes]);
  useEffect(() => {
    if (open !== null) sendToEngine({ type: 'read-file', projectId, path: open });
  }, [projectId, open, epoch, changes]);

  const toggle = (path: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });

  const locked = session.readOnly || session.expired;
  const mention = (path: string) => {
    const { drafts, setDraft } = useApp.getState();
    setDraft(session.id, appendMention(drafts[session.id] ?? '', path));
    document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message"]')?.focus();
  };

  return (
    <div className={styles.paneColumn}>
      <div className={styles.paneBar}>
        <span className={styles.dim}>
          {files === undefined ? 'Reading the files…' : `${files.length.toLocaleString()} files`}
        </span>
      </div>
      <ul
        className={`${styles.tree} ${open === null ? styles.treeFull : ''}`}
        aria-label="Project files"
      >
        <TreeRows
          nodes={tree}
          depth={0}
          expanded={expanded}
          open={open}
          onToggle={toggle}
          onOpen={setOpen}
        />
      </ul>
      {open !== null && (
        <section className={styles.fileDetail} aria-label={`File ${open}`}>
          <div className={styles.fileHead}>
            <span className={styles.filePath}>{open}</span>
            <button
              type="button"
              className={`${app.button} ${styles.small}`}
              disabled={locked}
              data-tip={locked ? 'This session is read-only' : `Add @${open} to your message`}
              onClick={() => mention(open)}
            >
              Mention in chat
            </button>
          </div>
          {content === undefined ? (
            <div className={styles.note}>Reading the file…</div>
          ) : content.kind === 'text' ? (
            <CodeView text={content.text} path={open} />
          ) : content.kind === 'binary' ? (
            <div className={styles.note}>A binary file: nothing to read here.</div>
          ) : content.kind === 'too-large' ? (
            <div className={styles.note}>
              Too large to show ({Math.round(content.bytes / 1024).toLocaleString()} KB; the viewer
              takes up to {MAX_VIEWED_SIZE}).
            </div>
          ) : (
            <div className={styles.note}>This file is gone.</div>
          )}
        </section>
      )}
    </div>
  );
}

function TreeRows({
  nodes,
  depth,
  expanded,
  open,
  onToggle,
  onOpen,
}: {
  nodes: TreeNode[];
  depth: number;
  expanded: ReadonlySet<string>;
  open: string | null;
  onToggle: (path: string) => void;
  onOpen: (path: string) => void;
}) {
  return nodes.map((node) => (
    <li key={node.path}>
      <button
        type="button"
        className={`${styles.treeRow} ${node.path === open ? styles.fileRowOn : ''}`}
        style={{ paddingLeft: 12 + depth * 14 }}
        data-tip={node.path}
        {...(node.kind === 'folder'
          ? { 'aria-expanded': expanded.has(node.path), onClick: () => onToggle(node.path) }
          : { 'aria-current': node.path === open, onClick: () => onOpen(node.path) })}
      >
        <span className={styles.treeIcon} aria-hidden="true">
          {node.kind === 'folder' ? (expanded.has(node.path) ? '▾' : '▸') : ''}
        </span>
        {node.name}
      </button>
      {node.kind === 'folder' && expanded.has(node.path) && (
        <ul className={styles.subtree}>
          <TreeRows
            nodes={node.children}
            depth={depth + 1}
            expanded={expanded}
            open={open}
            onToggle={onToggle}
            onOpen={onOpen}
          />
        </ul>
      )}
    </li>
  ));
}

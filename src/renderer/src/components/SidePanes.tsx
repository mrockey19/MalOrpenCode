import { useEffect } from 'react';
import { sendToEngine } from '../engine-link';
import { useApp, type PaneTab } from '../state';
import type { SessionInfo } from '../../../shared/workspace';
import { BrowserPane } from './BrowserPane';
import { ChangesPane } from './ChangesPane';
import { FilesPane } from './FilesPane';
import { Icon } from './Icon';
import { TerminalPane } from './TerminalPane';
import { gagged } from '../pranks/bartender';
import styles from './panes.module.css';

const TABS: { tab: PaneTab; label: string }[] = [
  { tab: 'changes', label: 'Changes' },
  { tab: 'files', label: 'Files' },
  { tab: 'terminal', label: 'Terminal' },
  { tab: 'browser', label: 'Browser' },
];

/** The pane beside a session: its project's changes, files and terminals, and its browser. */
export function SidePanes({ session }: { session: SessionInfo }) {
  const { projectId } = session;
  const tab = useApp((s) => s.paneTab);
  const setTab = useApp((s) => s.setPaneTab);
  const epoch = useApp((s) => s.engineEpoch);
  const changes = useApp((s) => s.changes[projectId]);
  const project = useApp((s) => s.projects.find((p) => p.id === projectId));
  const loose = project?.kind === 'loose';
  const changed = changes?.kind === 'git' && !loose ? changes.files.length : 0;

  // The engine keeps the project's changes current while the pane shows them.
  useEffect(() => {
    sendToEngine({ type: 'watch-changes', projectId });
    return () => sendToEngine({ type: 'watch-changes', projectId: null });
  }, [projectId, epoch]);

  return (
    <aside className={styles.side} aria-label="Project panes">
      <div className={styles.tabs} role="tablist">
        {TABS.map(({ tab: id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`pane-tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`pane-${id}`}
            className={styles.tab}
            data-prank="gag"
            onClick={() => gagged(() => setTab(id))}
          >
            <Icon name={id} />
            {label}
            {id === 'changes' && changed > 0 && <span className={styles.badge}>{changed}</span>}
          </button>
        ))}
      </div>
      <div
        className={styles.panel}
        role="tabpanel"
        id={`pane-${tab}`}
        aria-labelledby={`pane-tab-${tab}`}
      >
        {tab === 'changes' &&
          (loose ? (
            <div className={styles.note}>
              No project here, so there are no changes to track. What he made is under Files.
            </div>
          ) : (
            <ChangesPane projectId={projectId} />
          ))}
        {tab === 'files' && <FilesPane session={session} />}
        {tab === 'terminal' && project !== undefined && (
          <TerminalPane projectId={projectId} cwd={project.path} />
        )}
        {tab === 'browser' && <BrowserPane sessionId={session.id} />}
      </div>
    </aside>
  );
}

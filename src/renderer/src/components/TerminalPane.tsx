import { useEffect, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  closeTerminal,
  openTerminal,
  selectTerminal,
  showTerminal,
  useTerminals,
} from '../terminal/terminals';
import { useSmallCopy } from '../pranks/display';
import styles from './panes.module.css';

/** The project's terminal tabs, each a login shell in its folder. */
export function TerminalPane({ projectId, cwd }: { projectId: string; cwd: string }) {
  const tabs = useTerminals(useShallow((s) => s.tabs.filter((t) => t.projectId === projectId)));
  const active = useTerminals((s) => s.active[projectId]);
  const host = useRef<HTMLDivElement>(null);
  const banner = useSmallCopy('terminal-banner', projectId);

  // The first look at a project's terminals opens one.
  useEffect(() => {
    if (!useTerminals.getState().tabs.some((t) => t.projectId === projectId)) {
      openTerminal(projectId, cwd, banner ?? undefined);
    }
    // The banner is written once, as the first tab opens; a later change of copy needn't reopen it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, cwd]);

  useEffect(() => {
    if (active === undefined || !host.current) return;
    return showTerminal(active, host.current);
  }, [active]);

  return (
    <div className={styles.paneColumn}>
      <div className={styles.paneBar}>
        <div className={styles.termTabs} role="tablist" aria-label="Terminals">
          {tabs.map((tab, i) => (
            <span
              key={tab.id}
              className={`${styles.termTab} ${tab.id === active ? styles.termTabOn : ''}`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab.id === active}
                className={styles.termTabButton}
                onClick={() => selectTerminal(projectId, tab.id)}
              >
                {tab.title} {i + 1}
                {tab.state === 'exited' && <span className={styles.dim}> · ended</span>}
              </button>
              <button
                type="button"
                className={styles.termClose}
                aria-label={`Close ${tab.title} ${i + 1}`}
                onClick={() => closeTerminal(tab.id)}
              >
                ×
              </button>
            </span>
          ))}
        </div>
        <button
          type="button"
          className={styles.termNew}
          aria-label="New terminal"
          data-tip="New terminal in the project folder"
          onClick={() => openTerminal(projectId, cwd, banner ?? undefined)}
        >
          +
        </button>
      </div>
      {tabs.length === 0 ? (
        <div className={styles.note}>No terminal open.</div>
      ) : (
        <div ref={host} className={styles.terminalHost} data-testid="terminal" data-tab={active} />
      )}
    </div>
  );
}

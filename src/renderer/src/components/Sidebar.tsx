import { useState, type KeyboardEvent } from 'react';
import { isBusy } from '../conversation/busy';
import { sendToEngine } from '../engine-link';
import { comboLabel, currentPlatform, keymapFor } from '../keymap';
import { MAX_TITLE_LENGTH } from '../../../shared/ports/protocol';
import { panelOpen, projectForMainPage, shownProjects, useApp, useCopyLine } from '../state';
import { openFolder } from '../workspace/actions';
import { sidebarGroups, type SessionNode, type SidebarGroups } from '../workspace/session-tree';
import type { Project, SessionInfo } from '../../../shared/workspace';
import { Spills } from '../effects/Spills';
import { gagged, usePranks } from '../pranks/bartender';
import { useFlavor, useProjectName, useSmallCopy, useTitleSuffix } from '../pranks/display';
import { OpenSign } from './Decor';
import { ConfirmDialog } from './Dialog';
import { useMakeProjectItem } from './ProjectDialog';
import { Icon } from './Icon';
import { Menu, type MenuHeading, type MenuItem } from './Menu';
import bar from '../bar/bar.module.css';
import { Bottle } from '../bar/Bottle';
import { BAR_STATE_LABELS, type BarState, type BarView } from '../../../shared/bar';
import styles from './app.module.css';
import ui from './workspace.module.css';
import { APP_NAME } from '../../../shared/brand';

/** The name's Ö stands out in the wordmark. */
const [beforeAccent, afterAccent] = APP_NAME.split('Ö');

/** Projects and their sessions: forks under their source, search, and each session's actions. */
export function Sidebar() {
  const projects = useApp((s) => s.projects);
  const sessions = useApp((s) => s.sessions);
  const search = useApp((s) => s.search);
  const setSearch = useApp((s) => s.setSearch);
  const showMain = useApp((s) => s.showMain);
  const theme = useApp((s) => s.settings.theme);
  const noProjects = useSmallCopy('empty-projects', undefined);
  const hallOfShame = useCopyLine('titles', 'hall-of-shame') || 'Hall of Shame';
  const complaints = useCopyLine('small-copy', 'complaint-button') || 'Complaints';
  const open = shownProjects(projects);
  const leftOpen = useApp((s) => panelOpen(s, 'left'));

  return (
    <nav className={styles.sidebar} aria-label="Projects and sessions" hidden={!leftOpen}>
      <Spills />
      <div className={styles.brand}>
        <Bottle height={34} className={styles.brandBottle} />
        <span className={styles.brandName} data-testid="wordmark">
          {beforeAccent}
          <em>Ö</em>
          {afterAccent}
          {theme === 'enterprise' && (
            <>
              {' '}
              <small className={styles.brandEdition}>Enterprise</small>
            </>
          )}
        </span>
      </div>
      <NewSessionButton />
      <div className={ui.searchWrap}>
        <input
          type="search"
          className={ui.search}
          placeholder="Search sessions…"
          aria-label="Search sessions"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return;
            e.preventDefault();
            e.stopPropagation();
            setSearch('');
            e.currentTarget.blur();
          }}
        />
      </div>
      <div className={styles.projects}>
        <ProjectsHeading />
        {open.length === 0 && noProjects !== null && (
          <p className={ui.emptyNote} data-testid="no-projects">
            {noProjects}
          </p>
        )}
        {open.map((project) => (
          <ProjectSection
            key={project.id}
            project={project}
            sessions={sessions.filter((s) => s.projectId === project.id)}
            search={search}
          />
        ))}
        <NoProjectSection search={search} />
      </div>
      <OpenSign />
      <div className={styles.footer}>
        <button
          type="button"
          className={styles.footerLink}
          data-prank="gag"
          onClick={() => gagged(() => showMain('settings'))}
        >
          <Icon name="settings" /> Settings
        </button>
        <button
          type="button"
          className={styles.footerLink}
          data-prank="gag"
          onClick={() => gagged(() => usePranks.setState({ hallOfShame: true }))}
        >
          {hallOfShame}
        </button>
        <button
          type="button"
          className={styles.footerLink}
          onClick={() => usePranks.setState({ complaint: true })}
        >
          {complaints}
        </button>
      </div>
    </nav>
  );
}

/** Leads to the main page with the project on screen picked there, as its shortcut does. */
function NewSessionButton() {
  const project = useApp(projectForMainPage);
  const openMainPage = useApp((s) => s.openMainPage);
  const overrides = useApp((s) => s.settings.keymap);
  return (
    <button
      type="button"
      className={styles.newSession}
      data-tip={project === undefined ? 'Without a project' : `In ${project.name}`}
      data-prank="gag"
      onClick={() => gagged(openMainPage)}
    >
      <Icon name="plus" />
      New session
      <kbd aria-hidden="true">
        {comboLabel(keymapFor(overrides)['new-session'], currentPlatform())}
      </kbd>
    </button>
  );
}

/** The heading over the projects, with the menu that adds one: new, from a folder, or a recent one. */
function ProjectsHeading() {
  const projects = useApp((s) => s.projects);
  const startNaming = useApp((s) => s.startNaming);
  const openProject = useApp((s) => s.openProject);
  const recent = projects.filter((p) => p.removed && p.kind === 'folder');
  const items: (MenuItem | MenuHeading)[] = [
    { label: 'New project…', gag: true, onSelect: () => startNaming(null) },
    { label: 'Open a folder…', gag: true, onSelect: () => void openFolder() },
  ];
  if (recent.length > 0) {
    items.push({ heading: 'Recent' });
    for (const { name, path } of recent) {
      items.push({
        label: name,
        tip: path,
        onSelect: () => openProject(path),
      });
    }
  }
  return (
    <div className={styles.projectsHeading}>
      <h2>Projects</h2>
      <Menu label="Add a project" items={items} buttonClassName={styles.quietButton}>
        <Icon name="plus" size={14} />
      </Menu>
    </div>
  );
}

/** The sessions started without a project, under a heading whose + starts another. */
function NoProjectSection({ search }: { search: string }) {
  const projects = useApp((s) => s.projects);
  const sessions = useApp((s) => s.sessions);
  const newSession = useApp((s) => s.newSession);
  const loose = new Set(projects.filter((p) => p.kind === 'loose').map((p) => p.id));
  const groups = sidebarGroups(
    sessions.filter((s) => loose.has(s.projectId)),
    search,
  );
  if (search.trim().length > 0 && groups.tree.length === 0) return null;
  return (
    <section aria-label="No project" className={styles.noProject}>
      <div className={styles.projectsHeading}>
        <h2>No project</h2>
        <button
          type="button"
          className={styles.quietButton}
          aria-label="New session without a project"
          data-prank="gag"
          onClick={() => gagged(() => newSession(null))}
        >
          <Icon name="plus" size={14} />
        </button>
      </div>
      <SessionLists groups={groups} place="without a project" />
    </section>
  );
}

function ProjectSection({
  project,
  sessions,
  search,
}: {
  project: Project;
  sessions: SessionInfo[];
  search: string;
}) {
  const newSession = useApp((s) => s.newSession);
  const shownName = useProjectName(project);
  const noSessions = useSmallCopy('empty-sessions', project.id);
  const groups = sidebarGroups(sessions, search);
  const empty = groups.tree.length + groups.archived.length + groups.readOnly.length === 0;
  if (search.trim().length > 0 && empty) return null;
  return (
    <section aria-label={project.name}>
      <div
        className={styles.projectRow}
        data-tip={shownName === project.name ? project.path : `${project.name} · ${project.path}`}
      >
        <span className={styles.projectName} data-testid="project-name">
          {shownName}
        </span>
        <button
          type="button"
          className={styles.quietButton}
          aria-label={`New session in ${project.name}`}
          data-prank="gag"
          onClick={() => gagged(() => newSession(project.id))}
        >
          <Icon name="plus" size={14} />
        </button>
        <Menu
          label="Project actions"
          items={[
            // In a sober folder both are settled, by the list in Settings.
            ...(project.inSoberFolder
              ? []
              : [
                  {
                    label: project.designatedDriver
                      ? 'New sessions drink (designated driver off)'
                      : 'New sessions start as the designated driver',
                    onSelect: () =>
                      sendToEngine({
                        type: 'set-project-designated-driver',
                        projectId: project.id,
                        on: !project.designatedDriver,
                      }),
                  },
                  {
                    label: project.pranksHeld
                      ? 'Let the pranks back in'
                      : 'Hold pranks in this project',
                    onSelect: () =>
                      sendToEngine({
                        type: 'set-project-pranks-held',
                        projectId: project.id,
                        held: !project.pranksHeld,
                      }),
                  },
                ]),
            ...(project.roastName !== null && shownName !== project.name
              ? [
                  {
                    label: `Restore name (${project.name})`,
                    gag: true,
                    onSelect: () => sendToEngine({ type: 'restore-name', projectId: project.id }),
                  },
                ]
              : []),
            {
              label: 'Remove from sidebar',
              onSelect: () => sendToEngine({ type: 'remove-project', projectId: project.id }),
            },
          ]}
        />
      </div>
      {empty && search.trim().length === 0 && noSessions !== null && (
        <p className={ui.emptyNote}>{noSessions}</p>
      )}
      <SessionLists groups={groups} place={`in ${project.name}`} />
    </section>
  );
}

/** A group's sessions as a tree, then the archived ones and the ones from elsewhere, folded. */
function SessionLists({ groups, place }: { groups: SidebarGroups; place: string }) {
  const folded = [
    { title: 'Archived', label: 'Archived sessions', sessions: groups.archived },
    { title: 'Started elsewhere', label: 'Sessions started elsewhere', sessions: groups.readOnly },
  ].filter(({ sessions }) => sessions.length > 0);
  return (
    <>
      <ul className={ui.tree} aria-label={`Sessions ${place}`}>
        {groups.tree.map((node) => (
          <SessionBranch key={node.session.id} node={node} depth={0} />
        ))}
      </ul>
      {folded.map(({ title, label, sessions }) => (
        <details key={title} className={ui.group}>
          <summary>
            {title} ({sessions.length})
          </summary>
          <ul className={ui.tree} aria-label={`${label} ${place}`}>
            {sessions.map((session) => (
              <SessionBranch key={session.id} node={{ session, children: [] }} depth={0} />
            ))}
          </ul>
        </details>
      ))}
    </>
  );
}

function SessionBranch({ node, depth }: { node: SessionNode; depth: number }) {
  return (
    <>
      <SessionRow session={node.session} depth={depth} />
      {node.children.map((child) => (
        <SessionBranch key={child.session.id} node={child} depth={depth + 1} />
      ))}
    </>
  );
}

function SessionRow({ session, depth }: { session: SessionInfo; depth: number }) {
  const selected = useApp((s) => s.selectedSessionId === session.id && s.main === 'session');
  const busy = useApp((s) => {
    const view = s.views[session.id];
    return isBusy(view) || view?.waitingForSlot === true;
  });
  const selectSession = useApp((s) => s.selectSession);
  const makeProject = useMakeProjectItem(session);
  const barChip = tabChip(useApp((s) => s.bars[session.id]));
  const suffix = useTitleSuffix(session);
  const flavorArchive = useFlavor('archive-session', session.projectId, session.id);
  const flavorDelete = useFlavor('delete-session', session.projectId, session.id);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const rename = (title: string) => {
    setRenaming(false);
    const trimmed = title.trim();
    if (trimmed && trimmed !== session.title) {
      sendToEngine({ type: 'rename-session', sessionId: session.id, title: trimmed });
    }
  };
  const onRenameKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') rename(event.currentTarget.value);
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setRenaming(false);
    }
  };

  const note = session.expired ? 'expired' : session.readOnly ? 'read-only' : null;
  return (
    <li
      className={`${ui.row} ${selected ? ui.rowSelected : ''}`}
      style={{ paddingLeft: `${String(14 + depth * 14)}px` }}
      data-testid="session-row"
      data-session-id={session.id}
    >
      {renaming ? (
        <input
          className={ui.renameInput}
          aria-label={`New name for ${session.title}`}
          defaultValue={session.title}
          maxLength={MAX_TITLE_LENGTH}
          autoFocus
          onBlur={(e) => rename(e.currentTarget.value)}
          onKeyDown={onRenameKey}
        />
      ) : (
        <button
          type="button"
          className={`${ui.rowButton} ${session.expired ? ui.rowExpired : ''}`}
          aria-current={selected ? 'page' : undefined}
          data-tip={session.title}
          onClick={() => selectSession(session.id)}
        >
          {depth > 0 && <span className={ui.forkMark}>↳ </span>}
          <span className={ui.rowTitle}>
            {session.title}
            {suffix !== null && ` ${suffix}`}
          </span>
          {busy && <span className={ui.busyDot} aria-label="working" />}
          {barChip !== null && (
            <span className={bar.chip} data-testid="session-bar" data-tip={barChip.title}>
              <Bottle state={barChip.state} height={18} />
              {barChip.text}
            </span>
          )}
          {note !== null && <span className={ui.rowNote}>{note}</span>}
        </button>
      )}
      <Menu
        className={ui.rowMenu}
        label="More actions"
        items={[
          { label: 'Rename', onSelect: () => setRenaming(true) },
          ...makeProject,
          {
            label: session.archived ? 'Unarchive' : 'Archive',
            onSelect: () =>
              session.archived
                ? sendToEngine({ type: 'archive-session', sessionId: session.id, archived: false })
                : setConfirmArchive(true),
          },
          { label: `Delete from ${APP_NAME}`, onSelect: () => setConfirmRemove(true) },
        ]}
      />
      {confirmRemove && (
        <ConfirmDialog
          title={`Delete this session from ${APP_NAME}?`}
          confirmLabel={`Delete from ${APP_NAME}`}
          flavor={flavorDelete}
          danger
          onCancel={() => setConfirmRemove(false)}
          onConfirm={() => {
            setConfirmRemove(false);
            sendToEngine({ type: 'delete-session', sessionId: session.id });
          }}
        >
          <p>
            “{session.title}” leaves {APP_NAME}’s list for good. Claude Code keeps its own
            transcript of the conversation; nothing on disk is deleted.
          </p>
        </ConfirmDialog>
      )}
      {confirmArchive && (
        <ConfirmDialog
          title="Archive this session?"
          confirmLabel="Archive"
          flavor={flavorArchive}
          onCancel={() => setConfirmArchive(false)}
          onConfirm={() => {
            setConfirmArchive(false);
            sendToEngine({ type: 'archive-session', sessionId: session.id, archived: true });
          }}
        >
          <p>“{session.title}” moves under Archived. Unarchive brings it back.</p>
        </ConfirmDialog>
      )}
    </li>
  );
}

/** The bar tab in a sidebar row, beside his bottle: DD, asleep, or the shots in him. */
function tabChip(
  view: BarView | undefined,
): { state: BarState; text: string; title: string } | null {
  if (view === undefined) return null;
  const { state, level } = view;
  const title = BAR_STATE_LABELS[state];
  if (view.designatedDriver) return { state, text: 'DD', title };
  if (view.asleepUntil !== null || view.passingOut)
    return { state, text: `💤 ${String(level)}`, title };
  if (level === 0) return null;
  return { state, text: String(level), title };
}

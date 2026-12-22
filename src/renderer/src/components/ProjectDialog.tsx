import { useRef, useState } from 'react';
import { sendToEngine } from '../engine-link';
import { useApp } from '../state';
import { MAX_PROJECT_NAME_LENGTH } from '../../../shared/ports/protocol';
import {
  hasLetterOrNumber,
  UNUSABLE_NAME,
  type Project,
  type ProjectPreview,
  type SessionInfo,
} from '../../../shared/workspace';
import { Dialog } from './Dialog';
import type { MenuItem } from './Menu';
import app from './app.module.css';
import ui from './workspace.module.css';

/** Names a new project and says where its folder goes, or names the one behind a session. */
export function ProjectDialog() {
  const naming = useApp((s) => s.naming);
  const close = useApp((s) => s.closeNaming);
  const createProject = useApp((s) => s.createProject);
  const [name, setName] = useState('');
  // The new project's session takes the cursor. Until it is there, what is typed must not land in
  // the session that was open before.
  const creates = useRef(false);
  if (naming === null) return null;

  const { make, preview } = naming;
  const title = make ? 'Make this a project' : 'New project';
  const usable = hasLetterOrNumber(name);
  const done = () => {
    setName('');
    close();
  };
  const cancel = () => {
    creates.current = false;
    done();
  };
  const submit = () => {
    if (!usable) return;
    creates.current = make === null;
    if (make) sendToEngine({ type: 'make-project', projectId: make.id, name });
    else createProject(name);
    done();
  };
  return (
    <Dialog label={title} onCancel={cancel} leadsOn={creates}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <h2 className={ui.nameTitle}>{title}</h2>
        <label className={ui.nameField}>
          <span>Name</span>
          <input
            type="text"
            value={name}
            maxLength={MAX_PROJECT_NAME_LENGTH}
            aria-describedby="project-place"
            onChange={(e) => {
              setName(e.target.value);
              if (!make) sendToEngine({ type: 'preview-project', name: e.target.value });
            }}
          />
        </label>
        <p id="project-place" className={ui.namePlace} role="status">
          {name.trim() !== '' && !usable ? UNUSABLE_NAME : placeLine(name, make, preview)}
        </p>
        <div className={ui.dialogActions}>
          <button type="button" className={app.button} onClick={cancel}>
            Cancel
          </button>
          <button type="submit" className={`${app.button} ${app.primary}`} disabled={!usable}>
            {make ? 'Make it a project' : 'Create'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/** Where the project's folder is, or will be. */
function placeLine(name: string, make: Project | null, preview: ProjectPreview | null): string {
  if (make) return `Stays in ${make.path}`;
  if (name.trim() === '' || preview === null || preview.folder === null) return '';
  return preview.taken
    ? `That name's taken, so this one goes in ${preview.folder}.`
    : `Goes in ${preview.folder}`;
}

/** What the menus of a session without a project offer for it; nothing for one that has one. */
export function useMakeProjectItem(session: SessionInfo): MenuItem[] {
  const project = useApp((s) => s.projects.find((p) => p.id === session.projectId));
  const startNaming = useApp((s) => s.startNaming);
  if (project?.kind !== 'loose') return [];
  return [{ label: 'Make this a project…', onSelect: () => startNaming(project) }];
}

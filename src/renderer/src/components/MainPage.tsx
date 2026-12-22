import { useEffect } from 'react';
import { currentPlatform, sendHint } from '../keymap';
import { shownProjects, useApp } from '../state';
import { useCatalog } from '../workspace/catalog';
import type { CommandOption } from '../../../shared/workspace';
import { Wall } from './Decor';
import { Icon } from './Icon';
import styles from './main-page.module.css';
import { Menu } from './Menu';
import { MessageBox } from './MessageBox';
import { PlanUse } from './PlanUse';

const NO_COMMANDS: CommandOption[] = [];

/**
 * What the app opens on: a box whose first message starts a session, in the project picked under
 * it or without one. Until that message goes, nothing is made for it.
 */
export function MainPage() {
  const { text, images, projectId } = useApp((s) => s.page);
  const sent = useApp((s) => s.starting !== null);
  const tagline = useApp((s) => s.copy.tagline);
  const keymapOverrides = useApp((s) => s.settings.keymap);
  const setText = useApp((s) => s.setPageText);
  const setImages = useApp((s) => s.setPageImages);
  const send = useApp((s) => s.sendFirstMessage);
  const wantCursor = useApp((s) => s.wantCursor);
  // To list them Claude Code starts in the folder, and with it what the folder's own settings name
  // (hooks, MCP servers): not for a folder only opened or picked, so once a command is being typed.
  const commands = useCatalog(text.startsWith('/') ? projectId : null)?.commands ?? NO_COMMANDS;

  useEffect(() => wantCursor(true), [wantCursor]);

  return (
    <div className={styles.page} data-testid="main-page">
      <div className={styles.over}>
        <Wall over />
      </div>
      <div className={styles.chat}>
        <h1 className={styles.title}>Pull up a stool</h1>
        {tagline !== '' && (
          <p className={styles.tagline} data-testid="tagline">
            {tagline}
          </p>
        )}
        <MessageBox
          className={styles.box}
          text={text}
          images={images}
          onText={setText}
          onImages={setImages}
          onSend={send}
          projectId={projectId}
          commands={commands}
          locked={sent}
          below={
            <div className={styles.under}>
              <ProjectPicker disabled={sent} />
              <span>{sendHint(keymapOverrides, currentPlatform(), projectId !== null)}</span>
              <PlanUse className={styles.planUse} />
            </div>
          }
        />
      </div>
    </div>
  );
}

/** Which project the message is for: none, or one the left panel lists, by its real name. */
function ProjectPicker({ disabled }: { disabled: boolean }) {
  const projects = useApp((s) => s.projects);
  const pickedId = useApp((s) => s.page.projectId);
  const pickProject = useApp((s) => s.pickProject);
  const wantCursor = useApp((s) => s.wantCursor);
  const shown = shownProjects(projects);
  const name = shown.find((p) => p.id === pickedId)?.name ?? 'No project';
  const pick = (projectId: string | null) => () => {
    pickProject(projectId);
    wantCursor(true);
  };
  return (
    <Menu
      label={`Project: ${name}`}
      align="start"
      disabled={disabled}
      className={styles.picker}
      buttonClassName={styles.pickerButton}
      items={[
        { label: 'No project', checked: pickedId === null, onSelect: pick(null) },
        ...shown.map((project) => ({
          label: project.name,
          tip: project.path,
          checked: project.id === pickedId,
          onSelect: pick(project.id),
        })),
      ]}
    >
      <Icon name="files" size={14} />
      <span className={styles.pickerName}>{name}</span>
      <span aria-hidden="true">▾</span>
    </Menu>
  );
}

import { watch as watchFolder } from 'node:fs';
import type { Store } from '../store/store';
import { readChanges, readFileDiff, revertFile } from './changes';
import { readProjectFile } from './project-files';
import type { EngineMessage, RendererCommand } from '../../shared/ports/protocol';
import type { ChangesState } from '../../shared/panes';
import type { Project } from '../../shared/workspace';

/** Watches a folder and everything under it; `onChange` hears that something changed. */
export type Watch = (dir: string, onChange: () => void) => { close(): void };

const PANE_COMMANDS = ['watch-changes', 'request-diff', 'revert-file', 'read-file'] as const;
export type PaneCommand = Extract<RendererCommand, { type: (typeof PANE_COMMANDS)[number] }>;

export function isPaneCommand(command: RendererCommand): command is PaneCommand {
  return (PANE_COMMANDS as readonly string[]).includes(command.type);
}

/** How long a burst of file changes settles before the changes are read again. */
const DEBOUNCE_MS = 250;

/**
 * One window's Changes and Files panes: the project whose changes it shows, kept current from
 * a watcher on the project folder and from Claude's file-changing tools, and the diffs, reverts
 * and file reads it asks for. Each window has its own; closing the window stops its watcher.
 */
export class Panes {
  private watched: { project: Project; stop: () => void } | null = null;
  private timer: NodeJS.Timeout | null = null;
  /** A read is running; another was asked for meanwhile and runs after it. */
  private reading: Promise<void> | null = null;
  private readAgain = false;
  private disposed = false;

  constructor(
    private readonly projects: Pick<Store, 'getProject'>,
    private readonly reply: (message: EngineMessage) => void,
    private readonly options: { debounceMs?: number; watch?: Watch } = {},
  ) {}

  async handle(command: PaneCommand): Promise<void> {
    switch (command.type) {
      case 'watch-changes':
        return this.watch(command.projectId);
      case 'request-diff': {
        const project = this.project(command.projectId);
        const diff = await readFileDiff(project.path, {
          path: command.path,
          ...(command.previousPath !== undefined && { previousPath: command.previousPath }),
        });
        this.reply({ type: 'file-diff', projectId: project.id, path: command.path, diff });
        return;
      }
      case 'revert-file': {
        const project = this.project(command.projectId);
        await revertFile(project.path, command.path);
        if (this.watched?.project.id === project.id) await this.refreshNow();
        return;
      }
      case 'read-file': {
        const project = this.project(command.projectId);
        const content = await readProjectFile(project.path, command.path);
        this.reply({ type: 'file-content', projectId: project.id, path: command.path, content });
        return;
      }
    }
  }

  /** Claude may have changed files in a project folder: read its changes again if it is watched. */
  filesTouched(projectPath: string): void {
    if (this.watched?.project.path === projectPath) this.schedule();
  }

  dispose(): void {
    this.disposed = true;
    this.stopWatching();
  }

  private async watch(projectId: string | null): Promise<void> {
    this.stopWatching();
    if (projectId === null) return;
    const project = this.project(projectId);
    const watch = this.options.watch ?? watchRecursively;
    const watcher = watch(project.path, () => this.schedule());
    this.watched = { project, stop: () => watcher.close() };
    await this.refreshNow();
  }

  private stopWatching(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.watched?.stop();
    this.watched = null;
  }

  private schedule(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.refreshNow();
    }, this.options.debounceMs ?? DEBOUNCE_MS);
  }

  /**
   * Reads the watched project's changes and sends them, even when they read as before: a file's
   * content can change while its line counts stay the same, and a folder outside git has no
   * changes to list at all, yet the window's diff, file list and open file must be read again.
   */
  private async refreshNow(): Promise<void> {
    if (this.reading) {
      this.readAgain = true;
      return this.reading;
    }
    this.reading = (async () => {
      do {
        this.readAgain = false;
        const watched = this.watched;
        if (watched === null || this.disposed) return;
        const changes: ChangesState = await readChanges(watched.project.path);
        if (this.watched !== watched || this.disposed) continue;
        this.reply({ type: 'changes', projectId: watched.project.id, changes });
      } while (this.readAgain);
    })().finally(() => {
      this.reading = null;
    });
    return this.reading;
  }

  private project(projectId: string): Project {
    const project = this.projects.getProject(projectId);
    if (!project) throw new Error('That project is no longer open.');
    return project;
  }
}

/**
 * Node's recursive folder watcher. A folder it can't watch (too many files for the system's
 * limit, or gone) is left unwatched: Claude's own changes still refresh the pane.
 */
const watchRecursively: Watch = (dir, onChange) => {
  try {
    const watcher = watchFolder(dir, { recursive: true }, () => onChange());
    watcher.on('error', () => watcher.close());
    return watcher;
  } catch {
    return { close: () => undefined };
  }
};

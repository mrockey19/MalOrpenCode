/**
 * What the Changes and Files panes show: a project's uncommitted changes as git reports them,
 * one file's diff against the last commit, and a project file read for the viewer.
 */

export const CHANGE_KINDS = [
  'modified',
  'added',
  'deleted',
  'renamed',
  'copied',
  'type-changed',
  'untracked',
  'conflicted',
] as const;
export type ChangeKind = (typeof CHANGE_KINDS)[number];

export interface ChangedFile {
  /** Relative to the project folder. */
  path: string;
  /** Where a renamed or copied file came from. */
  previousPath?: string;
  kind: ChangeKind;
  /** Whether some of its change is staged. */
  staged: boolean;
  /** The last commit has this file, so Revert can put it back as it was there. */
  revertible: boolean;
  /** Lines added and removed against the last commit; null when git can't count them (binary). */
  added: number | null;
  removed: number | null;
}

export type ChangesState =
  | {
      kind: 'git';
      /** Null when HEAD is detached. */
      branch: string | null;
      files: ChangedFile[];
      /** More files changed than the pane lists. */
      truncated: boolean;
    }
  | { kind: 'not-git' }
  | { kind: 'error'; message: string };

/** One hunk of a structured patch: its lines start with ' ', '-', '+' or '\'. */
export interface DiffHunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: string[];
}

export type FileDiff =
  { kind: 'text'; hunks: DiffHunk[] } | { kind: 'binary' } | { kind: 'too-large' };

export type FileContent =
  | { kind: 'text'; text: string }
  | { kind: 'binary' }
  | { kind: 'too-large'; bytes: number }
  | { kind: 'missing' };

/** The largest file the diff and the viewer show, in bytes. */
export const MAX_VIEWED_BYTES = 1024 * 1024;
/** The same limit as the panes say it. */
export const MAX_VIEWED_SIZE = `${String(MAX_VIEWED_BYTES / (1024 * 1024))} MB`;

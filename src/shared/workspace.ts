import type { EffortLevel, PermissionMode } from './transcript';

/**
 * A folder is a project the user opened or made. A loose one stands behind a session started
 * without a project: it only holds that session's folder, and is never shown as a project.
 */
export const PROJECT_KINDS = ['folder', 'loose'] as const;
export type ProjectKind = (typeof PROJECT_KINDS)[number];

/** A folder MalÖrpenCode has sessions in. */
export interface Project {
  id: string;
  kind: ProjectKind;
  path: string;
  name: string;
  openedAt: number;
  /** Taken off the sidebar; it stays among the recent folders and opens again with its sessions. */
  removed: boolean;
  /** In one of the settings' sober folders, which settles the next one and `pranksHeld`. */
  inSoberFolder: boolean;
  /** Its new sessions start with the designated driver on. */
  designatedDriver: boolean;
  /** The Bartender's name for it, shown in place of the real one; the folder never changes. */
  roastName: string | null;
  /** When it was last given a roast name, so it isn't renamed again too soon. */
  roastNamedAt: number | null;
  /** No pranks or flavor lines here. */
  pranksHeld: boolean;
}

/** Whether a new project can go by this name: its folder is named for it. */
export function hasLetterOrNumber(name: string): boolean {
  return /[\p{L}\p{N}]/u.test(name);
}

export const UNUSABLE_NAME = 'Give it at least one letter or number.';

/** Which folder a new project of this name would get; null when the name can't be used. */
export interface ProjectPreview {
  folder: string | null;
  /** The folder the name goes by was taken, so this is the next one free. */
  taken: boolean;
}

/** A Claude Code session MalÖrpenCode knows about. The id is Claude Code's own session id. */
export interface SessionInfo {
  id: string;
  projectId: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  permissionMode: PermissionMode;
  /** Null: Claude Code's default model. */
  model: string | null;
  /** Null: the model's default effort. */
  effort: EffortLevel | null;
  /** The session this one was forked from. */
  parentId: string | null;
  archived: boolean;
  /** Started outside MalÖrpenCode: its transcript can be read, never written. */
  readOnly: boolean;
  /** Claude Code has deleted its transcript (it keeps them 30 days by default). */
  expired: boolean;
  /** Whether Claude Code has a transcript for it yet. */
  started: boolean;
  /** The estimated cost of the session so far, as its latest turn reported it. */
  costTotalUsd: number;
  /** A joke the Bartender tacked onto its made-up title, shown after it; never part of it. */
  titleSuffix: string | null;
}

/** Whether Claude Code is signed in, as its own binary reports it. */
export interface SignIn {
  /** Unknown: the check itself failed, which says nothing about the sign-in. */
  state: 'checking' | 'signed-in' | 'signed-out' | 'unknown';
  /** The command that signs Claude Code in, shown when it may be needed. */
  command: string;
  /** The Claude plan signed in with, as Claude Code names it ("max"), when it does. */
  plan?: string;
  /** Why the check failed. */
  detail?: string;
}

export const SIGN_IN_COMMAND = 'claude auth login';

/** A model Claude Code offers, with the effort levels it takes. */
export interface ModelOption {
  value: string;
  displayName: string;
  description: string;
  efforts: EffortLevel[];
}

/** A slash command or skill Claude Code offers. */
export interface CommandOption {
  name: string;
  description: string;
  argumentHint: string;
}

/** What Claude Code offers in a project: its models, slash commands and skills. */
export interface Catalog {
  models: ModelOption[];
  commands: CommandOption[];
}

/** What rewinding files to a message did, or would do in a dry run. */
export interface RewindResult {
  canRewind: boolean;
  error?: string;
  filesChanged: string[];
  insertions: number;
  deletions: number;
}

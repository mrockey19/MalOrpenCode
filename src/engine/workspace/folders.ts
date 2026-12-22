import { lstatSync, mkdirSync, rmdirSync } from 'node:fs';
import { join, sep } from 'node:path';
import { APP_FILE_NAME } from '../../shared/brand';
import type { Settings } from '../../shared/settings';
import { hasLetterOrNumber, UNUSABLE_NAME, type ProjectPreview } from '../../shared/workspace';
import { dayKey } from '../bar/pranks';
import { isWithin, realPath } from '../within';

/**
 * The folders MalÖrpenCode makes in the user's home: one for each new project, and a dated one for
 * each session started without a project. What is in them is the user's, so the only one ever
 * removed is an empty one.
 */

/** Where the folders of sessions without a project go, under the app's folder in the home folder. */
const NAPKINS = 'Napkins';
/** Leaves room in the 255 bytes a file name may take for the number a taken name gets. */
const MAX_FOLDER_BYTES = 240;

export interface FoldersOptions {
  home: string;
  settings: () => Pick<Settings, 'projectsFolder' | 'soberFolders'>;
  /** Whether a project is, or ever was, at this path: a new one there would bring it back. */
  hasProject: (path: string) => boolean;
}

export class Folders {
  private readonly home: string;
  /** Whether each path asked about is in a sober folder, until the settings change. */
  private sober = new Map<string, boolean>();

  constructor(private readonly options: FoldersOptions) {
    this.home = realPath(options.home);
  }

  preview(name: string): ProjectPreview {
    const wanted = folderName(name);
    if (wanted === null) return { folder: null, taken: false };
    const parent = this.projectsFolder();
    const free = firstOf(parent, wanted, (path) => !this.hasProject(path) && !exists(path));
    return { folder: this.shorten(free), taken: free !== join(parent, wanted) };
  }

  /** Makes the folder a new project's name goes by, or the next one free. */
  makeForProject(name: string): string {
    const wanted = folderName(name);
    if (wanted === null) throw new Error(UNUSABLE_NAME);
    return this.make(this.projectsFolder(), wanted);
  }

  /** Makes a folder for a session without a project, named for the day. */
  makeLoose(): string {
    const parent = realPath(join(this.home, APP_FILE_NAME, NAPKINS));
    return this.make(parent, dayKey(Date.now()));
  }

  /** Makes a folder again that has gone missing. */
  restore(path: string): void {
    mkdirSync(path, { recursive: true });
  }

  /** Removes a folder with nothing at all in it; any other stays as it is. */
  removeIfEmpty(path: string): void {
    try {
      rmdirSync(path);
    } catch {
      // Something is in it, or it is gone already.
    }
  }

  /** Whether a path is in one of the folders the settings name as sober, or is one. */
  isSober(path: string): boolean {
    let sober = this.sober.get(path);
    if (sober === undefined) {
      sober = this.options.settings().soberFolders.some((f) => isWithin(path, this.expand(f)));
      this.sober.set(path, sober);
    }
    return sober;
  }

  settingsChanged(): void {
    this.sober = new Map();
  }

  /** A path as the settings keep it and the window shows it: ~ for the home folder. */
  shorten(path: string): string {
    if (path === this.home) return '~';
    return path.startsWith(this.home + sep) ? `~${path.slice(this.home.length)}` : path;
  }

  private expand(path: string): string {
    return path === '~' || path.startsWith('~/') ? join(this.home, path.slice(1)) : path;
  }

  private projectsFolder(): string {
    return realPath(this.expand(this.options.settings().projectsFolder));
  }

  private hasProject(path: string): boolean {
    return this.options.hasProject(path);
  }

  /** Makes the first folder that name can have, and never uses one that is already there. */
  private make(parent: string, name: string): string {
    try {
      mkdirSync(parent, { recursive: true });
      return firstOf(parent, name, (path) => !this.hasProject(path) && makeNew(path));
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      throw new Error(`Couldn't make a folder in ${this.shorten(parent)}: ${why}`, {
        cause: error,
      });
    }
  }
}

/**
 * The folder name a project's name goes by: spaces become hyphens, and what a path or Finder
 * would read as something else goes. Null when no letter or number is left.
 */
export function folderName(name: string): string | null {
  const folder = name
    .normalize('NFC')
    .replace(/\p{Cc}/gu, (control) => (/\s/.test(control) ? ' ' : ''))
    .replace(/[/:]/g, '')
    .replace(/^[.\s]+/, '')
    .trim()
    .replace(/\s+/g, '-');
  return hasLetterOrNumber(folder) ? shortEnough(folder) : null;
}

function shortEnough(folder: string): string {
  let short = '';
  for (const char of folder) {
    if (Buffer.byteLength(short + char) > MAX_FOLDER_BYTES) break;
    short += char;
  }
  return short;
}

/** The first of name, name-2, name-3 and so on in a folder that `take` takes. */
function firstOf(parent: string, name: string, take: (path: string) => boolean): string {
  for (let n = 1; ; n++) {
    const path = join(parent, n === 1 ? name : `${name}-${String(n)}`);
    if (take(path)) return path;
  }
}

/** Makes a folder; false when something of that name is there already. */
function makeNew(path: string): boolean {
  try {
    mkdirSync(path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw error;
  }
}

function exists(path: string): boolean {
  try {
    return lstatSync(path, { throwIfNoEntry: false }) !== undefined;
  } catch {
    // A folder that can't be looked in: making one there says why.
    return false;
  }
}

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  DEFAULT_SETTINGS,
  folderSchema,
  KEYMAP_ACTIONS,
  MAX_SOBER_FOLDERS,
  settingsSchema,
  type Settings,
  type SettingsPatch,
} from '../../shared/settings';
import { APP_NAME } from '../../shared/brand';

/** Where the workspace reads and changes the user's settings. */
export interface SettingsStore {
  get(): Settings;
  update(patch: SettingsPatch): Settings;
  /** What was wrong with the stored settings, for the user to hear once a window connects. */
  readonly warning?: string | undefined;
}

/** Settings kept in memory only, for tests and checks. */
export function memorySettings(initial: Partial<Settings> = {}): SettingsStore {
  let settings: Settings = { ...DEFAULT_SETTINGS, ...initial };
  return {
    get: () => settings,
    update: (patch) => (settings = { ...settings, ...patch }),
  };
}

type Raw = Record<string, unknown>;

/**
 * settings.json beside the database. A field the file gets wrong (by hand, say) falls back to
 * its default, a bad shortcut or sober folder drops only itself, and `warning` says which. Saving
 * a change keeps the keys MalÖrpenCode doesn't know; a file it couldn't read at all is kept beside
 * the new one.
 */
export class SettingsFile implements SettingsStore {
  private constructor(
    private readonly path: string,
    private settings: Settings,
    /** The file as it was read, so a save keeps what this version doesn't know. */
    private raw: Raw,
    private unreadable: boolean,
    readonly warning: string | undefined,
  ) {}

  static open(path: string): SettingsFile {
    if (!existsSync(path)) return new SettingsFile(path, DEFAULT_SETTINGS, {}, false, undefined);
    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(path, 'utf8'));
    } catch {
      return new SettingsFile(
        path,
        DEFAULT_SETTINGS,
        {},
        true,
        `settings.json isn't valid JSON, so ${APP_NAME} is using its default settings. A change saved here keeps the old file as settings.json.unreadable.`,
      );
    }
    const raw: Raw =
      typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
        ? (parsed as Raw)
        : {};
    const settings: Raw = { ...DEFAULT_SETTINGS };
    const ignored: string[] = [];
    for (const [key, field] of Object.entries(settingsSchema.shape)) {
      if (!(key in raw)) continue;
      if (key === 'keymap') {
        settings.keymap = readKeymap(raw.keymap, ignored);
        continue;
      }
      if (key === 'soberFolders') {
        settings.soberFolders = readFolders(raw.soberFolders, ignored);
        continue;
      }
      const result = field.safeParse(raw[key]);
      if (result.success) settings[key] = result.data;
      else ignored.push(key);
    }
    return new SettingsFile(
      path,
      settings as Settings,
      raw,
      false,
      ignored.length > 0
        ? `settings.json has values ${APP_NAME} can't use (${ignored.join(', ')}); it uses the defaults for those.`
        : undefined,
    );
  }

  get(): Settings {
    return this.settings;
  }

  update(patch: SettingsPatch): Settings {
    this.settings = settingsSchema.parse({ ...this.settings, ...patch });
    mkdirSync(dirname(this.path), { recursive: true });
    if (this.unreadable && existsSync(this.path)) {
      renameSync(this.path, `${this.path}.unreadable`);
      this.unreadable = false;
    }
    this.raw = { ...this.raw, ...this.settings };
    const next = `${this.path}.next`;
    writeFileSync(next, `${JSON.stringify(this.raw, null, 2)}\n`);
    renameSync(next, this.path);
    return this.settings;
  }
}

/** The shortcuts that are good; each bad one is named in `ignored` and left out. */
function readKeymap(value: unknown, ignored: string[]): Settings['keymap'] {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    ignored.push('keymap');
    return {};
  }
  const actions = new Set<string>(KEYMAP_ACTIONS);
  const combo = settingsSchema.shape.keymap.valueType;
  const keymap: Raw = {};
  for (const [action, raw] of Object.entries(value)) {
    if (actions.has(action) && combo.safeParse(raw).success) keymap[action] = raw;
    else ignored.push(`keymap.${action}`);
  }
  return keymap;
}

/**
 * The sober folders that are good, up to the most there may be; each other one is named in
 * `ignored` and left out.
 */
function readFolders(value: unknown, ignored: string[]): string[] {
  if (!Array.isArray(value)) {
    ignored.push('soberFolders');
    return [];
  }
  const folders: string[] = [];
  for (const entry of value as unknown[]) {
    const folder = folderSchema.safeParse(entry);
    if (folder.success && folders.length < MAX_SOBER_FOLDERS) folders.push(folder.data);
    else ignored.push(`soberFolders: ${JSON.stringify(entry)}`);
  }
  return folders;
}

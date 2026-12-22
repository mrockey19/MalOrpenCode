import { z } from 'zod';
import { TOLERANCES } from './bar';
import { APP_FILE_NAME, APP_NAME } from './brand';

/**
 * The user's MalÖrpenCode settings, kept in settings.json beside the database. Every field has a
 * default, so a missing or partly broken file still gives working settings.
 */
export const KEYMAP_ACTIONS = [
  'palette',
  'new-session',
  'send',
  'stop',
  'settings',
  'search-sessions',
  'left-panel',
  'right-panel',
] as const;
export type KeymapAction = (typeof KEYMAP_ACTIONS)[number];

/** How often the Bartender pulls a prank: Off still records merit badges. */
export const CHAOS_LEVELS = ['off', 'mild', 'regular', 'unhinged'] as const;
export type ChaosLevel = (typeof CHAOS_LEVELS)[number];

export const CHAOS_LABELS: Record<ChaosLevel, string> = {
  off: 'Off',
  mild: 'Mild',
  regular: 'Regular',
  unhinged: 'Unhinged',
};

/** The app's looks. Each keeps every joke; only the colours and the wordmark change. */
export const THEMES = ['dive-bar', 'back-label', 'enterprise'] as const;
export type Theme = (typeof THEMES)[number];

export const THEME_LABELS: Record<Theme, string> = {
  'dive-bar': 'Dive Bar',
  'back-label': 'Back Label',
  enterprise: `${APP_NAME} Enterprise`,
};

/** The most sober folders the settings hold. */
export const MAX_SOBER_FOLDERS = 100;

/** A folder in the settings: a full path, or one from the home folder on. */
export const folderSchema = z
  .string()
  .max(4_096)
  .regex(/^(\/|~(\/|$))/, 'a folder needs its full path, or one that starts with ~/');

export const settingsSchema = z.object({
  /** How many sessions may run a turn at once; more wait their turn. */
  maxWorkingSessions: z.number().int().min(1).max(10),
  /** How long a Claude Code process may sit idle before it closes; it resumes on the next send. */
  idleCloseMinutes: z.number().int().min(1).max(240),
  /** macOS notifications when a session needs the user or finishes out of sight. */
  notifications: z.boolean(),
  /** Key combinations that replace the defaults, by action, for example `{ "palette": "Mod+P" }`. */
  keymap: z.partialRecord(z.enum(KEYMAP_ACTIONS), z.string().min(1).max(40)),
  /** How fast Claude gets drunk: where each tier starts. */
  tolerance: z.enum(TOLERANCES),
  /** Tool calls per drip: a shot poured mid-job. */
  dripToolCalls: z.number().int().min(1).max(100),
  /** Minutes with no turn running that take one shot off. */
  soberMinutes: z.number().int().min(1).max(120),
  /** How long he sleeps after passing out. */
  napMinutes: z.number().int().min(1).max(120),
  /** Messages he spends Hungover after a nap. */
  hungoverMessages: z.number().int().min(0).max(10),
  /** How often pranks come: pop-ups and toasts a day, and how far apart. */
  chaos: z.enum(CHAOS_LEVELS),
  theme: z.enum(THEMES),
  /** The bar's sounds (a clink per shot, a can cracking), made in the window, never files. */
  sounds: z.boolean(),
  /** Whether the line after a turn says what it cost, estimated. */
  showCost: z.boolean(),
  /**
   * Brings the permission modes back: the picker in a session's menu, and each session's own mode.
   * Without it every session runs in the mode that never asks.
   */
  showModePicker: z.boolean(),
  /** The first screen's warning has been agreed to: until then nothing is sent to Claude. */
  warningAccepted: z.boolean(),
  /** Where the folders of new projects go. */
  projectsFolder: folderSchema,
  /**
   * Folders where he stays sober: sessions in the projects under them start with the designated
   * driver on, and no prank happens there.
   */
  soberFolders: z.array(folderSchema).max(MAX_SOBER_FOLDERS),
  /** Whether the left panel, the projects and sessions, is unfolded. */
  leftPanelOpen: z.boolean(),
  /** The same for the right panel; null until the user folds it, when the window's width decides. */
  rightPanelOpen: z.boolean().nullable(),
});

export type Settings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: Settings = {
  maxWorkingSessions: 6,
  idleCloseMinutes: 10,
  notifications: true,
  keymap: {},
  tolerance: 'regular',
  dripToolCalls: 8,
  soberMinutes: 6,
  napMinutes: 15,
  hungoverMessages: 2,
  chaos: 'unhinged',
  theme: 'dive-bar',
  sounds: false,
  showCost: false,
  showModePicker: false,
  warningAccepted: false,
  projectsFolder: `~/${APP_FILE_NAME}/Projects`,
  soberFolders: [],
  leftPanelOpen: true,
  rightPanelOpen: null,
};

export const settingsPatchSchema = settingsSchema.partial();
export type SettingsPatch = z.infer<typeof settingsPatchSchema>;

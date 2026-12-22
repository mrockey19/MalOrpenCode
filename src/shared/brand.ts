/**
 * The app's name, and the names that stay whatever the app is called. Everything that shows the
 * name or looks one of these up reads it here; the packaging files can't, so a test holds them
 * to it.
 */

/** The name as people read it. */
export const APP_NAME = 'MalÖrpenCode';
/** The name where only plain letters work: the app's file and its program. */
export const APP_FILE_NAME = 'MalOrpenCode';
/** The name in lower case, for packages, events and names of the app's own inside a page. */
export const PACKAGE_NAME = 'malorpencode';

// The names below hold the user's sessions, badges and settings, or are written into Claude
// Code's own transcripts and permission rules. Changing one loses what it points at.

/** The app's id to macOS, which keeps its window state and permissions under it. */
export const BUNDLE_ID = 'dev.rockey.openlort';
/** The data folder, in ~/Library/Application Support. */
export const DATA_FOLDER = 'OpenLort';
/** The database, in the data folder. */
export const DATABASE_FILE = 'openlort.db';
/** The tag on the sessions the app starts, in Claude Code's own records. */
export const SESSION_TAG = 'openlort';
/** The browser's MCP server, whose name is in transcripts and permission rules. */
export const BROWSER_SERVER = 'openlort_browser';
/** The scheme the bar TV's start page is served under. */
export const LORTLE_SCHEME = 'lortle';

/** Where the engine process finds the data folder; a test build is given its own through it. */
export const DATA_DIR_VARIABLE = 'MALORPENCODE_DATA_DIR';
/** Set for the engine process while a smoke run takes its one turn, which then runs no tool. */
export const SMOKE_TURN_VARIABLE = 'MALORPENCODE_SMOKE_TURN';
/** What a refused call is told in that turn, which is how the smoke run knows it never ran. */
export const SMOKE_REFUSAL = 'The smoke run allows no tool.';
/** Test builds only: which engine to run. */
export const ENGINE_VARIABLE = 'MALORPENCODE_ENGINE';

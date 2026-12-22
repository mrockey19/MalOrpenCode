import { isWithin } from './within';
import { DATA_DIR_VARIABLE, ENGINE_VARIABLE } from '../shared/brand';

/**
 * What a test build must be given before it does anything: a data folder of its own, and the
 * scripted engine. Without them it would open the user's real projects and run the real Claude
 * Code, so it refuses to start instead, in main and again in the engine process.
 */

type Environment = Record<string, string | undefined>;

/** The data folder a test build was given. Throws when there is none, or it is the real one. */
export function testDataFolder(env: Environment, realFolder: string): string {
  const folder = env[DATA_DIR_VARIABLE];
  if (!folder) {
    throw new Error(`A test build needs a data folder of its own: set ${DATA_DIR_VARIABLE}.`);
  }
  if (isWithin(folder, realFolder)) {
    throw new Error(`A test build can't use the real data folder: ${folder}`);
  }
  return folder;
}

/** Throws unless a test build was told to use the scripted engine. */
export function requireScriptedEngine(env: Environment): void {
  if (env[ENGINE_VARIABLE] !== 'scripted') {
    throw new Error(
      `A test build runs the scripted engine only: set ${ENGINE_VARIABLE} to "scripted".`,
    );
  }
}

import { mkdirSync, realpathSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tempDir } from '../../scripts/temp-run';
import { requireScriptedEngine, testDataFolder } from '../../src/engine/test-build';

const temp = () => tempDir('test-build');

/** A stand-in for the user's real data folder. */
function realFolder(): string {
  const dir = join(temp(), 'Application Support', 'TheApp');
  mkdirSync(dir, { recursive: true });
  return dir;
}

describe('a test build', () => {
  it('uses the data folder it is given', () => {
    const own = temp();
    expect(testDataFolder({ MALORPENCODE_DATA_DIR: own }, realFolder())).toBe(own);
  });

  it('refuses to start without a data folder of its own', () => {
    expect(() => testDataFolder({}, realFolder())).toThrow(/MALORPENCODE_DATA_DIR/);
    expect(() => testDataFolder({ MALORPENCODE_DATA_DIR: '' }, realFolder())).toThrow(
      /MALORPENCODE_DATA_DIR/,
    );
  });

  it('refuses the real data folder, however it is spelled', () => {
    const real = realFolder();
    const link = join(temp(), 'link');
    symlinkSync(real, link);
    for (const spelled of [
      real,
      `${real}/`,
      join(real, 'nested', '..'),
      join(real, 'nested'),
      real.replace('TheApp', 'theapp'),
      link,
    ]) {
      expect(() => testDataFolder({ MALORPENCODE_DATA_DIR: spelled }, real), spelled).toThrow(
        /real data folder/,
      );
    }
  });

  // The Mac shows its data volume at a second path, which following links doesn't undo.
  it.runIf(process.platform === 'darwin')('refuses it through the data volume as well', () => {
    const real = realFolder();
    const missing = join(real, 'NotMadeYet');
    const spelled = (path: string) => join('/System/Volumes/Data', realpathSync(real), path);
    for (const [folder, given] of [
      [real, spelled('.')],
      [real, spelled('nested')],
      [missing, spelled('NotMadeYet')],
      [missing, spelled('notmadeyet/nested')],
    ] as const) {
      expect(() => testDataFolder({ MALORPENCODE_DATA_DIR: given }, folder), given).toThrow(
        /real data folder/,
      );
    }
    const beside = spelled('Other');
    expect(testDataFolder({ MALORPENCODE_DATA_DIR: beside }, missing)).toBe(beside);
  });

  it('refuses to start on anything but the scripted engine', () => {
    expect(() => requireScriptedEngine({})).toThrow(/MALORPENCODE_ENGINE/);
    expect(() => requireScriptedEngine({ MALORPENCODE_ENGINE: 'real' })).toThrow(
      /MALORPENCODE_ENGINE/,
    );
    expect(() => requireScriptedEngine({ MALORPENCODE_ENGINE: 'scripted' })).not.toThrow();
  });
});

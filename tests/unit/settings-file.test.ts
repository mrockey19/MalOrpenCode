import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tempDir } from '../../scripts/temp-run';
import { SettingsFile } from '../../src/engine/workspace/settings-file';
import { DEFAULT_SETTINGS, MAX_SOBER_FOLDERS } from '../../src/shared/settings';

const path = () => join(tempDir('settings'), 'settings.json');

describe('settings.json', () => {
  it('gives the defaults when there is no file yet', () => {
    expect(SettingsFile.open(path()).get()).toEqual(DEFAULT_SETTINGS);
  });

  it('saves a change and reads it back after a restart', () => {
    const file = path();
    SettingsFile.open(file).update({ maxWorkingSessions: 2, keymap: { palette: 'Mod+P' } });
    expect(SettingsFile.open(file).get()).toEqual({
      ...DEFAULT_SETTINGS,
      maxWorkingSessions: 2,
      keymap: { palette: 'Mod+P' },
    });
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ maxWorkingSessions: 2 });
  });

  it('keeps the good fields of a hand-edited file and says which ones it ignored', () => {
    const file = path();
    writeFileSync(file, JSON.stringify({ maxWorkingSessions: 40, notifications: false }));
    const settings = SettingsFile.open(file);
    expect(settings.get()).toEqual({ ...DEFAULT_SETTINGS, notifications: false });
    expect(settings.warning).toContain('maxWorkingSessions');
  });

  it('starts from the defaults when the file is not JSON', () => {
    const file = path();
    writeFileSync(file, '{ not json');
    const settings = SettingsFile.open(file);
    expect(settings.get()).toEqual(DEFAULT_SETTINGS);
    expect(settings.warning).toMatch(/settings\.json/);
  });
});

describe('settings.json written by hand', () => {
  it('keeps keys it does not know when it saves a change', () => {
    const file = path();
    writeFileSync(file, JSON.stringify({ maxWorkingSessions: 2, laterSetting: 'kept' }));
    SettingsFile.open(file).update({ notifications: false });
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({
      maxWorkingSessions: 2,
      notifications: false,
      laterSetting: 'kept',
    });
  });

  it('drops only the shortcuts it cannot use', () => {
    const file = path();
    writeFileSync(file, JSON.stringify({ keymap: { palette: 'Mod+P', nonsense: 'Mod+X' } }));
    const settings = SettingsFile.open(file);
    expect(settings.get().keymap).toEqual({ palette: 'Mod+P' });
    expect(settings.warning).toContain('keymap.nonsense');
  });

  it('keeps a copy of a file it could not read before it writes a new one', () => {
    const file = path();
    writeFileSync(file, '{ not json');
    SettingsFile.open(file).update({ notifications: false });
    expect(readFileSync(`${file}.unreadable`, 'utf8')).toBe('{ not json');
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ notifications: false });
  });
});

describe('the turn costs in settings.json', () => {
  it('stay off the screen until asked for, and fall back alone when unreadable', () => {
    expect(DEFAULT_SETTINGS.showCost).toBe(false);
    const file = path();
    writeFileSync(file, JSON.stringify({ showCost: true }));
    expect(SettingsFile.open(file).get().showCost).toBe(true);
    writeFileSync(file, JSON.stringify({ showCost: 'yes', sounds: true }));
    const settings = SettingsFile.open(file);
    expect(settings.get()).toEqual({ ...DEFAULT_SETTINGS, sounds: true });
    expect(settings.warning).toContain('showCost');
  });
});

describe('the folded panels in settings.json', () => {
  it("starts with the left panel open and the right one up to the window's width", () => {
    expect(DEFAULT_SETTINGS).toMatchObject({ leftPanelOpen: true, rightPanelOpen: null });
  });

  it('remembers each fold, and falls back on one it cannot read without the other', () => {
    const file = path();
    SettingsFile.open(file).update({ leftPanelOpen: false, rightPanelOpen: true });
    expect(SettingsFile.open(file).get()).toMatchObject({
      leftPanelOpen: false,
      rightPanelOpen: true,
    });
    writeFileSync(file, JSON.stringify({ leftPanelOpen: 'shut', rightPanelOpen: false }));
    const settings = SettingsFile.open(file);
    expect(settings.get()).toMatchObject({ leftPanelOpen: true, rightPanelOpen: false });
    expect(settings.warning).toContain('leftPanelOpen');
  });
});

describe('the bar settings in settings.json', () => {
  it('starts on Unhinged chaos, the Dive Bar theme and no sounds', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({ chaos: 'unhinged', theme: 'dive-bar', sounds: false });
  });

  it('takes a chaos dial, a theme and sounds, and falls back on values it does not know', () => {
    const file = path();
    writeFileSync(file, JSON.stringify({ chaos: 'unhinged', theme: 'boss-key', sounds: true }));
    const settings = SettingsFile.open(file);
    expect(settings.get()).toMatchObject({ chaos: 'unhinged', theme: 'dive-bar', sounds: true });
    expect(settings.warning).toContain('theme');
  });
});

describe('the folders in settings.json', () => {
  it("start with new projects in the app's folder and no sober folders", () => {
    expect(DEFAULT_SETTINGS).toMatchObject({
      projectsFolder: '~/MalOrpenCode/Projects',
      soberFolders: [],
    });
  });

  it('are kept, and each falls back alone when it is not a full path', () => {
    const file = path();
    SettingsFile.open(file).update({ projectsFolder: '~/code', soberFolders: ['/work'] });
    expect(SettingsFile.open(file).get()).toMatchObject({
      projectsFolder: '~/code',
      soberFolders: ['/work'],
    });
    writeFileSync(file, JSON.stringify({ projectsFolder: 'code', soberFolders: ['~/work'] }));
    const settings = SettingsFile.open(file);
    expect(settings.get()).toEqual({ ...DEFAULT_SETTINGS, soberFolders: ['~/work'] });
    expect(settings.warning).toContain('projectsFolder');
  });

  it('drop only the sober folders that cannot be used', () => {
    const file = path();
    writeFileSync(file, JSON.stringify({ soberFolders: ['~/work', 'clients', 7, '/srv'] }));
    const settings = SettingsFile.open(file);
    expect(settings.get().soberFolders).toEqual(['~/work', '/srv']);
    expect(settings.warning).toContain('soberFolders: "clients"');
    writeFileSync(file, JSON.stringify({ soberFolders: '~/work' }));
    expect(SettingsFile.open(file).get().soberFolders).toEqual([]);
  });

  it('stop at the most sober folders the app takes, and can still be saved', () => {
    const file = path();
    const folders = Array.from({ length: MAX_SOBER_FOLDERS + 2 }, (_, i) => `/work/${String(i)}`);
    writeFileSync(file, JSON.stringify({ soberFolders: folders }));
    const settings = SettingsFile.open(file);
    expect(settings.get().soberFolders).toEqual(folders.slice(0, MAX_SOBER_FOLDERS));
    expect(settings.warning).toContain('soberFolders: "/work/100", soberFolders: "/work/101"');
    expect(() => settings.update({ leftPanelOpen: false })).not.toThrow();
  });
});

import { TOLERANCES, TOLERANCE_LABELS, type Tolerance } from '../../../shared/bar';
import { useState, type KeyboardEvent } from 'react';
import { sendToEngine } from '../engine-link';
import { ACTION_LABELS, comboFromEvent, comboLabel, currentPlatform, keymapFor } from '../keymap';
import { useApp } from '../state';
import { pickFolder } from '../workspace/actions';
import {
  CHAOS_LABELS,
  CHAOS_LEVELS,
  KEYMAP_ACTIONS,
  THEME_LABELS,
  THEMES,
  type ChaosLevel,
  type KeymapAction,
  type SettingsPatch,
  type Theme,
} from '../../../shared/settings';
import { gagged } from '../pranks/bartender';
import app from './app.module.css';
import ui from './workspace.module.css';
import { APP_NAME } from '../../../shared/brand';

/** MalÖrpenCode's settings: how sessions run, its folders, the bar and the keys. */
export function SettingsPage() {
  const settings = useApp((s) => s.settings);
  const showMain = useApp((s) => s.showMain);
  const showNotice = useApp((s) => s.showNotice);
  const [recording, setRecording] = useState<KeymapAction | null>(null);
  const platform = currentPlatform();
  const keymap = keymapFor(settings.keymap);
  const update = (patch: SettingsPatch) =>
    sendToEngine({ type: 'update-settings', settings: patch });

  /** A whole number in range, or null after putting the field back and saying why. */
  const number = (
    input: HTMLInputElement,
    label: string,
    current: number,
    min: number,
    max: number,
  ): number | null => {
    const n = Number(input.value);
    if (input.value.trim() !== '' && Number.isInteger(n) && n >= min && n <= max) return n;
    input.value = String(current);
    showNotice(`${label} takes a whole number from ${String(min)} to ${String(max)}.`);
    return null;
  };

  const record = (action: KeymapAction, event: KeyboardEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') return setRecording(null);
    const combo = comboFromEvent(event, platform);
    if (combo === null) return;
    setRecording(null);
    update({ keymap: { ...settings.keymap, [action]: combo } });
  };

  const reset = (action: KeymapAction) => {
    const { [action]: _dropped, ...rest } = settings.keymap;
    update({ keymap: rest });
  };

  return (
    <div className={ui.settings} role="region" aria-label="Settings">
      <header className={ui.settingsHeader}>
        <h1>Settings</h1>
        <button type="button" className={app.button} onClick={() => showMain('session')}>
          Back
        </button>
      </header>

      <section className={ui.settingsSection} aria-label="Sessions">
        <h2>Sessions</h2>
        <label className={ui.field}>
          <span>Sessions working at once</span>
          <input
            type="number"
            min={1}
            max={10}
            aria-label="Sessions working at once"
            defaultValue={settings.maxWorkingSessions}
            key={`max-${String(settings.maxWorkingSessions)}`}
            onBlur={(e) => {
              const n = number(
                e.target,
                'Sessions working at once',
                settings.maxWorkingSessions,
                1,
                10,
              );
              if (n !== null && n !== settings.maxWorkingSessions)
                update({ maxWorkingSessions: n });
            }}
          />
          <small>More wait their turn. Each Claude Code process takes about 250 MB.</small>
        </label>
        <label className={ui.field}>
          <span>Close an idle Claude Code after (minutes)</span>
          <input
            type="number"
            min={1}
            max={240}
            aria-label="Close an idle Claude Code after (minutes)"
            defaultValue={settings.idleCloseMinutes}
            key={`idle-${String(settings.idleCloseMinutes)}`}
            onBlur={(e) => {
              const n = number(e.target, 'Idle close', settings.idleCloseMinutes, 1, 240);
              if (n !== null && n !== settings.idleCloseMinutes) update({ idleCloseMinutes: n });
            }}
          />
          <small>The session picks up where it was on its next message.</small>
        </label>
        <label className={ui.checkField}>
          <input
            type="checkbox"
            checked={settings.notifications}
            onChange={(e) => update({ notifications: e.target.checked })}
          />
          <span>Notify me when a session needs me or finishes out of sight</span>
        </label>
      </section>

      <section className={ui.settingsSection} aria-label="Folders">
        <h2>Folders</h2>
        <div className={ui.folderField}>
          <span>New projects go in</span>
          <span className={ui.folder} data-testid="projects-folder">
            {settings.projectsFolder}
          </span>
          <button
            type="button"
            className={app.button}
            aria-label="Change where new projects go"
            onClick={() => void pickFolder((projectsFolder) => update({ projectsFolder }))}
          >
            Change…
          </button>
        </div>
        <h3 id="sober-folders">Sober folders</h3>
        <p className={ui.settingsNote}>
          Sessions in these start with the designated driver on, and nothing prankish happens there.
        </p>
        <ul className={ui.folders} aria-labelledby="sober-folders">
          {settings.soberFolders.map((folder) => (
            <li key={folder} className={ui.folderField}>
              <span className={ui.folder}>{folder}</span>
              <button
                type="button"
                className={app.button}
                aria-label={`Remove ${folder}`}
                onClick={() =>
                  update({ soberFolders: settings.soberFolders.filter((f) => f !== folder) })
                }
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className={app.button}
          onClick={() =>
            void pickFolder((folder) =>
              update({ soberFolders: [...useApp.getState().settings.soberFolders, folder] }),
            )
          }
        >
          Add a folder…
        </button>
      </section>

      <section className={ui.settingsSection} aria-label="At the bar">
        <h2>At the bar</h2>
        <label className={ui.field}>
          <span>Tolerance</span>
          <select
            aria-label="Tolerance"
            value={settings.tolerance}
            onChange={(e) => update({ tolerance: e.target.value as Tolerance })}
          >
            {TOLERANCES.map((tolerance) => (
              <option key={tolerance} value={tolerance}>
                {TOLERANCE_LABELS[tolerance]}
              </option>
            ))}
          </select>
          <small>
            Where each tier starts. The drip, sobering, nap and Hungover numbers are in
            settings.json.
          </small>
        </label>
        <label className={ui.field}>
          <span>Chaos dial</span>
          <select
            aria-label="Chaos dial"
            value={settings.chaos}
            onChange={(e) => update({ chaos: e.target.value as ChaosLevel })}
          >
            {CHAOS_LEVELS.map((level) => (
              <option key={level} value={level}>
                {CHAOS_LABELS[level]}
              </option>
            ))}
          </select>
          <small>
            How often the Bartender pulls a prank. Off keeps every pop-up and toast away; merit
            badges are still kept.
          </small>
        </label>
        <label className={ui.field}>
          <span>Theme</span>
          <select
            aria-label="Theme"
            data-prank="gag"
            value={settings.theme}
            onChange={(e) => {
              const theme = e.target.value as Theme;
              gagged(() => update({ theme }));
            }}
          >
            {THEMES.map((theme) => (
              <option key={theme} value={theme}>
                {THEME_LABELS[theme]}
              </option>
            ))}
          </select>
        </label>
        <label className={ui.checkField}>
          <input
            type="checkbox"
            checked={settings.sounds}
            onChange={(e) => update({ sounds: e.target.checked })}
          />
          <span>Sounds: a clink per shot, a can cracking every fifth, a burp at Blackout</span>
        </label>
        <button
          type="button"
          className={app.button}
          onClick={() => update({ warningAccepted: false })}
        >
          Show the first screen again
        </button>
      </section>

      <section className={ui.settingsSection} aria-label="Keyboard shortcuts">
        <h2>Keyboard shortcuts</h2>
        <table className={ui.keymap}>
          <tbody>
            {KEYMAP_ACTIONS.map((action) => (
              <tr key={action}>
                <td>{ACTION_LABELS[action]}</td>
                <td>
                  <button
                    type="button"
                    className={`${app.button} ${ui.keyButton}`}
                    aria-label={`Shortcut for ${ACTION_LABELS[action]}`}
                    onClick={() => setRecording(action)}
                    onKeyDown={(e) => recording === action && record(action, e)}
                    onBlur={() => recording === action && setRecording(null)}
                  >
                    {recording === action ? 'Press keys…' : comboLabel(keymap[action], platform)}
                  </button>
                </td>
                <td>
                  {settings.keymap[action] !== undefined && (
                    <button type="button" className={app.iconButton} onClick={() => reset(action)}>
                      Reset
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className={ui.settingsNote}>
          Settings are kept in settings.json beside {APP_NAME}'s data.
        </p>
      </section>

      <footer className={`${ui.settingsSection} ${ui.settingsNote}`} data-testid="versions">
        {APP_NAME} {__VERSIONS__.app} · Claude Code {__VERSIONS__.claudeCode} · Not connected to
        Jeppson&apos;s Malört, OpenCode or Anthropic.
      </footer>
    </div>
  );
}

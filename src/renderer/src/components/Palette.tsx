import { useMemo, useState, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { sessionStatus } from '../conversation/items';
import { openFolder, searchSessions } from '../workspace/actions';
import { sendToEngine } from '../engine-link';
import { projectForMainPage, useApp } from '../state';
import { commandList } from '../workspace/commands';
import { fuzzyFilter } from '../workspace/fuzzy';
import { MESSAGE_BOX_ID } from './MessageBox';
import { Dialog } from './Dialog';
import { exportSession } from './export-session';
import ui from './workspace.module.css';

interface Entry {
  id: string;
  label: string;
  detail: string;
  run: () => void;
}

/**
 * The command palette (⌘K): the app's own commands, and Claude Code's slash commands and skills
 * for the session on screen. A slash command goes into the message box, ready to send.
 */
export function Palette() {
  const close = useApp((s) => s.setPaletteOpen);
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState(0);
  const entries = usePaletteEntries();
  const shown = useMemo(() => fuzzyFilter(entries, query, (e) => e.label, 40), [entries, query]);

  const runAt = (index: number) => {
    const entry = shown[index];
    if (!entry) return;
    close(false);
    entry.run();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setHighlight((h) => (h + step + Math.max(shown.length, 1)) % Math.max(shown.length, 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      runAt(highlight);
    }
  };

  return (
    <Dialog label="Command palette" onCancel={() => close(false)}>
      <input
        className={ui.paletteInput}
        aria-label="Search commands"
        placeholder="Type a command…"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setHighlight(0);
        }}
        onKeyDown={onKeyDown}
      />
      <ul className={ui.paletteList} role="listbox" aria-label="Commands">
        {shown.map((entry, i) => (
          <li
            key={entry.id}
            role="option"
            aria-selected={i === highlight}
            className={`${ui.suggestion} ${i === highlight ? ui.suggestionActive : ''}`}
            onMouseEnter={() => setHighlight(i)}
            onMouseDown={(e) => {
              e.preventDefault();
              runAt(i);
            }}
          >
            <span className={ui.suggestionLabel}>{entry.label}</span>
            <span className={ui.suggestionDetail}>{entry.detail}</span>
          </li>
        ))}
        {shown.length === 0 && <li className={ui.paletteEmpty}>Nothing matches.</li>}
      </ul>
    </Dialog>
  );
}

function usePaletteEntries(): Entry[] {
  const sessions = useApp((s) => s.sessions);
  const selectedId = useApp((s) => s.selectedSessionId);
  const pageProject = useApp(projectForMainPage);
  const views = useApp((s) => s.views);
  const catalogs = useApp((s) => s.catalogs);
  const state = useApp.getState;

  return useMemo(() => {
    const session = sessions.find((s) => s.id === selectedId);
    const writable = session !== undefined && !session.readOnly && !session.expired;
    const entries: Entry[] = [];
    const app = (label: string, detail: string, run: () => void) =>
      entries.push({ id: `app:${label}`, label, detail, run });

    app('New session', pageProject ? `in ${pageProject.name}` : 'without a project', () =>
      state().openMainPage(),
    );
    app('New project…', 'Make a folder for it', () => state().startNaming(null));
    app('Open a folder…', 'Add a project', () => void openFolder());
    app('Settings', 'Sessions, notifications and keys', () => state().showMain('settings'));
    app('Search sessions', 'Find a session by title', searchSessions);
    if (session) {
      if (writable) {
        app('Compact the conversation', 'Runs /compact', () =>
          sendToEngine({ type: 'send', sessionId: session.id, text: '/compact' }),
        );
        app(session.archived ? 'Unarchive session' : 'Archive session', session.title, () =>
          sendToEngine({
            type: 'archive-session',
            sessionId: session.id,
            archived: !session.archived,
          }),
        );
      }
      app('Export as Markdown', session.title, () => void exportSession(session, 'markdown'));
      app('Export as HTML', session.title, () => void exportSession(session, 'html'));
    }
    if (session && writable) {
      const status = sessionStatus(views[session.id]?.events ?? [], false);
      for (const command of commandList(catalogs[session.projectId]?.commands ?? [], status)) {
        entries.push({
          id: `command:${command.name}`,
          label: `/${command.name}`,
          detail: command.description,
          run: () => {
            // The text goes in now, so the caret is after it before the next key.
            flushSync(() => state().setDraft(session.id, `/${command.name} `));
            const box = document.getElementById(MESSAGE_BOX_ID) as HTMLTextAreaElement | null;
            box?.focus();
            box?.setSelectionRange(box.value.length, box.value.length);
          },
        });
      }
    }
    return entries;
  }, [sessions, pageProject, selectedId, views, catalogs, state]);
}

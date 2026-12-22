import { SMALL_HOURS } from '../../../shared/pranks';
import type { TranscriptEvent } from '../../../shared/transcript';
import { isBusy } from '../conversation/busy';
import { useApp } from '../state';
import { tellBartender } from './bartender';

/**
 * What the window tells the Bartender on its own: that it opened, each minute that goes by (and
 * whether the user was about), turns that end, commits Claude makes, and late-night edits.
 */

const MINUTE_MS = 60_000;
/** The user counts as about for this long after their last key or click. */
const ACTIVE_MS = 5 * MINUTE_MS;
let lastInput = Date.now();
let started = false;

/** Starts the launch trigger and the clock; once per window. */
export function startPrankClock(): void {
  // Only in a window: the app state also runs under unit tests, which have none.
  if (started || typeof window === 'undefined') return;
  started = true;
  const touch = () => {
    lastInput = Date.now();
  };
  window.addEventListener('keydown', touch, true);
  window.addEventListener('pointerdown', touch, true);
  tellBartender('launch');
  setInterval(() => {
    const state = useApp.getState();
    const busy = Object.values(state.views).some(isBusy);
    const active = document.hasFocus() && (Date.now() - lastInput < ACTIVE_MS || busy);
    tellBartender('minute', { active });
  }, MINUTE_MS);
}

/** Events that just came in for a session: what in them the Bartender hears about. */
export function liveTriggers(sessionId: string, events: TranscriptEvent[]): void {
  const all = useApp.getState().views[sessionId]?.events ?? [];
  for (const event of events) {
    if (event.kind === 'error') tellBartender('real-error', { sessionId });
    if (event.kind === 'turn-finished' && event.outcome !== 'interrupted') {
      tellBartender(event.outcome === 'error' ? 'turn-failed' : 'turn-finished', { sessionId });
    }
    if (event.kind !== 'tool-result' || event.isError) continue;
    const call = all.findLast(
      (e): e is Extract<TranscriptEvent, { kind: 'tool-call' }> =>
        e.kind === 'tool-call' && e.toolUseId === event.toolUseId,
    );
    if (call === undefined) continue;
    const message = call.name === 'Bash' ? commitMessage(call.input.command) : null;
    if (message !== null) tellBartender('commit', { sessionId, detail: message });
    const hour = new Date().getHours();
    const edit = call.name === 'Write' || call.name === 'Edit' || call.name === 'MultiEdit';
    if (edit && hour >= SMALL_HOURS.from && hour < SMALL_HOURS.to) {
      tellBartender('late-edit', { sessionId });
    }
  }
}

/** The message of a `git commit -m "…"` in a command, or null. */
export function commitMessage(command: unknown): string | null {
  if (typeof command !== 'string' || !/\bgit\b[^;&|]*?\scommit\b/.test(command)) return null;
  const match = /\s(?:-m|--message)(?:\s+|=)(?:"([^"]*)"|'([^']*)'|(\S+))/.exec(command);
  const text = match?.[1] ?? match?.[2] ?? match?.[3];
  return text === undefined || text.trim() === '' ? null : text.trim().slice(0, 200);
}

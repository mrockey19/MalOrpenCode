import { isField } from '../fields';
import { modalOpen } from '../floating/top-layer';
import { useApp } from '../state';
import { pranksAllowedIn } from './display';
import { holdReason, openCardsIn, type HoldReason } from './holds';

/**
 * The window's side of the holds: when the user last typed, which cards wait, whether an error or
 * a dialog shows, and the project and session on screen.
 */

let typedAt: number | null = null;

/** Starts noting keystrokes in fields, for the hold after typing. */
export function watchTyping(): void {
  window.addEventListener(
    'keydown',
    (event) => {
      // A shortcut isn't typing, wherever the cursor is: on the main page it is always in the box.
      if (event.metaKey || event.ctrlKey) return;
      if (isField(event.target)) typedAt = Date.now();
    },
    true,
  );
}

/** Why pranks hold off now, or null when one may come. */
export function currentHold(now = Date.now()): HoldReason | null {
  const state = useApp.getState();
  const session = state.sessions.find((s) => s.id === state.selectedSessionId);
  // With no session open, the main page is where the user is: its project counts as in a session.
  const projectId = session?.projectId ?? state.page.projectId;
  const project = state.projects.find((p) => p.id === projectId);
  return holdReason({
    now,
    focused: document.hasFocus(),
    typedAt,
    openCards: openCardsIn(Object.values(state.views)),
    realError: realErrorShows(),
    dialogOpen: modalOpen(),
    projectHeld: project?.pranksHeld ?? false,
    designatedDriver:
      (session === undefined ? project : state.bars[session.id])?.designatedDriver === true,
    chaos: state.settings.chaos,
  });
}

/** Whether pranks and flavor lines belong in a project and session at all (not whether now). */
export function pranksAllowed(projectId: string | undefined, sessionId?: string): boolean {
  return pranksAllowedIn(useApp.getState(), projectId, sessionId);
}

/** A real error on screen: the app's notice, or a failure ending the session's latest turn. */
function realErrorShows(): boolean {
  const state = useApp.getState();
  if (state.notice !== null) return true;
  const events = state.selectedSessionId ? state.views[state.selectedSessionId]?.events : undefined;
  for (let i = (events?.length ?? 0) - 1; i >= 0; i--) {
    const event = events?.[i];
    if (event === undefined || event.kind === 'user-turn') return false;
    if (event.kind === 'error') return true;
    if (event.kind === 'turn-finished') return event.outcome === 'error';
  }
  return false;
}

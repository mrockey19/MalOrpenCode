import { flushSync } from 'react-dom';
import { modalOpen } from '../floating/top-layer';
import { panelOpen, sessionOnScreen, useApp, type PanelSide } from '../state';

/** What the sidebar, the strip, the palette and the shortcuts all do. */

/** Asks for a folder, and does `then` with it unless the user cancels. */
export async function pickFolder(then: (path: string) => void): Promise<void> {
  const path = await window.malorpencode.pickFolder();
  if (path) then(path);
}

/** Asks for a folder and opens it as a project. */
export function openFolder(): Promise<void> {
  return pickFolder(useApp.getState().openProject);
}

/**
 * Folds a panel, or unfolds it. Not while a dialog waits for an answer: it may belong to the
 * panel, and would fold away with it still open. The right panel needs a session to show.
 */
export function togglePanel(side: PanelSide): void {
  const state = useApp.getState();
  if (modalOpen() || (side === 'right' && sessionOnScreen(state) === undefined)) return;
  state.setPanelOpen(side, !panelOpen(state, side));
}

/** Puts the cursor in the session search, unfolding the left panel for it. */
export function searchSessions(): void {
  flushSync(() => useApp.getState().setPanelOpen('left', true));
  document.querySelector<HTMLInputElement>('input[aria-label="Search sessions"]')?.focus();
}

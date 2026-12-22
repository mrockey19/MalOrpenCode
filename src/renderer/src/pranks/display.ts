import type { Project, SessionInfo } from '../../../shared/workspace';
import { useApp } from '../state';

/**
 * The jokes that show in place, not as pop-ups: a project's roast name, a title's suffix and the
 * flavor line on MalÖrpenCode's own confirms. None shows at Off, in a project that holds pranks, or
 * (for a session's) beside the designated driver.
 */

export function pranksAllowedIn(
  state: ReturnType<typeof useApp.getState>,
  projectId: string | undefined,
  sessionId?: string,
): boolean {
  if (state.settings.chaos === 'off') return false;
  if (state.projects.find((p) => p.id === projectId)?.pranksHeld === true) return false;
  return sessionId === undefined || state.bars[sessionId]?.designatedDriver !== true;
}

/** The name the sidebar shows for a project: its roast name, when pranks are on there. */
export function useProjectName(project: Project): string {
  const on = useApp((s) => pranksAllowedIn(s, project.id));
  return on && project.roastName !== null ? project.roastName : project.name;
}

export function useTitleSuffix(session: SessionInfo): string | null {
  const on = useApp((s) => pranksAllowedIn(s, session.projectId));
  return on ? session.titleSuffix : null;
}

/** A joke empty state from the small-copy deck, where pranks are on; null for the plain line. */
export function useSmallCopy(id: string, projectId: string | undefined): string | null {
  const on = useApp((s) => pranksAllowedIn(s, projectId));
  const line = useApp((s) => s.copy.lines['small-copy']?.[id]?.text ?? '');
  return on && line !== '' ? line : null;
}

/** The flavor line for one of MalÖrpenCode's own confirms, or null where jokes don't belong. */
export function useFlavor(
  id: 'revert-file' | 'rewind-files' | 'delete-session' | 'archive-session',
  projectId: string | undefined,
  sessionId?: string,
): string | null {
  const on = useApp((s) => pranksAllowedIn(s, projectId, sessionId));
  const line = useApp((s) => s.copy.lines.flavor?.[id]?.text ?? '');
  return on && line !== '' ? line : null;
}

import { exportHtml, exportMarkdown } from '../conversation/export';
import { useApp } from '../state';
import type { SessionInfo } from '../../../shared/workspace';

/** Writes a session's conversation to a file the user picks, and says where it went. */
export async function exportSession(
  session: SessionInfo,
  format: 'markdown' | 'html',
): Promise<void> {
  const { views, showNotice } = useApp.getState();
  const events = views[session.id]?.events ?? [];
  const content =
    format === 'markdown'
      ? exportMarkdown(session.title, events)
      : exportHtml(session.title, events);
  try {
    const path = await window.malorpencode.saveFile({
      suggestedName: session.title,
      content,
      format,
    });
    if (path !== null) showNotice(`Exported to ${path}`);
  } catch (error) {
    showNotice(`Couldn't export: ${error instanceof Error ? error.message : String(error)}`);
  }
}

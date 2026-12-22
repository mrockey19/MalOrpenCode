import { useEffect } from 'react';
import type { Catalog } from '../../../shared/workspace';
import { sendToEngine } from '../engine-link';
import { useApp } from '../state';

/** What Claude Code offers in a project, asked for once; nothing while no project is named. */
export function useCatalog(projectId: string | null): Catalog | undefined {
  const catalog = useApp((s) => (projectId === null ? undefined : s.catalogs[projectId]));
  const missing = catalog === undefined;
  useEffect(() => {
    if (missing && projectId !== null) sendToEngine({ type: 'request-catalog', projectId });
  }, [missing, projectId]);
  return catalog;
}

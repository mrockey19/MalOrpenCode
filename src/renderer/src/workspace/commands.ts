import type { SessionStatus } from '../conversation/items';
import type { CommandOption } from '../../../shared/workspace';

/** Claude Code's commands and skills: the project's catalog, plus what the session's start listed. */
export function commandList(catalog: CommandOption[], status: SessionStatus): CommandOption[] {
  const byName = new Map(catalog.map((c) => [c.name, c]));
  for (const name of [...(status.slashCommands ?? []), ...(status.skills ?? [])]) {
    if (!byName.has(name)) byName.set(name, { name, description: '', argumentHint: '' });
  }
  return [...byName.values()];
}

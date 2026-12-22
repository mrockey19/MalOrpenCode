import { userInfo } from 'node:os';
import { identityEnvironment } from '../engine/claude/environment';
import { APP_FILE_NAME } from '../shared/brand';

const SYSTEM_PATH = '/usr/bin:/bin:/usr/sbin:/sbin';

/**
 * What a terminal tab's login shell starts from: who the user is, a PATH, and a terminal type.
 * The shell's own profile adds the rest, as in Terminal. Nothing else from the process that
 * launched MalÖrpenCode comes along: no CLAUDE* or ANTHROPIC* variable that would make a `claude`
 * typed here think it runs inside another Claude session, and no ELECTRON_* or NODE_* variable
 * that would change how the user's own tools run.
 */
export function shellEnvironment(host: Record<string, string | undefined>): {
  shell: string;
  env: Record<string, string>;
} {
  const env = identityEnvironment(host);
  env.LANG ??= 'en_US.UTF-8';
  // The system's own folders, as a Terminal window starts with: the launcher's PATH may hold
  // MalÖrpenCode's own tools (node_modules/.bin under pnpm dev), which the user's shell shouldn't find.
  env.PATH = SYSTEM_PATH;
  env.TERM = 'xterm-256color';
  env.COLORTERM = 'truecolor';
  env.TERM_PROGRAM = APP_FILE_NAME;
  return { shell: env.SHELL ?? (userInfo().shell || '/bin/zsh'), env };
}

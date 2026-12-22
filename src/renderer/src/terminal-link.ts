import {
  ptyToRenderer,
  type TerminalCommand,
  type TerminalMessage,
} from '../../shared/ports/terminal';
import { portLink } from './port-link';
import { TERMINAL_PORT } from '../../shared/ports/handover';

/**
 * The page's line to the pty process, replaced whenever that process restarts. Every message
 * from it is validated.
 */
export const terminalLink = portLink<TerminalCommand, TerminalMessage>(TERMINAL_PORT, (data) => {
  const parsed = ptyToRenderer.safeParse(data);
  if (!parsed.success) return null;
  const { v: _version, ...message } = parsed.data;
  return message;
});

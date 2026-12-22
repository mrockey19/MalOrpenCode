import { rendererToPty, type TerminalMessage } from '../shared/ports/terminal';
import type { TerminalHost } from './terminals';

/** Takes one message from a window: a well-formed command goes to its tabs, anything else back. */
export function receiveTerminal(
  data: unknown,
  host: Pick<TerminalHost, 'handle'>,
  reply: (message: TerminalMessage) => void,
): void {
  const parsed = rendererToPty.safeParse(data);
  if (!parsed.success) {
    reply({
      type: 'error',
      tabId: null,
      message: `The terminal couldn't take that request: ${parsed.error.issues[0]?.message ?? 'it was malformed'}.`,
    });
    return;
  }
  const { v: _version, ...command } = parsed.data;
  host.handle(command);
}

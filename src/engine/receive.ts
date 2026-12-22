import { z } from 'zod';
import {
  rendererToEngine,
  type EngineMessage,
  type RendererCommand,
} from '../shared/ports/protocol';
import { APP_NAME } from '../shared/brand';

/** What an answer to a first message needs of it. */
const firstMessage = z.object({
  type: z.literal('start-session'),
  requestId: z.string().min(1).max(200),
});

/** What carries out a window's commands. */
export interface CommandHandler {
  handle(command: RendererCommand): Promise<void>;
}

/**
 * Takes one message from a window: a well-formed command goes to its handler, and anything
 * else, or a command that fails, comes back to that window as a notice. A first message that
 * can't be read is refused by its id instead: the window holds the message until it is answered.
 */
export function receive(
  data: unknown,
  commands: CommandHandler,
  reply: (message: EngineMessage) => void,
): void {
  const parsed = rendererToEngine.safeParse(data);
  if (!parsed.success) {
    console.warn('Ignored a malformed message from the renderer');
    const why = parsed.error.issues[0]?.message ?? 'it was malformed';
    const first = firstMessage.safeParse(data);
    reply(
      first.success
        ? {
            type: 'session-refused',
            requestId: first.data.requestId,
            reason: `Couldn't start that: ${why}.`,
          }
        : { type: 'notice', message: `${APP_NAME} couldn't take that request: ${why}.` },
    );
    return;
  }
  const { v: _version, ...command } = parsed.data;
  commands.handle(command).catch((error: unknown) => {
    reply({ type: 'notice', message: error instanceof Error ? error.message : String(error) });
  });
}

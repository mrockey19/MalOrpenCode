import {
  engineToRenderer,
  type EngineMessage,
  type RendererCommand,
} from '../../shared/ports/protocol';
import { portLink } from './port-link';
import { ENGINE_PORT } from '../../shared/ports/handover';

/**
 * The page's line to the engine process, replaced whenever the engine restarts. Every message
 * from it is validated.
 */
const engine = portLink<RendererCommand, EngineMessage>(ENGINE_PORT, (data) => {
  const parsed = engineToRenderer.safeParse(data);
  if (!parsed.success) return null;
  const { v: _version, ...message } = parsed.data;
  return message;
});

export function connectEngine(
  onMessage: (message: EngineMessage) => void,
  onConnect: (waiting: readonly RendererCommand[]) => void,
) {
  engine.connect(onMessage, onConnect);
}

export function sendToEngine(command: RendererCommand): void {
  engine.send(command);
}

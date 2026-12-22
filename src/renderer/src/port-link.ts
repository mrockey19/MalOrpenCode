import { PROTOCOL_VERSION } from '../../shared/ports/protocol';

/** One of the page's lines to a utility process, through a MessagePort main hands over. */
export interface PortLink<Command extends object, Message> {
  /**
   * Listens for the port; a new one (the process restarted) replaces the old. As one comes,
   * `onConnect` hears which commands still wait: they go out next, and only to this process.
   */
  connect(
    onMessage: (message: Message) => void,
    onConnect: (waiting: readonly Command[]) => void,
  ): void;
  /** Sends a command now, or once the port has come. */
  send(command: Command): void;
}

/**
 * A line that takes its port from the preload script's `type` message and checks every message
 * that arrives on it with `parse`, which returns null for one it can't read. A `type` message
 * marked `gone` says the process behind the port has exited: commands wait for the next port.
 */
export function portLink<Command extends object, Message>(
  type: string,
  parse: (data: unknown) => Message | null,
): PortLink<Command, Message> {
  let port: MessagePort | null = null;
  const unsent: Command[] = [];
  const send = (command: Command) => {
    if (!port) {
      unsent.push(command);
      return;
    }
    port.postMessage({ v: PROTOCOL_VERSION, ...command });
  };
  return {
    send,
    connect(onMessage, onConnect) {
      window.addEventListener('message', (event: MessageEvent<unknown>) => {
        const data = event.data as { type?: unknown; gone?: unknown } | null;
        if (event.source !== window || data?.type !== type) return;
        if (data.gone === true) {
          port?.close();
          port = null;
          return;
        }
        const next = event.ports[0];
        if (!next) return;
        port?.close();
        port = next;
        port.onmessage = (message: MessageEvent<unknown>) => {
          const parsed = parse(message.data);
          if (parsed === null) {
            console.warn(`Ignored a malformed message on ${type}`);
            return;
          }
          onMessage(parsed);
        };
        port.start();
        onConnect(unsent);
        for (const command of unsent.splice(0)) send(command);
      });
    },
  };
}

import type { MessagePortMain } from 'electron';
import { PROTOCOL_VERSION } from '../shared/ports/protocol';
import type { TerminalMessage } from '../shared/ports/terminal';
import { spawnNodePty } from './node-pty';
import { receiveTerminal } from './receive';
import { shellEnvironment } from './shell-environment';
import { TerminalHost } from './terminals';

/**
 * The pty utility process: terminal tabs' shells, kept apart from the window and the engine so
 * a shell or a pseudo-terminal that misbehaves takes down neither. Main hands it a MessagePort
 * per window; a window's shells end when its port closes. Asked to shut down, it exits once every
 * shell has been hung up.
 */

const hosts = new Set<TerminalHost>();

function attach(port: MessagePortMain): void {
  const send = (message: TerminalMessage) => port.postMessage({ v: PROTOCOL_VERSION, ...message });
  const host = new TerminalHost(spawnNodePty, send, {
    environment: () => shellEnvironment(process.env),
  });
  hosts.add(host);
  port.on('message', ({ data }) => receiveTerminal(data, host, send));
  port.on('close', () => void host.dispose().then(() => hosts.delete(host)));
  port.start();
}

process.parentPort.on('message', ({ data, ports }) => {
  const message = data as { type?: string };
  if (message.type === 'connect' && ports[0]) attach(ports[0]);
  if (message.type === 'shutdown') {
    void Promise.all([...hosts].map((host) => host.dispose())).then(() => process.exit(0));
  }
});

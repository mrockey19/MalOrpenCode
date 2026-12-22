import { afterEach, describe, expect, it, vi } from 'vitest';
import { portLink } from '../../src/renderer/src/port-link';
import { PROTOCOL_VERSION } from '../../src/shared/ports/protocol';

interface Command {
  type: string;
}

/** A page, and a way to hand it a port as the preload script does, or say the port is gone. */
function page() {
  const target = new EventTarget();
  vi.stubGlobal('window', target);
  const post = (data: object, ports: MessagePort[] = []) =>
    target.dispatchEvent(
      Object.assign(new Event('message'), {
        data: { type: 'test', ...data },
        source: target,
        ports,
      }),
    );
  return {
    gone: () => post({ gone: true }),
    handPort: () => {
      const { port1, port2 } = new MessageChannel();
      const received: unknown[] = [];
      port2.onmessage = ({ data }) => received.push(data);
      post({}, [port1]);
      return {
        received: async () => {
          await new Promise((resolve) => setTimeout(resolve, 0));
          port2.close();
          return received;
        },
      };
    },
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("the page's line to a process", () => {
  it('says which commands still wait as a port comes, then sends them after the rest', async () => {
    const { handPort, gone } = page();
    const link = portLink<Command, never>('test', () => null);
    const waited: string[][] = [];
    link.connect(
      () => undefined,
      (waiting) => {
        waited.push(waiting.map((c) => c.type));
        link.send({ type: 'hello' });
      },
    );
    link.send({ type: 'early' });
    const first = handPort();
    link.send({ type: 'taken' });
    const types = async (port: ReturnType<typeof handPort>) =>
      ((await port.received()) as (Command & { v: number })[]).map(({ v, type }) => {
        expect(v).toBe(PROTOCOL_VERSION);
        return type;
      });
    expect(await types(first)).toEqual(['hello', 'early', 'taken']);

    // What the old process took with it doesn't wait; what came once it was gone does.
    gone();
    link.send({ type: 'late' });
    expect(await types(handPort())).toEqual(['hello', 'late']);
    expect(waited).toEqual([['early'], ['late']]);
  });
});

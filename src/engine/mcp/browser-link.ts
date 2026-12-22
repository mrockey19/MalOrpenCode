import { randomUUID } from 'node:crypto';
import {
  browserToEngine,
  type BrowserToolName,
  type BrowserToolResult,
  type EngineToBrowser,
} from '../../shared/ports/browser';
import { PROTOCOL_VERSION } from '../../shared/ports/protocol';
import type { BrowserLink } from './browser-tools';

/** The engine's end of its port to main, as Electron's MessagePortMain offers it. */
export interface BrowserPort {
  postMessage(data: unknown): void;
  on(event: 'message', listener: (event: { data: unknown }) => void): void;
  start(): void;
}

const DEFAULT_TIMEOUT_MS = 60_000;

/**
 * Carries browser tool calls to main over a MessagePort and matches up the answers. Calls made
 * before main has handed over the port wait for it; a call main never answers ends as an error,
 * so a stuck browser can't hold a turn forever.
 */
export class PortBrowserLink implements BrowserLink {
  private port: BrowserPort | null = null;
  private readonly unsent: EngineToBrowser[] = [];
  private readonly waiting = new Map<string, (result: BrowserToolResult) => void>();
  private readonly timeoutMs: number;

  constructor(options: { timeoutMs?: number } = {}) {
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  attach(port: BrowserPort): void {
    this.port = port;
    port.on('message', ({ data }) => this.receive(data));
    port.start();
    for (const message of this.unsent.splice(0)) this.send(message);
  }

  call(
    sessionId: string,
    tool: BrowserToolName,
    input: Record<string, unknown>,
  ): Promise<BrowserToolResult> {
    const id = randomUUID();
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        resolve(failure("The browser didn't answer in time."));
      }, this.timeoutMs);
      this.waiting.set(id, (result) => {
        clearTimeout(timer);
        resolve(result);
      });
      this.send({ type: 'call', id, sessionId, tool, input });
    });
  }

  closeSession(sessionId: string): void {
    this.send({ type: 'close-session', sessionId });
  }

  private send(message: EngineToBrowser): void {
    if (!this.port) {
      this.unsent.push(message);
      return;
    }
    this.port.postMessage({ v: PROTOCOL_VERSION, ...message });
  }

  private receive(data: unknown): void {
    const parsed = browserToEngine.safeParse(data);
    if (!parsed.success) {
      console.warn('Ignored a malformed message from the browser');
      return;
    }
    const answer = this.waiting.get(parsed.data.id);
    this.waiting.delete(parsed.data.id);
    answer?.(parsed.data.result);
  }
}

function failure(text: string): BrowserToolResult {
  return { content: [{ type: 'text', text }], isError: true };
}

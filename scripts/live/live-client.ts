import type { Workspace } from '../../src/engine/workspace/workspace';
import type { EngineMessage } from '../../src/shared/ports/protocol';
import type { TranscriptEvent } from '../../src/shared/transcript';
import { withTimeout } from './harness';

const TURN_TIMEOUT_MS = 180_000;

/** Stands in for the window: keeps what the workspace says and denies any card it raises. */
export class LiveClient {
  private messages: EngineMessage[] = [];
  private events = new Map<string, TranscriptEvent[]>();
  private waiters: (() => void)[] = [];

  constructor(private readonly workspace: Workspace) {}

  receive(message: EngineMessage): void {
    this.messages.push(message);
    if (message.type === 'session-view') {
      this.events.set(message.view.sessionId, [...message.view.events]);
    }
    if (message.type === 'session-events') {
      const known = this.events.get(message.sessionId) ?? [];
      known.push(...message.events);
      this.events.set(message.sessionId, known);
      for (const event of message.events) {
        if (event.kind === 'permission-request') {
          void this.workspace.handle({
            type: 'decide-permission',
            sessionId: message.sessionId,
            requestId: event.request.requestId,
            decision: { behavior: 'deny', note: 'The live check answers every card with Deny.' },
          });
        }
        if (event.kind === 'question-request') {
          void this.workspace.handle({
            type: 'answer-question',
            sessionId: message.sessionId,
            requestId: event.request.requestId,
            answers: null,
          });
        }
      }
    }
    for (const wake of this.waiters.splice(0)) wake();
  }

  latest<T extends EngineMessage['type']>(type: T) {
    return this.messages.findLast((m): m is Extract<EngineMessage, { type: T }> => m.type === type);
  }

  prompts(sessionId: string): string[] {
    return (this.events.get(sessionId) ?? []).flatMap((e) =>
      e.kind === 'user-turn' ? [e.id] : [],
    );
  }

  replies(sessionId: string): string[] {
    return (this.events.get(sessionId) ?? []).flatMap((e) =>
      e.kind === 'text' && e.parentToolUseId === null ? [e.text] : [],
    );
  }

  /** Sends a prompt and waits for its turn to end. */
  async turn(sessionId: string, text: string): Promise<void> {
    const finished = () =>
      (this.events.get(sessionId) ?? []).filter((e) => e.kind === 'turn-finished').length;
    const before = finished();
    await this.workspace.handle({ type: 'send', sessionId, text });
    await withTimeout(
      (async () => {
        while (finished() === before) {
          await new Promise<void>((resolve) => {
            this.waiters.push(resolve);
            setTimeout(resolve, 500);
          });
        }
      })(),
      TURN_TIMEOUT_MS,
      `the turn "${text.slice(0, 40)}"`,
    );
  }
}

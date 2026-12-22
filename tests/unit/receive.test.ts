import { describe, expect, it } from 'vitest';
import { receive } from '../../src/engine/receive';
import { PROTOCOL_VERSION, type EngineMessage } from '../../src/shared/ports/protocol';

describe("the engine's door for window messages", () => {
  it('answers a request it cannot read with a notice instead of silence', () => {
    const replies: EngineMessage[] = [];
    let handled = 0;
    const workspace = {
      handle: () => {
        handled += 1;
        return Promise.resolve();
      },
    };
    receive(
      { v: PROTOCOL_VERSION, type: 'send', sessionId: 's1', text: 'x'.repeat(200_001) },
      workspace,
      (m) => replies.push(m),
    );
    expect(handled).toBe(0);
    expect(replies).toEqual([
      {
        type: 'notice',
        message: expect.stringMatching(/^MalÖrpenCode couldn't take that request/) as string,
      },
    ]);
  });

  it('refuses a first message it cannot read under its own id, for the window waits for that', () => {
    const replies: EngineMessage[] = [];
    receive(
      {
        v: PROTOCOL_VERSION,
        type: 'start-session',
        requestId: 'r1',
        projectId: null,
        text: 'x'.repeat(200_001),
      },
      { handle: () => Promise.reject(new Error('never asked')) },
      (m) => replies.push(m),
    );
    expect(replies).toEqual([
      {
        type: 'session-refused',
        requestId: 'r1',
        reason: expect.stringMatching(/^Couldn't start that: .+\.$/) as string,
      },
    ]);
  });

  it('passes a good command on, and a failure back as a notice', async () => {
    const replies: EngineMessage[] = [];
    receive(
      { v: PROTOCOL_VERSION, type: 'hello' },
      { handle: () => Promise.reject(new Error('the bar is closed')) },
      (m) => replies.push(m),
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(replies).toEqual([{ type: 'notice', message: 'the bar is closed' }]);
  });
});

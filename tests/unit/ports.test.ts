import { describe, expect, it } from 'vitest';
import {
  PROTOCOL_VERSION,
  engineToRenderer,
  rendererToEngine,
} from '../../src/shared/ports/protocol';

const v = PROTOCOL_VERSION;

describe('the renderer-engine protocol', () => {
  it('accepts well-formed commands', () => {
    expect(
      rendererToEngine.safeParse({ v, type: 'send', sessionId: 's1', text: 'hi' }).success,
    ).toBe(true);
    expect(
      rendererToEngine.safeParse({
        v,
        type: 'decide-permission',
        sessionId: 's1',
        requestId: 'r1',
        decision: { behavior: 'deny', note: 'no' },
      }).success,
    ).toBe(true);
  });

  it('rejects another protocol version, unknown commands and malformed fields', () => {
    expect(rendererToEngine.safeParse({ v: v + 1, type: 'hello' }).success).toBe(false);
    expect(rendererToEngine.safeParse({ v, type: 'rm-rf' }).success).toBe(false);
    expect(rendererToEngine.safeParse({ v, type: 'send', sessionId: 's1', text: '' }).success).toBe(
      false,
    );
    expect(
      rendererToEngine.safeParse({
        v,
        type: 'decide-permission',
        sessionId: 's1',
        requestId: 'r1',
        decision: { behavior: 'allow-forever' },
      }).success,
    ).toBe(false);
  });

  it('accepts transcript events the engine sends and rejects ones it does not know', () => {
    const events = (event: unknown) =>
      engineToRenderer.safeParse({ v, type: 'session-events', sessionId: 's1', events: [event] })
        .success;
    expect(events({ kind: 'text', itemId: 'm:0', parentToolUseId: null, text: 'hello' })).toBe(
      true,
    );
    expect(events({ kind: 'text', itemId: 'm:0', text: 'no parent field' })).toBe(false);
    expect(events({ kind: 'execute', script: 'alert(1)' })).toBe(false);
  });
});

describe('project messages in the protocol', () => {
  const accepts = (command: object) => rendererToEngine.safeParse({ v, ...command }).success;

  it('start a session in a project or in none, but never without saying which', () => {
    expect(accepts({ type: 'new-session', projectId: 'p1' })).toBe(true);
    expect(accepts({ type: 'new-session', projectId: null })).toBe(true);
    expect(accepts({ type: 'new-session' })).toBe(false);
  });

  it('start one with its first message, which has something in it and says where it goes', () => {
    const first = { type: 'start-session', requestId: 'r1', projectId: null, text: 'hi' };
    const image = { mediaType: 'image/png', data: 'iVBORw0KGgo=' };
    expect(accepts(first)).toBe(true);
    expect(accepts({ ...first, projectId: 'p1' })).toBe(true);
    expect(accepts({ ...first, text: '', images: [image] })).toBe(true);
    expect(accepts({ ...first, text: ' ' })).toBe(false);
    expect(accepts({ ...first, projectId: undefined })).toBe(false);
    expect(accepts({ ...first, requestId: undefined })).toBe(false);
  });

  it('carry a name of up to 100 characters, and a preview can be of an empty one', () => {
    for (const type of ['create-project', 'preview-project']) {
      expect(accepts({ type, name: 'n'.repeat(100) })).toBe(true);
      expect(accepts({ type, name: 'n'.repeat(101) })).toBe(false);
    }
    expect(accepts({ type: 'preview-project', name: '' })).toBe(true);
    expect(accepts({ type: 'make-project', projectId: 'p1', name: 'Trail log' })).toBe(true);
    expect(accepts({ type: 'make-project', name: 'Trail log' })).toBe(false);
  });
});

describe('images in the protocol', () => {
  const image = { mediaType: 'image/png', data: 'iVBORw0KGgo=' };

  it('caps what a send may carry, not what a transcript read back holds', () => {
    const many = Array.from({ length: 25 }, () => image);
    expect(
      engineToRenderer.safeParse({
        v,
        type: 'session-events',
        sessionId: 's1',
        events: [{ kind: 'user-turn', id: 'u1', text: 'look', images: many }],
      }).success,
    ).toBe(true);
    expect(
      rendererToEngine.safeParse({ v, type: 'send', sessionId: 's1', text: 'look', images: many })
        .success,
    ).toBe(false);
  });
});

describe('tool results in the protocol', () => {
  it('keep the pictures a tool returned', () => {
    const parsed = engineToRenderer.safeParse({
      v,
      type: 'session-events',
      sessionId: 's1',
      events: [
        {
          kind: 'tool-result',
          toolUseId: 't1',
          isError: false,
          content: '[image]',
          images: [{ mediaType: 'image/png', data: 'iVBORw0KGgo=' }],
          parentToolUseId: null,
        },
      ],
    });
    expect(
      parsed.success && parsed.data.type === 'session-events' && parsed.data.events[0],
    ).toMatchObject({
      images: [{ mediaType: 'image/png', data: 'iVBORw0KGgo=' }],
    });
  });
});

import { describe, expect, it } from 'vitest';
import {
  browserToolInput,
  engineToBrowser,
  browserToEngine,
  browserToRenderer,
  rendererToBrowser,
} from '../../src/shared/ports/browser';
import { PROTOCOL_VERSION } from '../../src/shared/ports/protocol';

const v = PROTOCOL_VERSION;

describe('the browser tool calls the engine sends main', () => {
  it('carry the session, the tool and its input', () => {
    expect(
      engineToBrowser.safeParse({
        v,
        type: 'call',
        id: 'c1',
        sessionId: 's1',
        tool: 'navigate',
        input: { url: 'https://example.com' },
      }).success,
    ).toBe(true);
    expect(engineToBrowser.safeParse({ v, type: 'close-session', sessionId: 's1' }).success).toBe(
      true,
    );
  });

  it('name only the browser tools', () => {
    expect(
      engineToBrowser.safeParse({
        v,
        type: 'call',
        id: 'c1',
        sessionId: 's1',
        tool: 'download',
        input: {},
      }).success,
    ).toBe(false);
  });

  it('come back as text and PNG pictures', () => {
    expect(
      browserToEngine.safeParse({
        v,
        type: 'result',
        id: 'c1',
        result: {
          content: [
            { type: 'text', text: 'Now on CH 1.' },
            { type: 'image', data: 'iVBORw0KGgo=', mimeType: 'image/png' },
          ],
          isError: false,
        },
      }).success,
    ).toBe(true);
    expect(
      browserToEngine.safeParse({
        v,
        type: 'result',
        id: 'c1',
        result: { content: [{ type: 'resource', uri: 'file:///etc/passwd' }], isError: false },
      }).success,
    ).toBe(false);
  });
});

describe("each browser tool's input", () => {
  it('takes what the tool needs', () => {
    expect(browserToolInput('navigate', { url: 'back' }).success).toBe(true);
    expect(browserToolInput('click', { ref: 'ref_3' }).success).toBe(true);
    expect(browserToolInput('click', { x: 10, y: 20, tab: 't1' }).success).toBe(true);
    expect(browserToolInput('type', { text: 'Bartender', ref: 'ref_4' }).success).toBe(true);
    expect(browserToolInput('wait_for', { ms: 10_000 }).success).toBe(true);
    expect(browserToolInput('tabs', {}).success).toBe(true);
  });

  it('refuses what it does not', () => {
    expect(browserToolInput('navigate', {}).success).toBe(false);
    expect(browserToolInput('click', {}).success).toBe(false);
    expect(browserToolInput('click', { x: 10 }).success).toBe(false);
    expect(browserToolInput('wait_for', { ms: 10_001 }).success).toBe(false);
    expect(browserToolInput('scroll', { direction: 'sideways' }).success).toBe(false);
  });
});

describe('the browser pane and main', () => {
  it('place the view, drive it from the address bar and hand over the wheel', () => {
    for (const command of [
      { type: 'show', sessionId: 's1', bounds: { x: 600, y: 80, width: 480, height: 700 } },
      { type: 'show', sessionId: null, bounds: null },
      { type: 'navigate', sessionId: 's1', tabId: 't1', address: 'malort.com' },
      { type: 'go', sessionId: 's1', tabId: 't1', direction: 'back' },
      { type: 'new-tab', sessionId: 's1' },
      { type: 'select-tab', sessionId: 's1', tabId: 't2' },
      { type: 'close-tab', sessionId: 's1', tabId: 't2' },
      { type: 'take-over', sessionId: 's1', takenOver: true },
    ]) {
      expect(rendererToBrowser.safeParse({ v, ...command }).success).toBe(true);
    }
  });

  it('refuse a view placed nowhere sensible, or an unknown command', () => {
    expect(
      rendererToBrowser.safeParse({
        v,
        type: 'show',
        sessionId: 's1',
        bounds: { x: 0, y: 0, width: -5, height: 100 },
      }).success,
    ).toBe(false);
    expect(rendererToBrowser.safeParse({ v, type: 'open-devtools', sessionId: 's1' }).success).toBe(
      false,
    );
    expect(
      rendererToBrowser.safeParse({ v: v + 1, type: 'new-tab', sessionId: 's1' }).success,
    ).toBe(false);
  });

  it("send the pane each session's tabs, who is driving and the latest notice", () => {
    expect(
      browserToRenderer.safeParse({
        v,
        type: 'state',
        sessionId: 's1',
        tabs: [
          {
            id: 't1',
            title: 'CH 1',
            url: 'http://ch1.localhost/',
            loading: false,
            canGoBack: true,
            canGoForward: false,
            notice: { kind: 'swap', text: 'You asked for off.localhost.' },
          },
        ],
        activeTabId: 't1',
        driving: 'claude',
      }).success,
    ).toBe(true);
    expect(browserToRenderer.safeParse({ v, type: 'closed', sessionId: 's1' }).success).toBe(true);
  });
});

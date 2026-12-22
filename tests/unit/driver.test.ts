import { EventEmitter } from 'node:events';
import type { WebContents } from 'electron';
import { describe, expect, it, vi } from 'vitest';
import { PageDriver } from '../../src/main/browser/driver';

/** A tab's debugger that takes every command, but for those `fails` picks. */
function tab(fails: (method: string, sessionId: string | undefined) => boolean = () => false) {
  const sent: string[] = [];
  const tabDebugger = Object.assign(new EventEmitter(), {
    isAttached: () => true,
    sendCommand(method: string, _params: unknown, sessionId?: string) {
      sent.push(`${sessionId ?? 'page'} ${method}`);
      return fails(method, sessionId)
        ? Promise.reject(new Error('Internal error'))
        : Promise.resolve({});
    },
  });
  const driver = new PageDriver({ debugger: tabDebugger } as unknown as WebContents);
  const frameOpens = (sessionId: string) =>
    tabDebugger.emit('message', {}, 'Target.attachedToTarget', {
      sessionId,
      targetInfo: { type: 'iframe' },
    });
  return { driver, sent, frameOpens };
}

const REMOVAL = 'Page.addScriptToEvaluateOnNewDocument';
const LET_GO = 'Runtime.runIfWaitingForDebugger';

describe('a frame of another site', () => {
  it('runs once peer connections are gone from it', async () => {
    const { driver, sent, frameOpens } = tab();
    await driver.withoutPeerConnections();
    frameOpens('frame');
    await vi.waitFor(() => expect(sent).toContain(`frame ${LET_GO}`));
    expect(sent.indexOf(`frame ${REMOVAL}`)).toBeLessThan(sent.indexOf(`frame ${LET_GO}`));
  });

  it('is tried again when that fails', async () => {
    let failures = 1;
    const { driver, sent, frameOpens } = tab(
      (method, sessionId) => sessionId === 'frame' && method === REMOVAL && failures-- > 0,
    );
    await driver.withoutPeerConnections();
    frameOpens('frame');
    await vi.waitFor(() => expect(sent).toContain(`frame ${LET_GO}`));
    expect(sent.filter((s) => s === `frame ${REMOVAL}`)).toHaveLength(2);
  });

  it('never runs when they can not be taken away', async () => {
    const { driver, sent, frameOpens } = tab(
      (method, sessionId) => sessionId === 'frame' && method === REMOVAL,
    );
    await driver.withoutPeerConnections();
    frameOpens('frame');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(sent).toContain(`frame ${REMOVAL}`);
    expect(sent).not.toContain(`frame ${LET_GO}`);
  });
});

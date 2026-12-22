import type { WebContents } from 'electron';
import type { AxNode } from './page-reading';
import { PACKAGE_NAME } from '../../shared/brand';

/**
 * Drives one tab through the Chrome DevTools Protocol, in-process (webContents.debugger, no
 * remote-debugging port). Input goes in as CDP events, so a tab that isn't on screen still
 * takes it. Page facts are read in an isolated world, where the page's own scripts can't change
 * what MalÖrpenCode reads.
 */

export interface Size {
  width: number;
  height: number;
}

export interface FieldFacts {
  tag: string;
  type: string;
  autocomplete: string;
  /** Text typed with focus here goes into it: a text input, a text area or editable content. */
  typeable: boolean;
}

export type Focus = { kind: 'none' } | { kind: 'hidden' } | ({ kind: 'field' } & FieldFacts);

const DESCRIBE_FIELD = `function () {
  const e = this;
  if (!e || !e.tagName) return null;
  const tag = e.tagName;
  const text = tag === 'INPUT' && !['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit'].includes(String(e.type));
  return {
    tag,
    type: String(e.type || ''),
    autocomplete: String(e.getAttribute('autocomplete') || ''),
    typeable: text || tag === 'TEXTAREA' || e.isContentEditable === true,
  };
}`;

/**
 * Runs first in every document and worker of a tab: no peer connections and no WebTransport, so
 * no traffic past the checkpoint. Pages get no shared workers either: a shared worker runs apart
 * from its tab, where the tab's driver can't reach it to take WebTransport away. The checkpoint
 * keeps service workers from starting, for the same reason.
 */
const NO_PEER_CONNECTIONS = `(() => {
  for (const name of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'RTCDataChannel', 'RTCIceTransport', 'RTCSctpTransport', 'RTCDtlsTransport', 'RTCRtpSender', 'RTCRtpReceiver', 'RTCRtpTransceiver', 'WebTransport', 'SharedWorker']) {
    try { Object.defineProperty(globalThis, name, { value: undefined, writable: false, configurable: false }); } catch (e) {}
  }
})();`;

/** The kinds of worker a page can start, each with WebTransport of its own. */
const WORKERS = new Set(['worker', 'shared_worker', 'service_worker']);

/** Finds the focused element through open shadow roots and same-site frames, from the top. */
const FOCUS_WALK = `(() => {
  let doc = document;
  let element = doc.activeElement;
  for (let depth = 0; depth < 32; depth++) {
    if (element && (element === doc.body || element === doc.documentElement) && (doc.designMode === 'on' || element.isContentEditable)) return element;
    if (!element || element === doc.body || element === doc.documentElement) return depth === 0 ? 'none' : 'hidden';
    if (element.shadowRoot) {
      if (!element.shadowRoot.activeElement) return element;
      element = element.shadowRoot.activeElement;
      continue;
    }
    if (['IFRAME', 'FRAME', 'OBJECT', 'EMBED'].includes(element.tagName)) {
      let inner = null;
      try { inner = element.contentDocument; } catch (e) { inner = null; }
      if (!inner) return 'hidden';
      doc = inner;
      element = inner.activeElement;
      continue;
    }
    return element;
  }
  return 'hidden';
})()`;

const KEYS: Record<string, { code: string; keyCode: number; text?: string }> = {
  Enter: { code: 'Enter', keyCode: 13, text: '\r' },
  Tab: { code: 'Tab', keyCode: 9 },
  Escape: { code: 'Escape', keyCode: 27 },
  Backspace: { code: 'Backspace', keyCode: 8 },
  Delete: { code: 'Delete', keyCode: 46 },
  ArrowUp: { code: 'ArrowUp', keyCode: 38 },
  ArrowDown: { code: 'ArrowDown', keyCode: 40 },
  ArrowLeft: { code: 'ArrowLeft', keyCode: 37 },
  ArrowRight: { code: 'ArrowRight', keyCode: 39 },
  Home: { code: 'Home', keyCode: 36 },
  End: { code: 'End', keyCode: 35 },
  PageUp: { code: 'PageUp', keyCode: 33 },
  PageDown: { code: 'PageDown', keyCode: 34 },
  Space: { code: 'Space', keyCode: 32, text: ' ' },
};

/** How often a frame is tried again when peer connections can't be taken away from it. */
const FRAME_TRIES = 3;
const SCREENSHOT_TIMEOUT_MS = 10_000;
const SHIFT = 8;
const MODIFIERS: Record<string, number> = {
  Alt: 1,
  Control: 2,
  Ctrl: 2,
  Meta: 4,
  Cmd: 4,
  Shift: SHIFT,
};

/** A key press the press_key tool was given: its modifiers and the key itself. */
export interface KeyPress {
  key: string;
  modifiers: number;
  /** True when it would type a printable character, which a guarded field must not get. */
  types: boolean;
}

export function parseKey(spec: string): KeyPress | null {
  const parts = spec.split('+').filter((p) => p.length > 0);
  const key = spec.endsWith('+') ? '+' : parts.pop();
  if (key === undefined) return null;
  let modifiers = 0;
  for (const part of parts) {
    const bit = MODIFIERS[part];
    if (bit === undefined) return null;
    modifiers |= bit;
  }
  const named = key === ' ' ? KEYS.Space : KEYS[key];
  if (!named && [...key].length !== 1) return null;
  const typesCharacter = [...key].length === 1 || key === 'Space';
  return { key, modifiers, types: typesCharacter && (modifiers & ~SHIFT) === 0 };
}

export class PageDriver {
  constructor(private readonly contents: WebContents) {}

  attach(): void {
    if (!this.contents.debugger.isAttached()) this.contents.debugger.attach('1.3');
  }

  /** Workers paused before their first script, each waiting for the removal to run in it. */
  private readonly workersToGuard = new Set<string>();
  private readonly firstScriptBreakpoints = new Map<string, string>();

  /**
   * Takes WebRTC and WebTransport away from every page, frame and worker the tab shows from now
   * on, frames of other sites included: both send traffic the request checkpoint never sees. Each
   * frame and worker waits, paused, until the removal has run in it. Runs once the tab has loaded
   * its first page, which is the local start page.
   */
  async withoutPeerConnections(): Promise<void> {
    this.contents.debugger.on(
      'message',
      (
        _event,
        method,
        params: { sessionId?: string; targetInfo?: { type?: string } },
        sessionId?: string,
      ) => {
        if (method === 'Target.attachedToTarget' && params.sessionId !== undefined) {
          const type = params.targetInfo?.type ?? '';
          void (WORKERS.has(type)
            ? this.guardWorker(params.sessionId)
            : this.guardFrame(params.sessionId));
        }
        if (
          method === 'Debugger.paused' &&
          sessionId !== undefined &&
          this.workersToGuard.delete(sessionId)
        ) {
          void this.releaseWorker(sessionId);
        }
      },
    );
    await this.guardTarget(undefined);
  }

  private async guardTarget(sessionId: string | undefined): Promise<void> {
    await this.send('Page.enable', {}, sessionId);
    await this.send(
      'Page.addScriptToEvaluateOnNewDocument',
      { source: NO_PEER_CONNECTIONS, runImmediately: true },
      sessionId,
    );
    await this.attachToNewFramesAndWorkers(sessionId);
  }

  /** A frame of another site waits to run until it is guarded; one that can't be never runs. */
  private async guardFrame(sessionId: string): Promise<void> {
    for (let tries = 0; tries < FRAME_TRIES; tries++) {
      try {
        await this.guardTarget(sessionId);
        await this.send('Runtime.runIfWaitingForDebugger', {}, sessionId);
        return;
      } catch {
        // The frame is gone, or was changing; it is still waiting.
      }
    }
  }

  /**
   * A new worker waits for its debugger before its scope is ready to evaluate in, so it is let
   * go only as far as its first script, and stopped there for the removal (releaseWorker). A
   * service worker takes no command until it is let go, so the commands are queued, in order,
   * ahead of the one that lets it go.
   */
  private async guardWorker(sessionId: string): Promise<void> {
    this.workersToGuard.add(sessionId);
    const queued = [
      this.send('Debugger.enable', {}, sessionId),
      this.send<{ breakpointId: string }>(
        'Debugger.setInstrumentationBreakpoint',
        { instrumentation: 'beforeScriptExecution' },
        sessionId,
      ).then(({ breakpointId }) => this.firstScriptBreakpoints.set(sessionId, breakpointId)),
      // Workers start workers of their own.
      this.attachToNewFramesAndWorkers(sessionId),
      this.send('Runtime.runIfWaitingForDebugger', {}, sessionId),
    ];
    const results = await Promise.allSettled(queued);
    if (results.some((result) => result.status === 'rejected')) {
      // A worker that couldn't be guarded is stopped rather than left to run unguarded.
      this.workersToGuard.delete(sessionId);
      await this.send('Runtime.terminateExecution', {}, sessionId).catch(() => undefined);
    }
  }

  /** Runs the removal in a worker stopped before its first script, then lets it run. */
  private async releaseWorker(sessionId: string): Promise<void> {
    try {
      const { exceptionDetails } = await this.send<{ exceptionDetails?: unknown }>(
        'Runtime.evaluate',
        { expression: NO_PEER_CONNECTIONS, silent: true },
        sessionId,
      );
      if (exceptionDetails !== undefined) return;
      const breakpointId = this.firstScriptBreakpoints.get(sessionId);
      this.firstScriptBreakpoints.delete(sessionId);
      if (breakpointId !== undefined)
        await this.send('Debugger.removeBreakpoint', { breakpointId }, sessionId);
      await this.send('Debugger.resume', {}, sessionId);
      await this.send('Debugger.disable', {}, sessionId);
    } catch {
      // A worker the removal couldn't reach stays stopped.
    }
  }

  private attachToNewFramesAndWorkers(sessionId: string | undefined): Promise<unknown> {
    return this.send(
      'Target.setAutoAttach',
      {
        autoAttach: true,
        waitForDebuggerOnStart: true,
        flatten: true,
        filter: [...['iframe', ...WORKERS].map((type) => ({ type, exclude: false }))],
      },
      sessionId,
    );
  }

  private send<T>(
    method: string,
    params: Record<string, unknown> = {},
    sessionId?: string,
  ): Promise<T> {
    return this.contents.debugger.sendCommand(method, params, sessionId) as Promise<T>;
  }

  /**
   * While a tab isn't on screen it is drawn at a fixed size of its own, so it can still be
   * pictured and clicked; on screen it takes the size of the pane.
   */
  async drawAt(size: Size | null): Promise<void> {
    if (size === null) {
      await this.send('Emulation.clearDeviceMetricsOverride');
      return;
    }
    await this.send('Emulation.setDeviceMetricsOverride', {
      width: size.width,
      height: size.height,
      deviceScaleFactor: 1,
      mobile: false,
    });
  }

  async accessibilityTree(): Promise<AxNode[]> {
    const { nodes } = await this.send<{ nodes: AxNode[] }>('Accessibility.getFullAXTree');
    return nodes;
  }

  /** Evaluates an expression in an isolated world of the page and returns its value. */
  async evaluate<T>(expression: string): Promise<T> {
    const contextId = await this.isolatedWorld();
    const { result, exceptionDetails } = await this.send<{
      result: { value?: unknown };
      exceptionDetails?: unknown;
    }>('Runtime.evaluate', { expression, contextId, returnByValue: true });
    if (exceptionDetails !== undefined) throw new Error('The page could not be read.');
    return result.value as T;
  }

  async text(): Promise<string> {
    return this.evaluate<string>(
      "document.body ? document.body.innerText : (document.documentElement ? document.documentElement.innerText : '')",
    );
  }

  /** What kind of field an element is, read where the page can't fake it. */
  async field(backendNodeId: number): Promise<FieldFacts | null> {
    const objectId = await this.objectFor(backendNodeId);
    return this.describe(objectId);
  }

  /**
   * The element that really has focus, as deep as MalÖrpenCode can see: into open shadow roots and
   * into frames of the page's own site. When the focus sits where it can't look (a closed
   * shadow root, a frame of another site), that is `hidden`: typing there is refused.
   */
  async focused(): Promise<Focus> {
    const contextId = await this.isolatedWorld();
    const { result } = await this.send<{
      result: { type: string; value?: unknown; objectId?: string };
    }>('Runtime.evaluate', { expression: FOCUS_WALK, contextId, returnByValue: false });
    if (result.type === 'string')
      return result.value === 'hidden' ? { kind: 'hidden' } : { kind: 'none' };
    if (result.objectId === undefined) return { kind: 'none' };
    const { node } = await this.send<{ node: { shadowRoots?: { shadowRootType?: string }[] } }>(
      'DOM.describeNode',
      { objectId: result.objectId, depth: 1, pierce: true },
    );
    if ((node.shadowRoots ?? []).some((root) => root.shadowRootType === 'closed')) {
      return { kind: 'hidden' };
    }
    const facts = await this.describe(result.objectId);
    return facts === null ? { kind: 'none' } : { kind: 'field', ...facts };
  }

  private async describe(objectId: string): Promise<FieldFacts | null> {
    const { result } = await this.send<{ result: { value?: unknown } }>('Runtime.callFunctionOn', {
      objectId,
      functionDeclaration: DESCRIBE_FIELD,
      returnByValue: true,
    });
    return (result.value ?? null) as FieldFacts | null;
  }

  async focus(backendNodeId: number): Promise<void> {
    await this.send('DOM.focus', { backendNodeId });
  }

  /** The middle of an element, scrolled into view first, in CSS pixels. */
  async centerOf(backendNodeId: number): Promise<{ x: number; y: number }> {
    await this.send('DOM.scrollIntoViewIfNeeded', { backendNodeId }).catch(() => undefined);
    const { quads } = await this.send<{ quads: number[][] }>('DOM.getContentQuads', {
      backendNodeId,
    });
    const quad = quads[0];
    if (!quad || quad.length < 8)
      throw new Error("That element isn't on the page where it can be clicked.");
    const xs = [quad[0], quad[2], quad[4], quad[6]] as number[];
    const ys = [quad[1], quad[3], quad[5], quad[7]] as number[];
    return {
      x: xs.reduce((a, b) => a + b, 0) / 4,
      y: ys.reduce((a, b) => a + b, 0) / 4,
    };
  }

  async click(x: number, y: number): Promise<void> {
    const at = { x, y, button: 'left', clickCount: 1 };
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...at });
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at });
  }

  async insertText(text: string): Promise<void> {
    await this.send('Input.insertText', { text });
  }

  async press(press: KeyPress): Promise<void> {
    const named = press.key === ' ' ? KEYS.Space : KEYS[press.key];
    const plain = (press.modifiers & ~SHIFT) === 0;
    const text = plain ? (named?.text ?? (press.types ? press.key : undefined)) : undefined;
    const base = {
      key: named === KEYS.Space ? ' ' : press.key,
      code: named?.code ?? keyCodeName(press.key),
      windowsVirtualKeyCode: named?.keyCode ?? press.key.toUpperCase().charCodeAt(0),
      modifiers: press.modifiers,
    };
    await this.send('Input.dispatchKeyEvent', {
      type: text === undefined ? 'rawKeyDown' : 'keyDown',
      ...base,
      ...(text !== undefined && { text, unmodifiedText: text }),
    });
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
  }

  async wheel(x: number, y: number, deltaX: number, deltaY: number): Promise<void> {
    await this.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX, deltaY });
  }

  async viewport(): Promise<Size> {
    return this.evaluate<Size>('({ width: innerWidth, height: innerHeight })');
  }

  /** A PNG of what the tab shows, at one image pixel per CSS pixel. */
  async screenshot(): Promise<string> {
    const { width, height } = await this.viewport();
    const ratio = await this.evaluate<number>('devicePixelRatio');
    // A tab that can't be drawn never answers; a stuck picture must not hold up the turn.
    const { data } = await withDeadline(
      this.send<{ data: string }>('Page.captureScreenshot', {
        format: 'png',
        clip: { x: 0, y: 0, width, height, scale: ratio > 0 ? 1 / ratio : 1 },
      }),
      SCREENSHOT_TIMEOUT_MS,
      "The tab couldn't be pictured in time.",
    );
    return data;
  }

  private async objectFor(backendNodeId: number): Promise<string> {
    const contextId = await this.isolatedWorld();
    const { object } = await this.send<{ object: { objectId?: string } }>('DOM.resolveNode', {
      backendNodeId,
      executionContextId: contextId,
    });
    if (object.objectId === undefined) throw new Error("That element isn't on the page any more.");
    return object.objectId;
  }

  private async isolatedWorld(): Promise<number> {
    const { frameTree } = await this.send<{ frameTree: { frame: { id: string } } }>(
      'Page.getFrameTree',
    );
    const { executionContextId } = await this.send<{ executionContextId: number }>(
      'Page.createIsolatedWorld',
      { frameId: frameTree.frame.id, worldName: PACKAGE_NAME, grantUniveralAccess: false },
    );
    return executionContextId;
  }
}

function withDeadline<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer));
}

function keyCodeName(key: string): string {
  if (/^[a-z]$/i.test(key)) return `Key${key.toUpperCase()}`;
  if (/^\d$/.test(key)) return `Digit${key}`;
  return key;
}

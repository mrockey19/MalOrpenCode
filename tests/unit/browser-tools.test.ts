import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  browserMcpServer,
  browserToolCall,
  type BrowserLink,
} from '../../src/engine/mcp/browser-tools';
import { PortBrowserLink, type BrowserPort } from '../../src/engine/mcp/browser-link';
import { BROWSER_SERVER } from '../../src/shared/brand';
import type { BrowserToolResult } from '../../src/shared/ports/browser';
import { PROTOCOL_VERSION } from '../../src/shared/ports/protocol';

/** A browser host stand-in: it answers every call with the call it got. */
function echoLink() {
  const calls: { sessionId: string; tool: string; input: Record<string, unknown> }[] = [];
  const link: BrowserLink = {
    call(sessionId, tool, input) {
      calls.push({ sessionId, tool, input });
      return Promise.resolve({
        content: [{ type: 'text', text: `${tool} for ${sessionId}` }],
        isError: false,
      });
    },
    closeSession: () => undefined,
  };
  return { link, calls };
}

async function connect(link: BrowserLink, sessionId: string) {
  const server = browserMcpServer(link, sessionId);
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.instance.connect(serverSide);
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(clientSide);
  return { server, client };
}

describe('the openlort_browser MCP server', () => {
  it('offers the browser tools under its own name', async () => {
    const { server, client } = await connect(echoLink().link, 's1');
    expect(server.name).toBe(BROWSER_SERVER);
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(
      [
        'click',
        'console',
        'find',
        'get_text',
        'navigate',
        'press_key',
        'read_page',
        'screenshot',
        'scroll',
        'tabs',
        'type',
        'wait_for',
      ].sort(),
    );
    const readPage = tools.find((t) => t.name === 'read_page');
    expect(readPage?.annotations?.readOnlyHint).toBe(true);
    expect(tools.find((t) => t.name === 'click')?.annotations?.readOnlyHint).toBe(false);
    await client.close();
  });

  it("sends each call to the browser as this session's", async () => {
    const { link, calls } = echoLink();
    const { client } = await connect(link, 'session-a');
    const result = await client.callTool({
      name: 'navigate',
      arguments: { url: 'https://example.com' },
    });
    expect(calls).toEqual([
      { sessionId: 'session-a', tool: 'navigate', input: { url: 'https://example.com' } },
    ]);
    expect(result.content).toEqual([{ type: 'text', text: 'navigate for session-a' }]);
    await client.close();
  });

  it('passes pictures and refusals back as the browser gave them', async () => {
    const answer: BrowserToolResult = {
      content: [
        { type: 'text', text: 'refused: password field' },
        { type: 'image', data: 'iVBORw0KGgo=', mimeType: 'image/png' },
      ],
      isError: true,
    };
    const link: BrowserLink = {
      call: () => Promise.resolve(answer),
      closeSession: () => undefined,
    };
    const { client } = await connect(link, 's1');
    const result = await client.callTool({ name: 'type', arguments: { text: 'hunter2' } });
    expect(result).toMatchObject(answer);
    await client.close();
  });

  it('lets a replay call a tool by its full name, and leaves other tools alone', async () => {
    const { link, calls } = echoLink();
    await expect(
      browserToolCall(link, 's1', 'mcp__openlort_browser__find', { query: 'Order' }),
    ).resolves.toEqual({ content: [{ type: 'text', text: 'find for s1' }], isError: false });
    expect(browserToolCall(link, 's1', 'mcp__bar__pour', {})).toBeNull();
    expect(browserToolCall(link, 's1', 'mcp__openlort_browser__download', {})).toBeNull();
    expect(calls).toHaveLength(1);
  });
});

/** Main's end of the port, as far as the link can tell. */
function fakePort() {
  const sent: unknown[] = [];
  const listeners: ((event: { data: unknown }) => void)[] = [];
  const port: BrowserPort = {
    postMessage: (data) => sent.push(data),
    on: (_event, listener) => listeners.push(listener),
    start: () => undefined,
  };
  const reply = (data: unknown) => {
    for (const listener of listeners) listener({ data });
  };
  return { port, sent, reply };
}

describe('the link to the browser in main', () => {
  afterEach(() => vi.useRealTimers());

  it('sends a call over the port and hears its result', async () => {
    const link = new PortBrowserLink();
    const main = fakePort();
    link.attach(main.port);
    const pending = link.call('s1', 'screenshot', {});
    const call = main.sent[0] as { id: string };
    expect(main.sent[0]).toMatchObject({
      v: PROTOCOL_VERSION,
      type: 'call',
      sessionId: 's1',
      tool: 'screenshot',
      input: {},
    });
    main.reply({ v: 'junk' });
    main.reply({
      v: PROTOCOL_VERSION,
      type: 'result',
      id: call.id,
      result: { content: [{ type: 'text', text: 'ok' }], isError: false },
    });
    await expect(pending).resolves.toEqual({
      content: [{ type: 'text', text: 'ok' }],
      isError: false,
    });
  });

  it('holds calls made before main has connected, and sends them once it has', async () => {
    const link = new PortBrowserLink();
    const pending = link.call('s1', 'tabs', {});
    link.closeSession('s0');
    const main = fakePort();
    link.attach(main.port);
    expect(main.sent).toMatchObject([
      { type: 'call', tool: 'tabs' },
      { type: 'close-session', sessionId: 's0' },
    ]);
    const call = main.sent[0] as { id: string };
    main.reply({
      v: PROTOCOL_VERSION,
      type: 'result',
      id: call.id,
      result: { content: [], isError: false },
    });
    await expect(pending).resolves.toEqual({ content: [], isError: false });
  });

  it("answers with an error when the browser doesn't", async () => {
    vi.useFakeTimers();
    const link = new PortBrowserLink({ timeoutMs: 1_000 });
    link.attach(fakePort().port);
    const pending = link.call('s1', 'navigate', { url: 'https://example.com' });
    vi.advanceTimersByTime(1_001);
    await expect(pending).resolves.toEqual({
      content: [{ type: 'text', text: "The browser didn't answer in time." }],
      isError: true,
    });
  });
});

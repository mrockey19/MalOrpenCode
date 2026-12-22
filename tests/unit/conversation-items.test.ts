import { describe, expect, it } from 'vitest';
import { buildItems, sessionStatus, type Item } from '../../src/renderer/src/conversation/items';
import type { TranscriptEvent } from '../../src/shared/transcript';

const text = (itemId: string, value: string, parentToolUseId: string | null = null) =>
  ({ kind: 'text', itemId, text: value, parentToolUseId }) as const;
const delta = (itemId: string, value: string) =>
  ({ kind: 'text-delta', itemId, text: value, parentToolUseId: null }) as const;

describe('the conversation items', () => {
  it('grows streamed text in place, then settles it on the finished block', () => {
    const streaming = buildItems([
      { kind: 'user-turn', id: 'u1', text: 'hi' },
      delta('m1:0', 'Hel'),
      delta('m1:0', 'lo'),
    ]);
    expect(streaming).toEqual([
      { type: 'user', id: 'u1', text: 'hi' },
      { type: 'text', id: 'm1:0', text: 'Hello', streaming: true },
    ]);
    const settled = buildItems([
      { kind: 'user-turn', id: 'u1', text: 'hi' },
      delta('m1:0', 'Hel'),
      text('m1:0', 'Hello there.'),
    ]);
    expect(settled[1]).toEqual({
      type: 'text',
      id: 'm1:0',
      text: 'Hello there.',
      streaming: false,
    });
  });

  describe("say which turn they belong to, and how drunk that turn's own shot left him", () => {
    const usage = {
      inputTokens: 1,
      outputTokens: 2,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      costUsd: 0.01,
      totalCostUsd: 0.01,
    };
    const thinking = (itemId: string, parentToolUseId: string | null = null) =>
      ({ kind: 'thinking', itemId, text: '…', parentToolUseId }) as const;
    const shot = {
      kind: 'bar',
      id: 'b1',
      type: 'shot',
      label: 'Shot #5',
      state: 'buzzed',
    } as const;
    const drip = { kind: 'bar', id: 'b2', type: 'drip', label: 'Drip', state: 'lit' } as const;
    const agent = {
      kind: 'tool-call',
      toolUseId: 'a1',
      name: 'Agent',
      input: {},
      parentToolUseId: null,
    } as const;
    const finished = {
      kind: 'turn-finished',
      outcome: 'success',
      durationMs: 66_000,
      costUsd: 0.01,
    } as const;
    const settled = (events: TranscriptEvent[]) => {
      const flat = (items: Item[]): Item[] =>
        items.flatMap((i) => (i.type === 'tool' ? [i, ...flat(i.children)] : [i]));
      return flat(buildItems(events)).flatMap((item): object[] => {
        if (item.type !== 'thinking' && item.type !== 'usage') return [];
        const { turnId, state } = item;
        return item.type === 'thinking'
          ? [{ turnId, state, place: item.place }]
          : [{ turnId, state, durationMs: item.durationMs }];
      });
    };

    it('the same live, where a drip comes mid-turn, and read back, where it comes last', () => {
      const prompt = { kind: 'user-turn', id: 'u1', text: 'hi' } as const;
      const live = settled([
        prompt,
        shot,
        thinking('m1:0'),
        agent,
        thinking('s1:0', 'a1'),
        drip,
        thinking('m2:0'),
        { kind: 'usage', usage },
        finished,
      ]);
      expect(live).toEqual([
        { turnId: 'u1', state: 'buzzed', place: 0 },
        { turnId: 'u1', state: 'buzzed', place: 0 },
        { turnId: 'u1', state: 'buzzed', place: 1 },
        { turnId: 'u1', state: 'buzzed', durationMs: 66_000 },
      ]);
      const readBack = settled([
        prompt,
        shot,
        thinking('x:0'),
        agent,
        thinking('y:0', 'a1'),
        thinking('z:0'),
        { kind: 'usage', usage },
        finished,
        drip,
      ]);
      expect(readBack).toEqual(live);
    });

    it('with no time for a turn that was stopped or failed, or that nobody timed', () => {
      const prompt = { kind: 'user-turn', id: 'u1', text: 'hi' } as const;
      for (const outcome of ['interrupted', 'error'] as const) {
        expect(settled([prompt, shot, { kind: 'usage', usage }, { ...finished, outcome }])).toEqual(
          [{ turnId: 'u1', state: 'buzzed', durationMs: undefined }],
        );
      }
      expect(settled([prompt, shot, { kind: 'usage', usage }])).toEqual([
        { turnId: 'u1', state: 'buzzed', durationMs: undefined },
      ]);
    });

    it('the same live and read back when Claude went on by himself after the turn', () => {
      const prompt = { kind: 'user-turn', id: 'u1', text: 'hi' } as const;
      const used = { kind: 'usage', usage } as const;
      const live = settled([
        prompt,
        shot,
        used,
        finished,
        { kind: 'status', status: 'idle' },
        thinking('m2:0'),
        { kind: 'usage', usage: { ...usage, outputTokens: 9 } },
        { ...finished, durationMs: 4_000 },
      ]);
      expect(live).toEqual([
        { turnId: 'u1', state: 'buzzed', durationMs: 66_000 },
        { turnId: 'u1', state: 'buzzed', place: 0 },
      ]);
      expect(settled([prompt, shot, used, finished, thinking('x:0')])).toEqual(live);
    });

    it("without an earlier turn's shot when the bar has nothing on this one", () => {
      expect(
        settled([
          { kind: 'user-turn', id: 'u1', text: 'hi' },
          shot,
          { kind: 'user-turn', id: 'u2', text: 'again' },
          thinking('m1:0'),
        ]),
      ).toEqual([{ turnId: 'u2', state: undefined, place: 0 }]);
    });
  });

  it('pairs tool calls with their results and nests a subagent under its Agent call', () => {
    const events: TranscriptEvent[] = [
      { kind: 'tool-call', toolUseId: 'a1', name: 'Agent', input: {}, parentToolUseId: null },
      {
        kind: 'subagent-start',
        toolUseId: 'a1',
        agentType: 'general-purpose',
        description: 'read',
      },
      {
        kind: 'tool-call',
        toolUseId: 'r1',
        name: 'Read',
        input: { file_path: '/x' },
        parentToolUseId: 'a1',
      },
      {
        kind: 'tool-result',
        toolUseId: 'r1',
        isError: false,
        content: 'menu',
        parentToolUseId: 'a1',
      },
      text('s1:0', 'It is a menu.', 'a1'),
      {
        kind: 'tool-result',
        toolUseId: 'a1',
        isError: false,
        content: 'done',
        parentToolUseId: null,
      },
      { kind: 'subagent-end', toolUseId: 'a1' },
    ];
    const [agent] = buildItems(events);
    expect(agent).toMatchObject({
      type: 'tool',
      name: 'Agent',
      result: { isError: false, content: 'done' },
      subagent: { agentType: 'general-purpose', description: 'read', done: true },
    });
    expect(agent?.type === 'tool' && agent.children.map((c) => c.type)).toEqual(['tool', 'text']);
  });

  it('keeps a card open until it is answered, then records the answer', () => {
    const request = {
      requestId: 'p1',
      toolUseId: 't1',
      toolName: 'Bash',
      input: { command: 'ls' },
      alwaysAllow: null,
      defaultToNo: false,
    };
    const open = buildItems([{ kind: 'permission-request', request }]);
    expect(open).toEqual([{ type: 'permission', id: 'p1', request, decision: null }]);
    const answered = buildItems([
      { kind: 'permission-request', request },
      { kind: 'permission-resolved', requestId: 'p1', decision: { behavior: 'allow-once' } },
    ]);
    expect(answered[0]).toMatchObject({ decision: { behavior: 'allow-once' } });
  });

  it('marks stopped and failed turns, but not finished ones', () => {
    const items = buildItems([
      { kind: 'turn-finished', outcome: 'success', durationMs: 1, costUsd: 0 },
      { kind: 'turn-finished', outcome: 'interrupted', durationMs: 1, costUsd: 0 },
      { kind: 'turn-finished', outcome: 'error', durationMs: 1, costUsd: 0, message: 'boom' },
    ]);
    expect(items.map((i) => i.type === 'turn-end' && [i.outcome, i.message])).toEqual([
      ['interrupted', undefined],
      ['error', 'boom'],
    ]);
  });
});

describe('the session status', () => {
  it('says what Claude is doing', () => {
    expect(sessionStatus([], false).phase).toBe('idle');
    expect(sessionStatus([{ kind: 'status', status: 'running' }], true).phase).toBe('working');
    expect(
      sessionStatus(
        [
          {
            kind: 'permission-request',
            request: {
              requestId: 'p1',
              toolUseId: 't1',
              toolName: 'Bash',
              input: {},
              alwaysAllow: null,
              defaultToNo: false,
            },
          },
        ],
        true,
      ).phase,
    ).toBe('waiting');
    expect(
      sessionStatus(
        [{ kind: 'turn-finished', outcome: 'interrupted', durationMs: 1, costUsd: 0 }],
        false,
      ).phase,
    ).toBe('stopped');
  });

  it('never says he is working when no turn of yours runs, so nothing offers to stop it', () => {
    const events: TranscriptEvent[] = [
      { kind: 'status', status: 'idle' },
      { kind: 'status', status: 'retrying', detail: 'Retrying (attempt 1 of 10)' },
    ];
    expect(sessionStatus(events, false).phase).toBe('retrying');
    events.push({ kind: 'status', status: 'running' });
    expect(sessionStatus(events, false).phase).toBe('idle');
    expect(sessionStatus(events, true).phase).toBe('working');
  });

  it('keeps saying a turn was stopped or failed once the engine reports it is idle', () => {
    const ended = (outcome: 'interrupted' | 'error') =>
      sessionStatus(
        [
          { kind: 'turn-finished', outcome, durationMs: 1, costUsd: 0 },
          { kind: 'status', status: 'idle' },
        ],
        false,
      ).phase;
    expect(ended('interrupted')).toBe('stopped');
    expect(ended('error')).toBe('failed');
  });

  it('reports the model and mode from the session start', () => {
    const status = sessionStatus(
      [
        {
          kind: 'session-started',
          sessionId: 's',
          model: 'claude-sonnet-5-5',
          cwd: '/tmp',
          permissionMode: 'default',
          tools: [],
          slashCommands: [],
          skills: [],
          mcpServers: [],
          apiKeySource: 'none',
          claudeCodeVersion: '2.1.353',
        },
      ],
      false,
    );
    expect(status).toMatchObject({ model: 'claude-sonnet-5-5', permissionMode: 'default' });
  });
});

describe('tool results with pictures', () => {
  it('keep the pictures on the card', () => {
    const [card] = buildItems([
      {
        kind: 'tool-call',
        toolUseId: 's1',
        name: 'mcp__openlort_browser__screenshot',
        input: {},
        parentToolUseId: null,
      },
      {
        kind: 'tool-result',
        toolUseId: 's1',
        isError: false,
        content: 'Tab t1: http://ch1.localhost/\n[image]',
        images: [{ mediaType: 'image/png', data: 'iVBORw0KGgo=' }],
        parentToolUseId: null,
      },
    ]);
    expect(card).toMatchObject({
      type: 'tool',
      result: { images: [{ mediaType: 'image/png', data: 'iVBORw0KGgo=' }] },
    });
  });
});

describe('how drunk each reply was', () => {
  it('takes the state of the latest pour before it, and none before any pour', () => {
    const items = buildItems([
      { kind: 'text', itemId: 'a', parentToolUseId: null, text: 'sober words' },
      { kind: 'bar', id: 'b1', type: 'shot', label: 'Shot #7 · Lit', state: 'lit' },
      { kind: 'text', itemId: 'b', parentToolUseId: null, text: 'lit words' },
      { kind: 'bar', id: 'b2', type: 'drip', label: 'Drip: shot #9 · Hammered', state: 'hammered' },
      { kind: 'text-delta', itemId: 'c', parentToolUseId: null, text: 'hammered words' },
    ]);
    const states = items.filter((i) => i.type === 'text').map((i) => i.state);
    expect(states).toEqual([undefined, 'lit', 'hammered']);
  });
});

import type { SDKMessage, SessionMessage } from '@anthropic-ai/claude-agent-sdk';
import { describe, expect, it } from 'vitest';
import { createSdkMessageMapper, mapSessionMessages } from '../../src/engine/claude/sdk-events';
import type { TranscriptEvent } from '../../src/shared/transcript';
import { scenarios } from '../fixtures/scenarios';

/** The recorded messages of a scenario, as the SDK delivered them. */
function recorded(type: string): SDKMessage[] {
  return scenarios.plainReply.steps.flatMap((step) =>
    'sdk' in step && step.sdk.type === type ? [step.sdk as unknown as SDKMessage] : [],
  );
}

const usageOf = (events: TranscriptEvent[]) =>
  events.flatMap((e) => (e.kind === 'usage' ? [e.usage] : []));

describe('reading Claude Code messages', () => {
  it("tells each turn's own cost from Claude Code's running total", () => {
    const [result] = recorded('result');
    if (result?.type !== 'result') throw new Error('no result in the recording');
    const total = result.total_cost_usd;
    const mapper = createSdkMessageMapper({ costBaselineUsd: 0.05 });

    const [first] = usageOf(mapper.map(result));
    expect(first?.totalCostUsd).toBe(total);
    expect(first?.costUsd).toBeCloseTo(total - 0.05, 10);

    const [second] = usageOf(mapper.map({ ...result, total_cost_usd: total + 0.01 }));
    expect(second?.costUsd).toBeCloseTo(0.01, 10);
    expect(second?.outputTokens).toBe(result.usage.output_tokens);
  });

  it('counts the whole total as the turn when the running total starts over', () => {
    const [result] = recorded('result');
    if (result?.type !== 'result') throw new Error('no result in the recording');
    const mapper = createSdkMessageMapper({ costBaselineUsd: 9 });
    const [usage] = usageOf(mapper.map(result));
    expect(usage?.costUsd).toBe(result.total_cost_usd);
  });

  it("reads the plan's usage windows from a rate-limit event", () => {
    const [event] = recorded('rate_limit_event');
    if (!event) throw new Error('no rate-limit event in the recording');
    expect(createSdkMessageMapper().map(event)).toEqual([
      {
        kind: 'plan-usage',
        usage: { fiveHour: null, sevenDay: { utilization: 0.2, resetsAt: 1_798_261_200_000 } },
      },
    ]);
  });
});

describe('a turn that was held up', () => {
  const retry = {
    type: 'system',
    subtype: 'api_retry',
    attempt: 1,
    max_retries: 10,
  } as unknown as SDKMessage;
  const status = (value: string | null) =>
    ({ type: 'system', subtype: 'status', status: value }) as unknown as SDKMessage;
  const [reply] = recorded('assistant');
  const started = {
    type: 'stream_event',
    event: { type: 'message_start', message: { id: 'm9' } },
    parent_tool_use_id: null,
  } as unknown as SDKMessage;
  /** The statuses the messages come out as, one after the other. */
  const statuses = (...messages: (SDKMessage | undefined)[]) => {
    const mapper = createSdkMessageMapper();
    return messages
      .flatMap((m) => (m === undefined ? [] : mapper.map(m)))
      .flatMap((e) => (e.kind === 'status' ? [e.status] : []));
  };

  it('is running again once an answer comes after a retry', () => {
    expect(statuses(retry, retry, started, reply)).toEqual(['retrying', 'retrying', 'running']);
    expect(statuses(retry, reply)).toEqual(['retrying', 'running']);
  });

  it('is running again once compacting is over', () => {
    expect(statuses(status('compacting'), status(null), started, reply)).toEqual([
      'compacting',
      'running',
    ]);
  });

  it('is left alone when nothing held it up, or when it ended there', () => {
    expect(statuses(status(null), status('requesting'), started, reply)).toEqual([]);
    const [result] = recorded('result');
    expect(statuses(retry, result, status(null))).toEqual(['retrying', 'idle']);
  });
});

describe('a transcript read back', () => {
  const row = (type: 'user' | 'assistant', uuid: string, content: unknown) =>
    ({
      type,
      uuid,
      session_id: 's1',
      message: { content },
      parent_tool_use_id: null,
      parent_agent_id: null,
    }) satisfies SessionMessage;
  const notice =
    '<task-notification>\n<task-id>b1</task-id>\n<status>completed</status>\n</task-notification>';
  const call = row('assistant', 'a1', [
    { type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'pnpm build' } },
  ]);
  const result = row('user', 'r1', [{ type: 'tool_result', tool_use_id: 't1', content: 'ok' }]);
  const says = (uuid: string) => row('assistant', uuid, [{ type: 'text', text: 'Done.' }]);

  it("keeps a turn whole when a background task's notice came in the middle of it", () => {
    const events = mapSessionMessages([
      row('user', 'u1', 'build it'),
      call,
      result,
      row('user', 'n1', notice),
      says('a2'),
    ]);
    expect(events.map((e) => e.kind)).toEqual(['user-turn', 'tool-call', 'tool-result', 'text']);
  });

  it("ends the user's turn where a notice after it set Claude going again", () => {
    const events = mapSessionMessages([
      row('user', 'u1', 'build it'),
      says('a1'),
      row('user', 'n1', [{ type: 'text', text: notice }]),
      says('a2'),
      row('user', 'u2', 'what is a <task-notification>?'),
    ]);
    expect(events.map((e) => (e.kind === 'status' ? e.status : e.kind))).toEqual([
      'user-turn',
      'text',
      'idle',
      'text',
      'user-turn',
    ]);
  });
});

describe('tool results', () => {
  it('keep the pictures a tool returned, as well as its text', () => {
    const mapper = createSdkMessageMapper();
    const events = mapper.map({
      type: 'user',
      message: {
        role: 'user',
        content: [
          {
            type: 'tool_result',
            tool_use_id: 'toolu_1',
            content: [
              { type: 'text', text: 'Took a picture of CH 1.' },
              {
                type: 'image',
                source: { type: 'base64', media_type: 'image/png', data: 'iVBORw0KGgo=' },
              },
            ],
          },
        ],
      },
      parent_tool_use_id: null,
      session_id: 's1',
    } as unknown as SDKMessage);
    expect(events).toEqual([
      {
        kind: 'tool-result',
        toolUseId: 'toolu_1',
        isError: false,
        content: 'Took a picture of CH 1.\n[image]',
        images: [{ mediaType: 'image/png', data: 'iVBORw0KGgo=' }],
        parentToolUseId: null,
      },
    ]);
  });

  it('carry no picture field when there was none', () => {
    const [event] = createSdkMessageMapper().map({
      type: 'user',
      message: {
        role: 'user',
        content: [{ type: 'tool_result', tool_use_id: 'toolu_2', content: 'done' }],
      },
      parent_tool_use_id: null,
      session_id: 's1',
    } as unknown as SDKMessage);
    expect(event).not.toHaveProperty('images');
  });
});

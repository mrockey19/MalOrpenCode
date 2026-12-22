import type {
  ModelInfo,
  SDKMessage,
  SDKRateLimitInfo,
  SessionMessage,
  SlashCommand,
} from '@anthropic-ai/claude-agent-sdk';
import {
  EFFORT_LEVELS,
  IMAGE_MEDIA_TYPES,
  type EffortLevel,
  type ImageAttachment,
  type PlanUsage,
  type PlanWindow,
  type TranscriptEvent,
  type TurnOutcome,
} from '../../shared/transcript';
import type { Catalog } from '../../shared/workspace';

/**
 * Translates Claude Code's SDK messages into transcript events.
 *
 * Streamed text arrives twice: as deltas while the model writes, then as the finished block.
 * Both carry the same item id (message id and block index) so the UI replaces the streamed
 * text with the final text instead of showing it twice.
 */

const SUBAGENT_TOOLS = new Set(['Agent', 'Task']);
const INTERRUPTED_REASONS = new Set(['aborted_streaming', 'aborted_tools']);
/** What Claude Code stores in a transcript where a turn was stopped. */
const INTERRUPTION_NOTE = /^\[Request interrupted by user/;
/** What Claude Code tells Claude, as if the user had said it, when a background task is done. */
const TASK_NOTICE = /^\s*<task-notification>/;

export interface SdkMessageMapper {
  map(message: SDKMessage): TranscriptEvent[];
}

export interface SdkMessageMapperOptions {
  /** The session's running cost before this run: Claude Code's totals carry on from it. */
  costBaselineUsd?: number;
}

export function createSdkMessageMapper(options: SdkMessageMapperOptions = {}): SdkMessageMapper {
  // Claude Code reports a running total; each turn's own cost is what the total grew by. A total
  // smaller than the last one means it started over (a /clear, or a resume that didn't carry it).
  let lastTotalUsd = options.costBaselineUsd ?? 0;
  // Block indexes seen while streaming, per message id, waiting for their finished block.
  const streamed = new Map<string, { index: number; type: 'text' | 'thinking' }[]>();
  let streamingMessageId: string | null = null;
  const blocks = new BlockMapper();
  // Whether the last thing Claude Code said was that it is retrying or compacting. It doesn't
  // always say when that is over; whatever comes next does.
  let heldUp = false;

  function held(event: Extract<TranscriptEvent, { kind: 'status' }>): TranscriptEvent[] {
    heldUp = true;
    return [event];
  }

  function goingAgain(): TranscriptEvent[] {
    if (!heldUp) return [];
    heldUp = false;
    return [{ kind: 'status', status: 'running' }];
  }

  function itemIdFor(messageId: string, type: 'text' | 'thinking', fallback: string): string {
    const pending = streamed.get(messageId);
    const at = pending?.findIndex((b) => b.type === type) ?? -1;
    if (pending && at >= 0) {
      const [block] = pending.splice(at, 1);
      return `${messageId}:${String(block?.index)}`;
    }
    return fallback;
  }

  return {
    map(message) {
      switch (message.type) {
        case 'system':
          if (message.subtype === 'init') {
            return [
              {
                kind: 'session-started',
                sessionId: message.session_id,
                model: message.model,
                cwd: message.cwd,
                permissionMode: message.permissionMode,
                tools: message.tools,
                slashCommands: message.slash_commands,
                skills: message.skills,
                mcpServers: message.mcp_servers.map((s) => ({ name: s.name, status: s.status })),
                apiKeySource: message.apiKeySource,
                claudeCodeVersion: message.claude_code_version,
              },
            ];
          }
          if (message.subtype === 'status') {
            return message.status === 'compacting'
              ? held({ kind: 'status', status: 'compacting' })
              : goingAgain();
          }
          if (message.subtype === 'api_retry') {
            return held({
              kind: 'status',
              status: 'retrying',
              detail: `Retrying (attempt ${String(message.attempt)} of ${String(message.max_retries)})`,
            });
          }
          return [];

        case 'stream_event': {
          const event = message.event;
          if (event.type === 'message_start') {
            streamingMessageId = event.message.id;
            return goingAgain();
          }
          if (streamingMessageId === null) return [];
          if (event.type === 'content_block_start') {
            const type = event.content_block.type;
            if (type === 'text' || type === 'thinking') {
              const list = streamed.get(streamingMessageId) ?? [];
              list.push({ index: event.index, type });
              streamed.set(streamingMessageId, list);
            }
            return [];
          }
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
            return [
              {
                kind: 'text-delta',
                itemId: `${streamingMessageId}:${String(event.index)}`,
                parentToolUseId: message.parent_tool_use_id,
                text: event.delta.text,
              },
            ];
          }
          return [];
        }

        case 'assistant': {
          const events = goingAgain();
          if (message.error === 'authentication_failed') {
            events.push({ kind: 'error', message: 'Claude Code is not signed in.' });
          }
          const id = message.message.id;
          message.message.content.forEach((block, position) => {
            const fallback = `${message.uuid}:${String(position)}`;
            if (block.type === 'text') {
              events.push(
                ...blocks.text(
                  itemIdFor(id, 'text', fallback),
                  block.text,
                  message.parent_tool_use_id,
                ),
              );
            } else if (block.type === 'thinking') {
              events.push({
                kind: 'thinking',
                itemId: itemIdFor(id, 'thinking', fallback),
                parentToolUseId: message.parent_tool_use_id,
                text: block.thinking,
              });
            } else if (block.type === 'tool_use') {
              events.push(
                ...blocks.toolUse(block.id, block.name, block.input, message.parent_tool_use_id),
              );
            }
          });
          return events;
        }

        case 'user':
          return blocks.toolResults(message.message.content, message.parent_tool_use_id);

        case 'result': {
          heldUp = false;
          const usage = message.usage;
          const reason = message.terminal_reason;
          const outcome: TurnOutcome =
            reason !== undefined && INTERRUPTED_REASONS.has(reason)
              ? 'interrupted'
              : message.subtype === 'success' && !message.is_error
                ? 'success'
                : 'error';
          const detail =
            message.subtype === 'success'
              ? message.is_error
                ? message.result
                : undefined
              : message.errors.join('\n') || undefined;
          const totalCostUsd = message.total_cost_usd;
          const costUsd = totalCostUsd >= lastTotalUsd ? totalCostUsd - lastTotalUsd : totalCostUsd;
          lastTotalUsd = totalCostUsd;
          return [
            {
              kind: 'usage',
              usage: {
                inputTokens: usage.input_tokens,
                outputTokens: usage.output_tokens,
                cacheReadTokens: usage.cache_read_input_tokens,
                cacheWriteTokens: usage.cache_creation_input_tokens,
                costUsd,
                totalCostUsd,
              },
            },
            {
              kind: 'turn-finished',
              outcome,
              durationMs: message.duration_ms,
              costUsd: message.total_cost_usd,
              ...(outcome === 'error' && detail !== undefined && { message: detail }),
            },
            { kind: 'status', status: 'idle' },
          ];
        }

        case 'rate_limit_event': {
          const usage = planUsageFrom(message.rate_limit_info);
          return usage === null ? [] : [{ kind: 'plan-usage', usage }];
        }

        default:
          return [];
      }
    },
  };
}

/**
 * The plan windows a rate-limit event tells of. Claude Code names the window the event is about
 * (`rateLimitType`, `utilization`) and, in newer versions, every window it knows
 * (`unifiedWindows`, which the SDK's declarations don't list yet).
 */
function planUsageFrom(info: SDKRateLimitInfo): PlanUsage | null {
  const windows: Record<string, PlanWindow> = {};
  if (info.rateLimitType !== undefined && typeof info.utilization === 'number') {
    windows[info.rateLimitType] = {
      utilization: info.utilization,
      resetsAt: info.resetsAt === undefined ? null : info.resetsAt * 1_000,
    };
  }
  const unified = (info as { unifiedWindows?: unknown }).unifiedWindows;
  if (isRecord(unified)) {
    for (const [name, raw] of Object.entries(unified)) {
      if (!isRecord(raw) || typeof raw.utilization !== 'number') continue;
      windows[name] = {
        utilization: raw.utilization,
        resetsAt: typeof raw.resetsAt === 'number' ? raw.resetsAt * 1_000 : null,
      };
    }
  }
  const fiveHour = windows.five_hour ?? null;
  const sevenDay = windows.seven_day ?? null;
  return fiveHour === null && sevenDay === null ? null : { fiveHour, sevenDay };
}

/** Claude Code's models and commands, as its initialize answer lists them. */
export function catalogFrom(
  models: Partial<ModelInfo>[],
  commands: Partial<SlashCommand>[],
): Catalog {
  const efforts = new Set<string>(EFFORT_LEVELS);
  return {
    models: models.flatMap((m) =>
      m.value === undefined
        ? []
        : [
            {
              value: m.value,
              displayName: m.displayName ?? m.value,
              description: m.description ?? '',
              efforts: (m.supportedEffortLevels ?? []).filter((e): e is EffortLevel =>
                efforts.has(e),
              ),
            },
          ],
    ),
    commands: commands.flatMap((c) =>
      c.name === undefined
        ? []
        : [{ name: c.name, description: c.description ?? '', argumentHint: c.argumentHint ?? '' }],
    ),
  };
}

/**
 * Translates a transcript read back from Claude Code (`getSessionMessages`) into events.
 * Only user prompts, finished assistant blocks and tool results are in a stored transcript.
 */
export function mapSessionMessages(messages: SessionMessage[]): TranscriptEvent[] {
  const blocks = new BlockMapper();
  const events: TranscriptEvent[] = [];
  // Whether Claude had more to say when the last entry of his own was written: he had just been
  // given something, or was waiting for a tool.
  let midTurn = false;
  for (const entry of messages) {
    const message = entry.message as { content?: unknown } | null;
    const content = message?.content;
    const own = entry.parent_tool_use_id === null;
    if (entry.type === 'user') {
      const prompt = own ? promptOf(content) : null;
      const carriesOn = midTurn;
      if (own) midTurn = true;
      if (prompt !== null && INTERRUPTION_NOTE.test(prompt.text)) {
        midTurn = false;
        events.push({ kind: 'turn-finished', outcome: 'interrupted', durationMs: 0, costUsd: 0 });
      } else if (prompt !== null && TASK_NOTICE.test(prompt.text)) {
        // Not a prompt: the turn it came in carries on. One that was over stays over, and what
        // Claude says next is his own doing.
        if (!carriesOn) events.push({ kind: 'status', status: 'idle' });
      } else if (prompt !== null) {
        events.push({
          kind: 'user-turn',
          id: entry.uuid,
          text: prompt.text,
          ...(prompt.images.length > 0 && { images: prompt.images }),
        });
      } else {
        events.push(...blocks.toolResults(content, entry.parent_tool_use_id));
      }
    } else if (entry.type === 'assistant' && Array.isArray(content)) {
      if (own) midTurn = (content as unknown[]).some((b) => isRecord(b) && b.type === 'tool_use');
      (content as unknown[]).forEach((raw, position) => {
        const block = raw as Record<string, unknown>;
        const itemId = `${entry.uuid}:${String(position)}`;
        if (block.type === 'text' && typeof block.text === 'string') {
          events.push(...blocks.text(itemId, block.text, entry.parent_tool_use_id));
        } else if (block.type === 'thinking' && typeof block.thinking === 'string') {
          events.push({
            kind: 'thinking',
            itemId,
            parentToolUseId: entry.parent_tool_use_id,
            text: block.thinking,
          });
        } else if (block.type === 'tool_use' && typeof block.id === 'string') {
          events.push(
            ...blocks.toolUse(block.id, String(block.name), block.input, entry.parent_tool_use_id),
          );
        }
      });
    }
  }
  return events;
}

/** The parts of a message shared by live and stored transcripts. */
class BlockMapper {
  private readonly subagents = new Set<string>();

  text(itemId: string, text: string, parentToolUseId: string | null): TranscriptEvent[] {
    return text.length === 0 ? [] : [{ kind: 'text', itemId, parentToolUseId, text }];
  }

  toolUse(
    id: string,
    name: string,
    rawInput: unknown,
    parentToolUseId: string | null,
  ): TranscriptEvent[] {
    const input = isRecord(rawInput) ? rawInput : {};
    const events: TranscriptEvent[] = [
      { kind: 'tool-call', toolUseId: id, name, input, parentToolUseId },
    ];
    if (SUBAGENT_TOOLS.has(name)) {
      this.subagents.add(id);
      events.push({
        kind: 'subagent-start',
        toolUseId: id,
        agentType:
          typeof input.subagent_type === 'string' ? input.subagent_type : 'general-purpose',
        description: typeof input.description === 'string' ? input.description : '',
      });
    }
    if (name === 'TodoWrite' && Array.isArray(input.todos)) {
      events.push({
        kind: 'task-list',
        items: (input.todos as unknown[]).filter(isRecord).map((t) => ({
          content: typeof t.content === 'string' ? t.content : '',
          status: typeof t.status === 'string' ? t.status : 'pending',
        })),
      });
    }
    return events;
  }

  toolResults(content: unknown, parentToolUseId: string | null): TranscriptEvent[] {
    if (!Array.isArray(content)) return [];
    const events: TranscriptEvent[] = [];
    for (const raw of content as unknown[]) {
      if (!isRecord(raw) || raw.type !== 'tool_result' || typeof raw.tool_use_id !== 'string') {
        continue;
      }
      const images = resultImages(raw.content);
      events.push({
        kind: 'tool-result',
        toolUseId: raw.tool_use_id,
        isError: raw.is_error === true,
        content: resultText(raw.content),
        ...(images.length > 0 && { images }),
        parentToolUseId,
      });
      if (this.subagents.delete(raw.tool_use_id)) {
        events.push({ kind: 'subagent-end', toolUseId: raw.tool_use_id });
      }
    }
    return events;
  }
}

/** A prompt the user wrote: its text and the images sent with it. Null for tool results. */
function promptOf(content: unknown): { text: string; images: ImageAttachment[] } | null {
  if (typeof content === 'string') return { text: content, images: [] };
  if (!Array.isArray(content)) return null;
  const parts = (content as unknown[]).filter(isRecord);
  if (parts.some((p) => p.type === 'tool_result')) return null;
  const text = parts
    .filter((p) => p.type === 'text' && typeof p.text === 'string')
    .map((p) => p.text as string);
  const images = parts.flatMap((p) => {
    const image = p.type === 'image' ? imageOf(p.source) : null;
    return image === null ? [] : [image];
  });
  return text.length > 0 || images.length > 0 ? { text: text.join('\n'), images } : null;
}

const MEDIA_TYPES = new Set<string>(IMAGE_MEDIA_TYPES);

function imageOf(source: unknown): ImageAttachment | null {
  if (!isRecord(source) || source.type !== 'base64' || typeof source.data !== 'string') return null;
  const mediaType = source.media_type;
  if (typeof mediaType !== 'string' || !MEDIA_TYPES.has(mediaType)) return null;
  return { mediaType: mediaType as ImageAttachment['mediaType'], data: source.data };
}

/** A prompt as Claude Code takes it: images first, then the text, under the prompt's own id. */
export function userMessageContent(
  text: string,
  images: ImageAttachment[],
): string | Record<string, unknown>[] {
  if (images.length === 0) return text;
  return [
    ...images.map((image) => ({
      type: 'image',
      source: { type: 'base64', media_type: image.mediaType, data: image.data },
    })),
    ...(text.length > 0 ? [{ type: 'text', text }] : []),
  ];
}

function resultText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return (content as unknown[])
    .filter(isRecord)
    .map((part) => {
      if (part.type === 'text' && typeof part.text === 'string') return part.text;
      if (part.type === 'image') return '[image]';
      return '';
    })
    .filter((s) => s.length > 0)
    .join('\n');
}

function resultImages(content: unknown): ImageAttachment[] {
  if (!Array.isArray(content)) return [];
  return (content as unknown[]).filter(isRecord).flatMap((part) => {
    const image = part.type === 'image' ? imageOf(part.source) : null;
    return image === null ? [] : [image];
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

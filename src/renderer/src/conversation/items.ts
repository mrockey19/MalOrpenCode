import type { BarState } from '../../../shared/bar';
import type {
  BarEventType,
  ImageAttachment,
  McpServerState,
  PermissionDecision,
  PermissionMode,
  PermissionRequest,
  QuestionAnswers,
  QuestionRequest,
  TranscriptEvent,
  TurnOutcome,
  Usage,
} from '../../../shared/transcript';

/** The turn an item belongs to, which what he says in it for good goes by. */
interface TurnOf {
  /** The id of the prompt that started the turn; empty before the first. */
  turnId: string;
  /** The state the turn's own shot left him in, whatever dripped later. */
  state?: BarState;
}

/** What the conversation column shows, built from a session's transcript events. */
export type Item =
  | { type: 'user'; id: string; text: string; images?: ImageAttachment[] }
  | {
      type: 'text';
      id: string;
      text: string;
      streaming: boolean;
      /** How drunk he was when he wrote it, by the latest pour before it. */
      state?: BarState;
    }
  | (TurnOf & {
      type: 'thinking';
      id: string;
      text: string;
      /** Which of the turn's thinking blocks it is, counting a subagent's apart. */
      place: number;
    })
  | {
      type: 'tool';
      id: string;
      name: string;
      input: Record<string, unknown>;
      result: { isError: boolean; content: string; images?: ImageAttachment[] } | null;
      children: Item[];
      subagent: { agentType: string; description: string; done: boolean } | null;
    }
  | {
      type: 'permission';
      id: string;
      request: PermissionRequest;
      decision: PermissionDecision | null;
    }
  | {
      type: 'question';
      id: string;
      request: QuestionRequest;
      answered: boolean;
      answers: QuestionAnswers | null;
    }
  | { type: 'tasks'; id: string; items: { content: string; status: string }[] }
  | { type: 'turn-end'; id: string; outcome: Exclude<TurnOutcome, 'success'>; message?: string }
  | (TurnOf & {
      type: 'usage';
      id: string;
      usage: Usage;
      /** How long the turn took. Stopped, failed and older turns have none. */
      durationMs?: number;
    })
  | { type: 'error'; id: string; message: string }
  | {
      type: 'bar';
      id: string;
      barType: BarEventType;
      /** The state this left him in, when it changed it. */
      state?: BarState;
      label: string;
      detail?: string;
    };

type ToolItem = Extract<Item, { type: 'tool' }>;

export function buildItems(events: TranscriptEvent[]): Item[] {
  const top: Item[] = [];
  const tools = new Map<string, ToolItem>();
  const texts = new Map<string, Extract<Item, { type: 'text' }>>();
  const permissions = new Map<string, Extract<Item, { type: 'permission' }>>();
  const questions = new Map<string, Extract<Item, { type: 'question' }>>();
  let counter = 0;
  let state: BarState | undefined;
  let turn: TurnOf = { turnId: '' };
  let thoughts = new Map<string | null, number>();
  let usage: Extract<Item, { type: 'usage' }> | null = null;
  // Claude can go on by himself after a turn, when a background task is done. That has no done
  // line of its own: nobody asked, and a reopened conversation couldn't tell what it took.
  let turnOver = false;

  const place = (item: Item, parent: string | null) => {
    const owner = parent === null ? undefined : tools.get(parent);
    (owner ? owner.children : top).push(item);
  };

  for (const event of events) {
    switch (event.kind) {
      case 'user-turn':
        turn = { turnId: event.id };
        thoughts = new Map();
        usage = null;
        turnOver = false;
        top.push({
          type: 'user',
          id: event.id,
          text: event.text,
          ...(event.images !== undefined && event.images.length > 0 && { images: event.images }),
        });
        break;
      case 'text-delta': {
        const existing = texts.get(event.itemId);
        if (existing) existing.text += event.text;
        else {
          const item = {
            type: 'text' as const,
            id: event.itemId,
            text: event.text,
            streaming: true,
            ...(state !== undefined && { state }),
          };
          texts.set(event.itemId, item);
          place(item, event.parentToolUseId);
        }
        break;
      }
      case 'text': {
        const existing = texts.get(event.itemId);
        if (existing) Object.assign(existing, { text: event.text, streaming: false });
        else {
          const item = {
            type: 'text' as const,
            id: event.itemId,
            text: event.text,
            streaming: false,
            ...(state !== undefined && { state }),
          };
          texts.set(event.itemId, item);
          place(item, event.parentToolUseId);
        }
        break;
      }
      case 'thinking': {
        const nth = thoughts.get(event.parentToolUseId) ?? 0;
        thoughts.set(event.parentToolUseId, nth + 1);
        place(
          { type: 'thinking', id: event.itemId, text: event.text, ...turn, place: nth },
          event.parentToolUseId,
        );
        break;
      }
      case 'tool-call': {
        const item: ToolItem = {
          type: 'tool',
          id: event.toolUseId,
          name: event.name,
          input: event.input,
          result: null,
          children: [],
          subagent: null,
        };
        tools.set(event.toolUseId, item);
        place(item, event.parentToolUseId);
        break;
      }
      case 'tool-result': {
        const tool = tools.get(event.toolUseId);
        if (tool) {
          tool.result = {
            isError: event.isError,
            content: event.content,
            ...(event.images && { images: event.images }),
          };
        }
        break;
      }
      case 'subagent-start': {
        const tool = tools.get(event.toolUseId);
        if (tool) {
          tool.subagent = {
            agentType: event.agentType,
            description: event.description,
            done: false,
          };
        }
        break;
      }
      case 'subagent-end': {
        const subagent = tools.get(event.toolUseId)?.subagent;
        if (subagent) subagent.done = true;
        break;
      }
      case 'task-list':
        top.push({ type: 'tasks', id: `tasks-${String(counter++)}`, items: event.items });
        break;
      case 'permission-request': {
        const item = {
          type: 'permission' as const,
          id: event.request.requestId,
          request: event.request,
          decision: null,
        };
        permissions.set(item.id, item);
        top.push(item);
        break;
      }
      case 'permission-resolved': {
        const item = permissions.get(event.requestId);
        if (item) item.decision = event.decision;
        break;
      }
      case 'question-request': {
        const item = {
          type: 'question' as const,
          id: event.request.requestId,
          request: event.request,
          answered: false,
          answers: null,
        };
        questions.set(item.id, item);
        top.push(item);
        break;
      }
      case 'question-resolved': {
        const item = questions.get(event.requestId);
        if (item) Object.assign(item, { answered: true, answers: event.answers });
        break;
      }
      case 'turn-finished':
        for (const t of texts.values()) t.streaming = false;
        if (event.outcome === 'success') {
          if (usage !== null && !turnOver) usage.durationMs = event.durationMs;
        } else {
          top.push({
            type: 'turn-end',
            id: `end-${String(counter++)}`,
            outcome: event.outcome,
            ...(event.message !== undefined && { message: event.message }),
          });
        }
        turnOver = true;
        break;
      case 'error':
        top.push({ type: 'error', id: `error-${String(counter++)}`, message: event.message });
        break;
      case 'usage':
        if (turnOver && usage !== null) break;
        usage = { type: 'usage', id: `usage-${String(counter++)}`, usage: event.usage, ...turn };
        top.push(usage);
        break;
      case 'bar':
        if (event.state !== undefined) {
          state = event.state;
          if (event.type === 'shot' || event.type === 'no-shot') turn.state = event.state;
        }
        top.push({
          type: 'bar',
          id: event.id,
          barType: event.type,
          ...(event.state !== undefined && { state: event.state }),
          label: event.label,
          ...(event.detail !== undefined && { detail: event.detail }),
        });
        break;
      case 'session-started':
      case 'status':
      case 'mcp-status':
      case 'plan-usage':
        break;
    }
  }
  return top;
}

export type Phase =
  'idle' | 'working' | 'waiting' | 'compacting' | 'retrying' | 'stopped' | 'failed';

export interface SessionStatus {
  phase: Phase;
  detail?: string;
  model?: string;
  permissionMode?: PermissionMode;
  claudeCodeVersion?: string;
  /** The session's MCP servers as Claude Code last reported them. */
  mcpServers?: McpServerState[];
  /** The slash commands and skills Claude Code listed when the session started. */
  slashCommands?: string[];
  skills?: string[];
}

/**
 * What the session is doing now, for the conversation's last line. `busy` while a turn runs or
 * Claude goes on by himself after one.
 */
export function sessionStatus(events: TranscriptEvent[], busy: boolean): SessionStatus {
  const status: SessionStatus = { phase: 'idle' };
  const openCards = new Set<string>();
  for (const event of events) {
    switch (event.kind) {
      case 'session-started':
        Object.assign(status, {
          model: event.model,
          permissionMode: event.permissionMode,
          claudeCodeVersion: event.claudeCodeVersion,
          mcpServers: event.mcpServers,
          slashCommands: event.slashCommands,
          skills: event.skills,
        });
        break;
      case 'mcp-status':
        status.mcpServers = event.servers;
        break;
      case 'permission-request':
      case 'question-request':
        openCards.add(event.request.requestId);
        break;
      case 'permission-resolved':
      case 'question-resolved':
        openCards.delete(event.requestId);
        break;
      case 'status':
        // Idle after a turn ends keeps saying how it ended.
        if (event.status === 'idle' && (status.phase === 'stopped' || status.phase === 'failed')) {
          break;
        }
        status.phase =
          event.status === 'running' ? 'working' : event.status === 'idle' ? 'idle' : event.status;
        status.detail = event.detail;
        break;
      case 'turn-finished':
        status.phase =
          event.outcome === 'interrupted'
            ? 'stopped'
            : event.outcome === 'error'
              ? 'failed'
              : 'idle';
        status.detail = event.message;
        openCards.clear();
        break;
      default:
        break;
    }
  }
  if (openCards.size > 0) status.phase = 'waiting';
  else if (
    busy &&
    (status.phase === 'idle' || status.phase === 'stopped' || status.phase === 'failed')
  ) {
    status.phase = 'working';
  } else if (!busy && status.phase === 'working') {
    // Left over from a retry or a compaction that ended with nothing more to do.
    status.phase = 'idle';
  }
  return status;
}

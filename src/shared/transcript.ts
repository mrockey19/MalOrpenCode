/**
 * The transcript model: everything the UI shows about a conversation, as one event union.
 * Engines translate Claude Code's messages into these events; the renderer never sees SDK types.
 */

import type { BarState } from './bar';

export type PermissionMode =
  'default' | 'acceptEdits' | 'plan' | 'auto' | 'dontAsk' | 'bypassPermissions';

export const PERMISSION_MODES: readonly PermissionMode[] = [
  'default',
  'acceptEdits',
  'plan',
  'auto',
  'dontAsk',
  'bypassPermissions',
];

export interface QuestionOption {
  label: string;
  description?: string;
}

export interface Question {
  question: string;
  header?: string;
  options: QuestionOption[];
  multiSelect: boolean;
}

/** The persistent choice an approval card may offer next to Allow once. */
export interface AlwaysAllowOffer {
  /**
   * Each rule in Claude Code's own notation (for example `Bash(npm test:*)`), with where it is
   * saved: only for this session, or in the project's local settings.
   */
  rules: { rule: string; savedTo: 'session' | 'project-local' }[];
}

export interface PermissionRequest {
  requestId: string;
  toolUseId: string;
  toolName: string;
  input: Record<string, unknown>;
  title?: string;
  description?: string;
  decisionReason?: string;
  /** A path outside the folders Claude Code may use, when that is why it asks. */
  blockedPath?: string;
  /** Null when the card offers no persistent choice. */
  alwaysAllow: AlwaysAllowOffer | null;
  /** The card opens on Deny and has no one-key approve. */
  defaultToNo: boolean;
}

export type PermissionDecision =
  { behavior: 'allow-once' } | { behavior: 'always-allow' } | { behavior: 'deny'; note?: string };

export interface QuestionRequest {
  requestId: string;
  toolUseId: string;
  questions: Question[];
}

/** Answers keyed by question text; a multi-select answer joins its labels with ", ". */
export type QuestionAnswers = Record<string, string>;

export type TurnOutcome = 'success' | 'interrupted' | 'error';

/** The image types Claude takes in a prompt. */
export const IMAGE_MEDIA_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'] as const;
export type ImageMediaType = (typeof IMAGE_MEDIA_TYPES)[number];

/** An image sent with a prompt, base64-encoded. */
export interface ImageAttachment {
  mediaType: ImageMediaType;
  data: string;
}

export interface McpServerState {
  name: string;
  /** For example connected, failed, needs-auth, pending or disabled. */
  status: string;
  error?: string;
}

/** One window of the user's Claude plan, as Claude Code reports it. */
export interface PlanWindow {
  /** The share of the window used, from 0 to 1. */
  utilization: number;
  /** When the window resets, in milliseconds since the epoch. */
  resetsAt: number | null;
}

/** How much of the user's plan is used: the 5-hour and the weekly windows, when known. */
export interface PlanUsage {
  fiveHour: PlanWindow | null;
  sevenDay: PlanWindow | null;
}

/** What one turn used: tokens of the main loop, and its estimated cost. */
export interface Usage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  /** This turn's estimated cost. */
  costUsd: number;
  /** The session's estimated cost so far, this turn included. */
  totalCostUsd: number;
}

export const EFFORT_LEVELS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
export type EffortLevel = (typeof EFFORT_LEVELS)[number];

export type TranscriptEvent =
  | {
      kind: 'session-started';
      sessionId: string;
      model: string;
      cwd: string;
      permissionMode: PermissionMode;
      tools: string[];
      slashCommands: string[];
      skills: string[];
      mcpServers: McpServerState[];
      apiKeySource: string;
      claudeCodeVersion: string;
    }
  | { kind: 'user-turn'; id: string; text: string; images?: ImageAttachment[] }
  | { kind: 'text-delta'; itemId: string; parentToolUseId: string | null; text: string }
  | { kind: 'text'; itemId: string; parentToolUseId: string | null; text: string }
  | { kind: 'thinking'; itemId: string; parentToolUseId: string | null; text: string }
  | {
      kind: 'tool-call';
      toolUseId: string;
      name: string;
      input: Record<string, unknown>;
      parentToolUseId: string | null;
    }
  | {
      kind: 'tool-result';
      toolUseId: string;
      isError: boolean;
      content: string;
      /** Pictures the tool returned, such as a browser screenshot. */
      images?: ImageAttachment[];
      parentToolUseId: string | null;
    }
  | { kind: 'subagent-start'; toolUseId: string; agentType: string; description: string }
  | { kind: 'subagent-end'; toolUseId: string }
  | { kind: 'task-list'; items: { content: string; status: string }[] }
  | { kind: 'permission-request'; request: PermissionRequest }
  | { kind: 'permission-resolved'; requestId: string; decision: PermissionDecision }
  | { kind: 'question-request'; request: QuestionRequest }
  | { kind: 'question-resolved'; requestId: string; answers: QuestionAnswers | null }
  | { kind: 'status'; status: 'running' | 'idle' | 'compacting' | 'retrying'; detail?: string }
  | { kind: 'usage'; usage: Usage }
  | { kind: 'mcp-status'; servers: McpServerState[] }
  /** Account-wide, not part of the conversation: the workspace takes it out of the transcript. */
  | { kind: 'plan-usage'; usage: PlanUsage }
  | {
      kind: 'turn-finished';
      outcome: TurnOutcome;
      durationMs: number;
      costUsd: number;
      message?: string;
    }
  | { kind: 'error'; message: string }
  /** Something at the bar: a shot poured, a drip, no shot, passing out, waking, the designated driver. */
  | {
      kind: 'bar';
      id: string;
      type: BarEventType;
      label: string;
      /** What Claude was told with it, when anything. */
      detail?: string;
      /** The state it left him in, which the display of what he says next goes by. */
      state?: BarState;
    };

export const BAR_EVENT_TYPES = [
  'shot',
  'drip',
  'no-shot',
  'passed-out',
  'woke',
  'designated-driver',
] as const;
export type BarEventType = (typeof BAR_EVENT_TYPES)[number];

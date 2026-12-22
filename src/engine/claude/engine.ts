import type {
  EffortLevel,
  ImageAttachment,
  McpServerState,
  PermissionDecision,
  PermissionMode,
  PermissionRequest,
  PlanUsage,
  QuestionAnswers,
  QuestionRequest,
  TranscriptEvent,
} from '../../shared/transcript';
import type { Catalog, RewindResult } from '../../shared/workspace';

/**
 * The Engine seam: how MalÖrpenCode drives Claude Code. Two adapters implement it: SdkEngine runs the
 * real Claude Code through the Agent SDK, and ScriptedEngine replays recorded scenarios for tests.
 */

export interface SessionSpec {
  /** Claude Code's session id. MalÖrpenCode picks it when it creates a session. */
  sessionId: string;
  /** The project folder the session works in. */
  cwd: string;
  /** True to continue a session Claude Code already has a transcript for. */
  resume: boolean;
  permissionMode: PermissionMode;
  model?: string;
  effort?: EffortLevel;
  /**
   * The session's estimated cost before this run. Claude Code reports a running total, so each
   * turn's own cost is the difference.
   */
  costBaselineUsd?: number;
}

/** A prompt to send. Its id becomes the message's id in Claude Code's transcript. */
export interface OutgoingMessage {
  id: string;
  text: string;
  images: ImageAttachment[];
}

/** What the app supplies to a run: the answers to the cards Claude Code raises. */
export interface EngineHost {
  decidePermission(request: PermissionRequest, signal: AbortSignal): Promise<PermissionDecision>;
  /** Null means the question card was dismissed without an answer. */
  answerQuestion(request: QuestionRequest, signal: AbortSignal): Promise<QuestionAnswers | null>;
  /** The bar's say in the run: what Claude is told each turn, and the gate on its tool calls. */
  bar?: BarHooks;
}

/** A tool call (or a skill's shell command) about to run, as the gate sees it. */
export interface GateCall {
  toolName: string;
  toolUseId: string;
  /** A shell command from a skill or slash command rather than a tool call. */
  skillShell?: true;
}

/** The gate's answer. It can only refuse; it never allows a call and never asks about one. */
export type GateAnswer = { decision: 'pass' } | { decision: 'deny'; message: string };

/**
 * The bar's hooks into a run. Each engine calls them where Claude Code's hooks fire: before a
 * prompt is taken, before each tool call, and after each one ran.
 */
export interface BarHooks {
  /** Context to add to the prompt Claude Code is taking (the bar-tab block), or null. */
  turnContext(): string | null;
  /** Decides a call before it runs. A throw refuses the call. */
  gate(call: GateCall): Promise<GateAnswer>;
  /** A call ran (a subagent's too); context to add to its result (a drip's block), or null. */
  afterToolCall(call: { toolUseId: string; mainThread: boolean }): string | null;
}

export interface Run {
  readonly sessionId: string;
  /** Every transcript event of this run, in order, until the run is closed. */
  readonly events: AsyncIterable<TranscriptEvent>;
  /** Starts a turn. The caller waits for `turn-finished` before sending the next one. */
  send(message: OutgoingMessage): void;
  interrupt(): Promise<void>;
  setModel(model: string | undefined): Promise<void>;
  /** Null goes back to the model's default effort. */
  setEffort(effort: EffortLevel | null): Promise<void>;
  setPermissionMode(mode: PermissionMode): Promise<void>;
  /**
   * Puts the files Claude changed with Write and Edit back as they were when the message was
   * sent. Shell commands and subagents' changes are not tracked. A dry run only reports.
   */
  rewindFiles(turnId: string, dryRun: boolean): Promise<RewindResult>;
  mcpStatus(): Promise<McpServerState[]>;
  /** The plan's usage windows, when Claude Code can tell; null when it can't. */
  planUsage(): Promise<PlanUsage | null>;
  close(): Promise<void>;
}

export interface SessionSummary {
  sessionId: string;
  title: string;
  lastModified: number;
  createdAt?: number;
  tag?: string;
  /** The folder the session ran in, when Claude Code knows it. */
  cwd?: string;
}

export interface AuthStatus {
  loggedIn: boolean;
  /** For example `claude.ai` for a subscription sign-in. */
  authMethod?: string;
  subscriptionType?: string;
  /** Set when the status couldn't be read at all. */
  error?: string;
}

export interface Engine {
  open(spec: SessionSpec, host: EngineHost): Run;
  listSessions(projectDir: string): Promise<SessionSummary[]>;
  /** The conversation so far, read from Claude Code's own transcript. */
  transcript(sessionId: string, projectDir: string): Promise<TranscriptEvent[]>;
  /**
   * Copies a conversation into a new session, up to just before one of its prompts, and tags
   * the copy as MalÖrpenCode's. Null when nothing comes before that prompt: the fork starts empty.
   */
  fork(sessionId: string, projectDir: string, beforeTurnId: string): Promise<string | null>;
  /** The models, slash commands and skills Claude Code offers in a project. */
  catalog(projectDir: string): Promise<Catalog>;
  authStatus(): Promise<AuthStatus>;
}

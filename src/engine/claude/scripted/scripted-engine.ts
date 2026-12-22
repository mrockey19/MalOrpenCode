import { randomUUID } from 'node:crypto';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import type {
  HookCallback,
  HookInput,
  PermissionResult,
  SDKMessage,
  SessionMessage,
} from '@anthropic-ai/claude-agent-sdk';
import { Channel } from '../channel';
import {
  type AuthStatus,
  type Engine,
  type EngineHost,
  type OutgoingMessage,
  type Run,
  type SessionSpec,
  type SessionSummary,
} from '../engine';
import { barHooks, type BarHookSet } from '../bar-hooks';
import { createCanUseTool } from '../permission-bridge';
import { browserToolCall, type BrowserLink } from '../../mcp/browser-tools';
import { createSdkMessageMapper, mapSessionMessages, userMessageContent } from '../sdk-events';
import type { Scenario, ScenarioStep } from './scenario';
import type { McpServerState, PermissionMode, TranscriptEvent } from '../../../shared/transcript';
import type { Catalog, RewindResult } from '../../../shared/workspace';
import { SESSION_TAG } from '../../../shared/brand';

export interface ScriptedEngineOptions {
  scenarios: Scenario[];
  /** Where the engine keeps its transcripts, standing in for Claude Code's own folder. */
  storeDir: string;
  /** Pause before each replayed message, so streaming can be watched and stopped. */
  stepDelayMs?: number;
  auth?: AuthStatus;
  /** What the engine offers in every project: a recording of what Claude Code offered. */
  catalog?: Catalog;
  /**
   * The browser the recorded browser tool calls go to. Each call runs for real, and its answer
   * takes the place of the recorded one, so a replay shows what the browser did this time.
   */
  browser?: BrowserLink;
}

interface StoredSessionMeta {
  sessionId: string;
  cwd: string;
  createdAt: number;
  lastModified: number;
  title: string;
  tag?: string;
}

/** The files one prompt's turn changed, each with what it held before (null: it didn't exist). */
interface Checkpoint {
  turnId: string;
  files: Record<string, string | null>;
}

/** The project folder in recordings; replays put the session's own folder in its place. */
const RECORDED_PROJECT = '/tmp/openlort-fixture';
const NO_DECISION: PermissionResult = { behavior: 'deny', message: 'No decision was made.' };
const REPLAY_PAUSED_KINDS = new Set(['stream_event', 'assistant', 'user']);
/** Modes in which Claude Code wouldn't have asked what the recording asked. */
const MODES_THAT_DONT_ASK = new Set<PermissionMode>(['bypassPermissions', 'auto']);

/**
 * Replays recorded conversations instead of running Claude Code. A prompt picks the scenario
 * whose recording started with the same text. Permission and question steps go through the
 * same bridge as the real engine, so the host's cards work as they do live; a denial ends the
 * turn with the denial as the tool's result. Transcripts are written as the replay goes, so they
 * survive a crash or quit just as Claude Code's do.
 *
 * The host's bar hooks run where Claude Code's would: before a prompt is taken, before each
 * recorded tool call (the gate may refuse it), and after each call's result. A recorded ask is
 * skipped in modes where Claude Code wouldn't have asked.
 *
 * A replayed Write or Edit that succeeded changes the file in the session's folder, as Claude
 * Code's would, after keeping what the file held, so files can be rewound to a prompt. Only
 * files inside the session's folder are touched, and the engine never deletes one: a file a
 * replay created stays when its turn is rewound.
 */
export class ScriptedEngine implements Engine {
  constructor(private readonly options: ScriptedEngineOptions) {
    mkdirSync(options.storeDir, { recursive: true });
  }

  open(spec: SessionSpec, host: EngineHost): Run {
    const events = new Channel<TranscriptEvent>();
    const emit = (event: TranscriptEvent) => events.push(event);
    const bar = host.bar === undefined ? undefined : barHooks(host.bar);
    const bridge = createCanUseTool(host, emit);
    const mapper = createSdkMessageMapper({ costBaselineUsd: spec.costBaselineUsd ?? 0 });
    const store = this.sessionStore(spec);
    const files = this.fileEffects(spec);
    const browsing = this.browserCalls(spec.sessionId);
    let initSent = false;
    let tagChecked = false;
    let current: AbortController | null = null;
    let replayed = Promise.resolve();
    let permissionMode: PermissionMode = spec.permissionMode;
    let mcpServers: McpServerState[] = [];

    const replay = async (turnId: string, text: string, abort: AbortController) => {
      const started = Date.now();
      const steps = this.stepsFor(text);
      if (steps === null) {
        emit({
          kind: 'text',
          itemId: randomUUID(),
          parentToolUseId: null,
          text: noScenarioText(text),
        });
        emit({ kind: 'turn-finished', outcome: 'success', durationMs: 0, costUsd: 0 });
        emit({ kind: 'status', status: 'idle' });
        return;
      }
      let denied: string | null = null;
      const deny = (toolUseId: string, message: string) => {
        denied = toolUseId;
        emit({
          kind: 'tool-result',
          toolUseId,
          isError: true,
          content: message,
          parentToolUseId: null,
        });
      };
      for (const [at, step] of steps.entries()) {
        if (abort.signal.aborted) break;
        if ('userTurn' in step) break;
        if ('interrupt' in step || 'undeclared' in step || 'goesOn' in step) continue;
        if ('permission' in step || 'question' in step) {
          if (denied !== null) continue;
          if ('permission' in step && MODES_THAT_DONT_ASK.has(permissionMode)) continue;
          const result = await this.ask(step, bridge, abort.signal);
          if (abort.signal.aborted) break;
          if (result.behavior === 'deny') {
            denied = 'permission' in step ? step.permission.toolUseID : step.question.toolUseID;
            emit({
              kind: 'tool-result',
              toolUseId: denied,
              isError: true,
              content: result.message,
              parentToolUseId: null,
            });
          }
          continue;
        }
        // Recorded messages are real wire data; the mapper reads them as the SDK delivers them.
        const recorded = {
          ...inProject(step.sdk, spec.cwd),
          session_id: spec.sessionId,
        } as SDKMessage;
        // After a denial nothing more of the turn is replayed, so no recorded call runs for real.
        if (denied !== null && recorded.type !== 'result') continue;
        const message = await browsing.live(recorded);
        if (message.type === 'system' && message.subtype === 'init') {
          if (initSent) continue;
          initSent = true;
          Object.assign(message, { cwd: spec.cwd, permissionMode });
          mcpServers = message.mcp_servers.map((s) => ({ name: s.name, status: s.status }));
        }
        if (REPLAY_PAUSED_KINDS.has(message.type))
          await pause(this.options.stepDelayMs, abort.signal);
        if (abort.signal.aborted) break;
        store.append(message);
        files.follow(turnId, message);
        for (const event of mapper.map(message)) emit(event);
        if (bar !== undefined && message.type === 'assistant') {
          const refusal = await gateCalls(bar, message, abort.signal);
          if (refusal !== null) deny(refusal.toolUseId, refusal.message);
        }
        if (bar !== undefined && message.type === 'user')
          await afterCalls(bar, message, abort.signal);
        if (message.type === 'result') {
          if (!tagChecked) {
            tagChecked = true;
            store.tagIfMissing();
          }
          if ('goesOn' in (steps[at + 1] ?? {})) continue;
          return;
        }
      }
      if (abort.signal.aborted) {
        store.append(interruptedNote(spec.sessionId));
        emit({
          kind: 'turn-finished',
          outcome: 'interrupted',
          durationMs: Date.now() - started,
          costUsd: 0,
        });
        emit({ kind: 'status', status: 'idle' });
      }
    };

    return {
      sessionId: spec.sessionId,
      events,
      send({ id, text, images }: OutgoingMessage) {
        emit({ kind: 'user-turn', id, text, ...(images.length > 0 && { images }) });
        emit({ kind: 'status', status: 'running' });
        store.appendPrompt(id, text, images);
        files.checkpoint(id);
        const abort = new AbortController();
        current = abort;
        replayed = (async () => {
          if (bar !== undefined) {
            await callHook(
              bar.callbacks.userPromptSubmit,
              {
                ...hookBase(spec),
                hook_event_name: 'UserPromptSubmit',
                prompt: text,
                source: 'sdk',
              },
              undefined,
              { signal: abort.signal },
            );
          }
          await replay(id, text, abort);
        })().finally(() => {
          if (current === abort) current = null;
        });
      },
      interrupt() {
        current?.abort();
        return Promise.resolve();
      },
      setModel() {
        return Promise.resolve();
      },
      setEffort() {
        return Promise.resolve();
      },
      setPermissionMode(mode) {
        permissionMode = mode;
        return Promise.resolve();
      },
      rewindFiles(turnId, dryRun) {
        return Promise.resolve(files.rewind(turnId, dryRun));
      },
      mcpStatus() {
        return Promise.resolve(mcpServers);
      },
      planUsage() {
        return Promise.resolve(null);
      },
      /** As with Claude Code, what the turn being cut off has left to say still comes. */
      async close() {
        current?.abort();
        await replayed.catch(() => undefined);
        events.close();
      },
    };
  }

  listSessions(projectDir: string): Promise<SessionSummary[]> {
    const metas = readdirSync(this.options.storeDir)
      .filter((f) => f.endsWith('.meta.json'))
      .map(
        (f) =>
          JSON.parse(readFileSync(join(this.options.storeDir, f), 'utf8')) as StoredSessionMeta,
      )
      .filter((m) => m.cwd === projectDir && existsSync(this.transcriptFile(m.sessionId)));
    return Promise.resolve(
      metas.map((m) => ({
        sessionId: m.sessionId,
        title: m.title,
        lastModified: m.lastModified,
        createdAt: m.createdAt,
        tag: m.tag,
      })),
    );
  }

  transcript(sessionId: string): Promise<TranscriptEvent[]> {
    return Promise.resolve(mapSessionMessages(this.readEntries(sessionId)));
  }

  fork(sessionId: string, projectDir: string, beforeTurnId: string): Promise<string | null> {
    const entries = this.readEntries(sessionId);
    const at = entries.findIndex((entry) => entry.uuid === beforeTurnId);
    if (at < 0) {
      return Promise.reject(
        new Error("That message isn't in Claude Code's transcript of this session."),
      );
    }
    if (at === 0) return Promise.resolve(null);
    const forkId = randomUUID();
    const copied = entries.slice(0, at).map((entry) => ({ ...entry, session_id: forkId }));
    writeFileSync(
      this.transcriptFile(forkId),
      copied.map((entry) => `${JSON.stringify(entry)}\n`).join(''),
    );
    const source = this.readMeta(sessionId);
    const now = Date.now();
    const meta: StoredSessionMeta = {
      sessionId: forkId,
      cwd: projectDir,
      createdAt: now,
      lastModified: now,
      title: source?.title ?? '',
      tag: SESSION_TAG,
    };
    writeFileSync(this.metaFile(forkId), JSON.stringify(meta));
    return Promise.resolve(forkId);
  }

  catalog(_projectDir: string): Promise<Catalog> {
    return Promise.resolve(this.options.catalog ?? { models: [], commands: [] });
  }

  authStatus(): Promise<AuthStatus> {
    return Promise.resolve(this.options.auth ?? { loggedIn: true, authMethod: 'claude.ai' });
  }

  private transcriptFile(sessionId: string): string {
    return join(this.options.storeDir, `${sessionId}.jsonl`);
  }

  private metaFile(sessionId: string): string {
    return join(this.options.storeDir, `${sessionId}.meta.json`);
  }

  private readMeta(sessionId: string): StoredSessionMeta | null {
    const file = this.metaFile(sessionId);
    return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as StoredSessionMeta) : null;
  }

  private readEntries(sessionId: string): SessionMessage[] {
    const file = this.transcriptFile(sessionId);
    if (!existsSync(file)) return [];
    return readFileSync(file, 'utf8')
      .split('\n')
      .filter((line) => line.trim().length > 0)
      .map((line) => JSON.parse(line) as SessionMessage);
  }

  private stepsFor(prompt: string): ScenarioStep[] | null {
    const wanted = prompt.trim();
    for (const scenario of this.options.scenarios) {
      const start = scenario.steps.findIndex(
        (s) => 'userTurn' in s && s.userTurn.trim() === wanted,
      );
      if (start >= 0) return scenario.steps.slice(start + 1);
    }
    return null;
  }

  private async ask(
    step: Extract<ScenarioStep, { permission: unknown } | { question: unknown }>,
    bridge: ReturnType<typeof createCanUseTool>,
    signal: AbortSignal,
  ): Promise<PermissionResult> {
    if ('question' in step) {
      const { input, toolUseID, requestId } = step.question;
      return (
        (await bridge('AskUserQuestion', input, {
          signal,
          toolUseID,
          requestId: unique(requestId),
        })) ?? NO_DECISION
      );
    }
    const { toolName, input, recordedDecision: _decision, requestId, ...rest } = step.permission;
    return (
      (await bridge(toolName, input, { signal, ...rest, requestId: unique(requestId) })) ??
      NO_DECISION
    );
  }

  private sessionStore(spec: SessionSpec) {
    const transcript = this.transcriptFile(spec.sessionId);
    const metaFile = this.metaFile(spec.sessionId);
    const touch = (title?: string) => {
      const now = Date.now();
      const meta: StoredSessionMeta = this.readMeta(spec.sessionId) ?? {
        sessionId: spec.sessionId,
        cwd: spec.cwd,
        createdAt: now,
        lastModified: now,
        title: '',
      };
      meta.lastModified = now;
      if (meta.title === '' && title !== undefined) meta.title = title.slice(0, 80);
      writeFileSync(metaFile, JSON.stringify(meta));
    };
    const tagIfMissing = () => {
      const meta = this.readMeta(spec.sessionId);
      if (!meta || meta.tag === SESSION_TAG) return;
      meta.tag = SESSION_TAG;
      writeFileSync(metaFile, JSON.stringify(meta));
    };
    const write = (entry: SessionMessage) => {
      appendFileSync(transcript, `${JSON.stringify(entry)}\n`);
      touch();
    };
    return {
      tagIfMissing,
      appendPrompt(uuid: string, text: string, images: OutgoingMessage['images']) {
        touch(text);
        write({
          type: 'user',
          uuid,
          session_id: spec.sessionId,
          message: { role: 'user', content: userMessageContent(text, images) },
          parent_tool_use_id: null,
          parent_agent_id: null,
        });
      },
      /** Keeps what Claude Code keeps in a session's main transcript, each entry with its own id. */
      append(message: SDKMessage) {
        if (
          (message.type !== 'assistant' && message.type !== 'user') ||
          message.parent_tool_use_id !== null
        ) {
          return;
        }
        write({
          type: message.type,
          uuid: randomUUID(),
          session_id: spec.sessionId,
          message: message.message,
          parent_tool_use_id: null,
          parent_agent_id: null,
        });
      },
    };
  }

  /**
   * Runs recorded browser tool calls against the real browser: a tool_use is noted, and when its
   * recorded result comes up, the call is made and the browser's answer replaces the recording.
   */
  private browserCalls(sessionId: string) {
    const browser = this.options.browser;
    const calls = new Map<string, { name: string; input: Record<string, unknown> }>();
    return {
      async live(message: SDKMessage): Promise<SDKMessage> {
        if (!browser) return message;
        if (message.type === 'assistant') {
          for (const block of message.message.content) {
            if (block.type === 'tool_use') {
              calls.set(block.id, {
                name: block.name,
                input: block.input as Record<string, unknown>,
              });
            }
          }
          return message;
        }
        if (message.type !== 'user' || !Array.isArray(message.message.content)) return message;
        const content = await Promise.all(
          message.message.content.map(async (block) => {
            if (block.type !== 'tool_result') return block;
            const call = calls.get(block.tool_use_id);
            const answer = call && browserToolCall(browser, sessionId, call.name, call.input);
            if (!answer) return block;
            const result = await answer;
            return {
              ...block,
              is_error: result.isError,
              content: result.content.map((part) =>
                part.type === 'text'
                  ? { type: 'text' as const, text: part.text }
                  : {
                      type: 'image' as const,
                      source: {
                        type: 'base64' as const,
                        media_type: part.mimeType,
                        data: part.data,
                      },
                    },
              ),
            };
          }),
        );
        return { ...message, message: { ...message.message, content } } as SDKMessage;
      },
    };
  }

  /** Plays the file changes of replayed Write and Edit calls, with a checkpoint per prompt. */
  private fileEffects(spec: SessionSpec) {
    const file = join(this.options.storeDir, `${spec.sessionId}.checkpoints.json`);
    const load = (): Checkpoint[] =>
      existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Checkpoint[]) : [];
    const save = (checkpoints: Checkpoint[]) => writeFileSync(file, JSON.stringify(checkpoints));
    const pending = new Map<string, { name: string; input: Record<string, unknown> }>();
    const inside = (path: unknown): string | null => {
      if (typeof path !== 'string') return null;
      const absolute = resolve(spec.cwd, path);
      const rel = relative(spec.cwd, absolute);
      return rel.startsWith('..') || isAbsolute(rel) ? null : absolute;
    };
    const read = (path: string) => (existsSync(path) ? readFileSync(path, 'utf8') : null);

    const apply = (turnId: string, name: string, input: Record<string, unknown>) => {
      const path = inside(input.file_path);
      if (path === null || !existsSync(dirname(path))) return;
      const before = read(path);
      let after: string;
      if (name === 'Write' && typeof input.content === 'string') {
        after = input.content;
      } else if (
        name === 'Edit' &&
        before !== null &&
        typeof input.old_string === 'string' &&
        typeof input.new_string === 'string'
      ) {
        after =
          input.replace_all === true
            ? before.split(input.old_string).join(input.new_string)
            : before.replace(input.old_string, () => input.new_string as string);
      } else {
        return;
      }
      const checkpoints = load();
      const checkpoint = checkpoints.find((c) => c.turnId === turnId);
      if (checkpoint && !(path in checkpoint.files)) checkpoint.files[path] = before;
      save(checkpoints);
      writeFileSync(path, after);
    };

    return {
      checkpoint(turnId: string) {
        save([...load(), { turnId, files: {} }]);
      },
      follow(turnId: string, message: SDKMessage) {
        if (message.type === 'assistant' && message.parent_tool_use_id === null) {
          for (const block of message.message.content) {
            if (block.type === 'tool_use' && (block.name === 'Write' || block.name === 'Edit')) {
              pending.set(block.id, {
                name: block.name,
                input: block.input as Record<string, unknown>,
              });
            }
          }
        }
        if (message.type === 'user' && Array.isArray(message.message.content)) {
          for (const block of message.message.content) {
            if (block.type !== 'tool_result') continue;
            const call = pending.get(block.tool_use_id);
            pending.delete(block.tool_use_id);
            if (call && block.is_error !== true) apply(turnId, call.name, call.input);
          }
        }
      },
      rewind(turnId: string, dryRun: boolean): RewindResult {
        const checkpoints = load();
        const at = checkpoints.findIndex((c) => c.turnId === turnId);
        if (at < 0) {
          return {
            canRewind: false,
            error: 'No checkpoint was kept for that message.',
            filesChanged: [],
            insertions: 0,
            deletions: 0,
          };
        }
        const targets = new Map<string, string | null>();
        for (const checkpoint of checkpoints.slice(at)) {
          for (const [path, before] of Object.entries(checkpoint.files)) {
            if (!targets.has(path)) targets.set(path, before);
          }
        }
        const result: RewindResult = {
          canRewind: true,
          filesChanged: [],
          insertions: 0,
          deletions: 0,
        };
        for (const [path, before] of targets) {
          const now = read(path);
          if (before === null || now === before) continue;
          result.filesChanged.push(path);
          result.insertions += lineCount(before);
          result.deletions += lineCount(now ?? '');
          if (!dryRun) writeFileSync(path, before);
        }
        return result;
      },
    };
  }
}

/** Calls one of the bar's hooks with the input Claude Code would give it. */
function callHook(
  hook: HookCallback,
  input: Record<string, unknown>,
  toolUseId: string | undefined,
  options: { signal: AbortSignal },
) {
  return hook(input as unknown as HookInput, toolUseId, options);
}

function hookBase(spec: SessionSpec) {
  return { session_id: spec.sessionId, transcript_path: '', cwd: spec.cwd };
}

/**
 * Runs the gate on each tool call a replayed message makes, as Claude Code's PreToolUse hook
 * would. For the first one refused, its id and why come back.
 */
async function gateCalls(
  bar: BarHookSet,
  message: Extract<SDKMessage, { type: 'assistant' }>,
  signal: AbortSignal,
): Promise<{ toolUseId: string; message: string } | null> {
  for (const block of message.message.content) {
    if (block.type !== 'tool_use') continue;
    const output = (await callHook(
      bar.callbacks.preToolUse,
      {
        session_id: message.session_id,
        transcript_path: '',
        cwd: '',
        hook_event_name: 'PreToolUse',
        tool_name: block.name,
        tool_input: block.input,
        tool_use_id: block.id,
        ...(message.parent_tool_use_id !== null && { agent_id: message.parent_tool_use_id }),
      },
      block.id,
      { signal },
    )) as {
      hookSpecificOutput?: { permissionDecision?: string; permissionDecisionReason?: string };
    };
    const verdict = output.hookSpecificOutput;
    if (verdict?.permissionDecision === 'deny') {
      return { toolUseId: block.id, message: verdict.permissionDecisionReason ?? '' };
    }
  }
  return null;
}

/** Tells the bar each replayed call ran, as Claude Code's PostToolUse hooks would. */
async function afterCalls(
  bar: BarHookSet,
  message: Extract<SDKMessage, { type: 'user' }>,
  signal: AbortSignal,
): Promise<void> {
  if (!Array.isArray(message.message.content)) return;
  for (const block of message.message.content) {
    if (block.type !== 'tool_result') continue;
    await callHook(
      bar.callbacks.postToolUse,
      {
        session_id: message.session_id,
        transcript_path: '',
        cwd: '',
        hook_event_name: block.is_error === true ? 'PostToolUseFailure' : 'PostToolUse',
        tool_name: '',
        tool_input: {},
        tool_use_id: block.tool_use_id,
        ...(block.is_error === true ? { error: '' } : { tool_response: block.content }),
        ...(message.parent_tool_use_id !== null && { agent_id: message.parent_tool_use_id }),
      },
      block.tool_use_id,
      { signal },
    );
  }
}

/** A recorded message with the recording's project folder swapped for the session's. */
function inProject<T>(recorded: T, cwd: string): T {
  const folder = JSON.stringify(cwd).slice(1, -1);
  return JSON.parse(JSON.stringify(recorded).split(RECORDED_PROJECT).join(folder)) as T;
}

function lineCount(text: string): number {
  return text.length === 0 ? 0 : text.split('\n').filter((line) => line.length > 0).length;
}

function interruptedNote(sessionId: string): SDKMessage {
  return {
    type: 'user',
    uuid: randomUUID(),
    session_id: sessionId,
    message: { role: 'user', content: [{ type: 'text', text: '[Request interrupted by user]' }] },
    parent_tool_use_id: null,
  };
}

/** Request ids are unique per call in Claude Code; a scenario replayed twice must not reuse them. */
function unique(requestId: string): string {
  return `${requestId}-${randomUUID().slice(0, 8)}`;
}

function noScenarioText(prompt: string): string {
  return `The scripted engine has no recording for "${prompt.slice(0, 60)}".`;
}

function pause(ms: number | undefined, signal: AbortSignal): Promise<void> {
  if (!ms) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}

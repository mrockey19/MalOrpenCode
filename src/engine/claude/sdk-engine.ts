import { execFile } from 'node:child_process';
import {
  forkSession,
  getSessionInfo,
  getSessionMessages,
  listSessions,
  query,
  tagSession,
  type HookCallbackMatcher,
  type HookEvent,
  type Query,
  type SDKControlGetUsageResponse,
  type SDKMessage,
  type SDKUserMessage,
} from '@anthropic-ai/claude-agent-sdk';
import { Channel } from './channel';
import {
  type AuthStatus,
  type Engine,
  type EngineHost,
  type Run,
  type SessionSpec,
  type SessionSummary,
} from './engine';
import { bundledClaudePath } from './claude-binary';
import { buildEngineEnvironment } from './environment';
import { barHooks, mergeHooks } from './bar-hooks';
import { createCanUseTool } from './permission-bridge';
import {
  catalogFrom,
  createSdkMessageMapper,
  mapSessionMessages,
  userMessageContent,
} from './sdk-events';
import { catalogProbeOptions, sessionOptions } from './session-options';
import { browserMcpServer, type BrowserLink } from '../mcp/browser-tools';
import type { PlanUsage, PlanWindow, TranscriptEvent } from '../../shared/transcript';
import type { Catalog } from '../../shared/workspace';
import { APP_NAME, BROWSER_SERVER, SESSION_TAG } from '../../shared/brand';

const CATALOG_TIMEOUT_MS = 60_000;
/** How long closing a session's process waits for it to finish before going on. */
const CLOSE_WAIT_MS = 5_000;

export interface SdkEngineOptions {
  /** The environment MalÖrpenCode itself was started with; Claude Code's is built from it. */
  hostEnv?: Record<string, string | undefined>;
  /** Sees every SDK message before it is translated; for live checks and fixture recording. */
  tap?: (sessionId: string, message: SDKMessage) => void;
  /** Hooks registered on every session this engine opens. */
  hooks?: Partial<Record<HookEvent, HookCallbackMatcher[]>>;
  /** Claude Code's stderr, line by line. */
  onStderr?: (sessionId: string, data: string) => void;
  /** Where each session's browser tools send their calls; without it, sessions have none. */
  browser?: BrowserLink;
}

/** Runs the real Claude Code through the Agent SDK, with the bundled binary. */
export class SdkEngine implements Engine {
  private constructor(
    /** The environment every Claude Code process of this engine runs in. */
    readonly environment: Record<string, string>,
    private readonly options: SdkEngineOptions,
    readonly environmentWarning: string | undefined,
  ) {}

  static async create(options: SdkEngineOptions = {}): Promise<SdkEngine> {
    const { env, warning } = await buildEngineEnvironment(options.hostEnv ?? process.env);
    return new SdkEngine(env, options, warning);
  }

  /** What Claude Code offers in each project folder, from the newest process that told. */
  private readonly catalogs = new Map<string, Promise<Catalog>>();

  open(spec: SessionSpec, host: EngineHost): Run {
    const input = new Channel<SDKUserMessage>();
    const events = new Channel<TranscriptEvent>();
    const emit = (event: TranscriptEvent) => events.push(event);
    const mapper = createSdkMessageMapper({ costBaselineUsd: spec.costBaselineUsd ?? 0 });
    const { tap, onStderr, browser } = this.options;
    const bar = host.bar === undefined ? undefined : barHooks(host.bar);
    const hooks = mergeHooks(this.options.hooks, bar?.hooks);
    const q = query({
      prompt: input,
      options: sessionOptions(spec, {
        env: this.environment,
        claudePath: bundledClaudePath(),
        canUseTool: createCanUseTool(host, emit),
        ...(hooks !== undefined && { hooks }),
        ...(browser !== undefined && {
          mcpServers: { [BROWSER_SERVER]: browserMcpServer(browser, spec.sessionId) },
        }),
        ...(onStderr !== undefined && { stderr: (data) => onStderr(spec.sessionId, data) }),
      }),
    });

    const catalog = q
      .initializationResult()
      .then((init) => catalogFrom(init.models, init.commands));
    catalog.then(
      () => this.catalogs.set(spec.cwd, catalog),
      () => undefined,
    );

    let tagChecked = false;
    const finished = (async () => {
      try {
        for await (const message of q) {
          tap?.(spec.sessionId, message);
          for (const event of mapper.map(message)) emit(event);
          if (!tagChecked && message.type === 'result') {
            tagChecked = true;
            await tagAsOurs(spec, (warning) => onStderr?.(spec.sessionId, warning));
          }
        }
      } catch (error) {
        emit({ kind: 'error', message: error instanceof Error ? error.message : String(error) });
        emit({ kind: 'status', status: 'idle' });
      } finally {
        events.close();
      }
    })();

    return {
      sessionId: spec.sessionId,
      events,
      send({ id, text, images }) {
        emit({ kind: 'user-turn', id, text, ...(images.length > 0 && { images }) });
        emit({ kind: 'status', status: 'running' });
        input.push({
          type: 'user',
          // The prompt's id becomes its id in the transcript, so fork and rewind can name it.
          uuid: id as SDKUserMessage['uuid'] & string,
          message: {
            role: 'user',
            content: userMessageContent(text, images) as SDKUserMessage['message']['content'],
          },
          parent_tool_use_id: null,
          session_id: spec.sessionId,
        });
      },
      async interrupt() {
        await q.interrupt();
      },
      async setModel(model) {
        await q.setModel(model);
      },
      async setEffort(effort) {
        await q.applyFlagSettings({ effortLevel: effort });
      },
      async setPermissionMode(mode) {
        await q.setPermissionMode(mode);
      },
      async rewindFiles(turnId, dryRun) {
        const result = await q.rewindFiles(turnId, { dryRun });
        return {
          canRewind: result.canRewind,
          ...(result.error !== undefined && { error: result.error }),
          filesChanged: result.filesChanged ?? [],
          insertions: result.insertions ?? 0,
          deletions: result.deletions ?? 0,
        };
      },
      async mcpStatus() {
        return (await q.mcpServerStatus()).map((server) => ({
          name: server.name,
          status: server.status,
          ...(server.error !== undefined && { error: server.error }),
        }));
      },
      planUsage: () => planUsageOf(q),
      /** Ends the process and waits, a few seconds at most, for its last messages and writes. */
      async close() {
        input.close();
        q.close();
        await Promise.race([
          finished,
          new Promise((resolve) => setTimeout(resolve, CLOSE_WAIT_MS)),
        ]);
      },
    };
  }

  async listSessions(projectDir: string): Promise<SessionSummary[]> {
    // Only this folder's sessions: by default Claude Code adds the repository's other worktrees.
    const sessions = await listSessions({ dir: projectDir, includeWorktrees: false });
    return sessions.map((s) => ({
      sessionId: s.sessionId,
      title: s.customTitle ?? s.summary,
      lastModified: s.lastModified,
      ...(s.createdAt !== undefined && { createdAt: s.createdAt }),
      ...(s.tag !== undefined && { tag: s.tag }),
      ...(s.cwd !== undefined && { cwd: s.cwd }),
    }));
  }

  async transcript(sessionId: string, projectDir: string): Promise<TranscriptEvent[]> {
    return mapSessionMessages(await getSessionMessages(sessionId, { dir: projectDir }));
  }

  async fork(sessionId: string, projectDir: string, beforeTurnId: string): Promise<string | null> {
    const messages = await getSessionMessages(sessionId, { dir: projectDir });
    const at = messages.findIndex((m) => m.uuid === beforeTurnId);
    if (at < 0) throw new Error("That message isn't in Claude Code's transcript of this session.");
    const previous = messages[at - 1];
    if (previous === undefined) return null;
    const forked = await forkSession(sessionId, { dir: projectDir, upToMessageId: previous.uuid });
    await tagSession(forked.sessionId, SESSION_TAG, { dir: projectDir });
    return forked.sessionId;
  }

  catalog(projectDir: string): Promise<Catalog> {
    const cached = this.catalogs.get(projectDir);
    if (cached) return cached;
    const probe = this.probeCatalog(projectDir);
    this.catalogs.set(projectDir, probe);
    probe.catch(() => {
      if (this.catalogs.get(projectDir) === probe) this.catalogs.delete(projectDir);
    });
    return probe;
  }

  /** Starts Claude Code in the project without a prompt, only to hear what it offers. */
  private async probeCatalog(projectDir: string): Promise<Catalog> {
    const input = new Channel<SDKUserMessage>();
    const { hooks, onStderr } = this.options;
    const q = query({
      prompt: input,
      options: catalogProbeOptions(projectDir, {
        env: this.environment,
        claudePath: bundledClaudePath(),
        ...(hooks !== undefined && { hooks }),
        ...(onStderr !== undefined && { stderr: (data) => onStderr('catalog', data) }),
      }),
    });
    const drained = (async () => {
      for await (const _message of q) {
        // Nothing to read: the process only answers its initialize request.
      }
    })().catch(() => undefined);
    try {
      const init = await withDeadline(q.initializationResult(), CATALOG_TIMEOUT_MS);
      return catalogFrom(init.models, init.commands);
    } finally {
      input.close();
      q.close();
      await drained;
    }
  }

  authStatus(): Promise<AuthStatus> {
    return new Promise((resolve) => {
      execFile(
        bundledClaudePath(),
        ['auth', 'status'],
        { env: this.environment, timeout: 15_000 },
        (error, stdout) => {
          try {
            const status = JSON.parse(stdout) as Record<string, unknown>;
            if (typeof status.loggedIn !== 'boolean') throw new Error('no answer');
            resolve({
              loggedIn: status.loggedIn,
              ...(typeof status.authMethod === 'string' && { authMethod: status.authMethod }),
              ...(typeof status.subscriptionType === 'string' && {
                subscriptionType: status.subscriptionType,
              }),
            });
          } catch {
            resolve({ loggedIn: false, error: error?.message ?? 'unreadable sign-in status' });
          }
        },
      );
    });
  }
}

/**
 * Tags a session MalÖrpenCode started, so a rebuilt session list adopts only MalÖrpenCode's own
 * sessions. Hook context isn't kept in a stored transcript, so the tag is the marker that can
 * be read back. Each run checks once its first turn has ended, so a session whose first turn
 * never finished (a quit or crash) is tagged on the next run instead.
 */
async function tagAsOurs(spec: SessionSpec, warn: (message: string) => void): Promise<void> {
  try {
    const info = await getSessionInfo(spec.sessionId, { dir: spec.cwd });
    if (info?.tag !== SESSION_TAG) await tagSession(spec.sessionId, SESSION_TAG, { dir: spec.cwd });
  } catch (error) {
    warn(
      `Couldn't tag the session as ${APP_NAME}'s: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

/**
 * The plan's windows from Claude Code's /usage data. That API is marked experimental, so any
 * failure means "can't tell" rather than an error.
 */
async function planUsageOf(q: Query): Promise<PlanUsage | null> {
  let usage: SDKControlGetUsageResponse;
  try {
    usage = await q.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET({
      skipBehaviors: true,
    });
  } catch {
    return null;
  }
  if (!usage.rate_limits_available || usage.rate_limits === null) return null;
  const window = (raw: unknown): PlanWindow | null => {
    const w = raw as { utilization?: unknown; resets_at?: unknown } | null | undefined;
    if (typeof w?.utilization !== 'number') return null;
    const resets = typeof w.resets_at === 'string' ? Date.parse(w.resets_at) : NaN;
    return { utilization: w.utilization / 100, resetsAt: Number.isNaN(resets) ? null : resets };
  };
  const fiveHour = window(usage.rate_limits.five_hour);
  const sevenDay = window(usage.rate_limits.seven_day);
  return fiveHour === null && sevenDay === null ? null : { fiveHour, sevenDay };
}

function withDeadline<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Claude Code took too long to start.')), ms);
  });
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer));
}

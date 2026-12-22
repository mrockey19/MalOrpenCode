import type {
  CanUseTool,
  HookCallbackMatcher,
  HookEvent,
  McpServerConfig,
  Options,
} from '@anthropic-ai/claude-agent-sdk';
import type { SessionSpec } from './engine';
import { HOUSE_RULES } from '../bar/house-rules';

/**
 * The SDK options for one session. They are built once when a session's Claude Code process
 * starts and never change while it runs, so the system prompt (and its cache) stays the same
 * for the whole session.
 */

/**
 * Claude Code's own system prompt with MalÖrpenCode's house rules at the end. The rules are a
 * constant: what changes as Claude drinks goes with each turn, never into the system prompt.
 */
export const SYSTEM_PROMPT = {
  type: 'preset',
  preset: 'claude_code',
  append: HOUSE_RULES,
} as const;

/** The user's settings, the project's shared settings and the project's local settings. */
export const SETTING_SOURCES = ['user', 'project', 'local'] as const;

export interface SessionOptionsContext {
  env: Record<string, string>;
  /**
   * The Claude Code binary to run. The SDK finds its bundled one by itself, except inside the
   * packaged app's archive, where it can't run.
   */
  claudePath?: string;
  canUseTool: CanUseTool;
  hooks?: Partial<Record<HookEvent, HookCallbackMatcher[]>>;
  /** MalÖrpenCode's own servers for this session (its browser), beside the user's configured ones. */
  mcpServers?: Record<string, McpServerConfig>;
  stderr?: (data: string) => void;
}

export function sessionOptions(spec: SessionSpec, context: SessionOptionsContext): Options {
  return {
    cwd: spec.cwd,
    env: context.env,
    ...(context.claudePath !== undefined && { pathToClaudeCodeExecutable: context.claudePath }),
    ...(spec.resume ? { resume: spec.sessionId } : { sessionId: spec.sessionId }),
    permissionMode: spec.permissionMode,
    // The SDK's latch for bypassPermissions: lifted for every run, so one can switch to it live.
    allowDangerouslySkipPermissions: true,
    ...(spec.model !== undefined && { model: spec.model }),
    ...(spec.effort !== undefined && { effort: spec.effort }),
    systemPrompt: SYSTEM_PROMPT,
    settingSources: [...SETTING_SOURCES],
    includePartialMessages: true,
    forwardSubagentText: true,
    includeHookEvents: true,
    thinking: { type: 'adaptive', display: 'summarized' },
    // Backs up files before Write and Edit change them, so they can be rewound to a message.
    enableFileCheckpointing: true,
    canUseTool: context.canUseTool,
    ...(context.hooks !== undefined && { hooks: context.hooks }),
    ...(context.mcpServers !== undefined && { mcpServers: context.mcpServers }),
    ...(context.stderr !== undefined && { stderr: context.stderr }),
  };
}

/**
 * Options for a Claude Code process that only answers what it offers (models, commands, skills)
 * and never takes a prompt: the same setup as a session, but nothing is saved and every tool is
 * refused.
 */
export function catalogProbeOptions(
  cwd: string,
  context: Omit<SessionOptionsContext, 'canUseTool'>,
): Options {
  return {
    cwd,
    env: context.env,
    ...(context.claudePath !== undefined && { pathToClaudeCodeExecutable: context.claudePath }),
    persistSession: false,
    permissionMode: 'default',
    systemPrompt: SYSTEM_PROMPT,
    settingSources: [...SETTING_SOURCES],
    canUseTool: () =>
      Promise.resolve({ behavior: 'deny', message: 'This process only lists what is offered.' }),
    ...(context.hooks !== undefined && { hooks: context.hooks }),
    ...(context.stderr !== undefined && { stderr: context.stderr }),
  };
}

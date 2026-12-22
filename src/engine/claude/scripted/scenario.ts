import type {
  ModelInfo,
  PermissionUpdate,
  SDKMessage,
  SlashCommand,
} from '@anthropic-ai/claude-agent-sdk';

/**
 * A recorded conversation with the real Claude Code, replayed by ScriptedEngine.
 *
 * `sdk` steps are the SDK's own messages exactly as they arrived. The permission and question
 * steps are the calls Claude Code made to the host's permission callback at that point, with the
 * answer the recording gave. Fixture files declare their steps with `defineScenario`, so the type
 * checker holds every recorded message against the SDK's type declarations, field by field: every
 * field present must have its declared type. Fields may be missing, because real messages leave
 * out some the declarations call required (text blocks without `citations`, usage without the
 * newer counters), and fields the declarations don't know yet are kept.
 */

/** A recorded value checked against its declared type: every field optional, unknown ones kept. */
export type Recorded<T> = T extends readonly (infer U)[]
  ? Recorded<U>[]
  : T extends object
    ? { [K in keyof T]?: Recorded<T[K]> } & { [field: string]: unknown }
    : T;

export interface PermissionStep {
  toolName: string;
  input: Record<string, unknown>;
  toolUseID: string;
  requestId: string;
  suggestions?: PermissionUpdate[];
  title?: string;
  description?: string;
  decisionReason?: string;
  blockedPath?: string;
  defaultToNo?: boolean;
  suppressAlwaysAllowRule?: boolean;
  recordedDecision: 'allow' | 'deny';
}

export interface QuestionStep {
  input: Record<string, unknown>;
  toolUseID: string;
  requestId: string;
  recordedAnswers: Record<string, string> | null;
}

export type ScenarioStep =
  | { sdk: Recorded<SDKMessage> }
  /** A message Claude Code sent that the SDK's declarations don't describe; replayed as is. */
  | { undeclared: Record<string, unknown> }
  | { permission: PermissionStep }
  | { question: QuestionStep }
  /** Where the recording sent the user's next prompt. */
  | { userTurn: string }
  /** Where the recording interrupted the turn. */
  | { interrupt: true }
  /** Right after a turn's result: Claude goes on by himself, as when a background task is done. */
  | { goesOn: true };

export interface Scenario {
  name: string;
  description: string;
  steps: ScenarioStep[];
}

/** Declares a fixture. The literal is checked against the SDK's types without widening. */
export function defineScenario<const S extends Scenario>(scenario: S): Scenario {
  return scenario;
}

/** What Claude Code offered in a project when it was recorded: its models and commands. */
export interface RecordedCatalog {
  models: Recorded<ModelInfo>[];
  commands: Recorded<SlashCommand>[];
}

/** Declares a recorded catalog, checked against the SDK's types like a scenario. */
export function defineCatalog<const C extends RecordedCatalog>(catalog: C): RecordedCatalog {
  return catalog;
}

import { z } from 'zod';
import {
  CHANGE_KINDS,
  type ChangedFile,
  type ChangesState,
  type DiffHunk,
  type FileContent,
  type FileDiff,
} from '../panes';
import { settingsPatchSchema, settingsSchema } from '../settings';
import { BAR_STATES, TOLERANCES, type BarState, type BarView } from '../bar';
import {
  BAR_EVENT_TYPES,
  EFFORT_LEVELS,
  IMAGE_MEDIA_TYPES,
  PERMISSION_MODES,
  type ImageAttachment,
  type PlanUsage,
  type TranscriptEvent,
} from '../transcript';
import {
  PROJECT_KINDS,
  type Catalog,
  type Project,
  type ProjectPreview,
  type RewindResult,
  type SessionInfo,
  type SignIn,
} from '../workspace';
import {
  PRANK_TRIGGERS,
  TOAST_KINDS,
  type BadgeView,
  type BarCopy,
  type PrankAnswer,
  type Receipt,
} from '../pranks';

/**
 * Messages between the renderer and the engine process, sent over a MessagePort. Each side
 * validates everything it receives: the renderer shows model output, so a message is never
 * trusted for its shape.
 */
export const PROTOCOL_VERSION = 13;

const version = z.literal(PROTOCOL_VERSION);
const id = z.string().min(1).max(200);

const permissionMode = z.enum(PERMISSION_MODES);
const effort = z.enum(EFFORT_LEVELS);
const barState = z.enum(BAR_STATES as [BarState, ...BarState[]]);

/** About 5 MB of image, base64-encoded: the most Claude takes in one image. */
const MAX_IMAGE_BASE64 = 7_000_000;
/** The most images one prompt may carry, and the longest prompt text. */
export const MAX_IMAGES = 20;
export const MAX_PROMPT_LENGTH = 200_000;
/** The longest session title. */
export const MAX_TITLE_LENGTH = 200;
/** The longest name for a new project. */
export const MAX_PROJECT_NAME_LENGTH = 100;

const image = z.object({
  mediaType: z.enum(IMAGE_MEDIA_TYPES),
  data: z.string().min(1),
}) satisfies z.ZodType<ImageAttachment>;
/** What a prompt may carry. Transcripts read back hold whatever Claude Code stored. */
const sendImages = z
  .array(image.extend({ data: z.string().min(1).max(MAX_IMAGE_BASE64) }))
  .max(MAX_IMAGES);
const images = z.array(image);
const hasSomethingToSend = [
  (m: { text: string; images?: ImageAttachment[] | undefined }) =>
    m.text.trim().length > 0 || (m.images ?? []).length > 0,
  'Nothing to send',
] as const;

const mcpServer = z.object({
  name: z.string(),
  status: z.string(),
  error: z.string().optional(),
});

const planWindow = z.object({ utilization: z.number(), resetsAt: z.number().nullable() });
const planUsage = z.object({
  fiveHour: planWindow.nullable(),
  sevenDay: planWindow.nullable(),
}) satisfies z.ZodType<PlanUsage>;

const permissionDecision = z.discriminatedUnion('behavior', [
  z.object({ behavior: z.literal('allow-once') }),
  z.object({ behavior: z.literal('always-allow') }),
  z.object({ behavior: z.literal('deny'), note: z.string().max(2_000).optional() }),
]);

const answers = z.record(z.string(), z.string());

const question = z.object({
  question: z.string(),
  header: z.string().optional(),
  multiSelect: z.boolean(),
  options: z.array(z.object({ label: z.string(), description: z.string().optional() })),
});

const transcriptEvent = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('session-started'),
    sessionId: z.string(),
    model: z.string(),
    cwd: z.string(),
    permissionMode,
    tools: z.array(z.string()),
    slashCommands: z.array(z.string()),
    skills: z.array(z.string()),
    mcpServers: z.array(mcpServer),
    apiKeySource: z.string(),
    claudeCodeVersion: z.string(),
  }),
  z.object({
    kind: z.literal('user-turn'),
    id: z.string(),
    text: z.string(),
    images: images.optional(),
  }),
  z.object({
    kind: z.literal('text-delta'),
    itemId: z.string(),
    parentToolUseId: z.string().nullable(),
    text: z.string(),
  }),
  z.object({
    kind: z.literal('text'),
    itemId: z.string(),
    parentToolUseId: z.string().nullable(),
    text: z.string(),
  }),
  z.object({
    kind: z.literal('thinking'),
    itemId: z.string(),
    parentToolUseId: z.string().nullable(),
    text: z.string(),
  }),
  z.object({
    kind: z.literal('tool-call'),
    toolUseId: z.string(),
    name: z.string(),
    input: z.record(z.string(), z.unknown()),
    parentToolUseId: z.string().nullable(),
  }),
  z.object({
    kind: z.literal('tool-result'),
    toolUseId: z.string(),
    isError: z.boolean(),
    content: z.string(),
    images: images.optional(),
    parentToolUseId: z.string().nullable(),
  }),
  z.object({
    kind: z.literal('subagent-start'),
    toolUseId: z.string(),
    agentType: z.string(),
    description: z.string(),
  }),
  z.object({ kind: z.literal('subagent-end'), toolUseId: z.string() }),
  z.object({
    kind: z.literal('task-list'),
    items: z.array(z.object({ content: z.string(), status: z.string() })),
  }),
  z.object({
    kind: z.literal('permission-request'),
    request: z.object({
      requestId: z.string(),
      toolUseId: z.string(),
      toolName: z.string(),
      input: z.record(z.string(), z.unknown()),
      title: z.string().optional(),
      description: z.string().optional(),
      decisionReason: z.string().optional(),
      blockedPath: z.string().optional(),
      alwaysAllow: z
        .object({
          rules: z.array(
            z.object({ rule: z.string(), savedTo: z.enum(['session', 'project-local']) }),
          ),
        })
        .nullable(),
      defaultToNo: z.boolean(),
    }),
  }),
  z.object({
    kind: z.literal('permission-resolved'),
    requestId: z.string(),
    decision: permissionDecision,
  }),
  z.object({
    kind: z.literal('question-request'),
    request: z.object({
      requestId: z.string(),
      toolUseId: z.string(),
      questions: z.array(question),
    }),
  }),
  z.object({
    kind: z.literal('question-resolved'),
    requestId: z.string(),
    answers: answers.nullable(),
  }),
  z.object({
    kind: z.literal('status'),
    status: z.enum(['running', 'idle', 'compacting', 'retrying']),
    detail: z.string().optional(),
  }),
  z.object({
    kind: z.literal('usage'),
    usage: z.object({
      inputTokens: z.number(),
      outputTokens: z.number(),
      cacheReadTokens: z.number(),
      cacheWriteTokens: z.number(),
      costUsd: z.number(),
      totalCostUsd: z.number(),
    }),
  }),
  z.object({ kind: z.literal('mcp-status'), servers: z.array(mcpServer) }),
  z.object({ kind: z.literal('plan-usage'), usage: planUsage }),
  z.object({
    kind: z.literal('turn-finished'),
    outcome: z.enum(['success', 'interrupted', 'error']),
    durationMs: z.number(),
    costUsd: z.number(),
    message: z.string().optional(),
  }),
  z.object({ kind: z.literal('error'), message: z.string() }),
  z.object({
    kind: z.literal('bar'),
    id: z.string(),
    type: z.enum(BAR_EVENT_TYPES),
    label: z.string(),
    detail: z.string().optional(),
    state: barState.optional(),
  }),
]) satisfies z.ZodType<TranscriptEvent>;

const barView = z.object({
  sessionId: id,
  level: z.number().int().min(0),
  state: barState,
  tolerance: z.enum(TOLERANCES),
  accent: z.object({ text: z.string(), shotsLeft: z.number().int() }).nullable(),
  designatedDriver: z.boolean(),
  passingOut: z.boolean(),
  asleepUntil: z.number().nullable(),
  hungoverMessages: z.number().int(),
}) satisfies z.ZodType<BarView>;

const project = z.object({
  id,
  kind: z.enum(PROJECT_KINDS),
  path: z.string(),
  name: z.string(),
  openedAt: z.number(),
  removed: z.boolean(),
  inSoberFolder: z.boolean(),
  designatedDriver: z.boolean(),
  roastName: z.string().nullable(),
  roastNamedAt: z.number().nullable(),
  pranksHeld: z.boolean(),
}) satisfies z.ZodType<Project>;

const projectName = z.string().max(MAX_PROJECT_NAME_LENGTH);

const projectPreview = z.object({
  folder: z.string().nullable(),
  taken: z.boolean(),
}) satisfies z.ZodType<ProjectPreview>;

const sessionInfo = z.object({
  id,
  projectId: id,
  title: z.string(),
  createdAt: z.number(),
  updatedAt: z.number(),
  permissionMode,
  model: z.string().nullable(),
  effort: effort.nullable(),
  parentId: id.nullable(),
  archived: z.boolean(),
  readOnly: z.boolean(),
  expired: z.boolean(),
  started: z.boolean(),
  costTotalUsd: z.number(),
  titleSuffix: z.string().nullable(),
}) satisfies z.ZodType<SessionInfo>;

const catalog = z.object({
  models: z.array(
    z.object({
      value: z.string(),
      displayName: z.string(),
      description: z.string(),
      efforts: z.array(effort),
    }),
  ),
  commands: z.array(
    z.object({ name: z.string(), description: z.string(), argumentHint: z.string() }),
  ),
}) satisfies z.ZodType<Catalog>;

const rewindResult = z.object({
  canRewind: z.boolean(),
  error: z.string().optional(),
  filesChanged: z.array(z.string()),
  insertions: z.number(),
  deletions: z.number(),
}) satisfies z.ZodType<RewindResult>;

const signIn = z.object({
  state: z.enum(['checking', 'signed-in', 'signed-out', 'unknown']),
  command: z.string(),
  plan: z.string().optional(),
  detail: z.string().optional(),
}) satisfies z.ZodType<SignIn>;

/** A path inside a project folder, relative to it, as the renderer names a file. */
const projectPath = z.string().min(1).max(4_096);

const changedFile = z.object({
  path: z.string(),
  previousPath: z.string().optional(),
  kind: z.enum(CHANGE_KINDS),
  staged: z.boolean(),
  revertible: z.boolean(),
  added: z.number().nullable(),
  removed: z.number().nullable(),
}) satisfies z.ZodType<ChangedFile>;

const changesState = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('git'),
    branch: z.string().nullable(),
    files: z.array(changedFile),
    truncated: z.boolean(),
  }),
  z.object({ kind: z.literal('not-git') }),
  z.object({ kind: z.literal('error'), message: z.string() }),
]) satisfies z.ZodType<ChangesState>;

const diffHunk = z.object({
  oldStart: z.number(),
  oldLines: z.number(),
  newStart: z.number(),
  newLines: z.number(),
  lines: z.array(z.string()),
}) satisfies z.ZodType<DiffHunk>;

const fileDiff = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('text'), hunks: z.array(diffHunk) }),
  z.object({ kind: z.literal('binary') }),
  z.object({ kind: z.literal('too-large') }),
]) satisfies z.ZodType<FileDiff>;

const fileContent = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('text'), text: z.string() }),
  z.object({ kind: z.literal('binary') }),
  z.object({ kind: z.literal('too-large'), bytes: z.number() }),
  z.object({ kind: z.literal('missing') }),
]) satisfies z.ZodType<FileContent>;

const deckLine = z.object({
  deck: z.string(),
  id: z.string(),
  text: z.string(),
  buttons: z
    .array(z.object({ label: z.string(), does: z.enum(['go-ahead', 'cancel']) }))
    .optional(),
});

const prankAnswer = z.object({
  requestId: id.nullable(),
  popup: z
    .discriminatedUnion('kind', [
      z.object({ kind: z.literal('gag'), line: deckLine }),
      z.object({ kind: z.literal('joke'), line: deckLine }),
    ])
    .nullable(),
  toasts: z.array(
    z.object({
      kind: z.enum(TOAST_KINDS),
      title: z.string(),
      text: z.string(),
      line: z.object({ deck: z.string(), id: z.string() }).optional(),
    }),
  ),
}) satisfies z.ZodType<PrankAnswer>;

const badgeView = z.object({
  id: z.string(),
  name: z.string(),
  how: z.string(),
  earnedAt: z.number().nullable(),
}) satisfies z.ZodType<BadgeView>;

const receipt = z.object({
  title: z.string(),
  shots: z.number(),
  tokens: z.number(),
  minutes: z.number(),
  stops: z.number(),
  dignity: z.number(),
}) satisfies z.ZodType<Receipt>;

const barCopy = z.object({
  lines: z.record(
    z.string(),
    z.record(z.string(), z.object({ text: z.string(), tier: barState.optional() })),
  ),
  tagline: z.string(),
}) satisfies z.ZodType<BarCopy>;

/** A deck and one of its lines, as a window names them. */
const deckName = z.string().min(1).max(40);
const lineId = z.string().min(1).max(40);

const queuedMessage = z.object({ id, text: z.string(), images });
const draft = z.object({ text: z.string(), images });

const sessionView = z.object({
  sessionId: id,
  events: z.array(transcriptEvent),
  queued: z.array(queuedMessage),
  working: z.boolean(),
  /** With no turn running, he is going on by himself, as when a background task is done. */
  onHisOwn: z.boolean(),
  /** When the turn, or what he does by himself, started, by this Mac's clock; null otherwise. */
  workingSince: z.number().nullable(),
  /** Its messages wait because as many sessions as the settings allow are working. */
  waitingForSlot: z.boolean(),
});

export const rendererToEngine = z.discriminatedUnion('type', [
  z.object({ v: version, type: z.literal('hello') }),
  z.object({ v: version, type: z.literal('open-project'), path: z.string().min(1).max(4_096) }),
  /** Makes a folder for a new project, opens it and starts a session in it. */
  z.object({ v: version, type: z.literal('create-project'), name: projectName }),
  /** Asks which folder a new project would get; nothing is made. */
  z.object({ v: version, type: z.literal('preview-project'), name: projectName }),
  /** With no project, the session gets a folder of its own. */
  z.object({ v: version, type: z.literal('new-session'), projectId: id.nullable() }),
  /** Makes a project of the folder behind a session that was started without one. */
  z.object({
    v: version,
    type: z.literal('make-project'),
    projectId: id,
    name: projectName,
  }),
  z.object({ v: version, type: z.literal('select-session'), sessionId: id }),
  /**
   * Starts a session with its first message, in a project or (null) in a folder of its own. The
   * window that asked hears `session-created` or `session-refused` under the same request id.
   */
  z
    .object({
      v: version,
      type: z.literal('start-session'),
      requestId: id,
      projectId: id.nullable(),
      text: z.string().max(MAX_PROMPT_LENGTH),
      images: sendImages.optional(),
    })
    .refine(...hasSomethingToSend),
  z
    .object({
      v: version,
      type: z.literal('send'),
      sessionId: id,
      text: z.string().max(MAX_PROMPT_LENGTH),
      images: sendImages.optional(),
    })
    .refine(...hasSomethingToSend),
  z.object({ v: version, type: z.literal('stop'), sessionId: id }),
  z.object({
    v: version,
    type: z.literal('unqueue'),
    sessionId: id,
    queuedId: id,
  }),
  z.object({
    v: version,
    type: z.literal('decide-permission'),
    sessionId: id,
    requestId: id,
    decision: permissionDecision,
  }),
  z.object({
    v: version,
    type: z.literal('answer-question'),
    sessionId: id,
    requestId: id,
    answers: answers.nullable(),
  }),
  z.object({ v: version, type: z.literal('check-sign-in') }),
  z.object({ v: version, type: z.literal('remove-project'), projectId: id }),
  z.object({
    v: version,
    type: z.literal('rename-session'),
    sessionId: id,
    title: z.string().min(1).max(MAX_TITLE_LENGTH),
  }),
  z.object({
    v: version,
    type: z.literal('archive-session'),
    sessionId: id,
    archived: z.boolean(),
  }),
  z.object({ v: version, type: z.literal('delete-session'), sessionId: id }),
  z.object({ v: version, type: z.literal('fork-session'), sessionId: id, turnId: id }),
  z.object({
    v: version,
    type: z.literal('rewind-files'),
    sessionId: id,
    turnId: id,
    dryRun: z.boolean(),
  }),
  z.object({
    v: version,
    type: z.literal('set-model'),
    sessionId: id,
    model: z.string().min(1).max(200).nullable(),
  }),
  z.object({ v: version, type: z.literal('set-effort'), sessionId: id, effort: effort.nullable() }),
  z.object({
    v: version,
    type: z.literal('set-permission-mode'),
    sessionId: id,
    mode: permissionMode,
  }),
  z.object({ v: version, type: z.literal('list-files'), projectId: id }),
  z.object({ v: version, type: z.literal('request-catalog'), projectId: id }),
  z.object({ v: version, type: z.literal('update-settings'), settings: settingsPatchSchema }),
  /** The project whose changes this window shows, kept current until it names another or none. */
  z.object({ v: version, type: z.literal('watch-changes'), projectId: id.nullable() }),
  z.object({
    v: version,
    type: z.literal('request-diff'),
    projectId: id,
    path: projectPath,
    previousPath: projectPath.optional(),
  }),
  z.object({ v: version, type: z.literal('revert-file'), projectId: id, path: projectPath }),
  z.object({ v: version, type: z.literal('read-file'), projectId: id, path: projectPath }),
  z.object({
    v: version,
    type: z.literal('set-designated-driver'),
    sessionId: id,
    on: z.boolean(),
  }),
  z.object({
    v: version,
    type: z.literal('set-project-designated-driver'),
    projectId: id,
    on: z.boolean(),
  }),
  /**
   * Something that may prompt a prank. `held` says the window can't show one now; the trigger
   * still counts toward the Bartender's roasts and badges.
   */
  z.object({
    v: version,
    type: z.literal('prank-trigger'),
    trigger: z.enum(PRANK_TRIGGERS),
    requestId: id.nullable(),
    held: z.boolean(),
    sessionId: id.optional(),
    /** For a minute: whether the user was about (focused, and did something lately). */
    active: z.boolean().optional(),
    detail: z.string().max(200).optional(),
    count: z.number().int().min(0).max(1_000).optional(),
  }),
  /** The user answered a gag: went ahead, or not. */
  z.object({ v: version, type: z.literal('gag-answered'), yes: z.boolean() }),
  /** "Another one" on a joke card. */
  z.object({ v: version, type: z.literal('another-joke'), requestId: id }),
  z.object({ v: version, type: z.literal('never-again'), deck: deckName, lineId }),
  z.object({ v: version, type: z.literal('restore-name'), projectId: id }),
  z.object({
    v: version,
    type: z.literal('set-project-pranks-held'),
    projectId: id,
    held: z.boolean(),
  }),
]);

export const engineToRenderer = z.discriminatedUnion('type', [
  z.object({
    v: version,
    type: z.literal('snapshot'),
    projects: z.array(project),
    sessions: z.array(sessionInfo),
    signIn,
    views: z.array(sessionView),
    settings: settingsSchema,
    planUsage: planUsage.nullable(),
    bars: z.array(barView),
    copy: barCopy,
    badges: z.array(badgeView),
  }),
  z.object({
    v: version,
    type: z.literal('workspace'),
    projects: z.array(project),
    sessions: z.array(sessionInfo),
  }),
  z.object({ v: version, type: z.literal('project-preview'), preview: projectPreview }),
  z.object({ v: version, type: z.literal('sign-in'), signIn }),
  z.object({ v: version, type: z.literal('session-view'), view: sessionView }),
  z.object({
    v: version,
    type: z.literal('session-events'),
    sessionId: id,
    events: z.array(transcriptEvent),
  }),
  z.object({
    v: version,
    type: z.literal('session-queue'),
    sessionId: id,
    queued: z.array(queuedMessage),
    working: z.boolean(),
    onHisOwn: z.boolean(),
    workingSince: z.number().nullable(),
    waitingForSlot: z.boolean(),
  }),
  z.object({
    v: version,
    type: z.literal('queue-returned'),
    sessionId: id,
    messages: z.array(queuedMessage),
  }),
  z.object({ v: version, type: z.literal('notice'), message: z.string() }),
  /**
   * A first message's session is there, and the message has an id of its own; what goes wrong from
   * here on shows in the session, and the message comes back with `queue-returned`.
   */
  z.object({
    v: version,
    type: z.literal('session-created'),
    requestId: id,
    sessionId: id,
    messageId: id,
  }),
  /** A first message started nothing, and why, as a sentence. */
  z.object({ v: version, type: z.literal('session-refused'), requestId: id, reason: z.string() }),
  z.object({
    v: version,
    type: z.literal('fork-created'),
    sessionId: id,
    sourceId: id,
    draft,
  }),
  z.object({
    v: version,
    type: z.literal('rewind-result'),
    sessionId: id,
    turnId: id,
    dryRun: z.boolean(),
    result: rewindResult,
  }),
  z.object({
    v: version,
    type: z.literal('project-files'),
    projectId: id,
    files: z.array(z.string()),
  }),
  z.object({ v: version, type: z.literal('catalog'), projectId: id, catalog }),
  z.object({ v: version, type: z.literal('settings'), settings: settingsSchema }),
  z.object({ v: version, type: z.literal('plan-usage'), usage: planUsage }),
  z.object({ v: version, type: z.literal('bar'), bar: barView }),
  z.object({ v: version, type: z.literal('changes'), projectId: id, changes: changesState }),
  z.object({
    v: version,
    type: z.literal('file-diff'),
    projectId: id,
    path: z.string(),
    diff: fileDiff,
  }),
  z.object({
    v: version,
    type: z.literal('file-content'),
    projectId: id,
    path: z.string(),
    content: fileContent,
  }),
  z.object({ v: version, type: z.literal('prank'), answer: prankAnswer }),
  z.object({ v: version, type: z.literal('badges'), badges: z.array(badgeView) }),
  z.object({ v: version, type: z.literal('receipt'), sessionId: id, receipt }),
]);

/**
 * The schemas and the TypeScript types must describe the same messages both ways: an event kind
 * the schema doesn't know would make the renderer drop every batch that carries it.
 */
type Same<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const schemasMatchTypes: [
  Same<z.infer<typeof transcriptEvent>, TranscriptEvent>,
  Same<z.infer<typeof project>, Project>,
  Same<z.infer<typeof sessionInfo>, SessionInfo>,
  Same<z.infer<typeof signIn>, SignIn>,
  Same<z.infer<typeof changesState>, ChangesState>,
  Same<z.infer<typeof fileDiff>, FileDiff>,
  Same<z.infer<typeof fileContent>, FileContent>,
  Same<z.infer<typeof barView>, BarView>,
] = [true, true, true, true, true, true, true, true];
void schemasMatchTypes;

export type RendererToEngine = z.infer<typeof rendererToEngine>;
export type EngineToRenderer = z.infer<typeof engineToRenderer>;
export type SessionView = z.infer<typeof sessionView>;
export type QueuedMessage = z.infer<typeof queuedMessage>;
export type Draft = z.infer<typeof draft>;

/** Distributes Omit over a union, so each command keeps its own fields. */
export type WithoutVersion<T> = T extends unknown ? Omit<T, 'v'> : never;
export type RendererCommand = WithoutVersion<RendererToEngine>;
export type EngineMessage = WithoutVersion<EngineToRenderer>;

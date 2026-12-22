import { randomUUID } from 'node:crypto';
import { existsSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { Engine, EngineHost, Run } from '../claude/engine';
import { BarService, type BarServiceOptions } from '../bar/service';
import { CUT_OFF_BLOCK } from '../bar/house-rules';
import { PrankService, type PrankServiceOptions } from '../bar/prank-service';
import type { PrankAnswer } from '../../shared/pranks';
import { reportsNoTotal, type Store } from '../store/store';
import { Folders } from './folders';
import { runGit } from './git';
import { listProjectFiles } from './project-files';
import { memorySettings, type SettingsStore } from './settings-file';
import type {
  EngineMessage,
  QueuedMessage,
  RendererCommand,
  SessionView,
} from '../../shared/ports/protocol';
import type { SettingsPatch } from '../../shared/settings';
import type {
  EffortLevel,
  ImageAttachment,
  PermissionDecision,
  PermissionMode,
  PlanUsage,
  QuestionAnswers,
  TranscriptEvent,
  Usage,
} from '../../shared/transcript';
import {
  hasLetterOrNumber,
  SIGN_IN_COMMAND,
  UNUSABLE_NAME,
  type Project,
  type ProjectPreview,
  type RewindResult,
  type SessionInfo,
  type SignIn,
} from '../../shared/workspace';
import { APP_NAME, SESSION_TAG } from '../../shared/brand';

type Client = (message: EngineMessage) => void;

const STOPPED_NOTE = 'The user stopped this turn.';
const READ_ONLY_NOTE = `This session was started outside ${APP_NAME}, so it opens read-only. Fork it to carry on here.`;
const GONE_NOTE = 'That session is gone.';
const PROJECT_GONE_NOTE = "That project isn't here any more.";
const EXPIRED_NOTE = 'Claude Code has deleted the transcript of this session.';
const NO_MODES_NOTE =
  'Every session runs without asking. Set showModePicker to true in settings.json to pick a mode.';
const NOT_LET_IN_NOTE = 'Agree to the warning on the first screen before you send anything.';
const SOBER_FOLDER_NOTE =
  'This project is in a sober folder. Take the folder off the list in Settings first.';
const ASLEEP_NOTE = "He's asleep. Let him sleep it off.";

/** Tools that change files when they succeed. A command may change files even when it fails. */
const FILE_TOOLS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);
const COMMAND_TOOLS = new Set(['Bash']);

export interface WorkspaceOptions {
  settings?: SettingsStore;
  /** The user's home folder, where new folders go; a test build and the tests give another. */
  home?: string;
  /** Overrides the idle-close setting, for tests. */
  idleCloseMs?: number;
  /** A session was archived or deleted: what MalÖrpenCode keeps for it elsewhere (its browser) can go. */
  onSessionGone?: (sessionId: string) => void;
  /** How the bar runs: its clock, dice and test settings. */
  bar?: Omit<BarServiceOptions, 'store' | 'settings'>;
  /** How the Bartender's pranks run: their clock, dice and test settings. */
  pranks?: Omit<PrankServiceOptions, 'store' | 'settings' | 'listener'>;
}

interface LiveSession {
  info: SessionInfo;
  project: Project;
  events: TranscriptEvent[];
  queued: QueuedMessage[];
  /** Set by Stop: the turn it ends hands the queue back to the user instead of sending it. */
  returnQueue: boolean;
  /** Set by Stop while a turn waits for the last process to close: it never starts. */
  stoppedBeforeStart: boolean;
  /** Runs in a row that ended without finishing their turn; a second one stops retrying. */
  failedRuns: number;
  working: boolean;
  /** With no turn running, he is going on by himself, as when a background task is done. */
  onHisOwn: boolean;
  /** When the running turn, or what he does by himself, started; null while neither goes on. */
  workingSince: number | null;
  /** The prompt whose turn is running, so its usage is kept under its id. */
  turnId: string | null;
  /** Started by the main page's message: what is sent here is given back until Claude Code has it. */
  fromPage: boolean;
  /** The message sent to Claude Code in such a session before he has started it: only here yet. */
  unheard: QueuedMessage | null;
  /** Whether Claude Code has a transcript for this session, so a new process resumes it. */
  started: boolean;
  run: Run | null;
  /** A process being closed; a new one for the session waits for it. */
  closingRun: Promise<void> | null;
  idleTimer: NodeJS.Timeout | null;
  closing: boolean;
  permissions: Map<string, (decision: PermissionDecision) => void>;
  questions: Map<string, (answers: QuestionAnswers | null) => void>;
  /** The prompt whose shot was poured, so a turn pours once however often its hook fires. */
  pouredTurn: string | null;
  /** Bar events waiting for the prompt they follow to come through. */
  heldBar: TranscriptEvent[];
}

/**
 * The engine process's side of the app: projects, sessions and their live runs, and the cards
 * waiting on the user. Every connected window gets a snapshot, then every change.
 *
 * At most the configured number of sessions run a turn at once; messages for the others wait
 * in their queues, first come first served. A Claude Code process left idle for the configured
 * time closes, and the session resumes by id on its next message.
 */
export class Workspace {
  private readonly clients = new Set<Client>();
  private readonly live = new Map<string, LiveSession>();
  private readonly loading = new Map<string, Promise<LiveSession | null>>();
  /** Loose projects being made into the user's own: their folders stay, whatever is in them. */
  private readonly becomingProjects = new Set<string>();
  /** Sessions with queued messages, waiting for a free slot, in the order they started waiting. */
  private waiting: LiveSession[] = [];
  private signIn: SignIn = { state: 'checking', command: SIGN_IN_COMMAND };
  private planUsage: PlanUsage | null = null;
  private readonly settings: SettingsStore;
  private readonly folders: Folders;
  private readonly touchListeners = new Set<(projectPath: string) => void>();
  readonly bar: BarService;
  readonly pranks: PrankService;

  constructor(
    private readonly engine: Engine,
    private readonly store: Store,
    private readonly options: WorkspaceOptions = {},
  ) {
    this.settings = options.settings ?? memorySettings();
    this.folders = new Folders({
      home: options.home ?? homedir(),
      settings: () => this.settings.get(),
      hasProject: (path) => store.hasProjectAt(path),
    });
    store.keepSober((path) => this.folders.isSober(path));
    this.bar = new BarService({ store, settings: () => this.settings.get(), ...options.bar });
    this.pranks = new PrankService({
      store,
      settings: () => this.settings.get(),
      ...options.pranks,
      listener: {
        badges: (badges) => this.broadcast({ type: 'badges', badges }),
        closingTime: () => this.closingTime(),
      },
    });
    this.bar.subscribe({
      onEvent: (sessionId, event) => {
        if (event.type === 'shot' || event.type === 'drip') {
          const view = this.bar.view(sessionId);
          this.pranks.activity({ kind: 'pour', sessionId, level: view.level, state: view.state });
        }
        const session = this.live.get(sessionId);
        if (!session) return;
        // A message's pour can come before its prompt has come through the run's events.
        const prompted = session.events.some(
          (e) => e.kind === 'user-turn' && e.id === session.turnId,
        );
        if (session.working && !prompted) session.heldBar.push(event);
        else this.showBar(session, [event]);
      },
      onChange: (bar) => this.broadcast({ type: 'bar', bar }),
    });
  }

  connect(client: Client): () => void {
    this.clients.add(client);
    client({
      type: 'snapshot',
      projects: this.store.listProjects(),
      sessions: this.store.listAllSessions(),
      signIn: this.signIn,
      views: [...this.live.values()].map((s) => this.view(s)),
      settings: this.settings.get(),
      planUsage: this.planUsage,
      bars: this.bar.views(),
      copy: this.pranks.copy,
      badges: this.pranks.badges(),
    });
    if (this.settings.warning) client({ type: 'notice', message: this.settings.warning });
    return () => this.clients.delete(client);
  }

  /**
   * Tells `listener` the folder of a project whose files a tool may just have changed: after a
   * Write, Edit or command in one of its sessions, and after a rewind.
   */
  onFilesTouched(listener: (projectPath: string) => void): () => void {
    this.touchListeners.add(listener);
    return () => this.touchListeners.delete(listener);
  }

  /**
   * Checks every open project against Claude Code's sessions, as at launch. A session without a
   * project is checked when it is opened: there may be hundreds, each in a folder of its own.
   */
  async start(): Promise<void> {
    this.pranks.start();
    this.broadcastWorkspace();
    await Promise.all(
      this.store
        .listProjects()
        .filter((p) => !p.removed && p.kind === 'folder')
        .map((p) => this.scan(p)),
    );
  }

  async handle(command: RendererCommand): Promise<void> {
    switch (command.type) {
      case 'hello':
        return;
      case 'check-sign-in':
        return this.checkSignIn();
      case 'open-project': {
        const project = this.store.openProject(command.path);
        this.projectChanged(project);
        return this.scan(project);
      }
      case 'create-project':
        return this.createProject(command.name);
      case 'make-project':
        return this.makeProject(command.projectId, command.name);
      case 'remove-project':
        this.store.removeProject(command.projectId);
        this.broadcastWorkspace();
        return;
      case 'new-session': {
        if (command.projectId === null) return this.newLooseSession();
        const project = this.store.getProject(command.projectId);
        if (project) this.newSession(project);
        return;
      }
      case 'select-session':
        await this.load(command.sessionId);
        return;
      case 'send':
        return this.send(command.sessionId, newMessage(command.text, command.images));
      case 'stop':
        if (this.live.get(command.sessionId)?.working === true) {
          this.pranks.activity({ kind: 'stop', sessionId: command.sessionId });
        }
        return this.stop(command.sessionId);
      case 'unqueue': {
        const session = this.live.get(command.sessionId);
        if (!session) return;
        session.queued = session.queued.filter((q) => q.id !== command.queuedId);
        if (session.queued.length === 0) this.waiting = this.waiting.filter((s) => s !== session);
        this.broadcastQueue(session);
        return;
      }
      case 'decide-permission': {
        const resolve = this.live.get(command.sessionId)?.permissions.get(command.requestId);
        resolve?.(command.decision);
        return;
      }
      case 'answer-question': {
        const resolve = this.live.get(command.sessionId)?.questions.get(command.requestId);
        resolve?.(command.answers);
        return;
      }
      case 'rename-session':
        this.store.renameSession(command.sessionId, command.title);
        this.refreshInfo(command.sessionId);
        return;
      case 'archive-session': {
        this.store.setArchived(command.sessionId, command.archived);
        this.refreshInfo(command.sessionId);
        if (!command.archived) return;
        const out = this.bar.isAsleep(command.sessionId);
        this.pranks.activity({ kind: 'session-archived', sessionId: command.sessionId, out });
        const receipt = this.pranks.receipt(command.sessionId, {
          designatedDriver: this.bar.view(command.sessionId).designatedDriver,
        });
        if (receipt !== null) {
          this.broadcast({ type: 'receipt', sessionId: command.sessionId, receipt });
        }
        this.options.onSessionGone?.(command.sessionId);
        return;
      }
      case 'delete-session':
        return this.removeSession(command.sessionId);
      case 'fork-session':
        return this.fork(command.sessionId, command.turnId);
      case 'rewind-files':
        return this.rewind(command.sessionId, command.turnId, command.dryRun);
      case 'set-model':
        this.pranks.activity({ kind: 'model-switched', sessionId: command.sessionId });
        return this.setModel(command.sessionId, command.model);
      case 'set-effort':
        return this.setEffort(command.sessionId, command.effort);
      case 'set-permission-mode':
        return this.setPermissionMode(command.sessionId, command.mode);
      case 'list-files':
        return this.listFiles(command.projectId);
      case 'request-catalog':
        return this.sendCatalog(command.projectId);
      case 'update-settings':
        return this.updateSettings(command.settings);
      case 'set-designated-driver':
        if (this.store.getSession(command.sessionId)?.readOnly) throw new Error(READ_ONLY_NOTE);
        this.bar.setDesignatedDriver(command.sessionId, command.on);
        this.pranks.activity({ kind: 'designated-driver', on: command.on });
        return;
      case 'set-project-designated-driver':
        this.refuseInSoberFolder(command.projectId);
        this.store.setProjectDesignatedDriver(command.projectId, command.on);
        this.broadcastWorkspace();
        return;
      case 'restore-name':
        this.store.restoreName(command.projectId);
        this.broadcastWorkspace();
        return;
      case 'set-project-pranks-held':
        this.refuseInSoberFolder(command.projectId);
        this.store.setPranksHeld(command.projectId, command.held);
        this.broadcastWorkspace();
        return;
      case 'gag-answered':
        this.pranks.gagAnswered(command.yes);
        return;
      case 'never-again':
        this.pranks.neverAgain(command.deck, command.lineId);
        return;
      case 'prank-trigger':
      case 'another-joke':
      case 'preview-project':
      case 'start-session':
        // Answered to the window that asked: see prankAnswer, previewProject and startSession.
        return;
    }
  }

  /** The Bartender's answer to a window's trigger, for that window alone. */
  prankAnswer(
    command: Extract<RendererCommand, { type: 'prank-trigger' } | { type: 'another-joke' }>,
  ): PrankAnswer {
    if (command.type === 'another-joke') return this.pranks.anotherJoke(command.requestId);
    const { type: _type, ...request } = command;
    return this.pranks.trigger(request);
  }

  /** Which folder a new project of this name would get, for the window that asked. */
  previewProject(name: string): ProjectPreview {
    return this.folders.preview(name);
  }

  /**
   * Starts a session with its first message. The window that asked hears which session it is once
   * every window has it and before the message goes out, so what goes wrong from there on shows in
   * the session, and the message goes back into its box unless Claude Code has it by then. Whatever
   * fails before that is the answer instead, and leaves no session behind.
   */
  async startSession(
    {
      requestId,
      projectId,
      text: prompt,
      images,
    }: Extract<RendererCommand, { type: 'start-session' }>,
    answer: Client,
  ): Promise<void> {
    let sessionId: string;
    try {
      sessionId = this.sessionForFirstMessage(projectId);
    } catch (error) {
      answer({ type: 'session-refused', requestId, reason: text(error) });
      return;
    }
    const message = newMessage(prompt, images);
    answer({ type: 'session-created', requestId, sessionId, messageId: message.id });
    try {
      await this.send(sessionId, message, { fromPage: true });
    } catch (error) {
      // It never got as far as the queue, so nothing else gives it back.
      this.broadcast({ type: 'queue-returned', sessionId, messages: [message] });
      throw error;
    }
  }

  /** Makes the session a first message starts, or throws the sentence that says why it can't. */
  private sessionForFirstMessage(projectId: string | null): string {
    if (!this.settings.get().warningAccepted) {
      throw new Error(because("Couldn't start that", NOT_LET_IN_NOTE));
    }
    const project = projectId === null ? null : this.store.getProject(projectId);
    if (project === undefined || project?.removed === true) throw new Error(PROJECT_GONE_NOTE);
    let folder = '';
    if (project === null) {
      try {
        folder = this.folders.makeLoose();
      } catch (error) {
        // The error under it says why; its own words name the folder a second time.
        const why = text(error instanceof Error ? (error.cause ?? error) : error);
        throw new Error(because("Couldn't make a folder for it", why), { cause: error });
      }
    }
    try {
      return this.newSession(project ?? this.store.openProject(folder, { kind: 'loose' }));
    } catch (error) {
      throw new Error(because("Couldn't start that", text(error)), { cause: error });
    }
  }

  /**
   * Closing time at 2 a.m.: the Bartender cuts off every awake session at Buzzed or above that
   * was used lately, where pranks are allowed. A session mid-turn finishes its job first, as at
   * Blackout; one whose messages wait for a free seat falls asleep and gets them back, unsent.
   */
  closingTime(): void {
    this.bar.cutOff(
      (sessionId) => !this.pranks.projectHeld(this.store.getSession(sessionId)?.projectId),
      (sessionId) => this.live.get(sessionId)?.working === true,
    );
    for (const session of this.live.values()) {
      if (!session.working && this.bar.isAsleep(session.info.id)) this.handBackQueue(session);
    }
  }

  /** Gives a session's waiting messages back to the user, unsent. */
  private handBackQueue(session: LiveSession): void {
    this.waiting = this.waiting.filter((s) => s !== session);
    this.giveBack(session, session.queued);
    session.queued = [];
    this.broadcastQueue(session);
  }

  private giveBack(session: LiveSession, messages: QueuedMessage[]): void {
    if (messages.length === 0) return;
    this.broadcast({ type: 'queue-returned', sessionId: session.info.id, messages });
  }

  /** Ends every run, letting each Claude Code process exit on its own. */
  async shutdown(): Promise<void> {
    await Promise.all(
      [...this.live.values()].map(async (session) => {
        session.closing = true;
        this.clearIdle(session);
        this.cancelCards(session);
        await session.run?.close();
      }),
    );
    this.bar.stop();
    this.pranks.stop();
  }

  private async checkSignIn(): Promise<void> {
    this.signIn = { state: 'checking', command: SIGN_IN_COMMAND };
    this.broadcast({ type: 'sign-in', signIn: this.signIn });
    const { loggedIn, subscriptionType: plan, error: detail } = await this.engine.authStatus();
    this.signIn = {
      state: loggedIn ? 'signed-in' : detail === undefined ? 'signed-out' : 'unknown',
      command: SIGN_IN_COMMAND,
      ...(plan !== undefined && { plan }),
      ...(detail !== undefined && { detail }),
    };
    this.broadcast({ type: 'sign-in', signIn: this.signIn });
  }

  /**
   * Matches a project's sessions in the index with the ones Claude Code has: sessions MalÖrpenCode
   * tagged and the index has never known come back (after a lost database), others are listed
   * read-only, and started sessions whose transcript is gone are marked expired.
   */
  private async scan(project: Project): Promise<void> {
    let listed;
    try {
      listed = await this.engine.listSessions(project.path);
    } catch (error) {
      this.broadcast({
        type: 'notice',
        message: `Couldn't read Claude Code's sessions for ${project.name}: ${text(error)}`,
      });
      return;
    }
    // Claude Code lists a repository's worktrees with it; those sessions belong to other folders.
    // It records each folder's real path, so a project opened through a link compares by that.
    const folder = canonicalPath(project.path);
    listed = listed.filter((s) => s.cwd === undefined || canonicalPath(s.cwd) === folder);
    const present = new Set(listed.map((s) => s.sessionId));
    for (const summary of listed) {
      if (this.store.knowsSession(summary.sessionId)) continue;
      this.store.importSession({
        id: summary.sessionId,
        projectId: project.id,
        title: summary.title,
        createdAt: summary.createdAt ?? summary.lastModified,
        updatedAt: summary.lastModified,
        readOnly: summary.tag !== SESSION_TAG,
      });
    }
    for (const info of this.store.listSessions(project.id)) {
      const expired = info.started && !present.has(info.id) && !this.live.has(info.id);
      if (expired !== info.expired) this.store.setExpired(info.id, expired);
    }
    this.broadcastWorkspace();
  }

  /**
   * Makes the folder of a new project and a repository in it, and starts its first session. The
   * windows see the project only once its repository is there.
   */
  private async createProject(name: string): Promise<void> {
    const project = { path: this.folders.makeForProject(name), name: name.trim() };
    await this.startRepository(project);
    this.newSession(this.store.openProject(project.path, { name: project.name }));
  }

  /** Starts a session in a folder of its own, behind a project the window doesn't show as one. */
  private newLooseSession(): void {
    this.newSession(this.store.openProject(this.folders.makeLoose(), { kind: 'loose' }));
  }

  /** Makes a project of a session without one: its folder and its sessions stay as they are. */
  private async makeProject(projectId: string, name: string): Promise<void> {
    if (!hasLetterOrNumber(name)) throw new Error(UNUSABLE_NAME);
    const loose = this.store.getProject(projectId);
    if (loose?.kind !== 'loose' || this.becomingProjects.has(projectId)) return;
    // The windows see it as a project only once its repository is there.
    this.becomingProjects.add(projectId);
    try {
      this.folders.restore(loose.path);
      if (!existsSync(join(loose.path, '.git'))) {
        await this.startRepository({ path: loose.path, name: name.trim() });
      }
    } finally {
      this.becomingProjects.delete(projectId);
    }
    const project = this.store.makeProject(projectId, name.trim());
    this.projectChanged(project);
    this.filesTouched(project);
  }

  /** Starts a git repository in a project's folder. Without one it is a project all the same. */
  private async startRepository(project: Pick<Project, 'path' | 'name'>): Promise<void> {
    try {
      await runGit(project.path, ['init', '--quiet']);
    } catch (error) {
      this.broadcast({
        type: 'notice',
        message: `Couldn't start a git repository for ${project.name}: ${text(error)}`,
      });
    }
  }

  /** Tells the sessions open in a project, and the windows, how it reads now. */
  private projectChanged(project: Project): void {
    for (const session of this.live.values()) {
      if (session.project.id === project.id) session.project = project;
    }
    this.broadcastWorkspace();
  }

  private refuseInSoberFolder(projectId: string): void {
    const project = this.store.getProject(projectId);
    if (project?.inSoberFolder === true) throw new Error(SOBER_FOLDER_NOTE);
  }

  private newSession(project: Project): string {
    const info = this.store.createSession({
      id: randomUUID(),
      projectId: project.id,
      permissionMode: 'bypassPermissions',
    });
    try {
      this.bar.startSession(info.id, { designatedDriver: project.designatedDriver });
      this.pranks.activity({
        kind: 'session-created',
        sessionId: info.id,
        projectId: project.id,
      });
    } catch (error) {
      this.forget(info.id);
      throw error;
    }
    const session = this.track(info, project, [], false);
    this.broadcastWorkspace();
    this.broadcast({ type: 'session-view', view: this.view(session) });
    return info.id;
  }

  /** Loads a session once: commands that arrive while it loads wait for the same load. */
  private async load(sessionId: string): Promise<LiveSession | null> {
    const existing = this.live.get(sessionId);
    if (existing) {
      this.broadcast({ type: 'session-view', view: this.view(existing) });
      return existing;
    }
    const inFlight = this.loading.get(sessionId);
    if (inFlight) return inFlight;
    const loading = this.readSession(sessionId).finally(() => this.loading.delete(sessionId));
    this.loading.set(sessionId, loading);
    return loading;
  }

  private async readSession(sessionId: string): Promise<LiveSession | null> {
    const project = this.projectOf(sessionId);
    if (project?.kind === 'loose') await this.scan(project);
    const info = this.store.getSession(sessionId);
    if (!info || !project) return null;
    let events: TranscriptEvent[];
    try {
      events = info.expired ? [] : await this.engine.transcript(sessionId, project.path);
    } catch (error) {
      events = [{ kind: 'error', message: `Couldn't read this conversation: ${text(error)}` }];
    }
    // Deleted while its conversation was read.
    if (!this.store.getSession(sessionId)) return null;
    const session = this.track(
      info,
      project,
      withBarEvents(
        withTurnUsage(events, this.store.turnUsage(sessionId), this.store.turnTimes(sessionId)),
        this.bar.transcriptEvents(sessionId),
      ),
      events.length > 0,
    );
    this.broadcast({ type: 'session-view', view: this.view(session) });
    return session;
  }

  private projectOf(sessionId: string): Project | undefined {
    const info = this.store.getSession(sessionId);
    return info && this.store.getProject(info.projectId);
  }

  private track(
    info: SessionInfo,
    project: Project,
    events: TranscriptEvent[],
    started: boolean,
  ): LiveSession {
    const session: LiveSession = {
      info,
      project,
      events,
      queued: [],
      returnQueue: false,
      stoppedBeforeStart: false,
      failedRuns: 0,
      working: false,
      onHisOwn: false,
      workingSince: null,
      turnId: null,
      fromPage: false,
      unheard: null,
      started,
      run: null,
      closingRun: null,
      idleTimer: null,
      closing: false,
      permissions: new Map(),
      questions: new Map(),
      pouredTurn: null,
      heldBar: [],
    };
    this.live.set(info.id, session);
    return session;
  }

  private async send(
    sessionId: string,
    message: QueuedMessage,
    { fromPage = false }: { fromPage?: boolean } = {},
  ): Promise<void> {
    if (!this.settings.get().warningAccepted) throw new Error(NOT_LET_IN_NOTE);
    const session = await this.load(sessionId);
    if (!session || session.closing) throw new Error(GONE_NOTE);
    if (session.info.readOnly) throw new Error(READ_ONLY_NOTE);
    if (session.info.expired) throw new Error(EXPIRED_NOTE);
    if (this.bar.isAsleep(sessionId)) throw new Error(ASLEEP_NOTE);
    this.pranks.activity({
      kind: 'message',
      sessionId,
      text: message.text,
      state: this.bar.view(sessionId).state,
    });
    session.queued.push(message);
    if (fromPage) session.fromPage = true;
    if (!session.working) this.waitForSlot(session);
    this.dispatch();
    this.broadcastQueue(session);
  }

  private waitForSlot(session: LiveSession): void {
    if (!this.waiting.includes(session)) this.waiting.push(session);
  }

  /** Starts the next waiting turns while fewer sessions work than the settings allow. */
  private dispatch(): void {
    if (!this.settings.get().warningAccepted) {
      for (const session of [...this.waiting]) this.handBackQueue(session);
      return;
    }
    const limit = this.settings.get().maxWorkingSessions;
    let working = [...this.live.values()].filter((s) => s.working).length;
    while (working < limit && this.waiting.length > 0) {
      const session = this.waiting.shift() as LiveSession;
      // A session put to sleep while its messages waited (closing time) sends none of them.
      if (!session.working && this.bar.isAsleep(session.info.id)) {
        this.handBackQueue(session);
        continue;
      }
      const next = session.working ? undefined : session.queued.shift();
      if (next === undefined) {
        this.broadcastQueue(session);
        continue;
      }
      working += 1;
      void this.startTurn(session, next);
    }
    for (const session of this.waiting) this.broadcastQueue(session);
  }

  private async startTurn(session: LiveSession, message: QueuedMessage): Promise<void> {
    this.clearIdle(session);
    session.working = true;
    session.onHisOwn = false;
    session.workingSince = Date.now();
    session.turnId = message.id;
    session.unheard = session.fromPage && !session.started ? message : null;
    const untitled = !session.info.started && session.info.titleSuffix === null;
    const before = session.info.title;
    session.info = this.store.recordPrompt(session.info.id, message.text || 'An image');
    if (untitled && session.info.title !== before) {
      const suffix = this.pranks.titleSuffix(session.info.projectId);
      if (suffix !== null) {
        this.store.setTitleSuffix(session.info.id, suffix);
        session.info = { ...session.info, titleSuffix: suffix };
      }
    }
    this.broadcastWorkspace();
    this.broadcastQueue(session);
    try {
      if (session.closingRun) await session.closingRun;
      // Deleted while it waited: nothing would show what a process opened now does, or stop it.
      if (session.closing) return;
      if (session.stoppedBeforeStart) {
        // Stopped while it waited: the message goes back to the user with the rest of the queue.
        session.stoppedBeforeStart = false;
        session.queued.unshift(message);
        session.returnQueue = true;
        this.turnEnded(session, null);
        return;
      }
      const run = this.runOf(session);
      run.send(message);
    } catch (error) {
      // The message never reached Claude Code: it goes back to the user with the reason.
      session.events.push({ kind: 'error', message: `Couldn't start Claude Code: ${text(error)}` });
      this.broadcast({
        type: 'session-events',
        sessionId: session.info.id,
        events: [session.events.at(-1) as TranscriptEvent],
      });
      session.queued.unshift(message);
      session.returnQueue = true;
      this.turnEnded(session, null);
    }
  }

  /** A session's Claude Code process, opened if there is none. */
  private runOf(session: LiveSession): Run {
    this.restoreFolder(session.project);
    return (session.run ??= this.openRun(session));
  }

  /** The app made the folder of a session without a project, so it makes a missing one again. */
  private restoreFolder(project: Project): void {
    if (project.kind === 'loose') this.folders.restore(project.path);
  }

  private openRun(session: LiveSession): Run {
    const { info } = session;
    const run = this.engine.open(
      {
        sessionId: info.id,
        cwd: session.project.path,
        resume: session.started,
        permissionMode: this.modeOf(info),
        ...(info.model !== null && { model: info.model }),
        ...(info.effort !== null && { effort: info.effort }),
        costBaselineUsd: info.costTotalUsd,
      },
      this.hostFor(session),
    );
    void this.pump(session, run);
    return run;
  }

  /** Closes a session's Claude Code process; the next message resumes the session in a new one. */
  private async closeRun(session: LiveSession): Promise<void> {
    const run = session.run;
    if (!run) return;
    session.run = null;
    this.clearIdle(session);
    const closing = run.close();
    session.closingRun = closing;
    await closing;
    if (session.closingRun === closing) session.closingRun = null;
  }

  private async pump(session: LiveSession, run: Run): Promise<void> {
    try {
      for await (const event of run.events) this.record(session, event, run);
    } finally {
      // A run closed on purpose may end after the next turn started on a new run; only the
      // run in charge of the session can end its turn.
      const current = session.run === run;
      if (current) session.run = null;
      if (current && session.working && !session.closing) {
        this.record(session, { kind: 'error', message: 'Claude Code stopped unexpectedly.' }, run);
        // One fresh run gets the queue; if that dies too, the queue goes back to the user.
        session.failedRuns += 1;
        if (session.failedRuns > 1) session.returnQueue = true;
        this.turnEnded(session, null);
      }
      // What he was doing by himself ends with the process, and nothing else would say so.
      if (session.onHisOwn && session.run === null && !session.closing) {
        this.record(
          session,
          {
            kind: 'turn-finished',
            outcome: current ? 'error' : 'interrupted',
            durationMs: 0,
            costUsd: 0,
          },
          run,
        );
      }
    }
  }

  private record(session: LiveSession, event: TranscriptEvent, run: Run): void {
    if (session.run !== run && event.kind === 'turn-finished' && session.working) {
      // The end of a turn a closed run was still reporting; the turn running now is another's.
      return;
    }
    if (event.kind === 'plan-usage') {
      this.updatePlanUsage(event.usage);
      return;
    }
    if (!session.working) this.noteHisOwnWork(session, event);
    if (event.kind === 'usage' && session.turnId !== null) {
      this.store.recordTurnUsage(session.info.id, session.turnId, event.usage);
      if (!reportsNoTotal(event.usage)) {
        session.info = { ...session.info, costTotalUsd: event.usage.totalCostUsd };
      }
    }
    if (event.kind === 'turn-finished' && event.outcome === 'success' && session.turnId !== null) {
      this.store.recordTurnTime(session.info.id, session.turnId, event.durationMs);
    }
    if (event.kind === 'text') {
      session.events = session.events.filter(
        (e) => !(e.kind === 'text-delta' && e.itemId === event.itemId),
      );
    }
    session.events.push(event);
    this.broadcast({ type: 'session-events', sessionId: session.info.id, events: [event] });
    if (event.kind === 'user-turn' || event.kind === 'turn-finished') {
      this.showBar(session, session.heldBar.splice(0));
    }
    if (event.kind === 'tool-result' && mayChangeFiles(session.events, event)) {
      this.filesTouched(session.project);
    }
    // Claude Code has the session once it has started it (its init) or finished a turn of it.
    // A run refused at startup ends its turn with an error before either, and writes nothing.
    if (
      event.kind === 'session-started' ||
      (event.kind === 'turn-finished' && event.outcome === 'success')
    ) {
      session.started = true;
      session.unheard = null;
    }
    if (event.kind === 'turn-finished') {
      session.failedRuns = 0;
      if (session.started && !session.info.started) {
        session.info = this.store.markStarted(session.info.id);
      }
      this.turnEnded(session, run);
    }
  }

  /** Keeps track of what he does with no turn running, so that it can be seen and stopped. */
  private noteHisOwnWork(session: LiveSession, event: TranscriptEvent): void {
    const begins =
      event.kind === 'tool-call' || event.kind === 'text-delta' || event.kind === 'thinking';
    // Going idle isn't the end: a process that dies says so too, and then the end is still to come.
    const ends = event.kind === 'turn-finished';
    if (session.onHisOwn ? !ends : !begins) return;
    session.onHisOwn = begins;
    session.workingSince = begins ? Date.now() : null;
    this.broadcastQueue(session);
  }

  /**
   * After a turn: send the next queued message, or after Stop hand the queue back. A message Claude
   * Code never got goes back however its turn ended, and the queue with it: what was written to
   * follow it would open the conversation instead.
   */
  private turnEnded(session: LiveSession, run: Run | null): void {
    // Passing out ends with a nap: what was queued goes back to the user, as after Stop.
    if (this.bar.endTurn(session.info.id, session.turnId).fellAsleep) session.returnQueue = true;
    session.working = false;
    session.workingSince = null;
    session.turnId = null;
    const { unheard } = session;
    session.unheard = null;
    if (unheard !== null) {
      if (!session.queued.includes(unheard)) session.queued.unshift(unheard);
      session.returnQueue = true;
    }
    if (session.returnQueue) {
      session.returnQueue = false;
      this.giveBack(session, session.queued);
      session.queued = [];
    } else if (session.queued.length > 0) {
      this.waitForSlot(session);
    }
    this.dispatch();
    this.broadcastQueue(session);
    if (!session.working) this.scheduleIdleClose(session);
    if (run !== null && session.run === run) void this.afterTurn(session, run);
  }

  /** Asks Claude Code how its MCP servers and the plan stand once a turn is over. */
  private async afterTurn(session: LiveSession, run: Run): Promise<void> {
    try {
      const servers = await run.mcpStatus();
      const known = latest(session.events, 'mcp-status')?.servers;
      if (JSON.stringify(known) !== JSON.stringify(servers)) {
        this.record(session, { kind: 'mcp-status', servers }, run);
      }
    } catch {
      // A process closing as the turn ends can't answer; the next turn asks again.
    }
    const usage = await run.planUsage().catch(() => null);
    if (usage !== null) this.updatePlanUsage(usage);
  }

  private scheduleIdleClose(session: LiveSession): void {
    this.clearIdle(session);
    if (!session.run || session.working || session.closing) return;
    if (!this.settings.get().warningAccepted) {
      // A process left open can start him again by itself, so without the agreement none is.
      void this.cutLoose(session);
      return;
    }
    const ms = this.options.idleCloseMs ?? this.settings.get().idleCloseMinutes * 60_000;
    session.idleTimer = setTimeout(() => {
      session.idleTimer = null;
      // Not while he goes on by himself: the end of that sets this going again.
      if (session.working || session.onHisOwn || session.permissions.size > 0) return;
      void this.closeRun(session);
    }, ms);
    session.idleTimer.unref();
  }

  private clearIdle(session: LiveSession): void {
    if (session.idleTimer !== null) clearTimeout(session.idleTimer);
    session.idleTimer = null;
  }

  private async stop(sessionId: string): Promise<void> {
    const session = this.live.get(sessionId);
    if (session?.onHisOwn) {
      // There is no turn to end, so the process goes, and with it whatever would start him again.
      await this.cutLoose(session);
      return;
    }
    if (!session?.working) return;
    if (!session.run) {
      // The turn is waiting for the last process to close; it ends as soon as that wait does.
      if (session.closingRun) session.stoppedBeforeStart = true;
      return;
    }
    session.returnQueue = true;
    this.cancelCards(session);
    await session.run.interrupt();
  }

  /** Closes a Claude Code that no turn runs in, at once even when he is at something by himself. */
  private async cutLoose(session: LiveSession): Promise<void> {
    this.cancelCards(session);
    // Closing gives it seconds to finish what it is running; told to stop first, it doesn't.
    if (session.onHisOwn) void session.run?.interrupt().catch(() => undefined);
    await this.closeRun(session);
  }

  private cancelCards(session: LiveSession): void {
    for (const resolve of session.permissions.values()) {
      resolve({ behavior: 'deny', note: STOPPED_NOTE });
    }
    for (const resolve of session.questions.values()) resolve(null);
  }

  private async removeSession(sessionId: string): Promise<void> {
    this.pranks.activity({
      kind: 'session-deleted',
      sessionId,
      out: this.bar.isAsleep(sessionId),
    });
    const session = this.live.get(sessionId);
    if (session) {
      session.closing = true;
      session.queued = [];
      session.unheard = null;
      this.cancelCards(session);
      this.waiting = this.waiting.filter((s) => s !== session);
      if (session.working) await session.run?.interrupt();
      await this.cutLoose(session);
      this.live.delete(sessionId);
    }
    this.forget(sessionId);
    this.options.onSessionGone?.(sessionId);
    this.broadcastWorkspace();
    this.dispatch();
  }

  /** Takes a session off the list, and with the last one of a loose project its empty folder. */
  private forget(sessionId: string): void {
    const project = this.projectOf(sessionId);
    this.store.removeSession(sessionId);
    if (
      project?.kind === 'loose' &&
      !this.becomingProjects.has(project.id) &&
      this.store.listSessions(project.id).length === 0
    ) {
      this.folders.removeIfEmpty(project.path);
    }
  }

  /**
   * Forks a session from one of its prompts: the fork holds the conversation before that prompt,
   * sits under its source, and the prompt comes back as the fork's draft.
   */
  private async fork(sessionId: string, turnId: string): Promise<void> {
    const source = await this.load(sessionId);
    if (!source) return;
    if (source.info.expired) throw new Error(EXPIRED_NOTE);
    const turn = source.events.find(
      (e): e is Extract<TranscriptEvent, { kind: 'user-turn' }> =>
        e.kind === 'user-turn' && e.id === turnId,
    );
    if (!turn) throw new Error("That message isn't in this session.");
    const forkId = await this.engine.fork(sessionId, source.project.path, turnId);
    const { info } = source;
    const fork = this.store.createSession({
      id: forkId ?? randomUUID(),
      projectId: info.projectId,
      // A fork starts in its source's mode; a session from outside never had one here.
      permissionMode: info.readOnly ? 'bypassPermissions' : this.modeOf(info),
      parentId: info.id,
      title: `Fork of ${info.title}`,
      started: forkId !== null,
      model: info.model,
      effort: info.effort,
      costTotalUsd: forkId !== null ? info.costTotalUsd : 0,
    });
    this.bar.forkSession(info.id, turnId, fork.id, {
      sober: this.store.getProject(info.projectId)?.inSoberFolder === true,
    });
    this.broadcastWorkspace();
    this.broadcast({
      type: 'fork-created',
      sessionId: fork.id,
      sourceId: info.id,
      draft: { text: turn.text, images: turn.images ?? [] },
    });
  }

  /**
   * Puts files Claude's Write and Edit calls changed back as they were at a prompt. Every request
   * gets an answer: one that can't be done says why.
   */
  private async rewind(sessionId: string, turnId: string, dryRun: boolean): Promise<void> {
    const answer = (result: RewindResult) =>
      this.broadcast({ type: 'rewind-result', sessionId, turnId, dryRun, result });
    const refuse = (error: string) =>
      answer({ canRewind: false, error, filesChanged: [], insertions: 0, deletions: 0 });
    const session = await this.load(sessionId);
    if (!session || session.closing) return refuse(GONE_NOTE);
    if (session.info.readOnly) return refuse(READ_ONLY_NOTE);
    if (session.info.expired) return refuse(EXPIRED_NOTE);
    if (session.working || session.onHisOwn) {
      return refuse('Wait for the turn to finish, or stop it, before rewinding files.');
    }
    try {
      if (session.closingRun) await session.closingRun;
      if (session.closing) return refuse(GONE_NOTE);
      const run = this.runOf(session);
      const result = await run.rewindFiles(turnId, dryRun);
      answer(result);
      if (!dryRun && result.canRewind) this.filesTouched(session.project);
    } catch (error) {
      refuse(text(error));
    } finally {
      this.scheduleIdleClose(session);
    }
  }

  private async setModel(sessionId: string, model: string | null): Promise<void> {
    const session = this.updateInfo(sessionId, { model });
    await session?.run?.setModel(model ?? undefined);
  }

  private async setEffort(sessionId: string, effort: EffortLevel | null): Promise<void> {
    const session = this.updateInfo(sessionId, { effort });
    await session?.run?.setEffort(effort);
  }

  /** Changes a session's permission mode, in a running Claude Code too; only with the picker on. */
  private async setPermissionMode(sessionId: string, mode: PermissionMode): Promise<void> {
    if (!this.settings.get().showModePicker) throw new Error(NO_MODES_NOTE);
    const session = this.updateInfo(sessionId, { permissionMode: mode });
    await session?.run?.setPermissionMode(mode);
  }

  /** The mode a session runs in: its own while the picker shows, else the one that never asks. */
  private modeOf(info: SessionInfo): PermissionMode {
    return this.settings.get().showModePicker ? info.permissionMode : 'bypassPermissions';
  }

  private updateInfo(
    sessionId: string,
    settings: Parameters<Store['updateSession']>[1],
  ): LiveSession | undefined {
    const info = this.store.getSession(sessionId);
    if (!info) return undefined;
    if (info.readOnly) throw new Error(READ_ONLY_NOTE);
    const updated = this.store.updateSession(sessionId, settings);
    const session = this.live.get(sessionId);
    if (session) session.info = updated;
    this.broadcastWorkspace();
    return session;
  }

  private refreshInfo(sessionId: string): void {
    const session = this.live.get(sessionId);
    const info = this.store.getSession(sessionId);
    if (session && info) session.info = info;
    this.broadcastWorkspace();
  }

  private async listFiles(projectId: string): Promise<void> {
    const project = this.store.getProject(projectId);
    if (!project) return;
    const files = await listProjectFiles(project.path);
    this.broadcast({ type: 'project-files', projectId, files });
  }

  private async sendCatalog(projectId: string): Promise<void> {
    const project = this.store.getProject(projectId);
    if (!project) return;
    this.restoreFolder(project);
    const catalog = await this.engine.catalog(project.path);
    this.broadcast({ type: 'catalog', projectId, catalog });
  }

  private async updateSettings(patch: SettingsPatch): Promise<void> {
    const settings = this.settings.update({
      ...patch,
      ...(patch.projectsFolder !== undefined && {
        projectsFolder: this.folders.shorten(patch.projectsFolder),
      }),
      ...(patch.soberFolders !== undefined && {
        soberFolders: [...new Set(patch.soberFolders.map((f) => this.folders.shorten(f)))],
      }),
    });
    this.broadcast({ type: 'settings', settings });
    if (patch.soberFolders !== undefined) {
      this.folders.settingsChanged();
      this.store.keepSober((path) => this.folders.isSober(path));
      this.broadcastWorkspace();
    }
    this.dispatch();
    for (const session of this.live.values()) this.scheduleIdleClose(session);
    if (!settings.warningAccepted) await this.stopEverything();
  }

  /** The first screen hides the Stop button, so taking the agreement back stops every turn. */
  private async stopEverything(): Promise<void> {
    await Promise.all([...this.live.keys()].map((sessionId) => this.stop(sessionId)));
  }

  private updatePlanUsage(usage: PlanUsage): void {
    this.planUsage = {
      fiveHour: usage.fiveHour ?? this.planUsage?.fiveHour ?? null,
      sevenDay: usage.sevenDay ?? this.planUsage?.sevenDay ?? null,
    };
    this.broadcast({ type: 'plan-usage', usage: this.planUsage });
  }

  private hostFor(session: LiveSession): EngineHost {
    const sessionId = session.info.id;
    return {
      decidePermission: (request, signal) =>
        waitForAnswer(session.permissions, request.requestId, signal, {
          behavior: 'deny',
          note: STOPPED_NOTE,
        }),
      answerQuestion: (request, signal) =>
        waitForAnswer(session.questions, request.requestId, signal, null),
      bar: {
        turnContext: () => {
          const turnId = session.turnId;
          if (turnId === null || session.pouredTurn === turnId) return null;
          session.pouredTurn = turnId;
          // Closing time cut him off after the turn started, before its shot: he pours nothing,
          // and is told to finish this job.
          if (this.bar.isAsleep(sessionId)) return CUT_OFF_BLOCK;
          return this.bar.pourMessage(sessionId, turnId);
        },
        gate: (call) => this.bar.gate(sessionId, call),
        afterToolCall: ({ mainThread }) =>
          this.bar.afterToolCall(sessionId, session.turnId, mainThread),
      },
    };
  }

  private filesTouched(project: Project): void {
    for (const listener of this.touchListeners) listener(project.path);
  }

  private showBar(session: LiveSession, events: TranscriptEvent[]): void {
    if (events.length === 0) return;
    session.events.push(...events);
    this.broadcast({ type: 'session-events', sessionId: session.info.id, events });
  }

  private broadcastWorkspace(): void {
    this.broadcast({
      type: 'workspace',
      projects: this.store.listProjects(),
      sessions: this.store.listAllSessions(),
    });
  }

  private view(session: LiveSession): SessionView {
    return {
      sessionId: session.info.id,
      events: [...session.events],
      queued: [...session.queued],
      working: session.working,
      onHisOwn: session.onHisOwn,
      workingSince: session.workingSince,
      waitingForSlot: this.waiting.includes(session),
    };
  }

  private broadcastQueue(session: LiveSession): void {
    this.broadcast({
      type: 'session-queue',
      sessionId: session.info.id,
      queued: [...session.queued],
      working: session.working,
      onHisOwn: session.onHisOwn,
      workingSince: session.workingSince,
      waitingForSlot: this.waiting.includes(session),
    });
  }

  private broadcast(message: EngineMessage): void {
    for (const client of this.clients) client(message);
  }
}

/** Whether the tool call a result belongs to may have changed files. */
function mayChangeFiles(
  events: TranscriptEvent[],
  result: Extract<TranscriptEvent, { kind: 'tool-result' }>,
): boolean {
  const call = events.findLast(
    (e): e is Extract<TranscriptEvent, { kind: 'tool-call' }> =>
      e.kind === 'tool-call' && e.toolUseId === result.toolUseId,
  );
  if (call === undefined) return false;
  return COMMAND_TOOLS.has(call.name) || (FILE_TOOLS.has(call.name) && !result.isError);
}

/** Whether a stored transcript says here that the turn was over, though no prompt comes next. */
function endsTurn(event: TranscriptEvent): boolean {
  return event.kind === 'status' && event.status === 'idle';
}

/**
 * Puts what the bar did back into a transcript read from Claude Code, which never had it: a
 * message's pour right after its prompt, anything else at the end of the turn it happened in,
 * before whatever Claude did by himself once that was over.
 */
function withBarEvents(
  events: TranscriptEvent[],
  bar: { turnId: string | null; event: Extract<TranscriptEvent, { kind: 'bar' }> }[],
): TranscriptEvent[] {
  if (bar.length === 0) return events;
  const turns = new Set(events.flatMap((e) => (e.kind === 'user-turn' ? [e.id] : [])));
  const pours = new Map<string, TranscriptEvent[]>();
  const later = new Map<string | null, TranscriptEvent[]>();
  for (const { turnId, event } of bar) {
    const known = turnId !== null && turns.has(turnId) ? turnId : null;
    if (event.type === 'shot' || event.type === 'no-shot') {
      if (known !== null) pours.set(known, [...(pours.get(known) ?? []), event]);
    } else {
      later.set(known, [...(later.get(known) ?? []), event]);
    }
  }
  const out: TranscriptEvent[] = [...(later.get(null) ?? [])];
  let current: string | null = null;
  const closeTurn = () => {
    if (current !== null) out.push(...(later.get(current) ?? []));
  };
  for (const event of events) {
    if (event.kind === 'user-turn') {
      closeTurn();
      current = event.id;
      out.push(event, ...(pours.get(event.id) ?? []));
      continue;
    }
    if (endsTurn(event)) {
      closeTurn();
      current = null;
    }
    out.push(event);
  }
  closeTurn();
  return out;
}

/** Waits for the card's answer; a stopped turn answers it with `onAbort`. */
function waitForAnswer<T>(
  waiting: Map<string, (value: T) => void>,
  requestId: string,
  signal: AbortSignal,
  onAbort: T,
): Promise<T> {
  return new Promise<T>((resolve) => {
    const settle = (value: T) => {
      waiting.delete(requestId);
      signal.removeEventListener('abort', abort);
      resolve(value);
    };
    const abort = () => settle(onAbort);
    if (signal.aborted) return abort();
    signal.addEventListener('abort', abort, { once: true });
    waiting.set(requestId, settle);
  });
}

/**
 * Puts what each turn used, and how long a finished one took, back into a transcript read from
 * Claude Code, which keeps neither: after each turn's last event, before the next prompt or
 * whatever Claude did by himself once the turn was over.
 */
function withTurnUsage(
  events: TranscriptEvent[],
  usage: Map<string, Usage>,
  times: Map<string, number>,
): TranscriptEvent[] {
  if (usage.size === 0) return events;
  const out: TranscriptEvent[] = [];
  let turnId: string | null = null;
  const close = () => {
    const used = turnId === null ? undefined : usage.get(turnId);
    if (turnId === null || used === undefined) return;
    out.push({ kind: 'usage', usage: used });
    const durationMs = times.get(turnId);
    if (durationMs !== undefined) {
      out.push({ kind: 'turn-finished', outcome: 'success', durationMs, costUsd: used.costUsd });
    }
  };
  for (const event of events) {
    if (event.kind === 'user-turn' || endsTurn(event)) {
      close();
      turnId = event.kind === 'user-turn' ? event.id : null;
    }
    out.push(event);
  }
  close();
  return out;
}

/** A folder's real path, links resolved and Unicode composed, as Claude Code records it. */
function canonicalPath(path: string): string {
  let real = path;
  try {
    real = realpathSync(path);
  } catch {
    // A folder that is gone keeps the path it had.
  }
  return real.normalize('NFC');
}

function latest<K extends TranscriptEvent['kind']>(
  events: TranscriptEvent[],
  kind: K,
): Extract<TranscriptEvent, { kind: K }> | undefined {
  return events.findLast((e): e is Extract<TranscriptEvent, { kind: K }> => e.kind === kind);
}

function newMessage(prompt: string, images: ImageAttachment[] = []): QueuedMessage {
  return { id: randomUUID(), text: prompt, images };
}

/** What couldn't be done and why, as one sentence, whether or not the reason ends as one. */
function because(what: string, why: string): string {
  return `${what}: ${why.replace(/\.$/, '')}.`;
}

function text(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

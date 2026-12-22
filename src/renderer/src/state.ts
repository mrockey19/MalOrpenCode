import { create } from 'zustand';
import type {
  Draft,
  EngineMessage,
  QueuedMessage,
  RendererCommand,
  SessionView,
} from '../../shared/ports/protocol';
import type { ChangesState, FileContent, FileDiff } from '../../shared/panes';
import type { BarView } from '../../shared/bar';
import { DEFAULT_SETTINGS, type Settings } from '../../shared/settings';
import type { ImageAttachment, PlanUsage, TranscriptEvent } from '../../shared/transcript';
import {
  SIGN_IN_COMMAND,
  type Catalog,
  type Project,
  type ProjectPreview,
  type RewindResult,
  type SessionInfo,
  type SignIn,
} from '../../shared/workspace';
import { sendToEngine } from './engine-link';
import { liveEvents } from './effects/live';
import { receivePrank, tellBartender, usePranks } from './pranks/bartender';
import { liveTriggers, startPrankClock } from './pranks/triggers';
import { currentHold } from './pranks/world';
import {
  BLANK_PAGE,
  givenBack,
  hasMessage,
  pageAfter,
  type PageDraft,
  type StartRequest,
} from './workspace/first-message';
import type { BadgeView, BarCopy } from '../../shared/pranks';
import { APP_NAME } from '../../shared/brand';

/** A rewind waiting for the user: the dry run's answer, then what the real one did. */
export interface RewindState {
  sessionId: string;
  turnId: string;
  preview: RewindResult | null;
  done: RewindResult | null;
}

/**
 * The dialog that gives a project its name: a new one, or (`make`) the one behind a session
 * started without a project.
 */
export interface NamingState {
  make: Project | null;
  /** The folder a new one would get, once the engine has said. */
  preview: ProjectPreview | null;
}

/** What fills the main column: Settings, or the open session; with none open, the main page. */
export type MainView = 'session' | 'settings';

/** The tabs of the pane beside a session. */
export type PaneTab = 'changes' | 'files' | 'terminal' | 'browser';

export type PanelSide = 'left' | 'right';

/** Until the user folds the right panel, it is open in windows that started at least this wide. */
const WIDE_WINDOW = 1200;
const startedWide = typeof window === 'undefined' || window.innerWidth >= WIDE_WINDOW;

/** How a project's file is keyed among the diffs and contents the panes have asked for. */
export function fileKey(projectId: string, path: string): string {
  return `${projectId}\n${path}`;
}

interface AppState {
  connected: boolean;
  /** The engine's first snapshot has come: the window shows real projects, sessions and settings. */
  ready: boolean;
  projects: Project[];
  sessions: SessionInfo[];
  signIn: SignIn;
  views: Record<string, SessionView>;
  /** Each session's bar tab, by session id. */
  bars: Record<string, BarView>;
  selectedSessionId: string | null;
  main: MainView;
  notice: string | null;
  /** What was last said of a message in the box, which is no longer true once the message goes. */
  boxNotice: string | null;
  /** The composer's text per session. Queued messages Stop hands back land here, unsent. */
  drafts: Record<string, string>;
  /** Images waiting in the composer, per session. */
  attachments: Record<string, ImageAttachment[]>;
  /** Set while a new session is being created, so the app opens it once it exists. */
  awaitingNewSession: boolean;
  /** What is written on the main page, until it is sent or the app quits. */
  page: PageDraft;
  /** The main page's message once sent; until the engine answers, the page takes no edit. */
  starting: StartRequest | null;
  /** First messages Claude Code hasn't shown it has yet, by session id. */
  firstMessages: Record<string, QueuedMessage>;
  /** A folder opened from the main page, which picks it once it is a project. */
  openingOnPage: string | null;
  /**
   * The message box on screen is to take the cursor, or the next one to come up; 'if-free' leaves
   * it in any other field the user is in by then.
   */
  cursorWanted: boolean | 'if-free';
  settings: Settings;
  /** Panels folded or unfolded here that the engine hasn't sent back as saved yet. */
  unsavedFolds: Partial<Pick<Settings, 'leftPanelOpen' | 'rightPanelOpen'>>;
  planUsage: PlanUsage | null;
  catalogs: Record<string, Catalog>;
  projectFiles: Record<string, string[]>;
  rewind: RewindState | null;
  naming: NamingState | null;
  paletteOpen: boolean;
  search: string;
  /** Counts connections to the engine, so what a window asked it to keep doing is asked again. */
  engineEpoch: number;
  changes: Record<string, ChangesState>;
  diffs: Record<string, FileDiff>;
  fileContents: Record<string, FileContent>;
  paneTab: PaneTab;
  /** The fixed lines of the bar's decks, and this launch's tagline. */
  copy: BarCopy;
  badges: BadgeView[];
  apply: (message: EngineMessage) => void;
  /** An engine has come; `waiting` are the commands sent before it did, which it gets next. */
  connectedToEngine: (waiting: readonly RendererCommand[]) => void;
  selectSession: (sessionId: string) => void;
  /** Starts an empty session in a project, or (null) in a folder of its own. */
  newSession: (projectId: string | null) => void;
  /** Shows the main page, for a message in the project on screen, with the cursor in its box. */
  openMainPage: () => void;
  setPageText: (text: string) => void;
  setPageImages: (change: (images: ImageAttachment[]) => ImageAttachment[]) => void;
  /** Picks the project the main page's message is for, or (null) none. */
  pickProject: (projectId: string | null) => void;
  /** Sends the main page's message, which starts its session. */
  sendFirstMessage: (text: string) => void;
  wantCursor: (wanted: boolean) => void;
  /** Drops a message that waits in a session's queue. */
  unqueue: (sessionId: string, queuedId: string) => void;
  /** Opens a folder as a project. */
  openProject: (path: string) => void;
  /** Opens the dialog that names a new project, or the one behind a session without one. */
  startNaming: (make: Project | null) => void;
  closeNaming: () => void;
  createProject: (name: string) => void;
  dismissNotice: () => void;
  showNotice: (message: string) => void;
  /** The same, about the message in the box: it goes when the message does. */
  showBoxNotice: (message: string) => void;
  /** A message has left its box. */
  messageLeft: () => void;
  setDraft: (sessionId: string, text: string) => void;
  setAttachments: (sessionId: string, images: ImageAttachment[]) => void;
  showMain: (main: MainView) => void;
  startRewind: (sessionId: string, turnId: string) => void;
  closeRewind: () => void;
  setPaletteOpen: (open: boolean) => void;
  setSearch: (search: string) => void;
  /** Folds a panel or opens it, and remembers it for the next start. */
  setPanelOpen: (side: PanelSide, open: boolean) => void;
  setPaneTab: (tab: PaneTab) => void;
}

export const useApp = create<AppState>()((set, get) => ({
  connected: false,
  ready: false,
  projects: [],
  sessions: [],
  signIn: { state: 'checking', command: SIGN_IN_COMMAND },
  views: {},
  bars: {},
  selectedSessionId: null,
  main: 'session',
  notice: null,
  boxNotice: null,
  drafts: {},
  attachments: {},
  awaitingNewSession: false,
  page: BLANK_PAGE,
  starting: null,
  firstMessages: {},
  openingOnPage: null,
  cursorWanted: false,
  settings: DEFAULT_SETTINGS,
  unsavedFolds: {},
  planUsage: null,
  catalogs: {},
  projectFiles: {},
  rewind: null,
  naming: null,
  paletteOpen: false,
  search: '',
  engineEpoch: 0,
  changes: {},
  diffs: {},
  fileContents: {},
  paneTab: 'changes',
  copy: { lines: {}, tagline: '' },
  badges: [],

  connectedToEngine(waiting) {
    if (get().connected) {
      // A new engine has no queue: what the user had queued goes back into their drafts.
      set((state) => {
        const back = Object.keys({ ...state.views, ...state.firstMessages }).map(
          (id) => [id, givenBack(state.firstMessages[id], state.views[id]?.queued ?? [])] as const,
        );
        return {
          ...back.reduce(
            (drafts, [id, messages]) => restoreDrafts(drafts, id, messages),
            state as Drafts,
          ),
          firstMessages: {},
          // Emptied, for this engine may die too before it says what there is.
          views: Object.fromEntries(
            Object.entries(state.views).map(([id, view]) => [
              id,
              { ...view, queued: [], waitingForSlot: false },
            ]),
          ),
          notice: `${APP_NAME}'s engine restarted. A turn that was running was cut short; its session is reloaded from Claude Code, and anything queued is back in the message box.`,
        };
      });
    }
    set(({ starting, engineEpoch }) => ({
      connected: true,
      engineEpoch: engineEpoch + 1,
      // An engine that is gone never answers what it took with it.
      starting: waiting.some(
        (c) => c.type === 'start-session' && c.requestId === starting?.requestId,
      )
        ? starting
        : null,
    }));
    sendToEngine({ type: 'hello' });
    sendToEngine({ type: 'check-sign-in' });
    startPrankClock();
    const selected = get().selectedSessionId;
    if (selected) sendToEngine({ type: 'select-session', sessionId: selected });
  },

  apply(message) {
    switch (message.type) {
      case 'snapshot':
        set((state) => ({
          ready: true,
          ...withProjects(state, message.projects),
          sessions: message.sessions,
          signIn: message.signIn,
          views: Object.fromEntries(message.views.map((v) => [v.sessionId, v])),
          settings: message.settings,
          unsavedFolds: {},
          planUsage: message.planUsage,
          bars: Object.fromEntries(message.bars.map((b) => [b.sessionId, b])),
          copy: message.copy,
          badges: message.badges,
        }));
        return;
      case 'workspace':
        set((state) => ({
          ...withProjects(state, message.projects),
          sessions: message.sessions,
          // Nothing more is heard about a deleted session, not even that it stopped working.
          views: Object.fromEntries(
            message.sessions.flatMap(({ id }) => {
              const view = state.views[id];
              return view === undefined ? [] : [[id, view]];
            }),
          ),
        }));
        return;
      case 'project-preview':
        set(({ naming }) => (naming ? { naming: { ...naming, preview: message.preview } } : {}));
        return;
      case 'sign-in':
        set({ signIn: message.signIn });
        return;
      case 'session-view': {
        const { view } = message;
        set((state) => ({
          views: { ...state.views, [view.sessionId]: view },
          // The main page's message has a session too, just as empty: that isn't the one asked for.
          ...(state.awaitingNewSession &&
          state.starting === null &&
          state.firstMessages[view.sessionId] === undefined &&
          view.events.length === 0
            ? {
                selectedSessionId: view.sessionId,
                awaitingNewSession: false,
                main: 'session',
                cursorWanted: 'if-free',
              }
            : {}),
        }));
        return;
      }
      case 'session-events':
        set((state) => {
          const view = state.views[message.sessionId];
          if (!view) return {};
          return {
            views: {
              ...state.views,
              [message.sessionId]: { ...view, events: [...view.events, ...message.events] },
            },
          };
        });
        if (message.events.some((e) => e.kind === 'session-started')) {
          set((state) => letGoOfFirst(state, message.sessionId));
        }
        notifyAbout(message.sessionId, message.events);
        liveEvents(message.sessionId, message.events);
        liveTriggers(message.sessionId, message.events);
        return;
      case 'session-queue':
        set((state) => {
          const view = state.views[message.sessionId];
          if (!view) return {};
          return {
            views: {
              ...state.views,
              [message.sessionId]: {
                ...view,
                queued: message.queued,
                working: message.working,
                onHisOwn: message.onHisOwn,
                workingSince: message.workingSince,
                waitingForSlot: message.waitingForSlot,
              },
            },
          };
        });
        return;
      case 'queue-returned':
        set((state) => ({
          ...restoreDrafts(state, message.sessionId, message.messages),
          ...(message.messages.some(
            ({ id }) => id === state.firstMessages[message.sessionId]?.id,
          ) && letGoOfFirst(state, message.sessionId)),
        }));
        return;
      case 'session-created': {
        const { starting } = get();
        if (starting?.requestId !== message.requestId) return;
        const { sessionId, messageId } = message;
        const first = { id: messageId, text: starting.text, images: starting.images };
        set((state) => ({
          starting: null,
          page: pageAfter(starting, state.page),
          firstMessages: { ...state.firstMessages, [sessionId]: first },
          // Whoever went to another session meanwhile stays there.
          ...(openSession(state) === undefined && {
            selectedSessionId: sessionId,
            cursorWanted: 'if-free',
          }),
        }));
        return;
      }
      case 'session-refused':
        if (get().starting?.requestId !== message.requestId) return;
        set({ starting: null });
        get().showBoxNotice(`${message.reason} Your message is still in the box.`);
        tellBartender('real-error');
        return;
      case 'notice':
        set({ notice: message.message });
        tellBartender('real-error');
        return;
      case 'fork-created':
        set((state) => ({
          ...restoreDrafts(state, message.sessionId, [message.draft]),
          selectedSessionId: message.sessionId,
          main: 'session',
        }));
        sendToEngine({ type: 'select-session', sessionId: message.sessionId });
        return;
      case 'rewind-result':
        set((state) => {
          const rewind = state.rewind;
          if (rewind?.sessionId !== message.sessionId || rewind.turnId !== message.turnId) {
            return {};
          }
          return {
            rewind: message.dryRun
              ? { ...rewind, preview: message.result }
              : { ...rewind, done: message.result },
          };
        });
        return;
      case 'project-files':
        set((state) => ({
          projectFiles: { ...state.projectFiles, [message.projectId]: message.files },
        }));
        return;
      case 'catalog':
        set((state) => ({ catalogs: { ...state.catalogs, [message.projectId]: message.catalog } }));
        return;
      case 'settings':
        set((state) => {
          const { leftPanelOpen: left, rightPanelOpen: right } = state.unsavedFolds;
          const unsavedFolds = {
            ...(left !== undefined &&
              left !== message.settings.leftPanelOpen && { leftPanelOpen: left }),
            ...(right !== undefined &&
              right !== message.settings.rightPanelOpen && { rightPanelOpen: right }),
          };
          return { settings: { ...message.settings, ...unsavedFolds }, unsavedFolds };
        });
        return;
      case 'plan-usage':
        set({ planUsage: message.usage });
        return;
      case 'bar':
        set((state) => ({ bars: { ...state.bars, [message.bar.sessionId]: message.bar } }));
        return;
      case 'changes':
        set((state) => ({ changes: { ...state.changes, [message.projectId]: message.changes } }));
        return;
      case 'file-diff':
        set((state) => ({
          diffs: { ...state.diffs, [fileKey(message.projectId, message.path)]: message.diff },
        }));
        return;
      case 'prank':
        receivePrank(message.answer);
        return;
      case 'badges':
        set({ badges: message.badges });
        return;
      case 'receipt': {
        // It answers the user's own Archive, so only typing doesn't hold it off.
        const hold = currentHold();
        if (hold === null || hold === 'typing') {
          usePranks.setState({
            receipt: { sessionId: message.sessionId, receipt: message.receipt },
          });
        }
        return;
      }
      case 'file-content':
        set((state) => ({
          fileContents: {
            ...state.fileContents,
            [fileKey(message.projectId, message.path)]: message.content,
          },
        }));
        return;
    }
  },

  selectSession(sessionId) {
    set({ selectedSessionId: sessionId, main: 'session' });
    sendToEngine({ type: 'select-session', sessionId });
  },

  newSession(projectId) {
    set({ awaitingNewSession: true });
    sendToEngine({ type: 'new-session', projectId });
  },

  openMainPage() {
    set((state) => ({
      selectedSessionId: null,
      main: 'session',
      cursorWanted: true,
      page: { ...state.page, projectId: projectForMainPage(state)?.id ?? null },
    }));
  },

  setPageText(text) {
    if (get().starting === null) set((state) => ({ page: { ...state.page, text } }));
  },

  setPageImages(change) {
    set((state) => ({ page: { ...state.page, images: change(state.page.images) } }));
  },

  pickProject(projectId) {
    if (get().starting !== null) return;
    set((state) => ({ page: { ...state.page, projectId }, openingOnPage: null }));
  },

  sendFirstMessage(text) {
    const { page, starting } = get();
    if (starting !== null) return;
    const request = { ...page, text, requestId: crypto.randomUUID() };
    // An empty session asked for just before has come to the left panel; this one is to open.
    set({ starting: request, awaitingNewSession: false });
    sendToEngine({ type: 'start-session', ...request });
    get().messageLeft();
  },

  wantCursor(wanted) {
    set({ cursorWanted: wanted });
  },

  unqueue(sessionId, queuedId) {
    if (get().firstMessages[sessionId]?.id === queuedId) {
      set((state) => letGoOfFirst(state, sessionId));
    }
    sendToEngine({ type: 'unqueue', sessionId, queuedId });
  },

  openProject(path) {
    set((state) => ({ openingOnPage: mainPageShows(state) ? path : null }));
    sendToEngine({ type: 'open-project', path });
  },

  startNaming(make) {
    set({ naming: { make, preview: null } });
  },

  closeNaming() {
    set({ naming: null });
  },

  createProject(name) {
    set({ naming: null, awaitingNewSession: true });
    sendToEngine({ type: 'create-project', name });
  },

  dismissNotice() {
    set({ notice: null });
  },

  showNotice(message) {
    set({ notice: message });
  },

  showBoxNotice(message) {
    set({ notice: message, boxNotice: message });
  },

  messageLeft() {
    set(({ notice, boxNotice }) => (notice === boxNotice ? { notice: null } : {}));
  },

  setDraft(sessionId, text) {
    set((state) => ({ drafts: { ...state.drafts, [sessionId]: text } }));
  },

  setAttachments(sessionId, images) {
    set((state) => ({ attachments: { ...state.attachments, [sessionId]: images } }));
  },

  showMain(main) {
    if (main === 'settings' && get().main !== 'settings') tellBartender('settings-opened');
    set({ main });
  },

  startRewind(sessionId, turnId) {
    set({ rewind: { sessionId, turnId, preview: null, done: null } });
    sendToEngine({ type: 'rewind-files', sessionId, turnId, dryRun: true });
  },

  closeRewind() {
    set({ rewind: null });
  },

  setPaletteOpen(open) {
    set({ paletteOpen: open });
  },

  setSearch(search) {
    set({ search });
  },

  setPanelOpen(side, open) {
    if (panelOpen(get(), side) === open) return;
    const fold = side === 'left' ? { leftPanelOpen: open } : { rightPanelOpen: open };
    // The window follows at once; the engine saves it and sends the settings back a moment later.
    set((state) => ({
      settings: { ...state.settings, ...fold },
      unsavedFolds: { ...state.unsavedFolds, ...fold },
    }));
    sendToEngine({ type: 'update-settings', settings: fold });
  },

  setPaneTab(tab) {
    set({ paneTab: tab });
  },
}));

/** Whether a panel is unfolded. The right one also needs a session on screen to show. */
export function panelOpen({ settings }: Pick<AppState, 'settings'>, side: PanelSide): boolean {
  return side === 'left' ? settings.leftPanelOpen : (settings.rightPanelOpen ?? startedWide);
}

/** The session on screen, or undefined while something else is. */
export function sessionOnScreen(
  state: Pick<AppState, 'main' | 'signIn' | 'sessions' | 'selectedSessionId'>,
): SessionInfo | undefined {
  if (state.signIn.state === 'signed-out' || state.main !== 'session') return undefined;
  return state.sessions.find((s) => s.id === state.selectedSessionId);
}

/** The session that is open, whether or not Settings is over it. */
function openSession(
  state: Pick<AppState, 'sessions' | 'selectedSessionId'>,
): SessionInfo | undefined {
  return state.sessions.find((s) => s.id === state.selectedSessionId);
}

/** Whether the main page is what is on screen. */
export function mainPageShows(state: Parameters<typeof sessionOnScreen>[0]): boolean {
  return (
    state.signIn.state !== 'signed-out' &&
    state.main === 'session' &&
    sessionOnScreen(state) === undefined
  );
}

/**
 * The project the main page opens with: the open session's, if it has one. A message that waits
 * there keeps the project it was written for, and with no session open the page keeps its pick.
 */
export function projectForMainPage(
  state: Pick<AppState, 'projects' | 'sessions' | 'selectedSessionId' | 'page'>,
): Project | undefined {
  const session = openSession(state);
  const id =
    session === undefined || hasMessage(state.page) ? state.page.projectId : session.projectId;
  return shownProjects(state.projects).find((p) => p.id === id);
}

/** The projects the sidebar lists by name. */
export function shownProjects(projects: readonly Project[]): Project[] {
  return projects.filter((p) => p.kind === 'folder' && !p.removed);
}

/** The projects as they are now, and the main page's pick with them: gone, or just opened. */
function withProjects(
  { page, starting, openingOnPage }: Pick<AppState, 'page' | 'starting' | 'openingOnPage'>,
  projects: Project[],
): Pick<AppState, 'projects' | 'page' | 'openingOnPage'> {
  const shown = shownProjects(projects);
  const opened = shown.find((p) => p.path === openingOnPage);
  const picked = shown.find((p) => p.id === page.projectId);
  // A message on its way isn't for a project opened since.
  const projectId = (starting === null ? (opened ?? picked) : picked)?.id ?? null;
  return {
    projects,
    page: projectId === page.projectId ? page : { ...page, projectId },
    openingOnPage: opened === undefined ? openingOnPage : null,
  };
}

function letGoOfFirst(
  { firstMessages }: Pick<AppState, 'firstMessages'>,
  sessionId: string,
): Pick<AppState, 'firstMessages'> {
  const { [sessionId]: _had, ...others } = firstMessages;
  return { firstMessages: others };
}

type Drafts = Pick<AppState, 'drafts' | 'attachments'>;

/** Puts handed-back messages ahead of what the user is typing, their images with them. */
function restoreDrafts(state: Drafts, sessionId: string, messages: Draft[]): Drafts {
  return {
    drafts: {
      ...state.drafts,
      [sessionId]: joinDrafts(
        messages.map((m) => m.text),
        state.drafts[sessionId] ?? '',
      ),
    },
    attachments: {
      ...state.attachments,
      [sessionId]: [...messages.flatMap((m) => m.images), ...(state.attachments[sessionId] ?? [])],
    },
  };
}

function joinDrafts(texts: string[], current: string): string {
  return [...texts, current].filter((t) => t.trim().length > 0).join('\n\n');
}

/** How the app tells the user about a session: a macOS notification, given by main.tsx. */
export interface Notifier {
  notify(note: { title: string; body: string; sessionId: string }): void;
  /** Whether the app's window has the focus. */
  focused(): boolean;
}

let notifier: Notifier = { notify: () => undefined, focused: () => true };

export function setNotifier(next: Notifier): void {
  notifier = next;
}

/**
 * A notification when a session needs the user or finishes while they can't see it: the
 * window is in the background, or another session is on screen.
 */
function notifyAbout(sessionId: string, events: TranscriptEvent[]): void {
  const { settings, selectedSessionId, sessions, main } = useApp.getState();
  if (!settings.notifications) return;
  const onScreen = notifier.focused() && selectedSessionId === sessionId && main === 'session';
  if (onScreen) return;
  const title = sessions.find((s) => s.id === sessionId)?.title ?? 'A session';
  for (const event of events) {
    const body =
      event.kind === 'permission-request'
        ? 'Claude is waiting for your OK.'
        : event.kind === 'question-request'
          ? 'Claude has a question for you.'
          : event.kind === 'turn-finished' && event.outcome !== 'interrupted'
            ? event.outcome === 'error'
              ? 'The turn failed.'
              : 'Claude is done.'
            : null;
    if (body !== null) notifier.notify({ title, body, sessionId });
  }
}

/** The same, for a component, kept current. */
export function useCopyLine(deck: string, id: string): string {
  return useApp((s) => s.copy.lines[deck]?.[id]?.text ?? '');
}

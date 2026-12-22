import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendToEngine } from '../../src/renderer/src/engine-link';
import { currentHold } from '../../src/renderer/src/pranks/world';
import { projectForMainPage, useApp } from '../../src/renderer/src/state';
import type { RendererCommand, SessionView } from '../../src/shared/ports/protocol';
import { DEFAULT_SETTINGS } from '../../src/shared/settings';
import type { ImageAttachment } from '../../src/shared/transcript';
import type { Project, SessionInfo } from '../../src/shared/workspace';

vi.mock('../../src/renderer/src/engine-link', () => ({ sendToEngine: vi.fn() }));

const commands = () => vi.mocked(sendToEngine).mock.calls.map(([command]) => command);
const fresh = useApp.getInitialState();

beforeEach(() => {
  // What the pranks' holds ask the page.
  vi.stubGlobal('document', { hasFocus: () => true, querySelector: () => null });
  vi.mocked(sendToEngine).mockClear();
  useApp.setState(fresh, true);
});

const session = (id: string): SessionInfo => ({
  id,
  projectId: 'p1',
  title: 'A session',
  createdAt: 0,
  updatedAt: 0,
  permissionMode: 'default',
  model: null,
  effort: null,
  parentId: null,
  archived: false,
  readOnly: false,
  expired: false,
  started: true,
  costTotalUsd: 0,
  titleSuffix: null,
});

const project = (id: string, changes: Partial<Project> = {}): Project => ({
  id,
  kind: 'folder',
  path: `/tmp/${id}`,
  name: id,
  openedAt: 0,
  removed: false,
  inSoberFolder: false,
  designatedDriver: false,
  roastName: null,
  roastNamedAt: null,
  pranksHeld: false,
  ...changes,
});

const view = (sessionId: string, changes: Partial<SessionView> = {}): SessionView => ({
  sessionId,
  events: [],
  working: false,
  onHisOwn: false,
  workingSince: null,
  waitingForSlot: false,
  queued: [],
  ...changes,
});

afterEach(() => vi.unstubAllGlobals());

describe('the project the main page opens with', () => {
  const place = (own: Project | null, page: Partial<typeof fresh.page> = {}) =>
    projectForMainPage({
      projects: [project('other'), ...(own ? [own] : [])],
      sessions: [session('s1')],
      selectedSessionId: own ? 's1' : null,
      page: { ...fresh.page, ...page },
    })?.id;

  it('is the project of the session on screen', () => {
    expect(place(project('p1'))).toBe('p1');
    expect(place(project('p1'), { text: ' ', projectId: 'other' })).toBe('p1');
  });

  it('is no project, from a session without one or one whose project was put away', () => {
    expect(place(project('p1', { kind: 'loose' }))).toBeUndefined();
    expect(place(project('p1', { removed: true }))).toBeUndefined();
  });

  it('is the one its message was written for while one waits there', () => {
    expect(place(project('p1'), { text: 'mop up', projectId: 'other' })).toBe('other');
    expect(place(project('p1'), { text: 'mop up' })).toBeUndefined();
    const image: ImageAttachment = { mediaType: 'image/png', data: 'AA==' };
    expect(place(project('p1'), { images: [image], projectId: 'other' })).toBe('other');
  });

  it('stays as picked on the page itself', () => {
    expect(place(null)).toBeUndefined();
    expect(place(null, { projectId: 'other' })).toBe('other');
  });
});

describe('the main page', () => {
  const app = () => useApp.getState();
  const image = (data: string): ImageAttachment => ({ mediaType: 'image/png', data });

  /** Writes a message on the page and sends it; gives the command that went out. */
  function sendFirst(projectId: string | null = null, images: ImageAttachment[] = []) {
    app().pickProject(projectId);
    app().setPageText('  mop up \n');
    app().setPageImages(() => images);
    app().sendFirstMessage('mop up');
    const sent = commands().findLast((c) => c.type === 'start-session');
    if (sent === undefined) throw new Error('nothing was sent');
    return sent;
  }

  /** The engine lists the session, answers, and shows it once more as it loads it to send. */
  function created(requestId: string, sessionId = 's1') {
    const { projects, sessions } = app();
    const listed = [...sessions.filter((s) => s.id !== sessionId), session(sessionId)];
    app().apply({ type: 'workspace', projects, sessions: listed });
    app().apply({ type: 'session-view', view: view(sessionId) });
    app().apply({ type: 'session-created', requestId, sessionId, messageId: `first-${sessionId}` });
    app().apply({ type: 'session-view', view: view(sessionId) });
  }

  function restart(waiting: RendererCommand[] = []) {
    app().connectedToEngine(waiting);
    const { settings, projects, sessions } = app();
    app().apply({
      type: 'snapshot',
      projects,
      sessions,
      signIn: { state: 'signed-in', command: '' },
      views: [],
      settings,
      planUsage: null,
      bars: [],
      copy: { lines: {}, tagline: '' },
      badges: [],
    });
  }

  beforeEach(() => {
    useApp.setState({ connected: true, projects: [project('p1'), project('p2')] });
  });

  it('sends its message once, with its project, and takes no edit until it is answered', () => {
    const pour = image('AA==');
    expect(sendFirst('p1', [pour])).toMatchObject({
      projectId: 'p1',
      text: 'mop up',
      images: [pour],
    });
    app().sendFirstMessage('mop up');
    app().setPageText('something else');
    app().pickProject('p2');
    expect(app().page).toMatchObject({ text: '  mop up \n', projectId: 'p1' });
    expect(commands().filter((c) => c.type === 'start-session')).toHaveLength(1);
  });

  it('opens the session its message started, with the cursor in the box, and is blank again', () => {
    const { requestId } = sendFirst('p1', [image('AA==')]);
    created('another-request');
    expect(app().selectedSessionId).toBeNull();
    created(requestId);
    expect(app()).toMatchObject({
      selectedSessionId: 's1',
      main: 'session',
      cursorWanted: 'if-free',
      starting: null,
      page: { text: '', images: [], projectId: null },
    });
    expect(app().drafts.s1 ?? '').toBe('');
  });

  it('keeps an image that was still being read when its message went', () => {
    const { requestId } = sendFirst('p1', [image('AA==')]);
    app().setPageImages((images) => [...images, image('BB==')]);
    created(requestId);
    expect(app().page).toEqual({ text: '', images: [image('BB==')], projectId: 'p1' });
  });

  it('leaves the user where they went meanwhile', () => {
    useApp.setState({ sessions: [session('s0')] });
    const { requestId } = sendFirst();
    app().selectSession('s0');
    created(requestId);
    expect(app()).toMatchObject({ selectedSessionId: 's0', cursorWanted: false, starting: null });
    expect(app().page.text).toBe('');

    // From Settings, going back leads to the session.
    app().openMainPage();
    const next = sendFirst();
    app().showMain('settings');
    created(next.requestId, 's2');
    expect(app()).toMatchObject({ selectedSessionId: 's2', main: 'settings' });
  });

  it("never opens its session in place of one the user asked for with a project's +", () => {
    const { requestId } = sendFirst();
    app().newSession('p1');
    created(requestId);
    app().apply({ type: 'session-view', view: view('s2') });
    expect(app().selectedSessionId).toBe('s2');
  });

  it('keeps a message that could not start, and says why', () => {
    const { requestId } = sendFirst('p1', [image('AA==')]);
    app().apply({ type: 'session-refused', requestId: 'another', reason: 'No.' });
    expect(app().starting).not.toBeNull();
    app().apply({
      type: 'session-refused',
      requestId,
      reason: "That project isn't here any more.",
    });
    expect(app()).toMatchObject({
      starting: null,
      notice: "That project isn't here any more. Your message is still in the box.",
      page: { text: '  mop up \n', images: [image('AA==')], projectId: 'p1' },
    });
    // And can be sent again.
    app().sendFirstMessage('mop up');
    expect(commands().filter((c) => c.type === 'start-session')).toHaveLength(2);
  });

  it('takes back what it said of a message in the box once that goes, and nothing else', () => {
    const { requestId } = sendFirst();
    app().apply({ type: 'session-refused', requestId, reason: 'No.' });
    app().sendFirstMessage('mop up');
    expect(app().notice).toBeNull();

    app().showNotice('Exported to tab.md');
    app().messageLeft();
    expect(app().notice).toBe('Exported to tab.md');
    app().showBoxNotice('That is too long.');
    app().messageLeft();
    expect(app().notice).toBeNull();
  });

  it('waits on for a request the new engine still gets, and is free of one the old engine took', () => {
    const sent = sendFirst();
    restart([sent]);
    expect(app().starting?.requestId).toBe(sent.requestId);
    created(sent.requestId);
    expect(app().selectedSessionId).toBe('s1');

    app().openMainPage();
    sendFirst('p2');
    restart();
    expect(app()).toMatchObject({
      starting: null,
      page: { text: '  mop up \n', projectId: 'p2' },
    });
  });

  describe('once its session is there', () => {
    const started = (sessionId: string) =>
      app().apply({
        type: 'session-events',
        sessionId,
        events: [
          {
            kind: 'session-started',
            sessionId,
            model: 'm',
            cwd: '/tmp',
            permissionMode: 'default',
            tools: [],
            slashCommands: [],
            skills: [],
            mcpServers: [],
            apiKeySource: 'none',
            claudeCodeVersion: '1',
          },
        ],
      });
    const mopUp = { id: 'first-s1', text: 'mop up', images: [image('AA==')] };
    const start = () => created(sendFirst(null, mopUp.images).requestId);

    it('puts the message in its box when the engine dies before Claude Code has it', () => {
      start();
      useApp.setState((s) => ({ drafts: { ...s.drafts, s1: 'and the floor' } }));
      restart();
      expect(app().drafts.s1).toBe('mop up\n\nand the floor');
      expect(app().attachments.s1).toEqual(mopUp.images);
      expect(commands().some((c) => c.type === 'send')).toBe(false);
      // Once: a second restart has nothing to add.
      restart();
      expect(app().drafts.s1).toBe('mop up\n\nand the floor');
    });

    it('puts it there once when it still waits in the queue, ahead of the rest', () => {
      start();
      const queued = [mopUp, { id: 'q2', text: 'and the bar', images: [] }];
      useApp.setState({ views: { s1: view('s1', { queued }) } });
      // An engine that dies as it starts says nothing before the next one comes.
      app().connectedToEngine([]);
      restart();
      expect(app().drafts.s1).toBe('mop up\n\nand the bar');
      expect(app().attachments.s1).toEqual(mopUp.images);
    });

    it('lets go of it once the user takes it out of the queue', () => {
      start();
      useApp.setState({ views: { s1: view('s1', { queued: [mopUp] }) } });
      app().unqueue('s1', mopUp.id);
      expect(commands().at(-1)).toEqual({ type: 'unqueue', sessionId: 's1', queuedId: mopUp.id });
      useApp.setState({ views: { s1: view('s1') } });
      restart();
      expect(app().drafts.s1 ?? '').toBe('');
    });

    it('keeps it when the user takes out another that reads the same', () => {
      start();
      useApp.setState({ views: { s1: view('s1', { queued: [{ ...mopUp, id: 'q2' }] }) } });
      app().unqueue('s1', 'q2');
      useApp.setState({ views: { s1: view('s1') } });
      restart();
      expect(app().drafts.s1).toBe('mop up');
    });

    it('lets go of it once Claude Code has it', () => {
      start();
      started('s1');
      restart();
      expect(app().drafts.s1 ?? '').toBe('');
    });

    it('lets go of it once the engine hands it back, and not for another message', () => {
      start();
      const other = { id: 'q2', text: 'and the bar', images: [] };
      app().apply({ type: 'queue-returned', sessionId: 's1', messages: [other] });
      app().setDraft('s1', '');
      restart();
      expect(app().drafts.s1).toBe('mop up');

      app().openMainPage();
      created(sendFirst(null, mopUp.images).requestId, 's2');
      app().apply({
        type: 'queue-returned',
        sessionId: 's2',
        messages: [{ ...mopUp, id: 'first-s2' }, other],
      });
      restart();
      expect(app().drafts.s2).toBe('mop up\n\nand the bar');
    });
  });

  it('falls back to no project when the picked one goes away, and stays there', () => {
    app().pickProject('p1');
    const gone = [project('p1', { removed: true }), project('p2')];
    app().apply({ type: 'workspace', projects: gone, sessions: [] });
    expect(app().page.projectId).toBeNull();
    app().apply({ type: 'workspace', projects: [project('p1'), project('p2')], sessions: [] });
    expect(app().page.projectId).toBeNull();
  });

  it('picks a folder opened from it, and none opened from a session', () => {
    const opened = [project('p1'), project('p2'), project('p3')];
    const open = () => {
      app().openProject('/tmp/p3');
      expect(commands().at(-1)).toEqual({ type: 'open-project', path: '/tmp/p3' });
      app().apply({ type: 'workspace', projects: opened, sessions: app().sessions });
    };
    app().setPageText('mop up');
    open();
    expect(app().page.projectId).toBe('p3');

    useApp.setState({ sessions: [session('s1')] });
    app().pickProject('p2');
    app().selectSession('s1');
    open();
    expect(app().page.projectId).toBe('p2');
  });
});

describe('pranks on the main page', () => {
  it('hold off by the project picked there, as in one of its sessions', () => {
    useApp.setState({
      settings: { ...DEFAULT_SETTINGS, chaos: 'unhinged' },
      projects: [
        project('loud'),
        project('held', { pranksHeld: true }),
        project('driver', { designatedDriver: true }),
      ],
    });
    const holdWith = (projectId: string | null) => {
      useApp.getState().pickProject(projectId);
      return currentHold();
    };
    expect(holdWith(null)).toBeNull();
    expect(holdWith('loud')).toBeNull();
    expect(holdWith('held')).toBe('project');
    expect(holdWith('driver')).toBe('designated-driver');

    // In a session it is that session's project that counts, whatever waits on the page.
    useApp.setState({
      sessions: [{ ...session('s1'), projectId: 'loud' }],
      selectedSessionId: 's1',
    });
    expect(currentHold()).toBeNull();
  });
});

describe('the app state', () => {
  it('keeps queued messages as drafts when the engine restarts', () => {
    const queued = [{ id: 'q1', text: 'pour another', images: [] }];
    useApp.setState({
      connected: true,
      drafts: { s1: 'half-typed' },
      views: { s1: view('s1', { working: true, workingSince: 1_000, queued }) },
    });
    useApp.getState().connectedToEngine([]);
    expect(useApp.getState().drafts.s1).toBe('pour another\n\nhalf-typed');
    expect(useApp.getState().notice).toMatch(/restarted/);
  });

  it('forgets the conversation of a session that is gone, which was still working', () => {
    const working = { working: true, workingSince: 1_000 };
    useApp.setState({ views: { s1: view('s1', working), s2: view('s2', working) } });
    useApp.getState().apply({ type: 'workspace', projects: [], sessions: [session('s2')] });
    expect(Object.keys(useApp.getState().views)).toEqual(['s2']);
  });

  it('keeps a panel as it was last put while the engine still answers for the time before', () => {
    const saved = (leftPanelOpen: boolean) => {
      useApp
        .getState()
        .apply({ type: 'settings', settings: { ...DEFAULT_SETTINGS, leftPanelOpen } });
    };
    const open = () => useApp.getState().settings.leftPanelOpen;
    useApp.getState().setPanelOpen('left', false);
    useApp.getState().setPanelOpen('left', true);
    saved(false);
    expect(open()).toBe(true);
    saved(true);
    expect(open()).toBe(true);
    // Answered for, so what comes next is news, as when another window folds it.
    saved(false);
    expect(open()).toBe(false);
  });
});

import { realpathSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { tempDir } from '../../scripts/temp-run';
import { BarService } from '../../src/engine/bar/service';
import { Store } from '../../src/engine/store/store';
import { newTab as newTabFor } from '../../src/engine/bar/tab';
import { seededDice } from '../../src/shared/dice';
import { DEFAULT_SETTINGS, type Settings } from '../../src/shared/settings';
import type { TranscriptEvent } from '../../src/shared/transcript';
import type { BarView } from '../../src/shared/bar';

const MINUTE = 60_000;
type BarEvent = Extract<TranscriptEvent, { kind: 'bar' }>;

const services: BarService[] = [];
afterEach(() => {
  for (const service of services.splice(0)) service.stop();
});

function setup(settings: Partial<Settings> = {}, store = Store.open(':memory:')) {
  let now = Date.UTC(2026, 11, 21, 20, 0);
  const project = store.openProject(realpathSync(tempDir('bar')));
  const events: { sessionId: string; event: BarEvent }[] = [];
  const views: BarView[] = [];
  const bar = new BarService({
    store,
    settings: () => ({ ...DEFAULT_SETTINGS, ...settings }),
    now: () => now,
    dice: seededDice(1),
    tickMs: 0,
  });
  services.push(bar);
  bar.subscribe({
    onEvent: (sessionId, event) => events.push({ sessionId, event }),
    onChange: (view) => views.push(view),
  });
  const session = (id: string) => {
    store.createSession({ id, projectId: project.id, permissionMode: 'default' });
    bar.startSession(id, { designatedDriver: false });
    return id;
  };
  return {
    store,
    project,
    bar,
    events,
    views,
    session,
    advance: (ms: number) => (now += ms),
  };
}

describe('the bar service', () => {
  it('pours a shot per message, keeps the tab, and says so in the transcript', () => {
    const { bar, events, session } = setup();
    const id = session('s1');
    expect(bar.view(id)).toMatchObject({ level: 0, state: 'sober', designatedDriver: false });

    const first = bar.pourMessage(id, 't1');
    expect(first).toContain('shot #1');
    bar.endTurn(id, 't1');
    expect(bar.view(id)).toMatchObject({ level: 1, state: 'malort-face' });
    expect(events.map((e) => e.event)).toEqual([
      expect.objectContaining({
        type: 'shot',
        label: 'Shot #1 · Malört Face',
        detail: first,
      }),
    ]);
  });

  it('says which accent he talks in and for how many more shots', () => {
    const { store, project } = setup();
    const bar = new BarService({
      store,
      settings: () => DEFAULT_SETTINGS,
      dice: seededDice(1),
      tickMs: 0,
      testing: { startTab: { level: 3, accent: { text: 'a pirate captain', shotsLeft: 3 } } },
    });
    services.push(bar);
    const id = 's1';
    store.createSession({ id, projectId: project.id, permissionMode: 'default' });
    bar.startSession(id, { designatedDriver: false });
    expect(bar.view(id).accent).toEqual({ text: 'a pirate captain', shotsLeft: 3 });
    bar.pourMessage(id, 't1');
    expect(bar.view(id).accent).toEqual({ text: 'a pirate captain', shotsLeft: 2 });
  });

  it('pours a drip and hands its block to a main-thread call', () => {
    const { bar, events, session } = setup({ dripToolCalls: 2 });
    const id = session('s1');
    bar.pourMessage(id, 't1');
    expect(bar.afterToolCall(id, 't1', false)).toBeNull();
    expect(bar.afterToolCall(id, 't1', false)).toBeNull();
    expect(bar.afterToolCall(id, 't1', true)).toContain('shot #2');
    expect(events.at(-1)?.event).toMatchObject({
      type: 'drip',
      label: 'Drip: shot #2 · Malört Face',
    });
  });

  it('passes him out at Blackout, puts him to sleep when the turn ends, and wakes him Hungover', () => {
    const { bar, events, session, advance } = setup({ tolerance: 'lightweight', napMinutes: 15 });
    const id = session('s1');
    for (let i = 1; i < 7; i++) {
      bar.pourMessage(id, `t${String(i)}`);
      bar.endTurn(id, `t${String(i)}`);
    }
    bar.pourMessage(id, 't7');
    expect(bar.view(id)).toMatchObject({ state: 'blackout', passingOut: true });
    expect(() => bar.setDesignatedDriver(id, true)).toThrow(/asleep/);

    bar.endTurn(id, 't7');
    expect(bar.isAsleep(id)).toBe(true);
    expect(events.at(-1)?.event).toMatchObject({
      type: 'passed-out',
      label: "Bartender: he's out cold. Let him sleep it off.",
    });
    expect(bar.view(id).asleepUntil).toBe(Date.UTC(2026, 11, 21, 20, 0) + 15 * MINUTE);
    expect(() => bar.pourMessage(id, 't8')).toThrow(/asleep/);

    advance(15 * MINUTE);
    bar.tick();
    expect(bar.isAsleep(id)).toBe(false);
    expect(events.at(-1)?.event).toMatchObject({
      type: 'woke',
      label: "Bartender: look who's up. Keep your voice down.",
    });
    expect(bar.view(id)).toMatchObject({ level: 0, state: 'hungover', hungoverMessages: 2 });
    const hungover = bar.pourMessage(id, 't8');
    expect(hungover).toContain('You just woke up from passing out.');
    expect(events.at(-1)?.event).toMatchObject({ type: 'no-shot', label: 'No shot · Hungover' });
  });

  it('switches the designated driver with its line, and starts a session with it on when asked', () => {
    const { bar, events, store, project, session } = setup();
    const id = session('s1');
    bar.setDesignatedDriver(id, true);
    expect(events.at(-1)?.event).toMatchObject({
      type: 'designated-driver',
      label: "Lame. Fine. Claude's on soda water.",
    });
    bar.setDesignatedDriver(id, false);
    expect(events.at(-1)?.event).toMatchObject({ label: "That's the spirit." });

    store.createSession({ id: 's2', projectId: project.id, permissionMode: 'default' });
    bar.startSession('s2', { designatedDriver: true });
    expect(bar.view('s2')).toMatchObject({ designatedDriver: true, state: 'designated-driver' });
  });

  it('starts a fork at the tab its source had at the message it forks from', () => {
    const { bar, store, project, session } = setup();
    const id = session('s1');
    for (const turn of ['t1', 't2', 't3']) {
      bar.pourMessage(id, turn);
      bar.endTurn(id, turn);
    }
    store.createSession({ id: 'fork', projectId: project.id, permissionMode: 'default' });
    bar.forkSession(id, 't3', 'fork');
    expect(bar.view('fork').level).toBe(2);
  });

  it('deals order cards without repeats, across restarts', () => {
    const store = Store.open(':memory:');
    const dealt: string[] = [];
    for (let restart = 0; restart < 2; restart++) {
      const { bar, session } = setup({ tolerance: 'veteran' }, store);
      const id = session(`s${String(restart)}`);
      for (let i = 0; i < 7; i++) {
        const block = bar.pourMessage(id, `t${String(i)}`);
        bar.endTurn(id, `t${String(i)}`);
        const card = /Order card \(new jobs only; a follow-up keeps your twist\): (.*)/.exec(block);
        if (card?.[1] !== undefined) dealt.push(card[1]);
      }
    }
    expect(dealt.length).toBeGreaterThan(6);
    expect(dealt.length).toBeLessThanOrEqual(14);
    expect(new Set(dealt).size).toBe(dealt.length);
  });

  it('lets him finish the job at Blackout, and refuses what runs once he sleeps', async () => {
    const { bar, session, advance } = setup({ tolerance: 'lightweight', napMinutes: 15 });
    const id = session('s1');
    for (let i = 1; i < 7; i++) {
      bar.pourMessage(id, `t${String(i)}`);
      bar.endTurn(id, `t${String(i)}`);
    }
    bar.pourMessage(id, 't7');
    const command = { toolName: 'Bash', toolUseId: 'toolu_1' };
    expect(await bar.gate(id, command)).toEqual({ decision: 'pass' });
    bar.endTurn(id, 't7');
    expect(await bar.gate(id, command)).toEqual({
      decision: 'deny',
      message: "Bartender: he's out cold. Let him sleep it off.",
    });
    advance(15 * MINUTE);
    expect(await bar.gate(id, command)).toEqual({ decision: 'pass' });
  });

  it('keeps sobering him while the app is idle, and tells the window', () => {
    const { bar, views, session, advance } = setup();
    const id = session('s1');
    bar.pourMessage(id, 't1');
    bar.pourMessage(id, 't2');
    bar.endTurn(id, 't2');
    advance(6 * MINUTE);
    bar.tick();
    expect(views.at(-1)).toMatchObject({ sessionId: id, level: 1 });
  });
});

describe('a bar service that starts after a quit', () => {
  it('puts a session that was passing out to sleep, and wakes him when the nap is over', () => {
    const store = Store.open(':memory:');
    const project = store.openProject('/tmp/quit');
    store.createSession({ id: 's1', projectId: project.id, permissionMode: 'default' });
    const since = Date.UTC(2026, 11, 21, 20, 0);
    store.saveBarTab('s1', {
      tab: { ...newTabFor(since), level: 12, idleSince: null, out: { since, until: null } },
      lastTurnId: 't1',
    });
    let now = since + 5 * MINUTE;
    const bar = new BarService({
      store,
      settings: () => DEFAULT_SETTINGS,
      now: () => now,
      tickMs: 0,
    });
    services.push(bar);
    expect(bar.view('s1')).toMatchObject({ passingOut: false, asleepUntil: since + 15 * MINUTE });
    now = since + 16 * MINUTE;
    expect(bar.view('s1')).toMatchObject({ state: 'hungover', level: 0, asleepUntil: null });
  });

  it('starts the idle clock for a session whose turn the quit cut short', () => {
    const store = Store.open(':memory:');
    const project = store.openProject('/tmp/quit');
    store.createSession({ id: 's1', projectId: project.id, permissionMode: 'default' });
    const start = Date.UTC(2026, 11, 21, 20, 0);
    store.saveBarTab('s1', {
      tab: { ...newTabFor(start), level: 3, idleSince: null },
      lastTurnId: 't1',
    });
    let now = start;
    const bar = new BarService({
      store,
      settings: () => DEFAULT_SETTINGS,
      now: () => now,
      tickMs: 0,
    });
    services.push(bar);
    now = start + 13 * MINUTE;
    expect(bar.view('s1').level).toBe(1);
  });
});

describe("a session the bar hasn't seen yet", () => {
  it("starts with its project's designated-driver choice", () => {
    const store = Store.open(':memory:');
    const work = store.openProject('/tmp/work');
    store.setProjectDesignatedDriver(work.id, true);
    store.importSession({
      id: 'adopted',
      projectId: work.id,
      title: 'from before',
      createdAt: 1,
      updatedAt: 1,
      readOnly: false,
    });
    const bar = new BarService({ store, settings: () => DEFAULT_SETTINGS, tickMs: 0 });
    services.push(bar);
    expect(bar.view('adopted')).toMatchObject({ designatedDriver: true });
    expect(bar.pourMessage('adopted', 't1')).toContain('Designated driver');
  });
});

describe('closing time at 2 a.m.', () => {
  it('cuts off awake sessions at Buzzed or above used in the last 15 minutes', () => {
    const { bar, session, events, advance } = setup({ soberMinutes: 120 });
    const lit = session('lit');
    const sober = session('sober');
    const stale = session('stale');
    for (let i = 0; i < 3; i++) {
      bar.pourMessage(lit, `l${String(i)}`);
      bar.endTurn(lit, `l${String(i)}`);
      bar.pourMessage(stale, `s${String(i)}`);
      bar.endTurn(stale, `s${String(i)}`);
    }
    bar.pourMessage(sober, 'x');
    bar.endTurn(sober, 'x');
    advance(10 * MINUTE);
    bar.pourMessage(lit, 'l3');
    bar.endTurn(lit, 'l3');
    advance(10 * MINUTE);

    bar.cutOff(() => true);
    expect(bar.view(lit)).toMatchObject({ state: 'blackout' });
    expect(bar.view(lit).asleepUntil).not.toBeNull();
    expect(bar.view(stale).state).toBe('buzzed');
    expect(bar.view(sober).state).toBe('malort-face');
    expect(events.filter((e) => e.event.type === 'passed-out').map((e) => e.sessionId)).toEqual([
      lit,
    ]);
  });

  it('lets a running turn finish before he sleeps', () => {
    const { bar, session } = setup();
    const id = session('s1');
    for (let i = 0; i < 3; i++) bar.pourMessage(id, `t${String(i)}`);
    bar.cutOff(() => true);
    expect(bar.view(id)).toMatchObject({ passingOut: true, asleepUntil: null });
    bar.endTurn(id, 't2');
    expect(bar.view(id)).toMatchObject({ passingOut: false, state: 'blackout' });
    expect(bar.view(id).asleepUntil).not.toBeNull();
  });

  it('leaves the designated driver, Hungover tabs and sessions where pranks are held alone', () => {
    const { bar, session } = setup();
    const driver = session('dd');
    bar.setDesignatedDriver(driver, true);
    const held = session('held');
    for (let i = 0; i < 4; i++) bar.pourMessage(held, `h${String(i)}`);
    bar.cutOff((sessionId) => sessionId !== held);
    expect(bar.view(driver).state).toBe('designated-driver');
    expect(bar.view(held).passingOut).toBe(false);
  });
});

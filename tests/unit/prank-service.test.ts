import { describe, expect, it } from 'vitest';
import { DECKS } from '../../src/engine/bar/decks';
import { PrankService, type PrankServiceOptions } from '../../src/engine/bar/prank-service';
import { Store } from '../../src/engine/store/store';
import { seededDice } from '../../src/shared/dice';
import { DEFAULT_SETTINGS, type ChaosLevel } from '../../src/shared/settings';
import type { PrankTrigger } from '../../src/shared/pranks';

const MIN = 60_000;

function setup(
  chaos: ChaosLevel = 'unhinged',
  options: Partial<PrankServiceOptions> = {},
  start = new Date(2026, 11, 21, 12, 0).getTime(),
) {
  let now = start;
  const store = Store.open(':memory:', () => now);
  const project = store.openProject('/tmp/GoodTimes');
  store.createSession({ id: 's1', projectId: project.id, permissionMode: 'default' });
  const pranks = new PrankService({
    store,
    settings: () => ({ ...DEFAULT_SETTINGS, chaos }),
    now: () => now,
    dice: seededDice(3),
    testing: { always: true, spacing: false },
    ...options,
  });
  const fire = (trigger: PrankTrigger, extra: Record<string, unknown> = {}) =>
    pranks.trigger({ trigger, requestId: 'r', held: false, sessionId: 's1', ...extra });
  return {
    store,
    project,
    pranks,
    fire,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe('the prank service', () => {
  it('answers a gag click with a gag on Unhinged, and with nothing at Off or when held', () => {
    expect(setup().fire('gag-click').popup?.kind).toBe('gag');
    expect(setup('off').fire('gag-click').popup).toBeNull();
    expect(setup().fire('gag-click', { held: true }).popup).toBeNull();
  });

  it('never pranks in a project that holds them', () => {
    const { store, project, fire } = setup();
    store.setPranksHeld(project.id, true);
    expect(fire('gag-click').popup).toBeNull();
  });

  it('draws gags without repeats until the deck runs out, then shuffles it', () => {
    const { fire } = setup();
    const ids = Array.from({ length: 14 }, () => fire('gag-click').popup?.line.id);
    expect(new Set(ids).size).toBe(14);
    expect(ids).not.toContain(undefined);
    expect(fire('gag-click').popup?.kind).toBe('gag');
  });

  it('never draws a line marked never again', () => {
    const { fire, pranks } = setup();
    for (const { id } of DECKS.gags.lines.slice(0, -1)) pranks.neverAgain('gags', id);
    const ids = Array.from({ length: 3 }, () => fire('gag-click').popup?.line.id);
    expect(new Set(ids)).toEqual(new Set([DECKS.gags.lines.at(-1)?.id]));
  });

  it('earns the first-session badge, and still records badges at Off without a toast', () => {
    const on = setup();
    on.pranks.activity({ kind: 'session-created', sessionId: 's1', projectId: on.project.id });
    expect(on.pranks.badges().find((b) => b.id === 'badge-01')?.earnedAt).not.toBeNull();
    expect(on.fire('turn-finished').toasts).toEqual([
      expect.objectContaining({ kind: 'badge', title: 'Merit badge unlocked' }),
    ]);

    const off = setup('off');
    off.pranks.activity({ kind: 'session-created', sessionId: 's1', projectId: off.project.id });
    expect(off.pranks.badges().find((b) => b.id === 'badge-01')?.earnedAt).not.toBeNull();
    expect(off.fire('turn-finished').toasts).toEqual([]);
  });

  it('keeps a held toast for the next trigger the window can show it on', () => {
    const { pranks, project, fire } = setup();
    pranks.activity({ kind: 'session-created', sessionId: 's1', projectId: project.id });
    expect(fire('turn-finished', { held: true }).toasts).toEqual([]);
    expect(fire('minute', { active: true }).toasts).toHaveLength(1);
  });

  it('earns Fought Your Dad at the tenth Stop of a day, and roasts a stat once a day', () => {
    const { pranks, fire } = setup();
    for (let i = 0; i < 10; i++) pranks.activity({ kind: 'stop', sessionId: 's1' });
    expect(pranks.badges().find((b) => b.name === 'Fought Your Dad')?.earnedAt).not.toBeNull();
    const toasts = Array.from({ length: 4 }, () => fire('turn-finished').toasts).flat();
    const stopRoasts = toasts.filter((t) => t.line?.deck === 'stat-roasts');
    expect(stopRoasts).toHaveLength(1);
  });

  it('roasts opening Settings a third time in a day', () => {
    const { fire } = setup();
    fire('settings-opened');
    fire('settings-opened');
    expect(fire('settings-opened').toasts[0]?.text).toMatch(/^Settings/);
  });

  it('fills a roast with the stat it is about', () => {
    const { fire } = setup();
    expect(fire('commit', { detail: 'wip' }).toasts[0]?.text).toContain('"wip".');
  });

  it('tells a stat roast a different way each day until every way has been told', () => {
    const { fire, advance } = setup();
    const told = [];
    for (let day = 0; day < 4; day++) {
      const [toast, ...rest] = fire('commit', { detail: 'wip' }).toasts;
      expect(rest).toEqual([]);
      told.push(toast?.text);
      expect(fire('commit', { detail: 'wip' }).toasts).toEqual([]);
      advance(24 * 60 * MIN);
    }
    expect(new Set(told.slice(0, 2)).size).toBe(2);
    expect(new Set(told).size).toBe(2);
  });

  it('never tells a stat roast again a way the user has had enough of', () => {
    const { pranks, fire, advance } = setup();
    const first = fire('commit', { detail: 'wip' }).toasts[0];
    pranks.neverAgain(first?.line?.deck ?? '', first?.line?.id ?? '');
    for (let day = 0; day < 3; day++) {
      advance(24 * 60 * MIN);
      const [toast] = fire('commit', { detail: 'wip' }).toasts;
      expect(toast?.line?.id).not.toBe(first?.line?.id);
      expect(toast?.text).toContain('"wip".');
    }
  });

  it('deals a joke card after 15 to 35 active minutes', () => {
    const { fire } = setup();
    let joke = null;
    for (let minute = 0; minute < 36 && joke === null; minute++) {
      joke = fire('minute', { active: true }).popup;
    }
    expect(joke?.kind).toBe('joke');
  });

  it('gives another joke when asked, without counting against the dial', () => {
    const { pranks } = setup('mild');
    const ids = Array.from({ length: 5 }, () => pranks.anotherJoke('r').popup?.line.id);
    expect(new Set(ids).size).toBe(5);
  });

  it('calls last call once, between 1:45 and 2', () => {
    const late = new Date(2026, 11, 22, 1, 50).getTime();
    const { fire } = setup('regular', {}, late);
    const first = fire('minute', { active: true }).toasts;
    expect(first.map((t) => t.kind)).toContain('last-call');
    expect(
      Array.from({ length: 3 }, () => fire('minute', { active: true }).toasts)
        .flat()
        .filter((t) => t.kind === 'last-call'),
    ).toHaveLength(0);
  });

  it('renames a project on launch for display only, and restores its name', () => {
    const { pranks, store, project, fire } = setup();
    pranks.start();
    const renamed = store.getProject(project.id);
    expect(renamed?.roastName).toMatch(/GoodTimes/);
    expect(renamed).toMatchObject({ name: 'GoodTimes', path: '/tmp/GoodTimes' });
    expect(fire('turn-finished').toasts[0]).toMatchObject({ kind: 'rename', title: 'Renamed' });
    pranks.stop();
  });

  it('gives no name to the project behind a session without one', () => {
    const { pranks, store, project } = setup();
    const loose = store.openProject('/tmp/napkin', { kind: 'loose' });
    pranks.start();
    expect(store.getProject(loose.id)?.roastName).toBeNull();
    expect(store.getProject(project.id)?.roastName).not.toBeNull();
    pranks.stop();
  });

  it('adds up a receipt from the session itself', () => {
    const { pranks, store, advance } = setup();
    store.recordBarEvent({
      id: 'b1',
      sessionId: 's1',
      turnId: 't1',
      type: 'shot',
      label: 'Shot #1 · Malört Face',
      detail: null,
      tabBefore: null,
    });
    store.recordTurnUsage('s1', 't1', {
      inputTokens: 100,
      outputTokens: 20,
      cacheReadTokens: 5,
      cacheWriteTokens: 0,
      costUsd: 0,
      totalCostUsd: 0,
    });
    pranks.activity({ kind: 'stop', sessionId: 's1' });
    advance(30 * MIN);
    store.recordPrompt('s1', 'fix it');
    expect(pranks.receipt('s1', { designatedDriver: false })).toEqual({
      title: 'fix it',
      shots: 1,
      tokens: 125,
      minutes: 30,
      stops: 1,
      dignity: -3,
    });
  });

  it('draws a tagline for the launch and hands windows the fixed lines', () => {
    const { pranks } = setup();
    expect(pranks.copy.tagline.length).toBeGreaterThan(0);
    expect(pranks.copy.lines['small-copy']?.['terminal-banner']).toEqual({
      text: 'Welcome to the bar. Type something regrettable.',
    });
  });

  it('hands windows what he mutters while he works and says when done, each with its tier', () => {
    const { pranks } = setup();
    expect(pranks.copy.lines.status?.['malort-face-01']).toEqual({
      text: 'Wincing preemptively',
      tier: 'malort-face',
    });
    expect(Object.values(pranks.copy.lines.done ?? {})).toContainEqual({
      text: 'Choked it down in {time}',
      tier: 'malort-face',
    });
  });
});

describe('the prank service, reviewed', () => {
  it('collects nothing to roast from a project that holds pranks', () => {
    const { store, pranks, fire } = setup();
    const work = store.openProject('/tmp/work/secret-client');
    store.setPranksHeld(work.id, true);
    store.createSession({ id: 'w1', projectId: work.id, permissionMode: 'default' });
    for (let i = 0; i < 3; i++) {
      pranks.activity({ kind: 'session-created', sessionId: 'w1', projectId: work.id });
    }
    pranks.trigger({
      trigger: 'commit',
      requestId: null,
      held: true,
      sessionId: 'w1',
      detail: 'Fix ACME billing',
    });
    const shown = Array.from({ length: 6 }, () => fire('turn-finished').toasts).flat();
    expect(shown.map((t) => t.text).join('\n')).not.toMatch(/secret-client|ACME/);
  });

  it('never shows a fake error within 2 minutes of a real one', () => {
    const { pranks, fire, advance } = setup('unhinged', {
      testing: { always: true, spacing: true },
    });
    pranks.trigger({ trigger: 'real-error', requestId: null, held: true, sessionId: 's1' });
    advance(60_000);
    expect(fire('minute', { active: true }).toasts.map((t) => t.kind)).not.toContain('fake-error');
    advance(61_000);
    expect(fire('minute', { active: true }).toasts.map((t) => t.kind)).toContain('fake-error');
  });

  it('answers a quick Allow with nothing: its roast, like a Stop roast, waits for a later trigger', () => {
    const { pranks, fire } = setup();
    for (let i = 0; i < 5; i++) pranks.activity({ kind: 'stop', sessionId: 's1' });
    expect(fire('quick-approve').toasts).toEqual([]);
    const later = Array.from({ length: 4 }, () => fire('turn-finished').toasts).flat();
    expect(later.map((t) => t.text)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Your dad hits harder'),
        'You approved that without reading it. Brave. Stupid, but brave.',
      ]),
    );
  });

  it('gives no receipt beside the designated driver, and counts cache tokens as the turn line does', () => {
    const { pranks, store } = setup();
    store.recordTurnUsage('s1', 't1', {
      inputTokens: 100,
      outputTokens: 20,
      cacheReadTokens: 5,
      cacheWriteTokens: 7,
      costUsd: 0,
      totalCostUsd: 0,
    });
    expect(pranks.receipt('s1', { designatedDriver: true })).toBeNull();
    expect(pranks.receipt('s1', { designatedDriver: false })?.tokens).toBe(132);
  });
});

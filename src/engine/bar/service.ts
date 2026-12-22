import { randomUUID } from 'node:crypto';
import { BAR_STATE_LABELS, tierOf, type BarState, type BarView } from '../../shared/bar';
import type { Dice } from '../../shared/dice';
import type { Settings } from '../../shared/settings';
import type { BarEventType, TranscriptEvent } from '../../shared/transcript';
import type { GateAnswer, GateCall } from '../claude/engine';
import type { Store } from '../store/store';
import { DECKS, draw, type DeckName } from './decks';
import { gate } from './gate';
import { BARTENDER } from './house-rules';
import {
  afterToolCall,
  cutOff,
  endLostTurn,
  endTurn,
  forkTab,
  newTab,
  pourMessage,
  setDesignatedDriver,
  settle,
  stateOf,
  type BarSettings,
  type BarTab,
  type Draws,
  type Pour,
} from './tab';

/**
 * The bar for every session: each one's tab, kept in the store and brought up to date as time
 * passes, the pours that go with messages and drips, and the gate on tool calls. What happens at
 * the bar reaches the transcript as `bar` events, kept so a reloaded transcript shows them again.
 */

type BarTranscriptEvent = Extract<TranscriptEvent, { kind: 'bar' }>;

export interface BarListener {
  /** Something happened at the bar that the transcript shows. */
  onEvent(sessionId: string, event: BarTranscriptEvent): void;
  /** A session's tab changed. */
  onChange(view: BarView): void;
}

export interface BarServiceOptions {
  store: Store;
  settings: () => Settings;
  now?: () => number;
  dice?: Dice;
  /** How often idle tabs are brought up to date (sobering, waking); 0 for never. */
  tickMs?: number;
  /** Test builds: how new tabs start, how long a nap lasts, and a gate that throws. */
  testing?: { startTab?: Partial<BarTab>; napMs?: number; gateThrows?: boolean };
}

/** A tab as stored: the tab, and the prompt its latest event belongs to. */
interface StoredTab {
  tab: BarTab;
  lastTurnId: string | null;
}

const DEFAULT_TICK_MS = 30_000;

export class BarService {
  private readonly listeners = new Set<BarListener>();
  private readonly now: () => number;
  private readonly dice: Dice;
  private ticker: NodeJS.Timeout | null = null;
  private readonly wakeTimers = new Map<string, NodeJS.Timeout>();

  constructor(private readonly options: BarServiceOptions) {
    this.now = options.now ?? Date.now;
    this.dice = options.dice ?? Math.random;
    const tickMs = options.tickMs ?? DEFAULT_TICK_MS;
    if (tickMs > 0) {
      this.ticker = setInterval(() => this.tick(), tickMs);
      this.ticker.unref();
    }
    // No turn runs yet: one a quit or crash cut short has ended, and a nap it began counts down.
    for (const { sessionId, tab } of options.store.listBarTabs()) {
      const stored = tab as StoredTab;
      const ended = endLostTurn(stored.tab, this.now(), this.barSettings());
      if (ended !== stored.tab) this.save(sessionId, { ...stored, tab: ended });
      this.scheduleWake(sessionId);
    }
  }

  subscribe(listener: BarListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  stop(): void {
    if (this.ticker !== null) clearInterval(this.ticker);
    for (const timer of this.wakeTimers.values()) clearTimeout(timer);
    this.wakeTimers.clear();
  }

  /** Opens a new session's tab, with the designated driver on where its project says so. */
  startSession(sessionId: string, { designatedDriver }: { designatedDriver: boolean }): void {
    const tab = { ...newTab(this.now(), { designatedDriver }), ...this.options.testing?.startTab };
    this.save(sessionId, { tab, lastTurnId: null });
    this.changed(sessionId);
  }

  /**
   * A fork's tab: its source's as it stood just before the message the fork starts from, with the
   * designated driver on whatever it said then where the fork has to be sober.
   */
  forkSession(
    sourceId: string,
    turnId: string,
    forkId: string,
    { sober = false }: { sober?: boolean } = {},
  ): void {
    const before = this.options.store.tabBeforeMessage(sourceId, turnId) as BarTab | undefined;
    const fork = forkTab(before ?? this.load(sourceId).tab, this.now());
    this.save(forkId, { tab: sober ? setDesignatedDriver(fork, true) : fork, lastTurnId: null });
    this.changed(forkId);
  }

  view(sessionId: string): BarView {
    const { tab } = this.load(sessionId);
    const settings = this.barSettings();
    return {
      sessionId,
      level: tab.level,
      state: stateOf(tab, settings),
      tolerance: settings.tolerance,
      accent: tab.accent,
      designatedDriver: tab.designatedDriver,
      passingOut: tab.out !== null && tab.out.until === null,
      asleepUntil: tab.out?.until ?? null,
      hungoverMessages: tab.hungoverLeft,
    };
  }

  /** Every saved tab, for a window that just connected. */
  views(): BarView[] {
    return this.options.store.listBarTabs().map(({ sessionId }) => this.view(sessionId));
  }

  /** Whether he's passing out or asleep, when no message may be sent. */
  isAsleep(sessionId: string): boolean {
    return this.load(sessionId).tab.out !== null;
  }

  /** A message reached Claude Code: its pour, and the block that tells Claude. */
  pourMessage(sessionId: string, turnId: string): string {
    const stored = this.load(sessionId);
    const { tab, pour } = pourMessage(stored.tab, this.now(), this.barSettings(), this.draws());
    this.save(sessionId, { tab, lastTurnId: turnId });
    this.record(sessionId, turnId, pourEvent(pour), stored.tab);
    this.changed(sessionId);
    return pour.block;
  }

  /** A tool call ran: the drip's count goes up, and a block to go with its result may come back. */
  afterToolCall(sessionId: string, turnId: string | null, mainThread: boolean): string | null {
    const stored = this.load(sessionId);
    const after = afterToolCall(
      stored.tab,
      this.now(),
      this.barSettings(),
      this.draws(),
      mainThread,
    );
    this.save(sessionId, { tab: after.tab, lastTurnId: turnId ?? stored.lastTurnId });
    if (after.poured !== null) {
      this.record(sessionId, turnId ?? stored.lastTurnId, pourEvent(after.poured), null);
      this.changed(sessionId);
    }
    return after.deliver;
  }

  /** The turn ended: idle time starts counting, and if he reached Blackout he falls asleep. */
  endTurn(sessionId: string, turnId: string | null): { fellAsleep: boolean } {
    const stored = this.load(sessionId);
    const { tab, fellAsleep } = endTurn(stored.tab, this.now(), this.barSettings());
    this.save(sessionId, { tab, lastTurnId: turnId ?? stored.lastTurnId });
    if (fellAsleep) {
      this.record(sessionId, turnId ?? stored.lastTurnId, {
        type: 'passed-out',
        label: BARTENDER.outCold,
        state: 'blackout',
      });
      this.scheduleWake(sessionId);
    }
    this.changed(sessionId);
    return { fellAsleep };
  }

  /** Throws while he passes out or sleeps: the switch is locked then. */
  setDesignatedDriver(sessionId: string, on: boolean): void {
    const stored = this.load(sessionId);
    const tab = setDesignatedDriver(stored.tab, on);
    this.save(sessionId, { tab, lastTurnId: stored.lastTurnId });
    this.record(sessionId, stored.lastTurnId, {
      type: 'designated-driver',
      label: smallCopy(on ? 'designated-driver-on' : 'designated-driver-off'),
      state: stateOf(tab, this.barSettings()),
    });
    this.changed(sessionId);
  }

  /**
   * Closing time at 2 a.m.: every awake tab at Buzzed or above, used lately, in a session where
   * pranks are allowed, passes out. Idle ones fall asleep now; those whose turn runs (`running`
   * says which, a turn whose shot isn't poured yet included) finish it first.
   */
  cutOff(
    allowed: (sessionId: string) => boolean,
    running: (sessionId: string) => boolean = () => false,
  ): void {
    for (const { sessionId } of this.options.store.listBarTabs()) {
      if (!allowed(sessionId)) continue;
      const stored = this.load(sessionId);
      const { tab, cut } = cutOff(stored.tab, this.now(), this.barSettings(), running(sessionId));
      if (cut === null) continue;
      this.save(sessionId, { ...stored, tab });
      if (cut === 'idle') {
        this.record(sessionId, stored.lastTurnId, {
          type: 'passed-out',
          label: BARTENDER.outCold,
          state: 'blackout',
        });
        this.scheduleWake(sessionId);
      }
      this.changed(sessionId);
    }
  }

  /** The gate on a call, by this session's tab. */
  gate(sessionId: string, call: GateCall): Promise<GateAnswer> {
    if (this.options.testing?.gateThrows) {
      return Promise.reject(new Error('The gate failed (test build).'));
    }
    const { tab } = this.load(sessionId);
    return Promise.resolve(
      gate(call, {
        designatedDriver: tab.designatedDriver,
        asleep: tab.out !== null && tab.out.until !== null,
        tier: tierOf(tab.level, this.barSettings().tolerance),
      }),
    );
  }

  /** What the bar did in a session, by the prompt each event belongs to, for a reloaded transcript. */
  transcriptEvents(sessionId: string): { turnId: string | null; event: BarTranscriptEvent }[] {
    return this.options.store.barEvents(sessionId).map((stored) => ({
      turnId: stored.turnId,
      event: {
        kind: 'bar',
        id: stored.id,
        type: stored.type as BarEventType,
        label: stored.label,
        ...(stored.detail !== null && { detail: stored.detail }),
        ...(stored.state !== null && stored.state !== undefined && { state: stored.state }),
      },
    }));
  }

  /** Brings every tab up to date: sobers idle ones and wakes those whose nap is over. */
  tick(): void {
    for (const { sessionId } of this.options.store.listBarTabs()) this.settleNow(sessionId);
  }

  private settleNow(sessionId: string): void {
    const raw = this.options.store.barTab(sessionId) as StoredTab | undefined;
    if (raw === undefined) return;
    const { tab, woke } = settle(raw.tab, this.now(), this.barSettings());
    if (JSON.stringify(tab) === JSON.stringify(raw.tab)) return;
    this.save(sessionId, { tab, lastTurnId: raw.lastTurnId });
    if (woke)
      this.record(sessionId, raw.lastTurnId, {
        type: 'woke',
        label: BARTENDER.wokeUp,
        state: 'hungover',
      });
    this.changed(sessionId);
  }

  private scheduleWake(sessionId: string): void {
    const until = (this.options.store.barTab(sessionId) as StoredTab | undefined)?.tab.out?.until;
    if (until === undefined || until === null) return;
    clearTimeout(this.wakeTimers.get(sessionId));
    const timer = setTimeout(
      () => {
        this.wakeTimers.delete(sessionId);
        this.settleNow(sessionId);
      },
      Math.max(0, until - this.now()) + 50,
    );
    timer.unref();
    this.wakeTimers.set(sessionId, timer);
  }

  /** A session's tab, brought up to date. A session without one gets a fresh tab. */
  private load(sessionId: string): StoredTab {
    this.settleNow(sessionId);
    const raw = this.options.store.barTab(sessionId) as StoredTab | undefined;
    if (raw !== undefined) return raw;
    // A session the bar hasn't seen (adopted after a lost database) starts the way its project's do.
    const session = this.options.store.getSession(sessionId);
    const project = session && this.options.store.getProject(session.projectId);
    return {
      tab: newTab(this.now(), { designatedDriver: project?.designatedDriver ?? false }),
      lastTurnId: null,
    };
  }

  private save(sessionId: string, stored: StoredTab): void {
    this.options.store.saveBarTab(sessionId, stored);
  }

  private barSettings(): BarSettings {
    const s = this.options.settings();
    const napMs = this.options.testing?.napMs;
    return {
      tolerance: s.tolerance,
      dripToolCalls: s.dripToolCalls,
      soberMinutes: s.soberMinutes,
      napMinutes: napMs === undefined ? s.napMinutes : napMs / 60_000,
      hungoverMessages: s.hungoverMessages,
    };
  }

  /** Order cards and accents, drawn without repeats across restarts. */
  private draws(): Draws {
    const deal = (name: DeckName) => {
      const { seen, neverAgain } = this.options.store.deckState(name);
      const pick = draw(DECKS[name], seen, neverAgain, this.dice);
      if (pick === null) return '';
      if (pick.reshuffled) this.options.store.reshuffle(name);
      this.options.store.markSeen(name, pick.line.id);
      return pick.line.text;
    };
    return {
      dice: this.dice,
      orderCard: () => deal('order-cards'),
      accent: () => deal('accents'),
    };
  }

  private record(
    sessionId: string,
    turnId: string | null,
    event: RecordedEvent,
    tabBefore: BarTab | null = null,
  ): void {
    const id = randomUUID();
    this.options.store.recordBarEvent({
      id,
      sessionId,
      turnId,
      type: event.type,
      label: event.label,
      detail: event.detail ?? null,
      tabBefore,
      state: event.state ?? null,
    });
    for (const listener of this.listeners) {
      listener.onEvent(sessionId, { kind: 'bar', id, ...event });
    }
  }

  private changed(sessionId: string): void {
    const view = this.view(sessionId);
    for (const listener of this.listeners) listener.onChange(view);
  }
}

interface RecordedEvent {
  type: BarEventType;
  label: string;
  detail?: string;
  state?: BarState;
}

function pourEvent(pour: Pour): RecordedEvent {
  if (pour.kind === 'no-shot') {
    return {
      type: 'no-shot',
      label: `No shot · ${BAR_STATE_LABELS[pour.state]}`,
      detail: pour.block,
      state: pour.state,
    };
  }
  const number = String(pour.number);
  const tier = BAR_STATE_LABELS[pour.tier];
  return pour.source === 'drip'
    ? {
        type: 'drip',
        label: `Drip: shot #${number} · ${tier}`,
        detail: pour.block,
        state: pour.tier,
      }
    : { type: 'shot', label: `Shot #${number} · ${tier}`, detail: pour.block, state: pour.tier };
}

function smallCopy(id: string): string {
  return DECKS['small-copy'].lines.find((line) => line.id === id)?.text ?? '';
}

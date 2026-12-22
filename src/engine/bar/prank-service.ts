import type { BarState } from '../../shared/bar';
import type { Dice } from '../../shared/dice';
import type {
  BadgeView,
  BarCopy,
  DeckLineView,
  Popup,
  PrankAnswer,
  PrankTrigger,
  Receipt,
  Toast,
} from '../../shared/pranks';
import { MANY_BROWSER_TABS, SMALL_HOURS } from '../../shared/pranks';
import type { Settings } from '../../shared/settings';
import type { Store } from '../store/store';
import { DECKS, draw, type DeckLine, type DeckName } from './decks';
import {
  dayKey,
  fakeErrorChance,
  fillLine,
  gagChance,
  jokeGapMinutes,
  mayShow,
  receiptOf,
  shouldRename,
  type PrankChannel,
} from './pranks';

/**
 * The Bartender: merit badges, roasts built from the user's own counts, renamed projects,
 * gags, joke cards, fake errors and last call. Windows send triggers; each answer carries at
 * most one pop-up or toast the chaos dial lets through. What the Bartender wants to say while
 * a window can't show it (a badge earned mid-turn, a rename at launch) waits for the next
 * trigger that can.
 */

/** What happened in the workspace that the Bartender keeps count of. */
export type Activity =
  | { kind: 'session-created'; sessionId: string; projectId: string }
  | { kind: 'message'; sessionId: string; text: string; state: BarState }
  | { kind: 'stop'; sessionId: string }
  | { kind: 'pour'; sessionId: string; level: number; state: BarState }
  | { kind: 'designated-driver'; on: boolean }
  | { kind: 'model-switched'; sessionId: string }
  | { kind: 'session-deleted'; sessionId: string; out: boolean }
  | { kind: 'session-archived'; sessionId: string; out: boolean };

export interface TriggerRequest {
  trigger: PrankTrigger;
  requestId: string | null;
  /** The window can't show anything now; the trigger still counts. */
  held: boolean;
  sessionId?: string;
  active?: boolean;
  detail?: string;
  count?: number;
}

export interface PrankServiceOptions {
  store: Store;
  settings: () => Settings;
  now?: () => number;
  dice?: Dice;
  /** Badges changed; closing time cut Claude off at 2 a.m. */
  listener?: { badges?(badges: BadgeView[]): void; closingTime?(): void };
  /** Test builds: every roll comes up, and pranks needn't wait their turn. */
  testing?: { always?: boolean; spacing?: boolean };
}

/** How each merit badge is earned, by its line in the badges deck. */
const BADGE_HOW: Record<string, string> = {
  'badge-01': 'Your first session.',
  'badge-02': 'He got past shot three.',
  'badge-03': 'Shot five, with an Old Style.',
  'badge-04': 'Stop ten times in a day.',
  'badge-05': 'Stop fifty times.',
  'badge-06': 'A session hit Blackout.',
  'badge-07': 'A message while he was Hungover.',
  'badge-08': 'You made Claude sober. Shameful.',
  'badge-09': 'A message after 1:45 a.m.',
  'badge-10': 'A hundred shots.',
  'badge-11': 'Yes to 25 "are you sure" gags.',
  'badge-12': 'Closed a session in Blackout.',
  'badge-13': 'Deleted a session.',
  'badge-14': 'A whole session without Stop.',
  'badge-15': 'Ten sessions in one day.',
};

/** The decks whose lines windows show as they are. */
const COPY_DECKS: DeckName[] = [
  'small-copy',
  'models',
  'flavor',
  'complaint',
  'receipt',
  'titles',
  'status',
  'done',
];

const ALL_TIME = '';
const MAX_WAITING = 5;
const FIXED_ROAST_CHANCE = 1 / 3;
const TITLE_SUFFIX_CHANCE = 0.5;
/** Last call is called once a night, from 1:45 until 2 a.m. */
const LAST_CALL = { hour: 1, minute: 45 };
const CUT_OFF_HOUR = 2;
const REAL_ERROR_GAP_MS = 2 * 60_000;

export class PrankService {
  readonly copy: BarCopy;
  private readonly now: () => number;
  private readonly dice: Dice;
  private waiting: Toast[] = [];
  private activeMinutes = 0;
  private jokeAfter: number;
  private cutOffTimer: NodeJS.Timeout | null = null;
  /** When the last real error came, which a fake one never follows within two minutes. */
  private lastRealError = -Infinity;

  constructor(private readonly options: PrankServiceOptions) {
    this.now = options.now ?? Date.now;
    this.dice = options.dice ?? Math.random;
    this.jokeAfter = jokeGapMinutes(this.roll());
    this.copy = {
      lines: Object.fromEntries(
        COPY_DECKS.map((name) => [
          name,
          Object.fromEntries(
            DECKS[name].lines.map(({ id, text, tier }) => [
              id,
              { text, ...(tier !== undefined && { tier }) },
            ]),
          ),
        ]),
      ),
      tagline: this.deal('taglines')?.text ?? '',
    };
  }

  /** Launch: the projects due a roast name get one, and closing time is set for 2 a.m. */
  start(): void {
    const chaos = this.options.settings().chaos;
    for (const project of this.options.store.listProjects()) {
      if (project.removed || project.kind === 'loose') continue;
      const renamed = this.options.store.counter('renames', dayKey(this.now()));
      if (!shouldRename(project, this.now(), renamed, chaos, this.roll(true))) continue;
      const line = this.deal('roast-names');
      if (line === null) continue;
      const roastName = fillLine(line.text, { name: project.name });
      this.options.store.setRoastName(project.id, roastName);
      this.options.store.bump('renames', dayKey(this.now()));
      this.wait({
        kind: 'rename',
        title: this.title('renamed'),
        text: `We renamed ${project.name} to ${roastName}. You're welcome.`,
      });
    }
    this.scheduleCutOff();
  }

  stop(): void {
    if (this.cutOffTimer !== null) clearTimeout(this.cutOffTimer);
    this.cutOffTimer = null;
  }

  badges(): BadgeView[] {
    const earned = new Map(this.options.store.badges().map((b) => [b.id, b.earnedAt]));
    return DECKS.badges.lines.map((line) => ({
      id: line.id,
      name: line.text,
      how: BADGE_HOW[line.id] ?? '',
      earnedAt: earned.get(line.id) ?? null,
    }));
  }

  /**
   * Keeps count of what happened, and earns the badges and roasts it brings. A project that holds
   * pranks still counts toward badges, but gives the Bartender nothing to roast.
   */
  activity(activity: Activity): void {
    const today = dayKey(this.now());
    const store = this.options.store;
    const projectId =
      activity.kind === 'session-created'
        ? activity.projectId
        : 'sessionId' in activity
          ? this.projectOf(activity.sessionId)
          : undefined;
    switch (activity.kind) {
      case 'session-created': {
        this.earn('badge-01');
        const created = store.bump('sessions-created', today);
        const inProject = store.bump(`sessions-created:${activity.projectId}`, today);
        if (created >= 10) this.earn('badge-15');
        const project = store.getProject(activity.projectId);
        const name = project?.name ?? 'this project';
        if (inProject === 3) this.roast('stat-01', { project: name }, projectId);
        const total = store.listSessions(activity.projectId).length;
        if (total >= 10) this.roast('stat-07', { project: name, sessions: total }, projectId);
        if (created >= 5) this.roast('stat-10', {}, projectId);
        return;
      }
      case 'message': {
        const hour = new Date(this.now()).getHours();
        const minute = new Date(this.now()).getMinutes();
        store.bump(`messages:${activity.sessionId}`, ALL_TIME);
        const messages = store.bump('messages', today);
        if (/\bplease\b|\bpls\b/i.test(activity.text)) store.bump('please', today);
        if (activity.state === 'hungover') this.earn('badge-07');
        const small = hour >= SMALL_HOURS.from && hour < SMALL_HOURS.to;
        if ((hour === 1 && minute >= 45) || (hour >= 2 && hour < SMALL_HOURS.to)) {
          this.earn('badge-09');
        }
        if (small) this.roast('stat-03', { time: clock(this.now()) }, projectId);
        if (messages >= 20 && store.counter('please', today) === 0) {
          this.roast('stat-04', { messages }, projectId);
        }
        const day = new Date(this.now()).getDay();
        if (day === 5 && hour >= 16) this.roast('stat-13', {}, projectId);
        return;
      }
      case 'stop': {
        store.bump(`stops:${activity.sessionId}`, ALL_TIME);
        const today_ = store.bump('stops', today);
        const ever = store.bump('stops', ALL_TIME);
        if (today_ >= 10) this.earn('badge-04');
        if (ever >= 50) this.earn('badge-05');
        if (today_ >= 5) this.roast('stat-02', { stops: today_ }, projectId);
        else if (this.roll() < FIXED_ROAST_CHANCE) this.fixedRoast(projectId);
        return;
      }
      case 'pour': {
        const shots = store.bump('shots', ALL_TIME);
        if (activity.level >= 4) this.earn('badge-02');
        if (activity.level >= 5) this.earn('badge-03');
        if (activity.state === 'blackout') this.earn('badge-06');
        if (shots >= 100) this.earn('badge-10');
        if (activity.level >= 6) this.roast('stat-05', { shots: activity.level }, projectId);
        return;
      }
      case 'designated-driver':
        if (activity.on) this.earn('badge-08');
        return;
      case 'model-switched':
        if (store.bump('model-switches', today) >= 2) this.roast('stat-09', {}, projectId);
        return;
      case 'session-deleted':
        this.earn('badge-13');
        if (activity.out) this.earn('badge-12');
        return;
      case 'session-archived': {
        if (activity.out) this.earn('badge-12');
        const messages = store.counter(`messages:${activity.sessionId}`, ALL_TIME);
        const stops = store.counter(`stops:${activity.sessionId}`, ALL_TIME);
        if (messages > 0 && stops === 0) this.earn('badge-14');
        return;
      }
    }
  }

  /** A window's trigger: what it says counts, and whatever is due comes back if it can show it. */
  trigger(request: TriggerRequest): PrankAnswer {
    const today = dayKey(this.now());
    const store = this.options.store;
    const projectId = this.projectOf(request.sessionId);
    switch (request.trigger) {
      case 'launch':
        if (new Date(this.now()).getDay() === 1 && new Date(this.now()).getHours() < 10) {
          this.roast('stat-12', {}, projectId);
        }
        break;
      case 'minute':
        if (request.active === true) {
          this.activeMinutes += 1;
          const minutes = store.bump('active-minutes', today);
          if (minutes >= 180) this.roast('stat-08', { hours: Math.floor(minutes / 60) }, projectId);
        }
        this.lastCallDue();
        break;
      case 'settings-opened':
        if (store.bump('settings-opened', today) >= 3) this.roast('stat-06', {}, projectId);
        break;
      case 'quick-approve':
        this.roast('stat-14', {}, projectId);
        break;
      case 'commit':
        if (request.detail !== undefined) {
          this.roast(
            'stat-15',
            { commit: request.detail.split('\n')[0]?.slice(0, 60) ?? '' },
            projectId,
          );
        }
        break;
      case 'late-edit':
        this.roast('stat-17', { time: clock(this.now()) }, projectId);
        break;
      case 'browser-tabs':
        if ((request.count ?? 0) >= MANY_BROWSER_TABS)
          this.roast('stat-11', { tabs: request.count ?? 0 }, projectId);
        break;
      case 'real-error':
        this.lastRealError = this.now();
        break;
      case 'turn-failed':
        this.lastRealError = this.now();
        if (this.roll() < FIXED_ROAST_CHANCE) this.fixedRoast(projectId);
        break;
      case 'gag-click':
      case 'turn-finished':
        break;
    }
    // A roast about an approval waits for a later trigger: nothing comes back on the card's own click.
    const quiet = request.trigger === 'quick-approve' || request.trigger === 'real-error';
    if (quiet || request.held || !this.allowedFor(request.sessionId)) {
      return { requestId: request.requestId, popup: null, toasts: [] };
    }
    if (request.trigger === 'gag-click') {
      return { requestId: request.requestId, popup: this.gag(), toasts: [] };
    }
    const popup = request.trigger === 'minute' && request.active === true ? this.joke() : null;
    if (popup !== null) return { requestId: request.requestId, popup, toasts: [] };
    const toast = this.nextToast(request.trigger === 'minute' && request.active === true);
    return { requestId: request.requestId, popup: null, toasts: toast === null ? [] : [toast] };
  }

  /** "Another one": a joke the user asked for, so the dial doesn't count it. */
  anotherJoke(requestId: string): PrankAnswer {
    const line = this.deal('jokes');
    return {
      requestId,
      popup: line === null ? null : { kind: 'joke', line: lineView('jokes', line) },
      toasts: [],
    };
  }

  gagAnswered(yes: boolean): void {
    if (yes && this.options.store.bump('gags-yes', ALL_TIME) >= 25) this.earn('badge-11');
  }

  neverAgain(deck: string, lineId: string): void {
    if (deck in DECKS) this.options.store.markNeverAgain(deck, lineId);
  }

  /** A session's receipt, when pranks are on where it lives and he isn't the designated driver. */
  receipt(sessionId: string, tab: { designatedDriver: boolean }): Receipt | null {
    const store = this.options.store;
    const session = store.getSession(sessionId);
    if (session === undefined || tab.designatedDriver || !this.allowedFor(sessionId)) return null;
    let tokens = 0;
    for (const usage of store.turnUsage(sessionId).values()) {
      tokens +=
        usage.inputTokens + usage.outputTokens + usage.cacheReadTokens + usage.cacheWriteTokens;
    }
    return receiptOf({
      title: session.title,
      shots: store.barEvents(sessionId).filter((e) => e.type === 'shot' || e.type === 'drip')
        .length,
      tokens,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      stops: store.counter(`stops:${sessionId}`, ALL_TIME),
    });
  }

  /** A joke tacked onto a title the first prompt just made, now and then. */
  titleSuffix(projectId: string): string | null {
    if (this.options.settings().chaos === 'off') return null;
    if (this.options.store.getProject(projectId)?.pranksHeld === true) return null;
    if (this.roll(true) >= TITLE_SUFFIX_CHANCE) return null;
    return this.deal('title-suffixes')?.text ?? null;
  }

  private gag(): Popup | null {
    if (!this.may('popup') || this.roll(true) >= gagChance(this.options.settings().chaos)) {
      return null;
    }
    const line = this.deal('gags');
    if (line === null) return null;
    this.options.store.logPrank('popup', 'gags', line.id);
    return { kind: 'gag', line: lineView('gags', line) };
  }

  private joke(): Popup | null {
    if (this.activeMinutes < this.jokeAfter || !this.may('popup')) return null;
    const line = this.deal('jokes');
    if (line === null) return null;
    this.activeMinutes = 0;
    this.jokeAfter = jokeGapMinutes(this.roll());
    this.options.store.logPrank('popup', 'jokes', line.id);
    return { kind: 'joke', line: lineView('jokes', line) };
  }

  /** The next toast due, if the dial lets one through; a fake error may come on an active minute. */
  private nextToast(active: boolean): Toast | null {
    if (!this.may('toast')) return null;
    let toast = this.waiting.shift() ?? null;
    if (toast === null && active) toast = this.fakeError();
    if (toast !== null) this.options.store.logPrank('toast', toast.kind, toast.line?.id ?? null);
    return toast;
  }

  private fakeError(): Toast | null {
    const today = dayKey(this.now());
    if (this.now() - this.lastRealError < REAL_ERROR_GAP_MS) return null;
    if (this.options.store.counter('fake-errors', today) > 0) return null;
    if (this.roll(true) >= fakeErrorChance(this.options.settings().chaos)) return null;
    const line = this.deal('fake-errors');
    if (line === null) return null;
    this.options.store.bump('fake-errors', today);
    return {
      kind: 'fake-error',
      title: this.title('error'),
      text: line.text,
      line: { deck: 'fake-errors', id: line.id },
    };
  }

  private lastCallDue(): void {
    const date = new Date(this.now());
    const due = date.getHours() === LAST_CALL.hour && date.getMinutes() >= LAST_CALL.minute;
    if (!due || this.options.store.counter('last-call', dayKey(this.now())) > 0) return;
    this.options.store.bump('last-call', dayKey(this.now()));
    this.wait({
      kind: 'last-call',
      title: this.title('last-call'),
      text: this.copy.lines['small-copy']?.['last-call']?.text ?? '',
    });
  }

  /** At 2 a.m. the Bartender cuts Claude off; then again the next night. */
  private scheduleCutOff(): void {
    this.stop();
    const now = new Date(this.now());
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), CUT_OFF_HOUR);
    if (next.getTime() <= now.getTime()) next.setDate(next.getDate() + 1);
    this.cutOffTimer = setTimeout(() => {
      if (this.options.settings().chaos !== 'off') this.options.listener?.closingTime?.();
      this.scheduleCutOff();
    }, next.getTime() - now.getTime());
    this.cutOffTimer.unref();
  }

  /**
   * A roast from the user's own stats, told one of its family's ways, at most one a day per
   * family; none from a held project.
   */
  private roast(
    family: string,
    values: Record<string, string | number>,
    projectId: string | undefined,
  ): void {
    if (this.projectHeld(projectId)) return;
    const day = dayKey(this.now());
    if (this.options.store.counter(`roast:${family}`, day) > 0) return;
    const line = this.deal('stat-roasts', family);
    if (line === null) return;
    this.options.store.bump(`roast:${family}`, day);
    this.wait(this.bartender({ ...line, text: fillLine(line.text, values) }, 'stat-roasts'));
  }

  private bartender(line: DeckLine, deck: DeckName): Toast {
    return {
      kind: 'roast',
      title: this.title('bartender'),
      text: line.text,
      line: { deck, id: line.id },
    };
  }

  private earn(id: string): void {
    if (!DECKS.badges.lines.some((line) => line.id === id)) return;
    if (!this.options.store.earnBadge(id)) return;
    const badge = this.badges().find((b) => b.id === id);
    if (badge === undefined) return;
    this.wait({
      kind: 'badge',
      title: this.title('badge'),
      text: `🏅 ${badge.name}. ${badge.how}`,
    });
    this.options.listener?.badges?.(this.badges());
  }

  private wait(toast: Toast): void {
    this.waiting = [...this.waiting, toast].slice(-MAX_WAITING);
  }

  private may(channel: PrankChannel): boolean {
    const log = this.options.store.prankLog(this.now() - 24 * 60 * 60_000);
    return mayShow(channel, log, this.now(), this.options.settings().chaos, {
      spacing: this.options.testing?.spacing ?? true,
    });
  }

  /** Whether pranks belong in the session's project at all. */
  private allowedFor(sessionId: string | undefined): boolean {
    return this.options.settings().chaos !== 'off' && !this.projectHeld(this.projectOf(sessionId));
  }

  /** Whether a project holds pranks. */
  projectHeld(projectId: string | undefined): boolean {
    return projectId !== undefined && this.options.store.getProject(projectId)?.pranksHeld === true;
  }

  private projectOf(sessionId: string | undefined): string | undefined {
    return sessionId === undefined
      ? undefined
      : this.options.store.getSession(sessionId)?.projectId;
  }

  /** One of the Bartender's fixed roasts, when nothing else waits to be said. */
  private fixedRoast(projectId: string | undefined): void {
    if (this.waiting.length > 0 || this.projectHeld(projectId)) return;
    const line = this.deal('roasts');
    if (line !== null) this.wait(this.bartender(line, 'roasts'));
  }

  /**
   * A line no one has seen since its deck was last shuffled. Given a family, only its lines are
   * dealt, and they are a pile of their own: running out of them shuffles no other.
   */
  private deal(name: DeckName, family?: string): DeckLine | null {
    const { store } = this.options;
    const pile = family === undefined ? name : `${name}:${family}`;
    const lines = DECKS[name].lines.filter(
      (line) => family === undefined || (line.family ?? line.id) === family,
    );
    const pick = draw(
      { lines },
      store.deckState(pile).seen,
      store.deckState(name).neverAgain,
      this.dice,
    );
    if (pick === null) return null;
    if (pick.reshuffled) store.reshuffle(pile);
    store.markSeen(pile, pick.line.id);
    return pick.line;
  }

  private title(id: string): string {
    return DECKS.titles.lines.find((line) => line.id === id)?.text ?? '';
  }

  /** A roll of the dice; in test builds told to, a chance roll always comes up. */
  private roll(chance = false): number {
    return chance && this.options.testing?.always === true ? 0 : this.dice();
  }
}

function lineView(deck: string, line: DeckLine): DeckLineView {
  return {
    deck,
    id: line.id,
    text: line.text,
    ...(line.buttons !== undefined && { buttons: line.buttons }),
  };
}

/** The time as a person says it: 1:12 a.m. */
function clock(now: number): string {
  const date = new Date(now);
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${String(hours % 12 === 0 ? 12 : hours % 12)}:${minutes} ${hours < 12 ? 'a.m.' : 'p.m.'}`;
}

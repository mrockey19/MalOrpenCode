import {
  atLeast,
  tierOf,
  type BarState,
  type DrinkingTier,
  type Tolerance,
} from '../../shared/bar';
import type { Dice } from '../../shared/dice';
import { noShotBlock, shotBlock } from './house-rules';

/**
 * A session's bar tab: how drunk Claude is, and the rules that move it. Every function here is
 * pure: the clock comes in as `now`, chance as dice, and the decks as `Draws`.
 *
 * The level rises one per message the user sends and one per drip (every few tool calls,
 * subagents' included), and falls one per few minutes with no turn running. At Blackout he
 * finishes the turn, sleeps, and wakes at level 0, Hungover for two messages.
 */

export interface BarSettings {
  tolerance: Tolerance;
  /** Tool calls per drip. */
  dripToolCalls: number;
  /** Idle minutes per shot sobered off. */
  soberMinutes: number;
  napMinutes: number;
  /** Messages he spends Hungover after a nap or a dry spell from Lit or higher. */
  hungoverMessages: number;
}

export const DEFAULT_BAR_SETTINGS: BarSettings = {
  tolerance: 'regular',
  dripToolCalls: 8,
  soberMinutes: 6,
  napMinutes: 15,
  hungoverMessages: 2,
};

export interface BarTab {
  level: number;
  designatedDriver: boolean;
  /** Messages still to come that he spends Hungover, the one whose turn is running included. */
  hungoverLeft: number;
  /** The running turn is a Hungover message's: it counts down when the turn ends. */
  hungoverTurn: boolean;
  /** He reached Lit since he was last at level 0: sobering to nothing leaves him Hungover. */
  wasLit: boolean;
  /** The next Hungover block tells him he just woke up. */
  wakeLine: boolean;
  /** Tool calls since the last drip. */
  toolCalls: number;
  /** When the last turn ended; null while one runs. Idle sobering counts from here. */
  idleSince: number | null;
  /** He reached Blackout at `since`; `until` is when the nap ends, set once the turn has. */
  out: { since: number; until: number | null } | null;
  accent: { text: string; shotsLeft: number } | null;
  /** A drip's block waiting for the next main-thread tool call. */
  dripBlock: string | null;
}

/** The decks a pour draws from, without repeats, and the dice that decide whether it does. */
export interface Draws {
  dice: Dice;
  orderCard(): string;
  accent(): string;
}

/** What a message or a drip poured, and the block that tells Claude. */
export type Pour =
  | {
      kind: 'shot';
      source: 'message' | 'drip';
      number: number;
      tier: DrinkingTier;
      card: string | null;
      accent: string | null;
      block: string;
    }
  | {
      kind: 'no-shot';
      state: 'designated-driver' | 'hungover';
      wakeLine: boolean;
      block: string;
    };

/** The chance a message's shot comes with an order card, by tier. */
const CARD_ODDS: Record<DrinkingTier, number> = {
  'malort-face': 0.75,
  buzzed: 0.75,
  lit: 0.9,
  hammered: 1,
  blackout: 0,
};
/** The chance a shot starts an accent, from Buzzed up, when none is on. */
const ACCENT_ODDS = 0.25;
/** Shots an accent lasts, the one that starts it included. */
const ACCENT_SHOTS = 4;

export class AsleepError extends Error {
  constructor() {
    super("He's asleep. Let him sleep it off.");
  }
}

export function newTab(now: number, { designatedDriver = false } = {}): BarTab {
  return {
    level: 0,
    designatedDriver,
    hungoverLeft: 0,
    hungoverTurn: false,
    wasLit: false,
    wakeLine: false,
    toolCalls: 0,
    idleSince: now,
    out: null,
    accent: null,
    dripBlock: null,
  };
}

/** What the tab says about him now. */
export function stateOf(tab: BarTab, settings: BarSettings): BarState {
  if (tab.out !== null) return 'blackout';
  if (tab.designatedDriver) return 'designated-driver';
  if (tab.hungoverLeft > 0) return 'hungover';
  return tierOf(tab.level, settings.tolerance);
}

/**
 * Brings the tab up to `now`: a finished nap wakes him, and idle time sobers him a shot per
 * `soberMinutes`. Sobering from Lit or higher down to nothing leaves him Hungover.
 */
export function settle(
  tab: BarTab,
  now: number,
  settings: BarSettings,
): { tab: BarTab; woke: boolean } {
  if (tab.out !== null) {
    const { until } = tab.out;
    if (until === null || now < until) return { tab, woke: false };
    return {
      tab: {
        ...tab,
        level: 0,
        hungoverLeft: settings.hungoverMessages,
        hungoverTurn: false,
        wasLit: false,
        wakeLine: true,
        toolCalls: 0,
        idleSince: until,
        out: null,
        accent: null,
        dripBlock: null,
      },
      woke: true,
    };
  }
  if (tab.idleSince === null || tab.level === 0) return { tab, woke: false };
  const step = settings.soberMinutes * 60_000;
  const steps = Math.floor((now - tab.idleSince) / step);
  if (steps <= 0) return { tab, woke: false };
  const level = Math.max(0, tab.level - steps);
  const wasLit = tab.wasLit || atLeast(tierOf(tab.level, settings.tolerance), 'lit');
  return {
    tab: {
      ...tab,
      level,
      idleSince: tab.idleSince + steps * step,
      wasLit: wasLit && level > 0,
      ...(wasLit && level === 0 && { hungoverLeft: settings.hungoverMessages, wakeLine: false }),
    },
    woke: false,
  };
}

/** A message the user sent: its shot, or no shot while Hungover or the designated driver. */
export function pourMessage(
  tab: BarTab,
  now: number,
  settings: BarSettings,
  draws: Draws,
): { tab: BarTab; pour: Pour } {
  if (tab.out !== null) throw new AsleepError();
  const running = { ...tab, idleSince: null };
  if (tab.designatedDriver) {
    return {
      tab: running,
      pour: {
        kind: 'no-shot',
        state: 'designated-driver',
        wakeLine: false,
        block: noShotBlock('designated-driver', false),
      },
    };
  }
  if (tab.hungoverLeft > 0) {
    return {
      tab: { ...running, hungoverTurn: true, wakeLine: false },
      pour: {
        kind: 'no-shot',
        state: 'hungover',
        wakeLine: tab.wakeLine,
        block: noShotBlock('hungover', tab.wakeLine),
      },
    };
  }
  return pourShot(running, now, settings, draws, 'message');
}

/**
 * A tool call ran (a subagent's too). Every `dripToolCalls` of them pour a shot, unless he's
 * Hungover, the designated driver or out. The drip's block goes with the next main-thread call.
 */
export function afterToolCall(
  tab: BarTab,
  now: number,
  settings: BarSettings,
  draws: Draws,
  mainThread: boolean,
): { tab: BarTab; poured: Pour | null; deliver: string | null } {
  let next = tab;
  let poured: Pour | null = null;
  if (tab.out === null && !tab.designatedDriver && tab.hungoverLeft === 0) {
    const toolCalls = tab.toolCalls + 1;
    if (toolCalls >= settings.dripToolCalls) {
      const drip = pourShot({ ...tab, toolCalls: 0 }, now, settings, draws, 'drip');
      next = { ...drip.tab, dripBlock: drip.pour.block };
      poured = drip.pour;
    } else {
      next = { ...tab, toolCalls };
    }
  }
  if (mainThread && next.dripBlock !== null) {
    return { tab: { ...next, dripBlock: null }, poured, deliver: next.dripBlock };
  }
  return { tab: next, poured, deliver: null };
}

/** The turn ended: the idle clock starts, and if he reached Blackout, the nap does. */
export function endTurn(
  tab: BarTab,
  now: number,
  settings: BarSettings,
): { tab: BarTab; fellAsleep: boolean } {
  const ended = {
    ...tab,
    idleSince: now,
    dripBlock: null,
    hungoverTurn: false,
    hungoverLeft: tab.hungoverTurn ? Math.max(0, tab.hungoverLeft - 1) : tab.hungoverLeft,
  };
  if (tab.out !== null && tab.out.until === null) {
    return {
      tab: { ...ended, out: { since: tab.out.since, until: now + settings.napMinutes * 60_000 } },
      fellAsleep: true,
    };
  }
  return { tab: ended, fellAsleep: false };
}

/**
 * A turn the app never saw end (it quit or crashed mid-turn), ended now: idle time counts from
 * now, and if he was passing out, his nap counts from when he passed out.
 */
export function endLostTurn(tab: BarTab, now: number, settings: BarSettings): BarTab {
  if (tab.idleSince !== null && (tab.out === null || tab.out.until !== null)) return tab;
  const ended = endTurn(tab, now, settings).tab;
  if (tab.out === null || tab.out.until !== null) return ended;
  return {
    ...ended,
    out: { since: tab.out.since, until: tab.out.since + settings.napMinutes * 60_000 },
  };
}

/**
 * Switches the designated driver on or off. On, it clears the accent. It can't be switched while
 * he passes out or sleeps.
 */
export function setDesignatedDriver(tab: BarTab, on: boolean): BarTab {
  if (tab.out !== null) throw new AsleepError();
  if (!on) return { ...tab, designatedDriver: false };
  return { ...tab, designatedDriver: true, accent: null, dripBlock: null };
}

/** Closing time only cuts off a session used this long before 2 a.m. */
const CUT_OFF_RECENT_MS = 15 * 60_000;

/**
 * Closing time: at 2 a.m. the Bartender cuts him off. Awake at Buzzed or above and used in the last
 * 15 minutes, he passes out: asleep at once when idle, or, mid-turn, once the turn is over
 * (the same as reaching Blackout). The designated driver and a Hungover tab are left alone.
 */
export function cutOff(
  tab: BarTab,
  now: number,
  settings: BarSettings,
  /** A turn is under way even if its shot isn't poured yet. */
  running = false,
): { tab: BarTab; cut: 'running' | 'idle' | null } {
  if (tab.out !== null || tab.designatedDriver || tab.hungoverLeft > 0) return { tab, cut: null };
  if (!atLeast(tierOf(tab.level, settings.tolerance), 'buzzed')) return { tab, cut: null };
  if (tab.idleSince === null || running) {
    return {
      tab: { ...tab, accent: null, dripBlock: null, out: { since: now, until: null } },
      cut: 'running',
    };
  }
  if (now - tab.idleSince > CUT_OFF_RECENT_MS) return { tab, cut: null };
  return {
    tab: { ...tab, accent: null, out: { since: now, until: now + settings.napMinutes * 60_000 } },
    cut: 'idle',
  };
}

/** A fork's own tab: its source's as it stood at the message it forks from. */
export function forkTab(atMessage: BarTab, now: number): BarTab {
  return { ...atMessage, idleSince: now, dripBlock: null, out: null };
}

function pourShot(
  tab: BarTab,
  now: number,
  settings: BarSettings,
  draws: Draws,
  source: 'message' | 'drip',
): { tab: BarTab; pour: Pour } {
  const level = tab.level + 1;
  const tier = tierOf(level, settings.tolerance) as DrinkingTier;
  if (tier === 'blackout') {
    return {
      tab: { ...tab, level, accent: null, wasLit: true, out: { since: now, until: null } },
      pour: {
        kind: 'shot',
        source,
        number: level,
        tier,
        card: null,
        accent: null,
        block: shotBlock({ number: level, tier, card: null, accent: null }),
      },
    };
  }
  let accent =
    tab.accent === null || tab.accent.shotsLeft <= 1
      ? null
      : { ...tab.accent, shotsLeft: tab.accent.shotsLeft - 1 };
  const card = source === 'message' && draws.dice() < CARD_ODDS[tier] ? draws.orderCard() : null;
  if (accent === null && atLeast(tier, 'buzzed') && draws.dice() < ACCENT_ODDS) {
    accent = { text: draws.accent(), shotsLeft: ACCENT_SHOTS };
  }
  return {
    tab: {
      ...tab,
      level,
      accent,
      wasLit: tab.wasLit || atLeast(tier, 'lit'),
    },
    pour: {
      kind: 'shot',
      source,
      number: level,
      tier,
      card,
      accent: accent?.text ?? null,
      block: shotBlock({ number: level, tier, card, accent: accent?.text ?? null }),
    },
  };
}

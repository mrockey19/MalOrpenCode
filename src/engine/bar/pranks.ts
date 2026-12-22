import type { Receipt } from '../../shared/pranks';
import type { ChaosLevel } from '../../shared/settings';

export { fillLine } from '../../shared/text';

/**
 * The rules the Bartender's pranks keep, as pure functions: how many a day the chaos dial lets
 * through and how far apart, how often a click gets a gag, which projects get renamed on launch,
 * and the receipt's sums.
 */

export type PrankChannel = 'popup' | 'toast';

interface ChannelLimit {
  perDay: number;
  gapMinutes: number;
}

interface DialSetting {
  /** Gags and joke cards. */
  popup: ChannelLimit;
  /** Roasts, rename notices, badges, fake errors and last call. */
  toast: ChannelLimit;
  gagChance: number;
  renameChance: number;
  /** The chance, each active minute, of the day's one fake error. */
  fakeErrorChance: number;
}

const DIAL: Record<ChaosLevel, DialSetting> = {
  off: {
    popup: { perDay: 0, gapMinutes: 0 },
    toast: { perDay: 0, gapMinutes: 0 },
    gagChance: 0,
    renameChance: 0,
    fakeErrorChance: 0,
  },
  mild: {
    popup: { perDay: 3, gapMinutes: 60 },
    toast: { perDay: 6, gapMinutes: 15 },
    gagChance: 0.02,
    renameChance: 0.2,
    fakeErrorChance: 1 / 480,
  },
  regular: {
    popup: { perDay: 8, gapMinutes: 20 },
    toast: { perDay: 12, gapMinutes: 5 },
    gagChance: 0.05,
    renameChance: 0.2,
    fakeErrorChance: 1 / 240,
  },
  unhinged: {
    popup: { perDay: 30, gapMinutes: 5 },
    toast: { perDay: 40, gapMinutes: 1 },
    gagChance: 0.15,
    renameChance: 0.5,
    fakeErrorChance: 1 / 60,
  },
};

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** The most projects renamed in one day. */
const RENAMES_PER_DAY = 2;

/** A day as the user's own calendar names it, YYYY-MM-DD: the dial counts by it. */
export function dayKey(now: number): string {
  const date = new Date(now);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The time the user's day began, for counting what was shown today. */
export function startOfDay(now: number): number {
  const date = new Date(now);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/**
 * Whether the dial lets another pop-up or toast through now, given what was shown. `spacing`
 * false drops the gap between them (test builds), never the count a day.
 */
export function mayShow(
  channel: PrankChannel,
  log: readonly { at: number; channel: string }[],
  now: number,
  chaos: ChaosLevel,
  { spacing = true }: { spacing?: boolean } = {},
): boolean {
  const limit = DIAL[chaos][channel];
  const since = startOfDay(now);
  const today = log.filter((entry) => entry.channel === channel && entry.at >= since);
  if (today.length >= limit.perDay) return false;
  const last = log.filter((entry) => entry.channel === channel).at(-1);
  return !spacing || last === undefined || now - last.at >= limit.gapMinutes * MINUTE;
}

export function gagChance(chaos: ChaosLevel): number {
  return DIAL[chaos].gagChance;
}

export function fakeErrorChance(chaos: ChaosLevel): number {
  return DIAL[chaos].fakeErrorChance;
}

/** Minutes of use until the next joke card: 15 to 35, for a roll in [0, 1). */
export function jokeGapMinutes(roll: number): number {
  return 15 + Math.round(roll * 20);
}

/**
 * Whether a project gets a roast name on launch: not when pranks are held or the dial is Off,
 * not within a day of its last one, and at most two a day.
 */
export function shouldRename(
  project: { roastNamedAt: number | null; pranksHeld: boolean },
  now: number,
  renamedToday: number,
  chaos: ChaosLevel,
  roll: number,
): boolean {
  if (project.pranksHeld || renamedToday >= RENAMES_PER_DAY) return false;
  if (project.roastNamedAt !== null && now - project.roastNamedAt < DAY) return false;
  return roll < DIAL[chaos].renameChance;
}

/** A session's receipt: what it drank and used, and the dignity that cost. */
export function receiptOf(session: {
  title: string;
  shots: number;
  tokens: number;
  createdAt: number;
  updatedAt: number;
  stops: number;
}): Receipt {
  return {
    title: session.title,
    shots: session.shots,
    tokens: session.tokens,
    minutes: Math.max(0, Math.round((session.updatedAt - session.createdAt) / MINUTE)),
    stops: session.stops,
    dignity: -(session.shots + session.stops * 2),
  };
}

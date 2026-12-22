import accents from './decks/accents.json';
import badges from './decks/badges.json';
import bannedText from './decks/banned.txt?raw';
import complaint from './decks/complaint.json';
import done from './decks/done.json';
import fakeErrors from './decks/fake-errors.json';
import flavor from './decks/flavor.json';
import gags from './decks/gags.json';
import jokes from './decks/jokes.json';
import lortle from './decks/lortle.json';
import models from './decks/models.json';
import orderCards from './decks/order-cards.json';
import receipt from './decks/receipt.json';
import roastNames from './decks/roast-names.json';
import roasts from './decks/roasts.json';
import smallCopy from './decks/small-copy.json';
import statRoasts from './decks/stat-roasts.json';
import status from './decks/status.json';
import taglines from './decks/taglines.json';
import titleSuffixes from './decks/title-suffixes.json';
import titles from './decks/titles.json';
import { z } from 'zod';
import { BAR_STATES, type BarState } from '../../shared/bar';
import type { Dice } from '../../shared/dice';
import { APP_NAME } from '../../shared/brand';

/**
 * The decks: every joke line the harness shows or tells Claude, one deck per kind of line, each
 * line with an id. Lines are drawn without repeats until a deck runs out; a line marked never
 * again is never drawn.
 */

export interface DeckButton {
  label: string;
  /** What pressing it does, shown in small print under the label. */
  does: 'go-ahead' | 'cancel';
}

export interface DeckLine {
  id: string;
  text: string;
  /** The state a status phrase or done line belongs to. */
  tier?: BarState;
  /** A gag's two buttons. */
  buttons?: DeckButton[];
  /** For a roast from a count: the line whose trigger it shares, as another way to say it. */
  family?: string;
}

export interface Deck {
  deck: string;
  title: string;
  lines: DeckLine[];
}

const deckSchema = z.object({
  deck: z.string(),
  title: z.string(),
  lines: z.array(
    z.object({
      id: z.string().min(1),
      text: z.string().min(1),
      tier: z.enum(BAR_STATES as [BarState, ...BarState[]]).optional(),
      buttons: z
        .array(z.object({ label: z.string(), does: z.enum(['go-ahead', 'cancel']) }))
        .optional(),
      family: z.string().optional(),
    }),
  ),
}) satisfies z.ZodType<Deck>;

const RAW_DECKS = {
  accents,
  badges,
  complaint,
  done,
  'fake-errors': fakeErrors,
  flavor,
  gags,
  jokes,
  lortle,
  models,
  'order-cards': orderCards,
  receipt,
  'roast-names': roastNames,
  roasts,
  'small-copy': smallCopy,
  'stat-roasts': statRoasts,
  status,
  taglines,
  'title-suffixes': titleSuffixes,
  titles,
};

/** Every deck, checked for shape as it loads, with the app's name put in where a line has {app}. */
export const DECKS = Object.fromEntries(
  Object.entries(RAW_DECKS).map(([name, raw]) => {
    const deck = deckSchema.parse(raw);
    return [name, { ...deck, lines: deck.lines.map((l) => ({ ...l, text: named(l.text) })) }];
  }),
) as Record<DeckName, Deck>;

function named(text: string): string {
  return text.replaceAll('{app}', APP_NAME).replaceAll('{APP}', APP_NAME.toUpperCase());
}

export type DeckName =
  | 'accents'
  | 'badges'
  | 'complaint'
  | 'done'
  | 'fake-errors'
  | 'flavor'
  | 'gags'
  | 'jokes'
  | 'lortle'
  | 'models'
  | 'order-cards'
  | 'receipt'
  | 'roast-names'
  | 'roasts'
  | 'small-copy'
  | 'stat-roasts'
  | 'status'
  | 'taglines'
  | 'title-suffixes'
  | 'titles';

/** Words and phrases no line may hold, from banned.txt. */
export const BANNED: string[] = bannedText
  .split('\n')
  .map((line) => line.trim())
  .filter((line) => line !== '' && !line.startsWith('#'));

/**
 * The longest a line may be. Status phrases and done lines share a row with the time and tokens,
 * and gags sit on a small pop-up; order cards are told to Claude in full and jokes sit on a card
 * of their own, so those two may run longer than the toasts' 120.
 */
const MAX_LENGTH: Partial<Record<string, number>> = {
  status: 60,
  done: 60,
  gags: 90,
  'order-cards': 160,
  jokes: 160,
};
const DEFAULT_MAX_LENGTH = 120;

/** What's wrong with a line, if anything: the content lint every deck line must pass. */
export function lintLine(deck: string, line: DeckLine): string[] {
  const problems: string[] = [];
  const max = MAX_LENGTH[deck] ?? DEFAULT_MAX_LENGTH;
  const texts = [line.text, ...(line.buttons ?? []).map((b) => b.label)];
  if (line.text.length > max) problems.push(`is longer than ${String(max)} characters`);
  if (texts.some((t) => t.includes('!'))) problems.push('has an exclamation point');
  for (const banned of BANNED) {
    const pattern = new RegExp(`(^|[^\\p{L}])${escape(banned)}($|[^\\p{L}])`, 'iu');
    if (texts.some((t) => pattern.test(t.replace(/[’‘]/g, "'")))) {
      problems.push(`holds "${banned}"`);
    }
  }
  if (deck === 'gags') {
    const buttons = line.buttons ?? [];
    if (buttons.length !== 2 || buttons.some((b) => b.label.trim() === '')) {
      problems.push('needs two labelled buttons');
    }
  }
  return problems;
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Draws a line no one has seen since the deck was last shuffled. When every line has been seen,
 * the deck is reshuffled (the caller forgets what was seen) and drawn from again. Null when every
 * line is marked never again.
 */
export function draw(
  deck: Pick<Deck, 'lines'>,
  seen: ReadonlySet<string>,
  neverAgain: ReadonlySet<string>,
  dice: Dice,
): { line: DeckLine; reshuffled: boolean } | null {
  const allowed = deck.lines.filter((line) => !neverAgain.has(line.id));
  if (allowed.length === 0) return null;
  const fresh = allowed.filter((line) => !seen.has(line.id));
  const reshuffled = fresh.length === 0;
  const pool = reshuffled ? allowed : fresh;
  const line = pool[Math.min(pool.length - 1, Math.floor(dice() * pool.length))] as DeckLine;
  return { line, reshuffled };
}

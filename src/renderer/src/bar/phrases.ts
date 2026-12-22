import type { BarState } from '../../../shared/bar';
import type { Dice } from '../../../shared/dice';
import type { BarCopy, BarCopyLine } from '../../../shared/pranks';
import { seedOf } from '../../../shared/slur';
import { fillLine } from '../../../shared/text';

/**
 * What he mutters while he works, what a thinking block settles into, and what he says when a
 * turn is done, from the window's copy of the status and done decks. A settled line depends only
 * on the turn, so a conversation opened again reads as it did live.
 */

type Lines = BarCopy['lines'];

/** The turn a settled line belongs to, and the state its own shot left him in, when known. */
interface Turn {
  turnId: string;
  state?: BarState | undefined;
}

/** A deck's lines for a state. A sober tab has none of its own: it gets the designated driver's. */
export function linesFor(deck: Record<string, BarCopyLine> | undefined, state: BarState): string[] {
  const tier = state === 'sober' ? 'designated-driver' : state;
  return Object.values(deck ?? {}).flatMap((line) => (line.tier === tier ? [line.text] : []));
}

/** What a turn's thinking block says for good; `place` is which of the turn's blocks it is. */
export function thinkingPhrase(copy: Lines, turn: Turn & { place: number }): string {
  if (turn.state === undefined || turn.state === 'designated-driver') return 'Thinking';
  const lines = linesFor(copy.status, turn.state);
  return lines[(seedOf(turn.turnId) + turn.place) % lines.length] ?? 'Thinking';
}

/** What he says once a turn is done, with the time it took. */
export function doneLine(copy: Lines, turn: Turn & { durationMs: number }): string {
  const lines = linesFor(copy.done, turn.state ?? 'designated-driver');
  const line = lines[seedOf(turn.turnId) % lines.length] ?? 'Done in {time}';
  return fillLine(line, { time: formatDuration(Math.max(1_000, turn.durationMs)) });
}

/** A length of time in whole units: 12s, 1m 6s, 1h 5m. */
export function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1_000);
  if (seconds < 60) return `${String(seconds)}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${String(minutes)}m ${String(seconds % 60)}s`;
  return `${String(Math.floor(minutes / 60))}h ${String(minutes % 60)}m`;
}

/** Deals the phrases for the live line: none twice until its state's have run out. */
export class PhraseDeck {
  private readonly shown = new Map<BarState, Set<string>>();
  private last: string | undefined;

  constructor(private readonly dice: Dice = Math.random) {}

  /** The next of a state's lines, or undefined when it has none. */
  next(state: BarState, lines: string[]): string | undefined {
    const shown = this.shown.get(state) ?? new Set();
    this.shown.set(state, shown);
    let fresh = lines.filter((line) => !shown.has(line));
    if (fresh.length === 0) {
      shown.clear();
      fresh = lines.length > 1 ? lines.filter((line) => line !== this.last) : lines;
    }
    const line = fresh[Math.floor(this.dice() * fresh.length)];
    if (line !== undefined) shown.add(line);
    this.last = line;
    return line;
  }
}

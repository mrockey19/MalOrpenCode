import { describe, expect, it } from 'vitest';
import {
  BANNED,
  DECKS,
  draw,
  lintLine,
  type Deck,
  type DeckLine,
} from '../../src/engine/bar/decks';
import { BAR_STATES, type BarState } from '../../src/shared/bar';
import { seededDice } from '../../src/shared/dice';

describe('the decks', () => {
  it('carries a deck for each kind of joke line', () => {
    expect(Object.keys(DECKS).sort()).toEqual([
      'accents',
      'badges',
      'complaint',
      'done',
      'fake-errors',
      'flavor',
      'gags',
      'jokes',
      'lortle',
      'models',
      'order-cards',
      'receipt',
      'roast-names',
      'roasts',
      'small-copy',
      'stat-roasts',
      'status',
      'taglines',
      'title-suffixes',
      'titles',
    ]);
    expect(DECKS['order-cards'].lines).toHaveLength(14);
    expect(DECKS.accents.lines).toHaveLength(22);
    expect(DECKS.jokes.lines).toHaveLength(119);
    expect(DECKS.gags.lines).toHaveLength(50);
    expect(DECKS.roasts.lines).toHaveLength(89);
    expect(DECKS['stat-roasts'].lines).toHaveLength(37);
    expect(DECKS['fake-errors'].lines).toHaveLength(16);
  });

  it('passes every line through the content lint', () => {
    const failures = Object.values(DECKS).flatMap((deck) =>
      deck.lines.flatMap((line) => lintLine(deck.deck, line).map((p) => `${line.id}: ${p}`)),
    );
    expect(failures).toEqual([]);
  });

  it('gives every line an id of its own', () => {
    for (const { deck, lines } of Object.values(DECKS)) {
      expect(new Set(lines.map((l) => l.id)).size, deck).toBe(lines.length);
    }
  });

  it('has each roast from a count stand in for one with the same trigger and the same numbers', () => {
    const { lines } = DECKS['stat-roasts'];
    const blanks = (text: string) => text.match(/\{\w+\}/g) ?? [];
    const others = lines.filter((l) => l.family !== undefined);
    expect(others).toHaveLength(20);
    for (const line of others) {
      const first = lines.find((l) => l.id === line.family);
      expect(first?.family, `${line.id} names the line with the trigger`).toBeUndefined();
      expect(blanks(first?.text ?? ''), line.id).toEqual(expect.arrayContaining(blanks(line.text)));
    }
  });

  it('reads the banned list', () => {
    expect(BANNED).toContain('drunk driving');
    expect(BANNED).not.toContain('');
  });

  it('has a phrase and a done line for every state he can work in, short enough for one row', () => {
    const working = BAR_STATES.filter((state) => state !== 'sober');
    const linesFor = (deck: Deck, state: BarState) =>
      deck.lines.filter((line) => line.tier === state).map((line) => line.text);
    for (const state of working) {
      expect(linesFor(DECKS.status, state).length, `status, ${state}`).toBeGreaterThan(0);
      expect(linesFor(DECKS.done, state).length, `done, ${state}`).toBeGreaterThan(0);
    }
    expect(linesFor(DECKS.done, 'designated-driver')).toEqual(['Done in {time}']);
    for (const line of DECKS.done.lines) expect(line.text, line.id).toContain('{time}');
    expect(lintLine('status', { id: 'x', text: 'x'.repeat(61) })).toEqual([
      'is longer than 60 characters',
    ]);
    expect(lintLine('done', { id: 'x', text: 'x'.repeat(61) })).toEqual([
      'is longer than 60 characters',
    ]);
  });

  it('flags a line that breaks the rules', () => {
    const line = (text: string, extra: Partial<DeckLine> = {}): DeckLine => ({
      id: 'x',
      text,
      ...extra,
    });
    expect(lintLine('jokes', line('Pour it!'))).toEqual(['has an exclamation point']);
    expect(lintLine('roasts', line('Your code is ugly.'))).toEqual(['holds "ugly"']);
    expect(lintLine('roasts', line('Don’t drink and drive, bud.'))).toEqual([
      'holds "drink and drive"',
    ]);
    expect(lintLine('roasts', line('x'.repeat(121)))).toEqual(['is longer than 120 characters']);
    expect(lintLine('gags', line('x'.repeat(91), { buttons: [] }))).toEqual([
      'is longer than 90 characters',
      'needs two labelled buttons',
    ]);
    expect(lintLine('order-cards', line('x'.repeat(160)))).toEqual([]);
    expect(lintLine('order-cards', line('x'.repeat(161)))).toEqual([
      'is longer than 160 characters',
    ]);
    // A banned word inside another word is fine.
    expect(lintLine('jokes', line('Fatigue, the great equalizer.'))).toEqual([]);
  });
});

describe('drawing from a deck', () => {
  const deck = {
    deck: 'test',
    title: 'Test',
    lines: ['a', 'b', 'c'].map((id) => ({ id, text: id.toUpperCase() })),
  };

  it('never repeats a line until every line has been seen', () => {
    const dice = seededDice(7);
    const seen = new Set<string>();
    for (let i = 0; i < 3; i++) {
      const pick = draw(deck, seen, new Set(), dice);
      expect(pick?.reshuffled).toBe(false);
      expect(seen.has(pick?.line.id ?? '')).toBe(false);
      seen.add(pick?.line.id ?? '');
    }
    const next = draw(deck, seen, new Set(), dice);
    expect(next?.reshuffled).toBe(true);
  });

  it('leaves out lines marked never again, and has nothing when every line is', () => {
    const dice = seededDice(3);
    for (let i = 0; i < 10; i++) {
      expect(draw(deck, new Set(), new Set(['a', 'b']), dice)?.line.id).toBe('c');
    }
    expect(draw(deck, new Set(), new Set(['a', 'b', 'c']), dice)).toBeNull();
  });
});

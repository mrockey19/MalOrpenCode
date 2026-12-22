import { describe, expect, it } from 'vitest';
import {
  PhraseDeck,
  doneLine,
  formatDuration,
  linesFor,
  thinkingPhrase,
} from '../../src/renderer/src/bar/phrases';
import { seededDice } from '../../src/shared/dice';
import type { BarCopy } from '../../src/shared/pranks';

const copy: BarCopy['lines'] = {
  status: {
    'buzzed-01': { text: 'Fighting your dad', tier: 'buzzed' },
    'buzzed-02': { text: 'Dibs', tier: 'buzzed' },
    'buzzed-03': { text: 'Ordering a Spotted Cow', tier: 'buzzed' },
    'hungover-01': { text: 'Squinting', tier: 'hungover' },
    'designated-driver-01': { text: 'Working', tier: 'designated-driver' },
  },
  done: {
    'buzzed-01': { text: 'Knocked it back in {time}', tier: 'buzzed' },
    'buzzed-02': { text: 'Held court for {time}', tier: 'buzzed' },
    'designated-driver-01': { text: 'Done in {time}', tier: 'designated-driver' },
  },
};

describe('how long a turn took, in words', () => {
  it('counts seconds, then minutes and seconds, then hours and minutes', () => {
    expect(formatDuration(0)).toBe('0s');
    expect(formatDuration(12_900)).toBe('12s');
    expect(formatDuration(66_000)).toBe('1m 6s');
    expect(formatDuration(3_600_000 + 5 * 60_000 + 9_000)).toBe('1h 5m');
  });
});

describe("a thinking block's phrase", () => {
  it("comes from the turn's tier, the same one every time it is asked", () => {
    const first = thinkingPhrase(copy, { turnId: 't1', state: 'buzzed', place: 0 });
    expect(linesFor(copy.status, 'buzzed')).toContain(first);
    expect(thinkingPhrase(copy, { turnId: 't1', state: 'buzzed', place: 0 })).toBe(first);
  });

  it('repeats none in a turn until the tier has run out', () => {
    const phrases = [0, 1, 2].map((place) =>
      thinkingPhrase(copy, { turnId: 't1', state: 'buzzed', place }),
    );
    expect(new Set(phrases).size).toBe(3);
  });

  it('is plain for the designated driver and where the bar has nothing on the turn', () => {
    const plain = { turnId: 't1', place: 0 };
    expect(thinkingPhrase(copy, { ...plain, state: 'designated-driver' })).toBe('Thinking');
    expect(thinkingPhrase(copy, plain)).toBe('Thinking');
    expect(thinkingPhrase({}, { ...plain, state: 'buzzed' })).toBe('Thinking');
  });
});

describe('the line when a turn is done', () => {
  it("fills the time into one of the turn's tier's lines, the same one every time", () => {
    const turn = { turnId: 't1', state: 'buzzed' as const, durationMs: 66_000 };
    const line = doneLine(copy, turn);
    expect(['Knocked it back in 1m 6s', 'Held court for 1m 6s']).toContain(line);
    expect(doneLine(copy, turn)).toBe(line);
  });

  it('is plain for the designated driver and where the bar has nothing on the turn', () => {
    const turn = { turnId: 't1', durationMs: 400 };
    expect(doneLine(copy, { ...turn, state: 'designated-driver' })).toBe('Done in 1s');
    expect(doneLine(copy, turn)).toBe('Done in 1s');
    expect(doneLine({}, { ...turn, state: 'buzzed' })).toBe('Done in 1s');
  });
});

describe('the phrases while he works', () => {
  it('show none twice until the tier has run out, and never the same one back to back', () => {
    const deck = new PhraseDeck(seededDice(4));
    const lines = linesFor(copy.status, 'buzzed');
    let last = '';
    for (let round = 0; round < 20; round++) {
      const shown = lines.map(() => deck.next('buzzed', lines));
      expect(new Set(shown).size).toBe(lines.length);
      expect(shown[0]).not.toBe(last);
      last = shown.at(-1) ?? '';
    }
  });

  it('keep each tier its own, and are plain for the designated driver and a sober tab', () => {
    const deck = new PhraseDeck(seededDice(4));
    expect(deck.next('hungover', linesFor(copy.status, 'hungover'))).toBe('Squinting');
    expect(deck.next('hungover', linesFor(copy.status, 'hungover'))).toBe('Squinting');
    expect(linesFor(copy.status, 'sober')).toEqual(['Working']);
    expect(deck.next('lit', linesFor(copy.status, 'lit'))).toBeUndefined();
  });
});

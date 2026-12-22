import { describe, expect, it } from 'vitest';
import {
  dayKey,
  fillLine,
  gagChance,
  jokeGapMinutes,
  mayShow,
  receiptOf,
  shouldRename,
} from '../../src/engine/bar/pranks';

const MIN = 60_000;
const NOON = new Date(2026, 11, 21, 12, 0).getTime();
const popup = (at: number) => ({ at, channel: 'popup', kind: 'jokes' });
const toast = (at: number) => ({ at, channel: 'toast', kind: 'roasts' });

describe('the chaos dial', () => {
  it('shows nothing at Off', () => {
    expect(mayShow('popup', [], NOON, 'off')).toBe(false);
    expect(mayShow('toast', [], NOON, 'off')).toBe(false);
  });

  it('keeps pop-ups to 3 a day an hour apart at Mild', () => {
    expect(mayShow('popup', [popup(NOON - 59 * MIN)], NOON, 'mild')).toBe(false);
    expect(mayShow('popup', [popup(NOON - 60 * MIN)], NOON, 'mild')).toBe(true);
    const three = [popup(NOON - 300 * MIN), popup(NOON - 200 * MIN), popup(NOON - 100 * MIN)];
    expect(mayShow('popup', three, NOON, 'mild')).toBe(false);
  });

  it('keeps pop-ups 20 minutes apart and toasts 5 at Regular, and counts by the day', () => {
    expect(mayShow('popup', [popup(NOON - 19 * MIN)], NOON, 'regular')).toBe(false);
    expect(mayShow('popup', [popup(NOON - 20 * MIN)], NOON, 'regular')).toBe(true);
    expect(mayShow('toast', [toast(NOON - 4 * MIN)], NOON, 'regular')).toBe(false);
    expect(mayShow('toast', [toast(NOON - 5 * MIN)], NOON, 'regular')).toBe(true);
    const twelve = Array.from({ length: 12 }, (_, i) => toast(NOON - (i + 1) * 10 * MIN));
    expect(mayShow('toast', twelve, NOON, 'regular')).toBe(false);
    // Yesterday's don't count today.
    const midnight = new Date(2026, 11, 21, 0, 0).getTime();
    const yesterday = Array.from({ length: 12 }, (_, i) => toast(midnight - (i + 1) * 10 * MIN));
    expect(mayShow('toast', yesterday, midnight + 10 * MIN, 'regular')).toBe(true);
  });

  it('lets 30 pop-ups 5 minutes apart and 40 toasts a minute apart through at Unhinged', () => {
    expect(mayShow('popup', [popup(NOON - 5 * MIN)], NOON, 'unhinged')).toBe(true);
    expect(mayShow('toast', [toast(NOON - MIN)], NOON, 'unhinged')).toBe(true);
    const thirty = Array.from({ length: 30 }, (_, i) => popup(NOON - (i + 1) * 6 * MIN));
    expect(mayShow('popup', thirty, NOON, 'unhinged')).toBe(false);
  });

  it('ignores the spacing, not the daily count, when told to (test builds)', () => {
    expect(mayShow('popup', [popup(NOON - MIN)], NOON, 'mild', { spacing: false })).toBe(true);
    const three = [popup(NOON - 3 * MIN), popup(NOON - 2 * MIN), popup(NOON - MIN)];
    expect(mayShow('popup', three, NOON, 'mild', { spacing: false })).toBe(false);
  });

  it('gags 2% of clicks at Mild, 5% at Regular and 15% Unhinged', () => {
    expect([gagChance('off'), gagChance('mild'), gagChance('regular')]).toEqual([0, 0.02, 0.05]);
    expect(gagChance('unhinged')).toBe(0.15);
  });

  it('spaces joke cards 15 to 35 minutes apart', () => {
    expect(jokeGapMinutes(0)).toBe(15);
    expect(jokeGapMinutes(0.999)).toBe(35);
  });

  it("names days by the user's own calendar", () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59).getTime())).toBe('2026-01-05');
  });
});

describe('renames on launch', () => {
  const project = { roastNamedAt: null, pranksHeld: false };

  it('renames one in five projects at Regular, one in two Unhinged, none at Off or when held', () => {
    expect(shouldRename(project, NOON, 0, 'regular', 0.19)).toBe(true);
    expect(shouldRename(project, NOON, 0, 'regular', 0.21)).toBe(false);
    expect(shouldRename(project, NOON, 0, 'unhinged', 0.49)).toBe(true);
    expect(shouldRename(project, NOON, 0, 'off', 0)).toBe(false);
    expect(shouldRename({ ...project, pranksHeld: true }, NOON, 0, 'unhinged', 0)).toBe(false);
  });

  it('leaves a project renamed in the last day alone, and renames at most 2 a day', () => {
    const recent = { ...project, roastNamedAt: NOON - 23 * 60 * MIN };
    expect(shouldRename(recent, NOON, 0, 'unhinged', 0)).toBe(false);
    expect(
      shouldRename({ ...recent, roastNamedAt: NOON - 24 * 60 * MIN }, NOON, 0, 'unhinged', 0),
    ).toBe(true);
    expect(shouldRename(project, NOON, 2, 'unhinged', 0)).toBe(false);
  });
});

describe('lines with blanks', () => {
  it('fills the blanks and leaves unknown ones as they are', () => {
    expect(fillLine('{name} (nobody asked)', { name: 'GoodTimes' })).toBe(
      'GoodTimes (nobody asked)',
    );
    expect(fillLine('Stop {stops} times, {x}', { stops: 11 })).toBe('Stop 11 times, {x}');
  });
});

describe('the bar tab receipt', () => {
  it('adds up the shots, tokens, time and stops, and takes dignity for each', () => {
    expect(
      receiptOf({
        title: 'Fix double submit',
        shots: 7,
        tokens: 48_210,
        createdAt: NOON - 41 * MIN,
        updatedAt: NOON,
        stops: 3,
      }),
    ).toEqual({
      title: 'Fix double submit',
      shots: 7,
      tokens: 48_210,
      minutes: 41,
      stops: 3,
      dignity: -13,
    });
  });
});

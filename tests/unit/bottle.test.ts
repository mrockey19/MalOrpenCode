import { describe, expect, it } from 'vitest';
import { bottleLook, tabHeading, talkingLike } from '../../src/renderer/src/bar/bottle-look';
import { DRINKING_TIERS } from '../../src/shared/bar';

describe('the bottle', () => {
  it('drains with each tier, from full to empty at Blackout', () => {
    const fullness = (['sober', ...DRINKING_TIERS] as const).map((s) => bottleLook(s).full);
    expect(fullness[0]).toBe(1);
    expect(fullness.at(-1)).toBe(0);
    expect(fullness).toEqual([...fullness].sort((a, b) => b - a));
    expect(new Set(fullness).size).toBe(fullness.length);
  });

  it('leans at Hammered, lies down at Blackout and stands the rest of the time', () => {
    expect(bottleLook('hammered').pose).toBe('leaning');
    expect(bottleLook('blackout').pose).toBe('lying');
    for (const state of ['sober', 'malort-face', 'buzzed', 'lit', 'hungover'] as const) {
      expect(bottleLook(state).pose, state).toBe('standing');
    }
  });

  it('is water, and full, for the designated driver', () => {
    expect(bottleLook('designated-driver')).toEqual({ full: 1, pose: 'standing', water: true });
    expect(bottleLook('lit').water).toBe(false);
  });
});

describe("the bottle's card", () => {
  it('says how many shots are in him and the tier, or only the state with none', () => {
    expect(tabHeading({ level: 4, state: 'buzzed' })).toBe('4 shots in · Buzzed');
    expect(tabHeading({ level: 1, state: 'malort-face' })).toBe('1 shot in · Malört Face');
    expect(tabHeading({ level: 0, state: 'hungover' })).toBe('Hungover');
    expect(tabHeading({ level: 3, state: 'designated-driver' })).toBe('Designated driver');
  });

  it('counts the shots an accent still has to come, this one not included', () => {
    const accent = (shotsLeft: number) => ({ text: 'a Boston townie', shotsLeft });
    expect(talkingLike(accent(3))).toBe('Talking like a Boston townie for 2 more shots.');
    expect(talkingLike(accent(2))).toBe('Talking like a Boston townie for 1 more shot.');
    expect(talkingLike(accent(1))).toBe('Talking like a Boston townie until the next shot.');
  });
});

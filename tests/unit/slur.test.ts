import { describe, expect, it } from 'vitest';
import { slur, slurPieces } from '../../src/shared/slur';

const PARAGRAPH = Array.from(
  { length: 40 },
  () => 'the form submits twice because both handlers call submit when you press enter',
).join(' ');

function words(text: string): string[] {
  return text.split(/\s+/).filter((w) => w !== '');
}

function changedShare(state: Parameters<typeof slur>[1], seed: number): number {
  const pieces = slurPieces(PARAGRAPH, state, seed).filter((p) => p.real !== '');
  const eligible = words(PARAGRAPH).length;
  return pieces.filter((p) => p.text !== p.real).length / eligible;
}

describe('slur', () => {
  it('leaves him clear until Lit, and when he is Hungover or the designated driver', () => {
    for (const state of [
      'sober',
      'malort-face',
      'buzzed',
      'hungover',
      'designated-driver',
    ] as const) {
      expect(slur(PARAGRAPH, state, 7)).toBe(PARAGRAPH);
    }
  });

  it('slurs about 7% of words at Lit, 16% Hammered and 32% at Blackout', () => {
    expect(changedShare('lit', 3)).toBeCloseTo(0.07, 1);
    expect(changedShare('hammered', 3)).toBeCloseTo(0.16, 1);
    expect(changedShare('blackout', 3)).toBeCloseTo(0.32, 1);
  });

  it('adds the odd *hic* from Hammered, never at Lit', () => {
    expect(slur(PARAGRAPH, 'lit', 11)).not.toContain('*hic*');
    expect(slur(PARAGRAPH, 'hammered', 11)).toContain('*hic*');
  });

  it('never touches code, URLs, paths or numbers', () => {
    const text = Array.from(
      { length: 50 },
      () => '`submit()` https://example.com/login src/components/LoginForm.tsx 1,234 v2 ~/.zshrc',
    ).join(' ');
    expect(slur(text, 'blackout', 5).replaceAll(' *hic*', '')).toBe(text);
  });

  it('is the same for the same seed, and the real text always comes back whole', () => {
    expect(slur(PARAGRAPH, 'blackout', 9)).toBe(slur(PARAGRAPH, 'blackout', 9));
    expect(slur(PARAGRAPH, 'blackout', 9)).not.toBe(slur(PARAGRAPH, 'blackout', 10));
    const real = slurPieces(PARAGRAPH, 'blackout', 9)
      .map((p) => p.real)
      .join('');
    expect(real).toBe(PARAGRAPH);
  });
});

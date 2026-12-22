/**
 * Fuzzy matching for pickers: an item matches when the query's letters appear in it in order,
 * ignoring case. Runs of letters and matches at the start of a word or path part rank higher;
 * ties go to the shorter item, then the earlier one.
 */
export function fuzzyFilter<T>(
  items: readonly T[],
  query: string,
  textOf: (item: T) => string,
  limit = 50,
): T[] {
  const wanted = query.trim().toLowerCase();
  if (wanted.length === 0) return items.slice(0, limit);
  const scored: { item: T; score: number; length: number; index: number }[] = [];
  items.forEach((item, index) => {
    const text = textOf(item);
    const score = scoreOf(text, wanted);
    if (score !== null) scored.push({ item, score, length: text.length, index });
  });
  scored.sort((a, b) => b.score - a.score || a.length - b.length || a.index - b.index);
  return scored.slice(0, limit).map((s) => s.item);
}

const WORD_START = /[\s/_.\-:]/;

function scoreOf(text: string, query: string): number | null {
  const lower = text.toLowerCase();
  let score = 0;
  let from = 0;
  let previous = -2;
  for (const letter of query) {
    const at = lower.indexOf(letter, from);
    if (at < 0) return null;
    if (at === previous + 1) score += 5;
    if (at === 0 || WORD_START.test(text[at - 1] ?? '')) score += 3;
    score -= Math.min(at - from, 10) * 0.1;
    previous = at;
    from = at + 1;
  }
  return score;
}

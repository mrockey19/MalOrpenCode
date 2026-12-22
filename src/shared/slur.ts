import type { BarState } from './bar';
import { seededDice } from './dice';

/**
 * Slurring: how Claude's words look on screen once he's drunk. It is display only: every piece
 * keeps the real text it stands for, so copying, saving and sending use the words he wrote.
 * Only plain words are slurred; code, URLs, paths and numbers stay readable.
 */

/** A run of displayed text and the real text it stands for ('' for an added *hic*). */
export interface SlurPiece {
  text: string;
  real: string;
}

/** The share of words slurred, and how many kinds of slur, by state. */
const STRENGTH: Partial<Record<BarState, { share: number; kinds: number; hic: boolean }>> = {
  lit: { share: 0.07, kinds: 3, hic: false },
  hammered: { share: 0.16, kinds: 4, hic: true },
  blackout: { share: 0.32, kinds: 5, hic: true },
};

const HIC_CHANCE = 0.025;
const HIC = ' *hic*';

/** A word's core, the letters between any punctuation around it. */
const WORD = /^([("'“‘]*)([A-Za-z][A-Za-z']+)([.,;:!?)"'”’]*)$/;

const KINDS: ((word: string) => string)[] = [
  (w) => w.replace(/s/i, (m) => `${m}h`),
  (w) => w.replace(/([bcdfghklmnprtvz])/i, '$1$1'),
  (w) => w.replace(/ing$/, "in'"),
  (w) => (w.length > 3 ? `${w.charAt(0)}${w.charAt(2)}${w.charAt(1)}${w.slice(3)}` : w),
  (w) => w.replace(/([aeiou])/i, '$1$1$1'),
];

/** The text as it shows, slurred for the state, with the real text of every piece. */
export function slurPieces(text: string, state: BarState, seed: number): SlurPiece[] {
  const strength = STRENGTH[state];
  if (strength === undefined) return [{ text, real: text }];
  const roll = seededDice(seed);
  const pieces: SlurPiece[] = [];
  let plain = '';
  const flush = () => {
    if (plain !== '') pieces.push({ text: plain, real: plain });
    plain = '';
  };
  for (const token of text.split(/(\s+)/)) {
    const match = WORD.exec(token);
    if (match === null) {
      plain += token;
      continue;
    }
    const [, before = '', core = '', after = ''] = match;
    let shown = core;
    if (roll() < strength.share) shown = slurWord(core, Math.floor(roll() * strength.kinds));
    if (shown === core) plain += token;
    else {
      plain += before;
      flush();
      pieces.push({ text: shown, real: core });
      plain += after;
    }
    if (strength.hic && roll() < HIC_CHANCE) {
      flush();
      pieces.push({ text: HIC, real: '' });
    }
  }
  flush();
  return pieces;
}

/** The word slurred the first way, from `start` on, that changes it. */
function slurWord(word: string, start: number): string {
  for (let i = 0; i < KINDS.length; i++) {
    const slurred = KINDS[(start + i) % KINDS.length]?.(word) ?? word;
    if (slurred !== word) return slurred;
  }
  return word;
}

/** The text as it shows, slurred for the state. */
export function slur(text: string, state: BarState, seed: number): string {
  return slurPieces(text, state, seed)
    .map((piece) => piece.text)
    .join('');
}

/** A seed from an item's id, so the same reply slurs the same way every time it is drawn. */
export function seedOf(id: string): number {
  let hash = 2_166_136_261;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16_777_619);
  return hash >>> 0;
}

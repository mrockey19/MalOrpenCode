import { BAR_STATE_LABELS, type BarState, type BarView } from '../../../shared/bar';

/** How the bottle looks for each state, and the words on the card it opens. */

export interface BottleLook {
  /** How much is left in it, from 1 to 0. */
  full: number;
  pose: 'standing' | 'leaning' | 'lying';
  /** The designated driver's bottle holds water. */
  water: boolean;
}

const LEFT: Record<BarState, number> = {
  sober: 1,
  'malort-face': 0.9,
  buzzed: 0.66,
  lit: 0.42,
  hammered: 0.2,
  blackout: 0,
  // He woke up to a new one.
  hungover: 1,
  'designated-driver': 1,
};

export function bottleLook(state: BarState): BottleLook {
  return {
    full: LEFT[state],
    pose: state === 'blackout' ? 'lying' : state === 'hammered' ? 'leaning' : 'standing',
    water: state === 'designated-driver',
  };
}

export function tabHeading({ level, state }: Pick<BarView, 'level' | 'state'>): string {
  const label = BAR_STATE_LABELS[state];
  if (level === 0 || state === 'designated-driver') return label;
  return `${String(level)} ${level === 1 ? 'shot' : 'shots'} in · ${label}`;
}

/** Who he talks like, and for how long. An accent's count includes the shot he's on. */
export function talkingLike({ text, shotsLeft }: NonNullable<BarView['accent']>): string {
  const more = shotsLeft - 1;
  if (more < 1) return `Talking like ${text} until the next shot.`;
  return `Talking like ${text} for ${String(more)} more ${more === 1 ? 'shot' : 'shots'}.`;
}
